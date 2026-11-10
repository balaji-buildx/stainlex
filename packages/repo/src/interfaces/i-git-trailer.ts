/**
 * One git trailer: a `Key: value` line at the end of a commit message (see `git interpret-trailers`).
 */
export interface IGitTrailer {
  /** The trailer's key, as written before the colon. */
  readonly key: string;
  /** The trailer's value, as written after the colon. */
  readonly value: string;
}
