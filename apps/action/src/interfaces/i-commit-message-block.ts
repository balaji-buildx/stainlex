/**
 * One editable commit-message block read back out of the preview comment (F40, M6 task 588).
 */
export interface ICommitMessageBlock {
  /** The target the message is for, or `null` for the one message every SDK shares. */
  target: string | null;
  /** The message as it stands in the comment, LF only, with no trailing newline. */
  message: string;
}
