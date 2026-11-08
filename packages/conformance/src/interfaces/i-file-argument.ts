import type { FileSource } from '../enums/file-source.enum.js';

/**
 * A file argument as a scenario states it, under `$file` in a call's `args` (M2b task 64, MB-17).
 *
 * @remarks
 * The scenario runner writes the byte cycle of `size` to `runs/<key>/files/<name>` before the driver
 * starts, and passes the driver `{ $file: { path, name, type, source } }` in its place.
 */
export interface IFileArgument {
  /** The file's name: one path segment, never `.` or `..`. */
  name: string;
  /** The file's content type, passed to `toFile`; none when absent. */
  type?: string;
  /** The file's length, in bytes. */
  size: number;
  /** How the driver hands the file to the SDK. */
  source: FileSource;
}
