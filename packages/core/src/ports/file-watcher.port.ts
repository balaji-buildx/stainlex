import type { IFileWatchHandle } from '../interfaces/i-file-watch-handle.js';

/**
 * Reports changes to a set of files, for `lint --watch` (F42).
 *
 * @remarks
 * A port so the watch loop's tests fire changes by hand and never touch the file system, and so
 * the one adapter that does, `NodeFileWatcher`, can be read on its own.
 */
export interface IFileWatcher {
  /**
   * Starts watching.
   *
   * @param paths - absolute POSIX paths. A file is watched for being changed, created, deleted
   *   or replaced, whether or not it exists yet; a directory for any change to its entries.
   * @param onChange - called on every change, as often as the operating system reports it; the
   *   caller debounces.
   * @returns the handle that stops the watch.
   */
  watch(paths: readonly string[], onChange: () => void): IFileWatchHandle;
}
