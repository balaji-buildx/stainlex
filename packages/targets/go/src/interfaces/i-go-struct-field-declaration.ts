/**
 * One field of a Go struct for the renderer to lay out.
 */
export interface IGoStructFieldDeclaration {
  /** The field's name, already a Go identifier. */
  name: string;
  /**
   * Its Go type. A type that spans lines (an anonymous struct) is given with its inner lines already
   * indented relative to the field, and ends the alignment run, as in `gofmt`. An embedded field
   * has the type `''`, its name being the embedded type (O:agency.go:52@f279718).
   */
  type: string;
  /** Its tag including the backquotes, or `null` when it has none. */
  tag: string | null;
  /** A trailing comment's text without the `//`, or `null`. */
  comment: string | null;
  /** The doc comment's text above the field, or `null`. A doc comment ends the alignment run. */
  description: string | null;
  /** Whether a blank line precedes the field; a blank line ends the alignment run. */
  blankLineBefore: boolean;
}
