import { basename, dirname } from 'node:path';

import type { IDirectoryWatch } from '../interfaces/i-directory-watch.js';
import type { IFileWatchHandle } from '../interfaces/i-file-watch-handle.js';
import type { INodeWatchApi } from '../interfaces/i-node-watch-api.js';
import type { IFileWatcher } from '../ports/file-watcher.port.js';

/** The refusals that mean a directory is not there to watch, which is not a failure. */
const absentDirectoryCodes: readonly string[] = ['ENOENT', 'ENOTDIR'];

/**
 * The `IFileWatcher` adapter over Node's `fs.watch`: the only place `lint --watch` touches the
 * file system's change events.
 *
 * @remarks
 * - A file is watched through its directory, filtered by name. An editor that saves by writing a
 *   new file and renaming it over the old one replaces the file, and a watch on the file itself
 *   would follow the old one and go quiet; a watch on the directory sees the new one. It also sees
 *   a file that does not exist yet, such as a config being restored.
 * - A directory is watched for every change to its entries.
 * - A directory that does not exist is not watched. Any other refusal (too many watches, no
 *   permission) is thrown, after closing what was opened, so the caller reports it (P6). A watch
 *   that fails later is closed and reported through `onError`.
 * - A change the operating system reports without a file name is passed on, since it may be one of
 *   the watched files.
 */
export class NodeFileWatcher implements IFileWatcher {
  /**
   * @param nodeWatchApi - Node's `fs.watch` and `fs.statSync`.
   */
  constructor(private readonly nodeWatchApi: INodeWatchApi) {}

  /**
   * @param paths - absolute POSIX paths of files or directories.
   * @param onChange - called on every reported change to one of them.
   * @param onError - called when a directory watch fails after it opened.
   * @returns the handle that closes every directory watch.
   * @throws Error when a path cannot be looked at, or a directory that exists cannot be watched.
   */
  watch(
    paths: readonly string[],
    onChange: () => void,
    onError: (error: Error) => void,
  ): IFileWatchHandle {
    const directoryWatches: IDirectoryWatch[] = [];
    const closeAll = (): void => {
      for (const directoryWatch of directoryWatches) {
        directoryWatch.close();
      }
    };
    try {
      for (const [directory, names] of this.groupByDirectory(paths)) {
        directoryWatches.push(...this.watchDirectory(directory, names, onChange, onError));
      }
    } catch (error) {
      closeAll();
      throw error;
    }
    return { close: closeAll };
  }

  /**
   * The directories to watch, each with the file names that matter in it, or `null` for every
   * entry when the path is itself a directory.
   */
  private groupByDirectory(paths: readonly string[]): Map<string, Set<string> | null> {
    const namesByDirectory = new Map<string, Set<string> | null>();
    for (const path of paths) {
      if (this.nodeWatchApi.stat(path)?.isDirectory() === true) {
        namesByDirectory.set(path, null);
        continue;
      }
      const directory = dirname(path);
      const names = namesByDirectory.get(directory);
      if (names === undefined) {
        namesByDirectory.set(directory, new Set([basename(path)]));
      } else {
        names?.add(basename(path));
      }
    }
    return namesByDirectory;
  }

  /**
   * Watches one directory.
   *
   * @returns the watch, or none when the directory does not exist.
   * @throws Error for any other refusal.
   */
  private watchDirectory(
    directory: string,
    names: ReadonlySet<string> | null,
    onChange: () => void,
    onError: (error: Error) => void,
  ): IDirectoryWatch[] {
    let directoryWatch: IDirectoryWatch;
    try {
      directoryWatch = this.nodeWatchApi.watch(directory, (_event, fileName) => {
        if (names === null || fileName === null || names.has(fileName)) {
          onChange();
        }
      });
    } catch (error) {
      const isAbsent =
        error instanceof Error &&
        'code' in error &&
        typeof error.code === 'string' &&
        absentDirectoryCodes.includes(error.code);
      if (isAbsent) {
        return [];
      }
      throw error;
    }
    directoryWatch.on('error', (error) => {
      directoryWatch.close();
      onError(error);
    });
    return [directoryWatch];
  }
}
