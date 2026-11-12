/**
 * A generated commit whose cherry-pick onto the integrated branch left files unmerged: what a
 * conflict review is opened for (M6 design §3.2.3.3).
 */
export interface IIntegrationConflict {
  /** The generated commit the integrated branch carries now: the review's merge base. */
  readonly previousGenerated: string;
  /** The generated commit that conflicted. */
  readonly conflictingCommit: string;
  /** The repo-relative paths git left unmerged, sorted. */
  readonly conflictingPaths: readonly string[];
}
