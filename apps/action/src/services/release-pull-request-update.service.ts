import { DiagnosticSeverity } from '@stainlex/diagnostics';
import {
  changelogFileName,
  type IReleaseConfig,
  type IReleasePullRequestSource,
  releaseBranchChangesInfix,
  releaseBranchPrefix,
  ReleaseFileInvalidException,
  releaseConfigFileName,
  releaseManifestFileName,
  ReleasePullRequestService,
  releaseSourceBranch,
  releaseTagPrefix,
  rootPackagePath,
} from '@stainlex/release';
import { type IReviewRequest, productionRemote, ReviewRequestState } from '@stainlex/repo';
import type { IOutputFile } from '@stainlex/writer-kit';

import type { IReleaseBranchFiles } from '../interfaces/i-release-branch-files.js';
import type { IReleaseModeParts } from '../interfaces/i-release-mode-parts.js';
import type { IReleaseRunContext } from '../interfaces/i-release-run-context.js';

/**
 * Keeps the release PR current (F38 "Release PR", "Overrides"; M6 task 591): plans it with 575's
 * `ReleasePullRequestService`, lands its files on its head branch fast-forward only, then opens or
 * updates it.
 *
 * @remarks
 * - **Where the files come from.** `release-please-config.json`, the manifest and `CHANGELOG.md` are
 *   read from the release branch, where the last release landed, and each `extra-files` entry from
 *   `next`'s tip, whose tree the head branch carries. Reading the config and manifest from the release
 *   branch is a stainlex choice, UNCONFIRMED: release-please's manifest reader is not pinned.
 * - **Which commits.** Those on `next` after the commit the last release PR was planned from, which
 *   its body records; without that record, after the release tag, with a Warning. See
 *   {@link resolveRangeStart}.
 * - **A plan that is `null`.** It means nothing to release, or an Error (such as
 *   `Release/ExtraFileMissing`) stopped it. Either way nothing is pushed or published; an Error is
 *   in the collector, so the run reports it and `fail_on` fails the job (task 591 ruling, 2026-11-14).
 * - **The head branch.** Landed with `BranchFilesService.pushFiles` from the exact `next` commit the
 *   plan read: a commit on top of the branch, never a force-push (P5). A branch that moved meanwhile
 *   raises `Release/HeadBranchMoved` (Error) and the PR is left as it is (task 591 ruling,
 *   2026-11-14).
 * - **Breaks.** The PR lists no detected breaks: F41's findings live in the API repository's build,
 *   not in the SDK repository this runs in (owned by task 578).
 */
export class ReleasePullRequestUpdateService {
  /**
   * @param parts - git, the release rules and the config reader.
   */
  constructor(private readonly parts: IReleaseModeParts) {}

  /**
   * Plans, lands and publishes the release PR once.
   *
   * @param context - the repository, its target, the forge and the collector.
   * @returns once the PR is current, or once a finding stopped the run.
   * @throws ReleaseFileInvalidException when the release branch has no `release-please-config.json`,
   *   or it or the manifest is invalid.
   * @throws GitCommandFailedException when git cannot fetch, read or push.
   * @throws ForgeRequestFailedException when the forge refuses a call.
   */
  async updatePullRequest(context: IReleaseRunContext): Promise<void> {
    const { repositoryPath, collector, host } = context;
    await this.parts.gitRepositoryService.fetch(repositoryPath, productionRemote);
    const source = await this.readSource(context);
    const service = new ReleasePullRequestService(host, this.parts.releasePullRequestParts);
    const plan = await service.planPullRequest(source, collector);
    if (plan === null) {
      return;
    }
    const outcome = await this.parts.branchFilesService.pushFiles({
      repositoryPath,
      sourceCommit: source.sourceCommit,
      headBranch: plan.draft.head,
      files: plan.files,
      message: { text: plan.draft.title, trailers: [] },
    });
    if (outcome.isRejected) {
      collector.add({
        code: 'Release/HeadBranchMoved',
        severity: DiagnosticSeverity.error,
        message: `'${plan.draft.head}' moved on ${productionRemote} while the release files were committed, so the push was refused, nothing was forced and the release PR was left as it is.`,
        location: { spec: null, config: null, surface: null },
        target: null,
        fix: 'Run the release workflow again; it starts from the branch as it now stands.',
      });
      return;
    }
    await service.publishPullRequest(plan);
  }

  /**
   * Reads what the release PR is derived from.
   *
   * @param context - the run's context.
   * @returns the release files, `next`'s tip, the commits on `next` since the last release and the
   *   branches.
   */
  private async readSource(context: IReleaseRunContext): Promise<IReleasePullRequestSource> {
    const { repositoryPath, target } = context;
    const sourceCommit = await this.parts.gitRepositoryService.resolveRevision(
      repositoryPath,
      `refs/remotes/${productionRemote}/${releaseSourceBranch}`,
    );
    const files = await this.readReleaseBranchFiles(context);
    const remoteBranches = await this.parts.branchFilesService.listRemoteBranches(repositoryPath);
    return {
      config: files.config,
      manifest: files.manifest,
      sourceCommit,
      commits:
        files.currentVersion === null
          ? []
          : await this.parts.conventionalCommitService.listCommitsSince(
              repositoryPath,
              sourceCommit,
              await this.resolveRangeStart(context, files, remoteBranches),
            ),
      breaks: [],
      releaseBranch: target.releaseBranch,
      remoteBranches,
      reviewers: target.reviewers,
      repositoryUrl: context.repositoryUrl,
      changelog: files.changelog,
      extraFiles: await this.readExtraFiles(repositoryPath, sourceCommit, files.config),
    };
  }

