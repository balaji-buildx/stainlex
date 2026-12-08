/**
 * One way a language delimits a string literal, which the drift's comment removal must step over
 * whole, so a `//` or `#` inside a string is never read as a comment.
 */
export interface IStringQuote {
  /** The text that opens and closes the literal, such as `"`, `'''` or a backtick. */
  delimiter: string;
  /** Whether the literal may span lines; a line break inside one that may not means the text is not understood. */
  isMultiline: boolean;
  /** Whether a backslash escapes the next character (false for a Go raw string). */
  hasEscapes: boolean;
}
