import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IReviewRequest, IReviewRequestHost } from '@stainlex/repo';
import type { IOutputFile } from '@stainlex/writer-kit';

import {
  defaultReleaseFileFormat,
  releaseManifestFileName,
  rootPackagePath,
} from '../constants/release-files.constant.js';
import {
  changelogFileName,
  changelogTitle,
  computedVersionMarker,
  detectedBreaksHeading,
  releaseBranchChangesInfix,
  releaseBranchPrefix,
  releaseSourceBranch,
  titleVersionPlaceholder,
} from '../constants/release-pull-request.constant.js';
import type { IReleasePullRequestParts } from '../interfaces/i-release-pull-request-parts.js';
import type { IReleasePullRequestPlan } from '../interfaces/i-release-pull-request-plan.js';
import type { IReleasePullRequestSource } from '../interfaces/i-release-pull-request-source.js';
import type { IVersionRules } from '../interfaces/i-version-rules.js';

/** The recorded computed version in a body stainlex wrote. */
const computedVersionPattern = new RegExp(`<!-- ${computedVersionMarker} (\\S+) -->`);

/** The first changelog heading in a body, for a PR stainlex did not open (release workflow observed, §3). */
const sectionHeadingPattern = /^## (\S+) \(/m;

/**
 * Keeps one release PR open from `next` to the release branch, at the next version and with its
 * changelog section (F38; release workflow observed, §3).
 *
 * @remarks
 * Two steps, because a forge opens a PR only from a branch that exists: `planPullRequest` decides
 * the version and renders the head branch's files and the PR, the caller commits and pushes those
 * files to `draft.head`, then `publishPullRequest` opens or updates the PR.
 *
 * - **Head branch.** An existing `release-please--branches--<release branch>--*` branch is reused
 *   (the first in ordinal order when several exist), else `release-please--branches--<release
 *   branch>--changes--next`, the observed name for base `main`; for another base it is UNCONFIRMED.
 * - **Title and body.** The title is the config's `pull-request-title-pattern` with the version; the
 *   body is the config's `pull-request-header`, `---`, the changelog section, then the detected breaks
 *   with their reasons. The header, rule and section order is observed (`an-py` #1344); the spacing
 *   and the break list are stainlex's (UNCONFIRMED). Stainless's footer is not reproduced.
 * - **Title override** (F38 "Overrides", [publish docs](https://www.stainless.com/docs/sdks/publish/),
 *   retrieved 2026-10-28). A title whose version differs from the one the last run computed was
 *   edited by a person: a valid version above the manifest's wins, and the branch and body are
 *   rendered at it; anything else raises `Release/TitleVersionInvalid` (Error) and the computed
 *   version is kept. The last computed version is read from a hidden body line stainlex writes, or,
 *   in a PR stainlex did not open, from its changelog heading. How Stainless told an edit apart is
 *   UNCONFIRMED; a version equal to the manifest's is refused, as it was released already.
 * - **Reviewers.** `codeflow.reviewers` are asked once, when the PR is opened, so a rerun pings no one.
 *   The observed repositories assign review through `.github/CODEOWNERS` instead; the mapping of the
 *   key to either is UNCONFIRMED (F38 note of 2026-11-11).
 */
export class ReleasePullRequestService {
  /**
   * @param host - the forge that holds the PR.
   * @param parts - the version rules and the release-file writers.
   */
  constructor(
    private readonly host: IReviewRequestHost,
    private readonly parts: IReleasePullRequestParts,
  ) {}

  /**
   * Decides the release and renders what its head branch and PR carry.
   *
   * @param source - the release files, the commits on `next`, the breaks and the branches.
   * @param collector - receives `Release/TitleVersionInvalid` (Error) for an edited title that cannot
   *   win, and `Release/ExtraFileNotUpdated` (Warning) from the extra files.
   * @returns the plan; `null` when no commit would reach the changelog, so there is nothing to release
   *   and no forge call is made.
   * @throws VersionInvalidException when the manifest's version cannot be read.
   */
  async planPullRequest(
    source: IReleasePullRequestSource,
    collector: DiagnosticCollector,
  ): Promise<IReleasePullRequestPlan | null> {
    const currentVersion = this.findCurrentVersion(source);
    const computedVersion = this.parts.versions.resolveNextVersion(
      currentVersion,
      source.commits,
      this.toVersionRules(source),
    );
    if (computedVersion === null) {
      return null;
    }
    const head = this.resolveHeadBranch(source);
    const openRequest = await this.host.findReviewRequest(head, source.releaseBranch);
    const version =
      openRequest === null
        ? computedVersion
        : this.resolveTitleVersion(openRequest, computedVersion, source, collector);
    const section = this.parts.changelog.writeSection({
      version,
      previousVersion: currentVersion,
      repositoryUrl: source.repositoryUrl,
      includeVInTag: source.config.includeVInTag,
      sections: source.config.changelogSections,
      commits: source.commits,
    });
    return {
      version,
      openRequest,
      draft: {
        head,
        base: source.releaseBranch,
        title: source.config.pullRequestTitlePattern.replace(titleVersionPlaceholder, version),
        body: this.formatBody(source, section, computedVersion),
      },
      files: this.renderFiles(source, section, version, collector),
      reviewers: source.reviewers,
    };
  }