  /**
   * Reads the config, the manifest and `CHANGELOG.md` from the release branch.
   *
   * @throws ReleaseFileInvalidException when the branch has no config, or it or the manifest is
   *   invalid.
   */
  private async readReleaseBranchFiles(context: IReleaseRunContext): Promise<IReleaseBranchFiles> {
    const { repositoryPath, target, collector } = context;
    const releaseRef = `refs/remotes/${productionRemote}/${target.releaseBranch}`;
    const { history } = this.parts.gitRepositoryService;
    const configText = await history.readFileAt(repositoryPath, releaseRef, releaseConfigFileName);
    if (configText === null) {
      throw new ReleaseFileInvalidException(
        releaseConfigFileName,
        `the file does not exist on ${target.releaseBranch}`,
      );
    }
    const manifestText = await history.readFileAt(
      repositoryPath,
      releaseRef,
      releaseManifestFileName,
    );
    const { manifests } = this.parts.releasePullRequestParts;
    const manifest =
      manifestText === null ? null : manifests.read(manifestText, releaseManifestFileName);
    return {
      config: this.parts.releaseConfigService.read(configText, releaseConfigFileName, collector),
      manifest,
      currentVersion: manifest === null ? null : manifests.findVersion(manifest, rootPackagePath),
      changelog: await history.readFileAt(repositoryPath, releaseRef, changelogFileName),
    };
  }

  /**
   * Picks where the commits since the last release start.
   *
   * @param context - the run's context.
   * @param files - the release files, with the manifest's version set.
   * @param remoteBranches - the remote's branches, where the released PR's head may still be.
   * @returns the revision the list starts after: the `next` commit the merged release PR of the
   *   manifest's version was planned from, as its body records, so a squash merge (whose tag `next`
   *   never contains) and a merge commit list the same commits. Without that record, the release
   *   tag, with `Release/PlannedFromCommitMissing` (Warning). A stainlex mechanism, UNCONFIRMED
   *   against Stainless (task 591 fix round 1, coordinator ruling, 2026-11-16).
   */
  private async resolveRangeStart(
    context: IReleaseRunContext,
    files: IReleaseBranchFiles,
    remoteBranches: readonly string[],
  ): Promise<string> {
    const version = files.currentVersion ?? '';
    const tag = `${files.config.includeVInTag ? releaseTagPrefix : ''}${version}`;
    const released = await this.findReleasedRequest(context, files, remoteBranches);
    const { titles } = this.parts.releasePullRequestParts;
    const plannedFrom = released === null ? null : titles.readPlannedFromCommit(released.body);
    if (plannedFrom !== null) {
      return plannedFrom;
    }
    context.collector.add({
      code: 'Release/PlannedFromCommitMissing',
      severity: DiagnosticSeverity.warning,
      message: `No merged release PR for ${version} records the ${releaseSourceBranch} commit it was planned from, so the commits are listed from the tag ${tag}; if that release was squash-merged, ${releaseSourceBranch} does not contain the tag and released commits are listed again.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: "Check the release PR's changelog; every release PR stainlex opens records the commit, so the next release starts from it.",
    });
    return tag;
  }

  /**
   * Finds the merged release PR that released the manifest's version, by the version in its title.
   *
   * @param context - the run's context.
   * @param files - the release files: the title pattern and the manifest's version.
   * @param remoteBranches - the remote's branches.
   * @returns the PR, or `null` when the forge holds none (an adopted repository's last release).
   */
  private async findReleasedRequest(
    context: IReleaseRunContext,
    files: IReleaseBranchFiles,
    remoteBranches: readonly string[],
  ): Promise<IReviewRequest | null> {
    const { releaseBranch } = context.target;
    const prefix = `${releaseBranchPrefix}${releaseBranch}--`;
    const defaultHead = `${releaseBranchPrefix}${releaseBranch}${releaseBranchChangesInfix}${releaseSourceBranch}`;
    const heads = [
      ...new Set([...remoteBranches.filter((branch) => branch.startsWith(prefix)), defaultHead]),
    ].sort((left, right) => (left < right ? -1 : Number(left > right)));
    const { titles } = this.parts.releasePullRequestParts;
    for (const head of heads) {
      const requests = await context.host.listReviewRequests(head);
      const released = requests.find(
        (request) =>
          request.state === ReviewRequestState.merged &&
          request.base === releaseBranch &&
          titles.readReleasedVersion(request.title, files.config.pullRequestTitlePattern) ===
            files.currentVersion,
      );
      if (released !== undefined) {
        return released;
      }
    }
    return null;
  }

  /**
   * Reads each file `extra-files` lists from `next`'s tip; a missing one is left out, so the planner
   * raises `Release/ExtraFileMissing` for it.
   */
  private async readExtraFiles(
    repositoryPath: string,
    sourceCommit: string,
    config: IReleaseConfig,
  ): Promise<IOutputFile[]> {
    const files: IOutputFile[] = [];
    for (const entry of config.extraFiles) {
      const path = typeof entry === 'string' ? entry : entry.path;
      const content = await this.parts.gitRepositoryService.history.readFileAt(
        repositoryPath,
        sourceCommit,
        path,
      );
      if (content !== null) {
        files.push({ path, content });
      }
    }
    return files;
  }
}
