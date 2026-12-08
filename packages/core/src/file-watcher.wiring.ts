import { type FSWatcher, type Stats, statSync, watch } from 'node:fs';

import { NodeFileWatcher } from './services/node.file-watcher.js';

/**
 * Binds `IFileWatcher` to `NodeFileWatcher` over Node's `fs.watch` and `fs.statSync`, for the commands
 * that run until stopped (`lint --watch`, `preview --watch`).
 *
 * @returns a new watcher.
 */
export function createNodeFileWatcher(): NodeFileWatcher {
  return new NodeFileWatcher({
    watch: (directory, listener): FSWatcher => watch(directory, listener),
    stat: (path): Stats | undefined => statSync(path, { throwIfNoEntry: false }),
  });
}
