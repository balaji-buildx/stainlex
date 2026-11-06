import type { IDirectoryWatch } from './i-directory-watch.js';
import type { IPathStats } from './i-path-stats.js';

/**
 * The two Node file system calls `NodeFileWatcher` makes, so its tests run with no file system.
 * The composition root binds them to `fs.watch` and `fs.statSync`.
 */
export interface INodeWatchApi {
  /**
   * Opens a watch on a directory.
   *
   * @param directory - the directory.
   * @param listener - receives each change, with the entry's name when the system gives one.
   * @returns the open watch.
   * @throws Error with a Node system error code when the directory cannot be watched.
   */
  watch(
    directory: string,
    listener: (event: string, fileName: string | null) => void,
  ): IDirectoryWatch;
  /**
   * @param path - a path.
   * @returns what the path is, or `undefined` when nothing is there.
   * @throws Error with a Node system error code when the path cannot be looked at.
   */
  stat(path: string): IPathStats | undefined;
}
