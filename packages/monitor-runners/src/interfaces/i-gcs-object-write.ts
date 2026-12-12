/**
 * One Cloud Storage object to write (F48, M16 appendix §A.3).
 */
export interface IGcsObjectWrite {
  /** The bucket. */
  bucket: string;
  /** The object's name, with its folders. */
  name: string;
  /** The object's text. */
  body: string;
  /** The object's `Content-Type`. */
  contentType: string;
  /**
   * The generation the object must still have; `'0'` writes only when no live object of that name exists, and
   * `null` writes over whatever is there.
   */
  ifGenerationMatch: string | null;
}
