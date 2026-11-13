/**
 * A span of committer time, in whole seconds since the epoch, that a commit list is narrowed to.
 */
export interface ICommitWindow {
  /** A commit at this second or earlier is left out; `null` when the window has no start. */
  afterSeconds: number | null;
  /** A commit after this second is left out; one at this second is kept. */
  untilSeconds: number;
}
