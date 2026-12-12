import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';

import type { IMonitorFileSource } from '../ports/monitor-file-source.port.js';

/** The production adapter of the `IMonitorFileSource` port: the file system (F48, M16 appendix A.1). */
export class NodeMonitorFileSource implements IMonitorFileSource {
  /**
   * Lists every file under a directory, recursively.
   *
   * @param directory - the directory; a missing one throws the file system's error.
   * @returns each path as `<directory>/<relative path>` with `/`, sorted.
   */
  listFiles(directory: string): readonly string[] {
    return readdirSync(directory, { recursive: true, encoding: 'utf8' })
      .map((relative) => relative.replaceAll('\\', '/'))
      .sort()
      .map((relative) => `${directory}/${relative}`)
      .filter((path) => statSync(path).isFile());
  }

  /**
   * Reads one file.
   *
   * @param path - the file's path; an absent one throws the file system's error.
   * @returns the file's bytes.
   */
  readFile(path: string): Uint8Array {
    return readFileSync(path);
  }

  /**
   * Tells whether a path exists.
   *
   * @param path - the path.
   * @returns `true` when it exists.
   */
  exists(path: string): boolean {
    return existsSync(path);
  }
}
