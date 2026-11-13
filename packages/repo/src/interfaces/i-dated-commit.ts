/**
 * A commit with what dates it: its committer time and the commit before it.
 */
export interface IDatedCommit {
  /** The full commit hash. */
  commit: string;
  /** Its first parent's full hash, or `null` for a root commit. */
  parent: string | null;
  /** Its committer time, in whole seconds since the epoch (git records no finer time). */
  committedAtSeconds: number;
}
