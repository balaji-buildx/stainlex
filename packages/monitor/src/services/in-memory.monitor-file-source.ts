import type { IBundledFile } from '../interfaces/i-bundled-file.js';
import type { IMonitorFileSource } from '../ports/monitor-file-source.port.js';

/** The bundled adapter of the `IMonitorFileSource` port: files held in memory (F48, M16 appendix A.1). */
export class InMemoryMonitorFileSource implements IMonitorFileSource {
  private readonly textByPath: ReadonlyMap<string, string>;

  /**
   * @param files - the bundle's files.
   */
  constructor(files: readonly IBundledFile[]) {
    this.textByPath = new Map(files.map((file) => [file.path, file.text]));
  }

  /**
   * Lists the bundled files under a directory.
   *
   * @param directory - the directory, without a trailing separator.
   * @returns each path under it, sorted. Throws `ENOENT` when no file is under it, as `readdirSync` does.
   */
  listFiles(directory: string): readonly string[] {
    const paths = [...this.textByPath.keys()].filter((path) => path.startsWith(`${directory}/`));
    if (paths.length === 0) {
      throw this.missing(directory);
    }
    return paths.sort();
  }

  /**
   * Reads one bundled file.
   *
   * @param path - the file's path; an absent one throws `ENOENT`, as `readFileSync` does.
   * @returns the file's UTF-8 bytes.
   */
  readFile(path: string): Uint8Array {
    const text = this.textByPath.get(path);
    if (text === undefined) {
      throw this.missing(path);
    }
    return new TextEncoder().encode(text);
  }

  /**
   * Tells whether a file is bundled.
   *
   * @param path - the file's path.
   * @returns `true` when it is.
   */
  exists(path: string): boolean {
    return this.textByPath.has(path);
  }

  private missing(path: string): Error {
    return Object.assign(new Error(`ENOENT: no such file or directory, '${path}'`), {
      code: 'ENOENT',
    });
  }
}
