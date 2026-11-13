/**
 * A branch (local, or on a remote as its remote-tracking ref shows it) and the commit it points at.
 */
export interface IBranchTip {
  /** The branch, by name. */
  readonly branch: string;
  /** Its tip. */
  readonly tip: string;
}
