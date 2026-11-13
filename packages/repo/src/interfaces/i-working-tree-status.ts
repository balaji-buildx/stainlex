/**
 * What a repository's working tree shows, read without changing it.
 */
export interface IWorkingTreeStatus {
  /** The checked-out branch's short name, or `null` for a detached `HEAD`. */
  branch: string | null;
  /**
   * Whether the working tree has a staged, unstaged or untracked change. A bare repository has no
   * working tree, so it is never dirty. A detached `HEAD` is reported dirty only by its changes.
   */
  isDirty: boolean;
}