  /**
   * Opens the planned PR, asking its reviewers, or updates the open one's title and body.
   *
   * @param plan - what `planPullRequest` decided; its head branch is pushed already.
   * @returns the PR as the forge now holds it.
   */
  async publishPullRequest(plan: IReleasePullRequestPlan): Promise<IReviewRequest> {
    if (plan.openRequest !== null) {
      return this.host.updateReviewRequest(plan.openRequest.id, plan.draft);
    }
    const opened = await this.host.openReviewRequest(plan.draft);
    if (plan.reviewers.length > 0) {
      await this.host.requestReviewers(opened.id, plan.reviewers);
    }
    return opened;
  }

  /**
   * Maps the config to the settings the version rules read.
   *
   * @param source - the release source.
   * @returns the rules; the config carries no `prerelease-type` (refused when read), so it is `null`.
   */
  private toVersionRules(source: IReleasePullRequestSource): IVersionRules {
    const { config } = source;
    return {
      versioning: config.versioning,
      prerelease: config.prerelease,
      prereleaseType: null,
      bumpMinorPreMajor: config.bumpMinorPreMajor,
      bumpPatchForMinorPreMajor: config.bumpPatchForMinorPreMajor,
      changelogCommitTypes: config.changelogSections
        .filter((section) => !section.hidden)
        .map((section) => section.type),
    };
  }

  /**
   * Picks the head branch.
   *
   * @param source - the release source.
   * @returns the first existing `release-please--branches--<base>--` branch in ordinal order, else
   *   `release-please--branches--<base>--changes--next`.
   */
  private resolveHeadBranch(source: IReleasePullRequestSource): string {
    const prefix = `${releaseBranchPrefix}${source.releaseBranch}--`;
    const [existing] = source.remoteBranches
      .filter((branch) => branch.startsWith(prefix))
      .sort((left, right) => (left < right ? -1 : Number(left > right)));
    return (
      existing ??
      `${releaseBranchPrefix}${source.releaseBranch}${releaseBranchChangesInfix}${releaseSourceBranch}`
    );
  }

  /**
   * Reads the root package's version from the manifest.
   *
   * @param source - the release source.
   * @returns the version, or `null` when there is no manifest or it has no root package.
   */
  private findCurrentVersion(source: IReleasePullRequestSource): string | null {
    return source.manifest === null
      ? null
      : this.parts.manifests.findVersion(source.manifest, rootPackagePath);
  }

  /**
   * Decides between the computed version and the open PR's title.
   *
   * @param openRequest - the open release PR.
   * @param computedVersion - the version the commits ask for.
   * @param source - the release source, for the title pattern and the manifest.
   * @param collector - receives `Release/TitleVersionInvalid` when an edited title cannot win.
   * @returns the title's version when a person edited it to a valid, higher one; else the computed.
   */
  private resolveTitleVersion(
    openRequest: IReviewRequest,
    computedVersion: string,
    source: IReleasePullRequestSource,
    collector: DiagnosticCollector,
  ): string {
    const titleVersion = this.readTitleVersion(openRequest.title, source);
    if (titleVersion !== null && titleVersion === this.readLastComputedVersion(openRequest.body)) {
      return computedVersion;
    }
    if (titleVersion === null) {
      const why = 'does not fit the pull-request-title-pattern';
      this.raiseTitleVersionInvalid(collector, openRequest.title, computedVersion, why);
      return computedVersion;
    }
    const problem = this.findTitleVersionProblem(titleVersion, this.findCurrentVersion(source));
    if (problem !== null) {
      this.raiseTitleVersionInvalid(collector, openRequest.title, computedVersion, problem);
      return computedVersion;
    }
    return titleVersion;
  }

  /**
   * Reads the version the last run computed from an open PR's body.
   *
   * @param body - the PR's body.
   * @returns the version on stainlex's hidden line; for a PR stainlex did not open, the version of
   *   its first changelog heading; `null` when the body has neither.
   */
  private readLastComputedVersion(body: string): string | null {
    const match = computedVersionPattern.exec(body) ?? sectionHeadingPattern.exec(body);
    return match?.[1] ?? null;
  }

