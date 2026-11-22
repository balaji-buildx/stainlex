/**
 * One commit a branch holds that another does not: its hash, its parents and its subject line.
 */
export interface IBranchCommit {
  /** The full hash. */
  readonly commit: string;
  /** The parents' full hashes, first parent first; more than one for a merge. */
  readonly parents: readonly string[];
  /** The message's first line. */
  readonly subject: string;
}
