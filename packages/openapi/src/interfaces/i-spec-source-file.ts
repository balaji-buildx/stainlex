/**
 * One file a spec was read from: the root, or a file one of its `$ref`s reached.
 */
export interface ISpecSourceFile {
  /**
   * The path the caller named for the root, the path a reference resolved to, or a remote
   * document's URL without its fragment.
   */
  path: string;
  /**
   * The file exactly as read or received, BOM included, so the input hash covers its bytes (D24).
   */
  rawBytes: Uint8Array;
  /** Whether the file was fetched under `--allow-remote-refs` rather than read from disk (D35). */
  isRemote: boolean;
}
