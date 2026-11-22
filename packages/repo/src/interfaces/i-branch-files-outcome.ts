/**
 * What landing files on a head branch did.
 */
export interface IBranchFilesOutcome {
  /** The commit pushed, or `null` when the head branch already had this tree or the push was refused. */
  readonly commit: string | null;
  /**
   * Whether the remote refused the push because the head branch moved after this run read it. Nothing
   * was forced (P5): the caller reports it.
   */
  readonly isRejected: boolean;
}
