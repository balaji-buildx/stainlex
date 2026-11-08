/**
 * One TypeScript code block of a generated README, as the reader sees it.
 */
export interface IReadmeBlock {
  /** Its position among the README's TypeScript blocks, from 1. */
  index: number;
  /** The text of the nearest heading above it, without its `#`s, or `null` when none is. */
  heading: string | null;
  /** The README line, from 1, of its first code line: the one after the opening fence. */
  startLine: number;
  /** Its code lines, without the fences. */
  lines: readonly string[];
}
