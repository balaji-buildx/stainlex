/**
 * One whole-line comment to print above a mapping key.
 */
export interface IYamlComment {
  /** The key the comment sits above: one string per mapping key from the root. */
  segments: readonly string[];
  /** The comment text without `#`. A newline starts another comment line, so the text can never close the comment and write YAML. */
  text: string;
}
