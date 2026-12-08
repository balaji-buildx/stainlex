/**
 * What pushing a spec onto the sync branch did, and whether a change now awaits review.
 */
export interface ISpecBranchOutcome {
  /** The commit pushed, or `null` when the spec already had these bytes where it was compared. */
  readonly commit: string | null;
  /**
   * Whether the sync branch holds a spec that differs from the base branch's: a change to propose,
   * whether or not this call pushed it. `false` when there is no sync branch and nothing changed.
   */
  readonly isChangePending: boolean;
  /** The sync branch's tip once the call returns, or `null` when there is no sync branch. */
  readonly syncTip: string | null;
  /**
   * Whether the fetched spec equals the base branch's while the sync branch still holds a different
   * one: the spec reverted, nothing was committed, and the branch is left as it is.
   */
  readonly isSyncBranchStale: boolean;
}
