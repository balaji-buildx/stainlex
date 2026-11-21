import type { IBreakingChangeAcknowledgement } from '@stainlex/release';

import type { IReleaseBreakScope } from './i-release-break-scope.js';

/**
 * Finds the breaking changes the release PR lists and bumps for: the seam release mode passes
 * `source.breaks` through (M6 task 591; the detection is task 578's).
 *
 * @remarks
 * Until task 578's `ReleaseBreakDetectionService` merges, `createReleaseModeParts` binds a finder
 * that has no surface reader for any target, so every run raises `Breaking/DetectionNotRun`.
 */
export interface IReleaseBreakFinder {
  /**
   * Lists the breaks between the last release and `next`.
   *
   * @param scope - the repository, the two revisions and the target.
   * @returns each break as `<target>:<symbol>` with its acknowledging reason, or `null` when no
   *   ignore rule gives one; empty when `baseRevision` is `null`. `null` itself when the target has
   *   no surface reader, so detection did not run: release mode reports that, never an empty list.
   */
  findBreaks(scope: IReleaseBreakScope): Promise<readonly IBreakingChangeAcknowledgement[] | null>;
}
