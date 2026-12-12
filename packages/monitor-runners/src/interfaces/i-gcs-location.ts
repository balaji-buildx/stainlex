/**
 * Where a `gs://<bucket>/<object>` path points (F48, M16 appendix §A.3).
 */
export interface IGcsLocation {
  /** The bucket. */
  bucket: string;
  /** The object's name, or a folder prefix, without a leading slash. */
  name: string;
}
