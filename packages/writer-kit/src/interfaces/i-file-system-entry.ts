/**
 * One file or directory found by `IFileSystem.listEntries`.
 */
export interface IFileSystemEntry {
  /** The path relative to the listed directory, with `/` separators. */
  path: string;
  /** Whether it is a directory; otherwise it is a file (or another non-directory entry). */
  isDirectory: boolean;
}
