/** What rewriting the marked lines of a file gave: its new text, and whether any line was a version line. */
export interface IMarkedLinesRewrite {
  /** The file's new text, with LF line endings. */
  readonly text: string;
  /** Whether a line carried the version, inline or inside a block. */
  readonly isRewritten: boolean;
}
