/** Where an S3 store keeps an object or a prefix: the two halves of an `s3://<bucket>/<key>` path. */
export interface IS3Location {
  /** The bucket's name. */
  bucket: string;
  /** The key, or the prefix for a report directory; empty for the bucket's root. */
  key: string;
}
