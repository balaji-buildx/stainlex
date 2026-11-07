/**
 * What a download case compares of the `Response` each SDK resolves to: never the two `Response`
 * objects themselves.
 */
export interface IDownloadedFile {
  /** The HTTP status. */
  status: number;
  /** The `content-type` header, or `null`. */
  contentType: string | null;
  /** The body, read as text. */
  text: string;
}
