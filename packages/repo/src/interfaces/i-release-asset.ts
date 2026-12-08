/**
 * A file to attach to a release.
 */
export interface IReleaseAsset {
  /** The file name the release shows. */
  readonly name: string;
  /** The file's media type, such as `application/gzip`. */
  readonly contentType: string;
  /** The file's bytes. */
  readonly bytes: Uint8Array;
}
