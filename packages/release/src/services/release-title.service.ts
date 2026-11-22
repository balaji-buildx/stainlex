import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IReviewRequest } from '@stainlex/repo';

import {
  computedVersionMarker,
  plannedFromLabel,
  titleVersionPlaceholder,
} from '../constants/release-pull-request.constant.js';
import type { IReleaseTitleContext } from '../interfaces/i-release-title-context.js';
import type { VersionRulesService } from './version-rules.service.js';

/** The recorded computed version in a body stainlex wrote. */
const computedVersionPattern = new RegExp(
  `<!-- ${computedVersionMarker} (\\S+)(?: ${plannedFromLabel} ([0-9a-f]{40}))? -->`,
);

/**
 * Writes a release PR's title and decides whether a person's edit to it sets the version (F38
 * "Overrides", [publish docs](https://www.stainless.com/docs/sdks/publish/), retrieved 2026-10-28).
 *
 * @remarks
 * How Stainless told an edited title apart is UNCONFIRMED; this is stainlex's mechanism. The PR body
 * ends with a hidden `<!-- stainlex:computed-version X -->` line recording the version the last run
 * computed, so a title whose version differs from it was edited by a person:
 * - a valid version above the manifest's wins, and stays on later runs (the line records the
 *   computed version, not the chosen one); anything else raises `Release/TitleVersionInvalid`
 *   (Error) and the computed version is kept. A version equal to the manifest's is refused, as it
 *   was released already. An override below the version the commits now ask for (a break landed
 *   after the edit) is still released, as the person's choice, with
 *   `Release/TitleVersionBelowComputed` (Warning) naming the PR and both versions.
 * - The line is never guessed. When it is missing, the computed version is released and
 *   `Release/ComputedVersionMarkerMissing` (Warning) names the PR and says any title override was
 *   dropped. Nothing else in the body can tell a person's edit from stainlex's own earlier render
 *   (the changelog heading shows either), so a later break always ships at its computed version.
 *   The run writes the line again, so editing the title again re-applies an override.
 */
export class ReleaseTitleService {
  /**
   * @param versions - checks and orders versions.
   */
  constructor(private readonly versions: VersionRulesService) {}

  /**
   * Writes a release PR's title.
   *
   * @param titlePattern - the config's `pull-request-title-pattern`.
   * @param version - the version the PR releases.
   * @returns the pattern with its version placeholder replaced.
   */
  formatTitle(titlePattern: string, version: string): string {
    return titlePattern.replace(titleVersionPlaceholder, version);
  }

  /**
   * Decides between the computed version and the open PR's title.
   *
   * @param openRequest - the open release PR.
   * @param context - the title pattern, the computed version and the manifest's version.
   * @param collector - receives `Release/TitleVersionInvalid` (Error) and
   *   `Release/ComputedVersionMarkerMissing` (Warning).
   * @returns the title's version when a person set it to a valid, higher one; else the computed.
   */
  resolveTitleVersion(
    openRequest: IReviewRequest,
    context: IReleaseTitleContext,
    collector: DiagnosticCollector,
  ): string {
    const titleVersion = this.readTitleVersion(openRequest.title, context.titlePattern);
    const lastComputed = computedVersionPattern.exec(openRequest.body)?.[1];
    if (lastComputed === undefined) {
      this.raiseMarkerMissing(collector, openRequest, context.computedVersion);
      return context.computedVersion;
    }
    if (titleVersion === lastComputed) {
      return context.computedVersion;
    }
    return this.resolveEditedTitle(openRequest, titleVersion, context, collector);
  }

