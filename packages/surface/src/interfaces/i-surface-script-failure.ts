/**
 * The one JSON line a surface reader script prints on stderr when it cannot read an SDK, so the
 * adapter can name the file instead of passing a traceback on.
 */
export interface ISurfaceScriptFailure {
  /** The unreadable file, relative to the SDK directory with `/`; empty when no file is at fault. */
  path: string;
  /** The line in that file, or `0` when none applies. */
  line: number;
  /** What is wrong, naming the file when there is one. */
  message: string;
}
