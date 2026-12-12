/**
 * Lists and reads the monitors directory's files (F48, M16 design §3, appendix A.1).
 *
 * @remarks
 * Production binds `NodeMonitorFileSource` (the file system); a bundled runner binds `InMemoryMonitorFileSource`.
 */
export interface IMonitorFileSource {
  /**
   * Lists every file under a directory.
   *
   * @param directory - the directory, without a trailing separator.
   * @returns each path as `<directory>/<relative path>` with `/`, sorted. Throws when the directory is missing,
   *   as `readdirSync` does.
   */
  listFiles(directory: string): readonly string[];

  /**
   * Reads one file.
   *
   * @param path - the file's path.
   * @returns the file's bytes. Throws when the file is absent, as `readFileSync` does.
   */
  readFile(path: string): Uint8Array;

  /**
   * Tells whether a file exists.
   *
   * @param path - the file's path.
   * @returns `true` when the file is there.
   */
  exists(path: string): boolean;
}
