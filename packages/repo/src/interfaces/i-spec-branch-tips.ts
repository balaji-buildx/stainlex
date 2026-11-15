/** Where the base branch and the sync branch stand on `origin`, after a fetch. */
export interface ISpecBranchTips {
  /** The base branch's tip. */
  readonly baseTip: string;
  /** The sync branch's tip, or `null` when `origin` has no sync branch. */
  readonly syncTip: string | null;
}
