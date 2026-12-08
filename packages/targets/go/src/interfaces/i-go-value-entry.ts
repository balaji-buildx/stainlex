/**
 * One entry of a Go `const` or `var` block for the renderer to lay out.
 */
export interface IGoValueEntry {
  /** The declared name. */
  name: string;
  /** Its Go type, or `null` when it has none. */
  type: string | null;
  /** The expression after `=`, or `null` for an entry that repeats the one before it. */
  value: string | null;
  /** A trailing comment's text without the `//`, or `null`. */
  comment: string | null;
  /** The doc comment's text above the entry, or `null`. A doc comment ends the alignment run. */
  description: string | null;
  /** Whether a blank line precedes the entry; a blank line ends the alignment run. */
  blankLineBefore: boolean;
}
