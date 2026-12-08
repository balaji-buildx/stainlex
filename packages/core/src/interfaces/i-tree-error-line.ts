/**
 * One error a tree check printed inside the tree (G2): what vetting compares, and where it was
 * printed, so a go error that names no package can be read against the import it stops at.
 */
export interface ITreeErrorLine {
  /** The error as `path: message`, the path repo-relative with `/` and the position left out. */
  readonly text: string;
  /** The file, repo-relative with `/`. */
  readonly treePath: string;
  /** The 1-based line the checker named. */
  readonly line: number;
}
