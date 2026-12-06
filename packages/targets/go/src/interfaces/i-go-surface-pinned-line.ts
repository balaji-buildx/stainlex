/**
 * One line of a pinned Go SDK that the F23 structural checklist cites (test support, M5b task 469).
 */
export interface IGoSurfacePinnedLine {
  /** The file's path from the module root, for example `internal/apierror/apierror.go`. */
  readonly path: string;
  /** The 1-based line number in the pinned file. */
  readonly line: number;
  /** The line's text without its indentation. */
  readonly text: string;
}
