/**
 * One merged Go file as the Go merge's build overlay reads it (F37, M6 task 563).
 */
export interface IGoOverlayFile {
  /** The absolute path of the checkout's file it stands in for. */
  readonly original: string;
  /** The absolute path of the scratch copy the build reads instead. */
  readonly copy: string;
  /** The merged, formatted text. */
  readonly content: string;
}
