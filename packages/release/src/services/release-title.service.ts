import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IReviewRequest } from '@stainlex/repo';

import {
  computedVersionMarker,
  titleVersionPlaceholder,
} from '../constants/release-pull-request.constant.js';
import type { IReleaseTitleContext } from '../interfaces/i-release-title-context.js';
import type { VersionRulesService } from './version-rules.service.js';

/** The recorded computed version in a body stainlex wrote. */
const computedVersionPattern = new RegExp(`<!-- ${computedVersionMarker} (\\S+) -->`);

/** A body's first changelog heading, `## <version> (` (release workflow observed, §3). */
const sectionHeadingPattern = /^## (\S+) \(/m;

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
 *   was released already.
 * - The line is never guessed. When it is missing, `Release/ComputedVersionMarkerMissing` (Warning)
 *   names the PR and the version is recomputed; the title's version is kept only when it differs
 *   from the computed one and the body's first changelog heading shows that version was rendered
 *   before. So a later break that changes the computed version never ships at a stale title
 *   without that Warning.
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
      return this.resolveWithoutMarker(openRequest, titleVersion, context, collector);
    }
    if (titleVersion === lastComputed) {
      return context.computedVersion;
    }
    return this.resolveEditedTitle(openRequest.title, titleVersion, context, collector);
  }

  /**
   * Decides the version of a PR whose body lost the hidden line, warning that it did.
   *
   * @param openRequest - the open release PR.
   * @param titleVersion - the title's version, or `null` when it does not fit the pattern.
   * @param context - the resolved inputs.
   * @param collector - the run's collector.
   * @returns the title's version when it differs from the computed one, the body's first heading
   *   carries it, and it is valid and higher; else the computed version.
   */
  private resolveWithoutMarker(
    openRequest: IReviewRequest,
    titleVersion: string | null,
    context: IReleaseTitleContext,
    collector: DiagnosticCollector,
  ): string {
    const headingVersion = sectionHeadingPattern.exec(openRequest.body)?.[1];
    const isKept =
      titleVersion !== null &&
      titleVersion !== context.computedVersion &&
      titleVersion === headingVersion;
    this.raiseMarkerMissing(
      collector,
      openRequest,
      isKept ? titleVersion : context.computedVersion,
    );
    if (!isKept) {
      return context.computedVersion;
    }
    return this.resolveEditedTitle(openRequest.title, titleVersion, context, collector);
  }

  /**
   * Checks a title a person edited.
   *
   * @param title - the PR's title.
   * @param titleVersion - its version, or `null` when it does not fit the pattern.
   * @param context - the resolved inputs.
   * @param collector - receives `Release/TitleVersionInvalid` when it cannot win.
   * @returns the title's version, or the computed one when it cannot win.
   */
  private resolveEditedTitle(
    title: string,
    titleVersion: string | null,
    context: IReleaseTitleContext,
    collector: DiagnosticCollector,
  ): string {
    const problem =
      titleVersion === null
        ? 'does not fit the pull-request-title-pattern'
        : this.findTitleVersionProblem(titleVersion, context.currentVersion);
    if (problem !== null) {
      this.raiseTitleVersionInvalid(collector, title, context.computedVersion, problem);
      return context.computedVersion;
    }
    return titleVersion ?? context.computedVersion;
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
   * Raises `Release/ComputedVersionMarkerMissing` (Warning), naming the PR.
   *
   * @param collector - the run's collector.
   * @param openRequest - the PR whose body has no hidden line.
   * @param version - the version this run uses.
   */
  private raiseMarkerMissing(
    collector: DiagnosticCollector,
    openRequest: IReviewRequest,
    version: string,
  ): void {
    const name = `#${openRequest.id}${openRequest.url === null ? '' : ` (${openRequest.url})`}`;
    collector.add({
      code: 'Release/ComputedVersionMarkerMissing',
      severity: DiagnosticSeverity.warning,
      message: `The release PR ${name} has no '${computedVersionMarker}' line, so an edited title cannot be told apart; it is released at ${version}.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: `Check that ${version} is the version to release, and edit the title to another version if it is not.`,
    });
  }
}
