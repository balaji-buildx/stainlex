/**
 * The pinned files of one reference SDK, as its `reference.json` records them and `pnpm parity:fetch`
 * stores them in `test/parity/.cache`.
 */
export interface IParityReference {
  /** The SHA-256 the reference spec must have. */
  specSha256: string;
  /** The spec's file name in the cache. */
  specCacheFile: string;
  /** The SHA-256 the SDK's `api.md` must have. */
  apiMdSha256: string;
  /** The `api.md` file name in the cache. */
  apiMdCacheFile: string;
}
