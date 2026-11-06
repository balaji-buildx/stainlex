import type { IFileWatchHandle } from './i-file-watch-handle.js';

/**
 * The files `lint --watch` is watching now, and the handle that stops watching them.
 */
export interface IActiveWatch {
  /** The watched files, absolute and POSIX. */
  paths: readonly string[];
  /** Stops the watch. */
  handle: IFileWatchHandle;
}
