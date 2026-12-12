/**
 * The calls the S3 stores make on a bucket (F48, M16 appendix §A.3): only the members the adapters use, so a spec
 * binds a fake and the Lambda entry binds `AwsSdkS3ObjectClient`.
 */
export interface IS3ObjectClient {
  /**
   * Reads one object's text.
   *
   * @param bucket - the bucket's name.
   * @param key - the object's key.
   * @returns the object's UTF-8 text, or `null` when the key does not exist; every other failure rejects.
   */
  getObject(bucket: string, key: string): Promise<string | null>;

  /**
   * Writes one object whole, replacing any under the key.
   *
   * @param bucket - the bucket's name.
   * @param key - the object's key.
   * @param body - the text to keep.
   * @param contentType - the object's media type.
   * @returns once the object is in place; rejects with the cause otherwise.
   */
  putObject(bucket: string, key: string, body: string, contentType: string): Promise<void>;

  /**
   * Lists every key under a prefix.
   *
   * @param bucket - the bucket's name.
   * @param prefix - the key prefix, such as `reports/`.
   * @returns the full keys, across every page.
   */
  listKeys(bucket: string, prefix: string): Promise<string[]>;

  /**
   * Deletes one object; an absent key is not an error.
   *
   * @param bucket - the bucket's name.
   * @param key - the object's key.
   */
  deleteObject(bucket: string, key: string): Promise<void>;
}
