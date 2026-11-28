/**
 * The part of a fixture's `reference.json` that pins its spec, shared by `test/parity` and
 * `test/reference` fixtures.
 */
export interface IPinnedSpecReference {
  /** The spec's file name in the fixture's cache. */
  specCacheFile: string;
  /** The SHA-256 the spec must have. */
  specSha256: string;
}