  /**
   * Tells what stops an edited title's version from winning.
   *
   * @param titleVersion - the version read from the title.
   * @param currentVersion - the manifest's version, or `null` before the first release.
   * @returns the reason, worded to follow the title with no full stop; `null` when it wins.
   */
  private findTitleVersionProblem(
    titleVersion: string,
    currentVersion: string | null,
  ): string | null {
    if (!this.parts.versions.isValidVersion(titleVersion)) {
      return `carries '${titleVersion}', which is not a semantic version`;
    }
    if (
      currentVersion !== null &&
      this.parts.versions.compareVersions(titleVersion, currentVersion) <= 0
    ) {
      return `carries ${titleVersion}, which is not above the current version ${currentVersion}`;
    }
    return null;
  }

  /**
   * Reads the version out of a title by the config's `pull-request-title-pattern`.
   *
   * @param title - the PR's title.
   * @param source - the release source.
   * @returns the text where the pattern has `${version}`, or `null` when the title does not fit it.
   */
  private readTitleVersion(title: string, source: IReleasePullRequestSource): string | null {
    const [prefix = '', suffix = ''] =
      source.config.pullRequestTitlePattern.split(titleVersionPlaceholder);
    const fits =
      title.length > prefix.length + suffix.length &&
      title.startsWith(prefix) &&
      title.endsWith(suffix);
    return fits ? title.slice(prefix.length, title.length - suffix.length) : null;
  }

  /**
   * Raises `Release/TitleVersionInvalid` (Error).
   *
   * @param collector - the run's collector.
   * @param title - the edited title.
   * @param computedVersion - the version kept instead.
   * @param why - what is wrong with the title, worded to follow it, with no full stop.
   */
  private raiseTitleVersionInvalid(
    collector: DiagnosticCollector,
    title: string,
    computedVersion: string,
    why: string,
  ): void {
    collector.add({
      code: 'Release/TitleVersionInvalid',
      severity: DiagnosticSeverity.error,
      message: `The release PR's title '${title}' ${why}, so the computed version ${computedVersion} is kept.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: 'Edit the title to the pull-request-title-pattern with a semantic version above the current one.',
    });
  }

  /**
   * Writes the PR's body.
   *
   * @param source - the release source, for the header and the breaks.
   * @param section - the changelog section.
   * @param computedVersion - recorded in the hidden last line.
   * @returns the header, `---`, the section, the breaks when there are any, and the hidden line.
   */
  private formatBody(
    source: IReleasePullRequestSource,
    section: string,
    computedVersion: string,
  ): string {
    const blocks = [`${source.config.pullRequestHeader}\n---`, section];
    if (source.breaks.length > 0) {
      const lines = source.breaks.map(
        (detected) => `* \`${detected.symbol}\`: ${detected.reason ?? 'no reason given'}`,
      );
      blocks.push([detectedBreaksHeading, '', ...lines].join('\n'));
    }
    blocks.push(`<!-- ${computedVersionMarker} ${computedVersion} -->`);
    return blocks.join('\n\n');
  }

  /**
   * Renders the head branch's release files at a version.
   *
   * @param source - the release source.
   * @param section - the changelog section at the version.
   * @param version - the version the files carry.
   * @param collector - receives the extra files' warnings.
   * @returns `CHANGELOG.md` with the section first under its title and one blank line before the
   *   older sections (release workflow observed, §4), the manifest, and each extra file supplied.
   */
  private renderFiles(
    source: IReleasePullRequestSource,
    section: string,
    version: string,
    collector: DiagnosticCollector,
  ): IOutputFile[] {
    const manifest = source.manifest ?? { entries: [], format: defaultReleaseFileFormat };
    const current = source.changelog ?? '';
    const older = (
      current.startsWith(changelogTitle) ? current.slice(changelogTitle.length) : current
    ).trimStart();
    const changelog = `${changelogTitle}\n\n${section}\n${older === '' ? '' : `\n${older}`}`;
    const extraFiles = source.config.extraFiles.flatMap((entry) => {
      const path = typeof entry === 'string' ? entry : entry.path;
      const supplied = source.extraFiles.find((file) => file.path === path);
      return supplied === undefined
        ? []
        : [
            {
              path,
              content: this.parts.extraFiles.update(entry, supplied.content, version, collector),
            },
          ];
    });
    return [
      { path: changelogFileName, content: changelog },
      {
        path: releaseManifestFileName,
        content: this.parts.manifests.write(
          this.parts.manifests.withVersion(manifest, rootPackagePath, version),
        ),
      },
      ...extraFiles,
    ];
  }
}
