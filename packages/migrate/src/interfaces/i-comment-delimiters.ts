/**
 * How a language opens and closes a block comment, such as `/*` and `*\/`.
 */
export interface ICommentDelimiters {
  /** The text that opens the comment. */
  open: string;
  /** The text that closes it. */
  close: string;
}
