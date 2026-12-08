/**
 * One titled list of a generated commit message's body (F38): a heading line, then one `- ` line per
 * entry.
 */
export interface ICommitMessageSection {
  /** The heading line, for example `Added methods:`. */
  readonly heading: string;
  /** The entries, in any order; the message lists them in ordinal order. */
  readonly entries: readonly string[];
}
