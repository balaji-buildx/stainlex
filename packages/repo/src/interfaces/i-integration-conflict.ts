/**
 * A generated commit whose cherry-pick onto the integrated branch left files unmerged, or merged
 * but failed post-merge vetting (570-V): what a conflict review is opened for (M6 design §3.2.3.3).
 */
export interface IIntegrationConflict {
  /** The generated commit the integrated branch carries now: the review's merge base. */
  readonly previousGenerated: string;
  /** The generated commit that conflicted. */
  readonly conflictingCommit: string;
  /**
   * The repo-relative paths, sorted: those git left unmerged, or, for a pick that merged but failed
   * the type check (post-merge vetting), the files the check flagged. A resume exempts them.
   */
  readonly conflictingPaths: readonly string[];
  /**
   * Whether the pick merged cleanly but failed post-merge vetting: the review is marked so on its
   * opening merge, worded for it, and resumed with its custom-only hunks accepted.
   */
  readonly isMergeVetFailure: boolean;
}
