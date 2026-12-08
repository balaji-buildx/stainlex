import type { ICommentDelimiters } from './i-comment-delimiters.js';
import type { IStringQuote } from './i-string-quote.js';

/**
 * The delimiters the drift's table tokenizer steps through for a language with no regular
 * expression literals (Python, Go): its comments and its string literals.
 */
export interface ITokenTable {
  /** The text that starts a comment running to the end of the line (`//`, `#`). */
  lineComment: string;
  /** The block comment's delimiters, or `null` for a language with none. */
  blockComment: ICommentDelimiters | null;
  /** Every string delimiter, the longer of two sharing a prefix first (`"""` before `"`). */
  quotes: readonly IStringQuote[];
  /**
   * What the text just before a string's opening delimiter ends with when the string is a
   * formatted one whose substitutions may reuse its own quote (a Python 3.12 f-string), or `null`
   * for a language with none. Such a string read with its braces left open is given up on.
   */
  formattedStringPrefix: RegExp | null;
}
