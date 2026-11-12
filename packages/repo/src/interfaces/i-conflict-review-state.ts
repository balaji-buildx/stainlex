import type { IConflictBranchTip } from './i-conflict-branch-tip.js';

/**
 * An open or merged conflict review, read from the repository alone (M6 design §3.2.4).
 */
export interface IConflictReviewState {
  /** The `-s ours` merge that opened the review: the oldest commit on the review's base branch that stainlex made. */
  readonly openingMerge: string;
  /** The generated commit that conflicted, as the opening merge's `Stainlex-Generated-Commit` trailer names it. */
  readonly conflictingCommit: string;
  /** The paths the cherry-pick left unmerged, as the opening merge's trailers list them; a resume exempts them. */
  readonly conflictingPaths: readonly string[];
  /**
   * The review's base branch tip that contains the conflicting commit (the local branch's, else
   * `origin`'s), or `null` while the review is unmerged and integration is paused.
   */
  readonly mergedTip: string | null;
  /** The conflict branches that exist locally, with their tips, so a close deletes each only if it did not move. */
  readonly localBranches: readonly IConflictBranchTip[];
  /** The conflict branches `origin` has, as its remote-tracking refs show them. */
  readonly remoteBranches: readonly string[];
}
