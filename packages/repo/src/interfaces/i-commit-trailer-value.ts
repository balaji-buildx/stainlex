/**
 * One value of a keyed line (`Key: value`) found in a commit's message, wherever the line stands,
 * with any continuation lines joined onto it.
 */
export interface ICommitTrailerValue {
  /** The commit whose message holds the line. */
  readonly commit: string;
  /** The value after the colon, continuation lines joined with one space, trimmed; `''` when none. */
  readonly value: string;
}
