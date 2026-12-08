/**
 * One file a runtime layer ships: where it lands in the SDK and where it is read from.
 */
export interface IGoRuntimeFile {
  /** The file's POSIX path from the SDK's root, for example `option/middleware.go`. */
  path: string;
  /** The file's path on disk, under its layer's directory. */
  sourcePath: string;
}
