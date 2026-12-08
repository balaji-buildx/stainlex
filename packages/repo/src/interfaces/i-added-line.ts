/**
 * One line a commit adds over another, as `GitCloneService.listAddedLines` reads it from their diff.
 */
export interface IAddedLine {
  /** The file's repo-relative path in the newer commit, `/`-separated. */
  readonly path: string;
  /** The line's 1-based number in the newer commit's copy of the file. */
  readonly line: number;
  /** The line's text, without its line ending. */
  readonly text: string;
}
