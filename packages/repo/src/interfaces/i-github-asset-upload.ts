/**
 * A file upload to one release, which GitHub takes as raw bytes rather than JSON.
 */
export interface IGithubAssetUpload {
  /** The release's identifier. */
  readonly releaseId: string;
  /** The file name the release shows. */
  readonly name: string;
  /** The `Content-Type` of the bytes. */
  readonly contentType: string;
  /** The file's bytes. */
  readonly bytes: Uint8Array;
}
