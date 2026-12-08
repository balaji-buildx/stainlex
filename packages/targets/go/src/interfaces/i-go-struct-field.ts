/**
 * One field of a Go struct the writer declares, before its columns are aligned.
 */
export interface IGoStructField {
  /** Its doc comment's text, or `null` when it has none. */
  description: string | null;
  /** Its cells: the name, the type and the tag. */
  cells: readonly string[];
}
