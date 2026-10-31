/**
 * A remote `$ref` document as fetched under `--allow-remote-refs` (D35).
 */
export interface IRemoteDocument {
  /**
   * The URL that was asked for, fragment removed, even when the server redirected: it is the
   * document's identity, the `file` its locations carry and its source file's `path`.
   */
  url: string;
  /**
   * The URL the body was finally served from, after any redirects: the base its relative
   * references resolve against (RFC 3986 §5.1.3). Equal to `url` when nothing redirected.
   */
  finalUrl: string;
  /** The body exactly as received, so the input hash covers the bytes served (D24). */
  rawBytes: Uint8Array;
}
