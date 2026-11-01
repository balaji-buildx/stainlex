import { type FSWatcher, statSync, watch } from 'node:fs';
import { basename, dirname } from 'node:path';

import type { IFileWatchHandle } from '../interfaces/i-file-watch-handle.js';
import type { IFileWatcher } from '../ports/file-watcher.port.js';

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
 * - A directory that does not exist, or that disappears, is not watched. A change the operating
 *   system reports without a file name is passed on, since it may be one of the watched files.
 */
export class NodeFileWatcher implements IFileWatcher {
  /**
   * @param paths - absolute POSIX paths of files or directories.
   * @param onChange - called on every reported change to one of them.
   * @returns the handle that closes every directory watch.
   */
  watch(paths: readonly string[], onChange: () => void): IFileWatchHandle {
    const watchers = [...this.groupByDirectory(paths)].flatMap(([directory, names]) =>
      this.watchDirectory(directory, names, onChange),
    );
    return {
      close: (): void => {
        for (const watcher of watchers) {
          watcher.close();
        }
      },
    };
  }

  /**
   * The directories to watch, each with the file names that matter in it, or `null` for every
   * entry when the path is itself a directory.
   */
  private groupByDirectory(paths: readonly string[]): Map<string, Set<string> | null> {
    const namesByDirectory = new Map<string, Set<string> | null>();
    for (const path of paths) {
      if (this.isDirectory(path)) {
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
   * @returns the watcher, or none when the directory cannot be watched (it does not exist).
   */
  private watchDirectory(
    directory: string,
    names: ReadonlySet<string> | null,
    onChange: () => void,
  ): FSWatcher[] {
    try {
      const watcher = watch(directory, (_event, fileName) => {
        if (names === null || fileName === null || names.has(fileName)) {
          onChange();
        }
      });
      // A watched directory that is deleted ends its watch rather than crashing the process.
      watcher.on('error', () => watcher.close());
      return [watcher];
    } catch (error) {
      if (error instanceof Error && 'code' in error) {
        return [];
      }
      throw error;
    }
  }

  private isDirectory(path: string): boolean {
    return statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;
  }
}
