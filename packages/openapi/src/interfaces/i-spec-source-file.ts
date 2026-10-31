/**
 * One file a spec was read from: the root, or a file one of its `$ref`s reached.
 */
export interface ISpecSourceFile {
  /** The path the caller named for the root, or the path a reference resolved to. */
  path: string;
  /** The file exactly as read, BOM included, so the input hash covers the bytes on disk (D24). */
  rawBytes: Uint8Array;
  /**
   * Whether the file was fetched rather than read from disk. Always `false` until remote
   * references are fetched under `--allow-remote-refs` (D35).
   */
  isRemote: boolean;
}
