import { EventEmitter } from 'node:events';

import { describe, expect, it } from 'vitest';

import type { IDirectoryWatch } from '../interfaces/i-directory-watch.js';
import type { INodeWatchApi } from '../interfaces/i-node-watch-api.js';
import type { IPathStats } from '../interfaces/i-path-stats.js';
import { NodeFileWatcher } from './node.file-watcher.js';

/** One directory watch the fake layer opened. */
class FakeDirectoryWatch extends EventEmitter implements IDirectoryWatch {
  isClosed = false;

  constructor(
    readonly directory: string,
    readonly listener: (event: string, fileName: string | null) => void,
  ) {
    super();
  }

  close(): void {
    this.isClosed = true;
  }
}

/** An error carrying a Node system error code. */
class SystemError extends Error {
  constructor(readonly code: string) {
    super(`${code}: refused`);
  }
}

/**
 * Node's watch and stat calls with no file system behind them: `directories` exist and are
 * directories, `refusals` throw their error from `watch`, and `statRefusals` from `stat`.
 */
class FakeNodeWatchApi implements INodeWatchApi {
  readonly watches: FakeDirectoryWatch[] = [];

  constructor(
    private readonly directories: readonly string[],
    private readonly refusals: ReadonlyMap<string, Error> = new Map(),
    private readonly statRefusals: ReadonlyMap<string, Error> = new Map(),
  ) {}

  watch(
    directory: string,
    listener: (event: string, fileName: string | null) => void,
  ): IDirectoryWatch {
    const refusal = this.refusals.get(directory);
    if (refusal !== undefined) {
      throw refusal;
    }
    const directoryWatch = new FakeDirectoryWatch(directory, listener);
    this.watches.push(directoryWatch);
    return directoryWatch;
  }

  stat(path: string): IPathStats | undefined {
    const refusal = this.statRefusals.get(path);
    if (refusal !== undefined) {
      throw refusal;
    }
    return this.directories.includes(path) ? { isDirectory: () => true } : undefined;
  }
}

/** Counts the changes and errors a watch reports. */
class WatchReports {
  changeCount = 0;

  readonly errors: Error[] = [];

  readonly onChange = (): void => {
    this.changeCount += 1;
  };

  readonly onError = (error: Error): void => {
    this.errors.push(error);
  };
}

describe('NodeFileWatcher', () => {
  it('watches a file through its directory, passing on only its own name or an unnamed change', () => {
    const api = new FakeNodeWatchApi([]);
    const reports = new WatchReports();
    new NodeFileWatcher(api).watch(
      ['/work/stainless.yml', '/work/openapi.yml'],
      reports.onChange,
      reports.onError,
    );

    expect(api.watches.map((directoryWatch) => directoryWatch.directory)).toEqual(['/work']);
    const [directoryWatch] = api.watches;
    directoryWatch?.listener('change', 'stainless.yml');
    directoryWatch?.listener('rename', 'other.yml');
    directoryWatch?.listener('rename', null);
    expect(reports.changeCount).toBe(2);
  });

  it('watches a directory path for every change to its entries', () => {
    const api = new FakeNodeWatchApi(['/work']);
    const reports = new WatchReports();
    new NodeFileWatcher(api).watch(
      ['/work', '/work/stainless.yml'],
      reports.onChange,
      reports.onError,
    );

    expect(api.watches.map((directoryWatch) => directoryWatch.directory)).toEqual(['/work']);
    api.watches[0]?.listener('rename', 'anything.yml');
    expect(reports.changeCount).toBe(1);
  });

  it.each(['ENOENT', 'ENOTDIR'])('skips a directory that cannot exist (%s)', (code) => {
    const api = new FakeNodeWatchApi([], new Map([['/gone', new SystemError(code)]]));
    const reports = new WatchReports();
    new NodeFileWatcher(api).watch(
      ['/gone/stainless.yml', '/work/openapi.yml'],
      reports.onChange,
      reports.onError,
    );

    expect(api.watches.map((directoryWatch) => directoryWatch.directory)).toEqual(['/work']);
  });

  it.each(['EMFILE', 'ENOSPC', 'EACCES'])(
    'throws any other refusal (%s) and closes the watches it already opened',
    (code) => {
      const refusal = new SystemError(code);
      const api = new FakeNodeWatchApi([], new Map([['/locked', refusal]]));
      const reports = new WatchReports();

      expect(() =>
        new NodeFileWatcher(api).watch(
          ['/work/openapi.yml', '/locked/stainless.yml'],
          reports.onChange,
          reports.onError,
        ),
      ).toThrow(refusal);
      expect(api.watches.every((directoryWatch) => directoryWatch.isClosed)).toBe(true);
    },
  );

  it('throws a refusal to stat a path', () => {
    const refusal = new SystemError('EACCES');
    const api = new FakeNodeWatchApi([], new Map(), new Map([['/locked/stainless.yml', refusal]]));

    expect(() =>
      new NodeFileWatcher(api).watch(
        ['/locked/stainless.yml'],
        () => undefined,
        () => undefined,
      ),
    ).toThrow(refusal);
  });

  it('reports an error while watching, and closes that directory watch', () => {
    const api = new FakeNodeWatchApi([]);
    const reports = new WatchReports();
    new NodeFileWatcher(api).watch(['/work/stainless.yml'], reports.onChange, reports.onError);
    const failure = new SystemError('EPERM');

    api.watches[0]?.emit('error', failure);

    expect(reports.errors).toEqual([failure]);
    expect(api.watches[0]?.isClosed).toBe(true);
  });

  it('closes every directory watch through the handle', () => {
    const api = new FakeNodeWatchApi([]);
    const handle = new NodeFileWatcher(api).watch(
      ['/a/stainless.yml', '/b/openapi.yml'],
      () => undefined,
      () => undefined,
    );

    handle.close();

    expect(api.watches.map((directoryWatch) => directoryWatch.isClosed)).toEqual([true, true]);
  });
});