  /**
   * Checks a title a person edited.
   *
   * @param openRequest - the open release PR.
   * @param titleVersion - its title's version, or `null` when it does not fit the pattern.
   * @param context - the resolved inputs.
   * @param collector - receives `Release/TitleVersionInvalid` when it cannot win, and
   *   `Release/TitleVersionBelowComputed` (Warning) when it wins below the computed version.
   * @returns the title's version, or the computed one when it cannot win.
   */
  private resolveEditedTitle(
    openRequest: IReviewRequest,
    titleVersion: string | null,
    context: IReleaseTitleContext,
    collector: DiagnosticCollector,
  ): string {
    const problem =
      titleVersion === null
        ? 'does not fit the pull-request-title-pattern'
        : this.findTitleVersionProblem(titleVersion, context.currentVersion);
    if (problem !== null) {
      this.raiseTitleVersionInvalid(collector, openRequest.title, context.computedVersion, problem);
      return context.computedVersion;
    }
    const override = titleVersion ?? context.computedVersion;
    if (this.versions.compareVersions(override, context.computedVersion) < 0) {
      this.raiseBelowComputed(collector, openRequest, override, context.computedVersion);
    }
    return override;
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
    if (!this.versions.isValidVersion(titleVersion)) {
      return `carries '${titleVersion}', which is not a semantic version`;
    }
    if (
      currentVersion !== null &&
      this.versions.compareVersions(titleVersion, currentVersion) <= 0
    ) {
      return `carries ${titleVersion}, which is not above the current version ${currentVersion}`;
    }
    return null;
  }

  /**
   * Reads the version a merged release PR released, from its title.
   *
   * @param title - the PR's title, as it stood when merged.
   * @param titlePattern - the config's `pull-request-title-pattern`.
   * @returns the version, or `null` when the title does not fit the pattern or its version is not a
   *   semantic version.
   */
  readReleasedVersion(title: string, titlePattern: string): string | null {
    const version = this.readTitleVersion(title, titlePattern);
    return version !== null && this.versions.isValidVersion(version) ? version : null;
  }

  /**
   * Reads the `next` commit a release PR was planned from, out of its body's hidden line.
   *
   * @param body - the PR's body.
   * @returns the commit's full hash, or `null` when the body has no hidden line or the line names no
   *   commit (a PR stainlex did not write, or one written before the commit was recorded).
   */
  readPlannedFromCommit(body: string): string | null {
    return computedVersionPattern.exec(body)?.[2] ?? null;
  }

  /**
   * Reads the version out of a title by the config's `pull-request-title-pattern`.
   *
   * @param title - the PR's title.
   * @param titlePattern - the pattern.
   * @returns the text where the pattern has its placeholder, or `null` when the title does not fit.
   */
  private readTitleVersion(title: string, titlePattern: string): string | null {
    const [prefix = '', suffix = ''] = titlePattern.split(titleVersionPlaceholder);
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
   * Raises `Release/TitleVersionBelowComputed` (Warning): the person's override is released although
   * the commits now ask for more, for example a break landed after the title was edited.
   *
   * @param collector - the run's collector.
   * @param openRequest - the PR whose title carries the override.
   * @param override - the title's version, which is released.
   * @param computedVersion - the higher version the commits ask for.
   */
  private raiseBelowComputed(
    collector: DiagnosticCollector,
    openRequest: IReviewRequest,
    override: string,
    computedVersion: string,
  ): void {
    collector.add({
      code: 'Release/TitleVersionBelowComputed',
      severity: DiagnosticSeverity.warning,
      message: `The release PR ${this.formatRequestName(openRequest)} is titled at ${override}, below the computed version ${computedVersion}; ${override} is released, as the person who edited the title chose it.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: `Edit the title to ${computedVersion} or higher if the commits since the edit should change the version.`,
    });
  }

  /**
   * Names a PR for a diagnostic.
   *
   * @param openRequest - the PR.
   * @returns `#<id>`, followed by ` (<url>)` when the host has a web page for it.
   */
  private formatRequestName(openRequest: IReviewRequest): string {
    return `#${openRequest.id}${openRequest.url === null ? '' : ` (${openRequest.url})`}`;
  }

  /**
   * Raises `Release/ComputedVersionMarkerMissing` (Warning), naming the PR.
   *
   * @param collector - the run's collector.
   * @param openRequest - the PR whose body has no hidden line.
   * @param computedVersion - the version released instead of any override.
   */
  private raiseMarkerMissing(
    collector: DiagnosticCollector,
    openRequest: IReviewRequest,
    computedVersion: string,
  ): void {
    const name = this.formatRequestName(openRequest);
    collector.add({
      code: 'Release/ComputedVersionMarkerMissing',
      severity: DiagnosticSeverity.warning,
      message: `The release PR ${name} has no '${computedVersionMarker}' line, so an edited title cannot be told apart: the title override, if any, was dropped and the computed version ${computedVersion} is released.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: `Put the '${computedVersionMarker}' line back or edit the title again to re-apply an override.`,
    });
  }
}
