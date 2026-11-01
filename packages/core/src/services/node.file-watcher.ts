import { basename, dirname } from 'node:path';

import type { IDirectoryWatch } from '../interfaces/i-directory-watch.js';
import type { IDirectoryWatchTarget } from '../interfaces/i-directory-watch-target.js';
import type { IFileWatchHandle } from '../interfaces/i-file-watch-handle.js';
import type { INodeWatchApi } from '../interfaces/i-node-watch-api.js';
import type { IPathStats } from '../interfaces/i-path-stats.js';
import type { IFileWatcher } from '../ports/file-watcher.port.js';

/** The refusals that mean a directory is not there to watch, which is not a failure. */
const absentDirectoryCodes: readonly string[] = ['ENOENT', 'ENOTDIR'];

/**
 * The refusals that mean the user may not look in a directory. Not a failure for a directory that
 * holds no watched path that exists, such as an ancestor searched only for a workspace file.
 */
const accessDeniedCodes: readonly string[] = ['EACCES', 'EPERM'];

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
 * - A directory that does not exist is not watched, and neither is one the user may not read that
 *   holds no watched path that exists: an ancestor searched only for a workspace file. A path the
 *   user may not look at counts as absent. Any other refusal (too many watches, no permission on a
 *   directory holding a real input) is thrown, after closing what was opened, so the caller reports
 *   it (P6). A watch that fails later is closed and reported through `onError`.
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
   * @throws Error when a path cannot be looked at for a reason other than access, or a directory
   *   holding a watched path that exists cannot be watched.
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
      for (const [directory, target] of this.groupByDirectory(paths)) {
        directoryWatches.push(...this.watchDirectory(directory, target, onChange, onError));
      }
    } catch (error) {
      closeAll();
      throw error;
    }
    return { close: closeAll };
  }

  /**
   * The directories to watch, each with the entry names that matter in it (every entry when the
   * path is itself a directory) and whether a watched path in it exists.
   */
  private groupByDirectory(paths: readonly string[]): Map<string, IDirectoryWatchTarget> {
    const targetsByDirectory = new Map<string, IDirectoryWatchTarget>();
    for (const path of paths) {
      const stats = this.lookAt(path);
      if (stats?.isDirectory() === true) {
        targetsByDirectory.set(path, { names: null, holdsExistingPath: true });
        continue;
      }
      const directory = dirname(path);
      const target = targetsByDirectory.get(directory) ?? {
        names: new Set<string>(),
        holdsExistingPath: false,
      };
      target.names?.add(basename(path));
      target.holdsExistingPath ||= stats !== undefined;
      targetsByDirectory.set(directory, target);
    }
    return targetsByDirectory;
  }

  /**
   * @returns what is at `path`, or `undefined` when nothing is there or the user may not look.
   * @throws Error for any other refusal.
   */
  private lookAt(path: string): IPathStats | undefined {
    try {
      return this.nodeWatchApi.stat(path);
    } catch (error) {
      if (this.hasCode(error, accessDeniedCodes)) {
        return undefined;
      }
      throw error;
    }
  }

  /** Whether a thrown value carries one of the Node system error codes. */
  private hasCode(error: unknown, codes: readonly string[]): boolean {
    return (
      error instanceof Error &&
      'code' in error &&
      typeof error.code === 'string' &&
      codes.includes(error.code)
    );
  }

  /**
   * Watches one directory.
   *
   * @returns the watch, or none when the directory does not exist, or may not be read and holds
   *   no watched path that exists.
   * @throws Error for any other refusal.
   */
  private watchDirectory(
    directory: string,
    target: IDirectoryWatchTarget,
    onChange: () => void,
    onError: (error: Error) => void,
  ): IDirectoryWatch[] {
    const { names } = target;
    let directoryWatch: IDirectoryWatch;
    try {
      directoryWatch = this.nodeWatchApi.watch(directory, (_event, fileName) => {
        if (names === null || fileName === null || names.has(fileName)) {
          onChange();
        }
      });
    } catch (error) {
      const isSkipped =
        this.hasCode(error, absentDirectoryCodes) ||
        (!target.holdsExistingPath && this.hasCode(error, accessDeniedCodes));
      if (isSkipped) {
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
