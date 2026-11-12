/**
 * A local branch and the commit it points at.
 */
export interface IConflictBranchTip {
  /** The branch, by name. */
  readonly branch: string;
  /** Its tip. */
  readonly tip: string;
}
