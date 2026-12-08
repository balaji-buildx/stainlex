import type { IBranchTip } from './i-branch-tip.js';

/**
 * An open or merged conflict review, read from the repository alone (M6 design §3.2.4).
 */
export interface IConflictReviewState {
  /**
   * The `-s ours` merge that opened the review: the newest commit on the review base branch's
   * first-parent chain that carries `Stainlex-Generated-Commit`. Its first parent is the integrated
   * tip and its second the generated commit that tip carried: the custom-code baseline of a resume.
   */
  readonly openingMerge: string;
  /** The generated commit that conflicted, as the opening merge's `Stainlex-Generated-Commit` trailer names it. */
  readonly conflictingCommit: string;
  /** The paths the cherry-pick left unmerged, as the opening merge's trailers list them; a resume exempts them. */
  readonly conflictingPaths: readonly string[];
  /**
   * Whether the opening merge marks the review as one of post-merge vetting (570-V): its resume
   * vets the resolution and accepts the custom-only hunks the human added.
   */
  readonly isMergeVetReview: boolean;
  /**
   * The review's newest base branch tip (the local or `origin`'s, whichever contains the other)
   * once it contains the conflicting commit, or `null` while the review is unmerged and integration
   * is paused.
   */
  readonly mergedTip: string | null;
  /** The conflict branches that exist locally, with their tips, so a close deletes each only if it did not move. */
  readonly localBranches: readonly IBranchTip[];
  /** The conflict branches `origin` has, with their tips as its remote-tracking refs show them. */
  readonly remoteBranches: readonly IBranchTip[];
}
