/**
 * One part of a recorded `multipart/form-data` body, as `Request.formData()` parsed it (M2b task 64).
 */
export interface IRecordedPart {
  /** The part's field name. */
  name: string;
  /** The file name of a file part; `null` for a text part. */
  filename: string | null;
  /** The content type of a file part; `null` for a text part, or a file part that named none. */
  contentType: string | null;
  /** The part's size in bytes: a file's bytes, or a text value's UTF-8 bytes. */
  size: number;
  /** The lower-case hex SHA-256 of the same bytes. */
  sha256: string;
  /** A text part's value; `null` for a file part. */
  text: string | null;
}
