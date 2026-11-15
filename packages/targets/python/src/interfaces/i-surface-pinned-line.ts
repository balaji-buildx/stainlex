/**
 * One line of a pinned reference SDK that the F22 structural checklist cites (test support, M5
 * task 428): the spec first proves the pinned file reads `text` at `line`, then looks for the same
 * line in stainlex's output.
 */
export interface ISurfacePinnedLine {
  /** The file's path below `src/<pkg>/`, such as `_client.py`. */
  readonly path: string;
  /** The 1-based line number in the pinned file. */
  readonly line: number;
  /** The line's text without its indentation. */
  readonly text: string;
}
