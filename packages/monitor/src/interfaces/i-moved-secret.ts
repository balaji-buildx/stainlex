/**
 * One secret-shaped literal the Runscope importer replaced with `{{env.<environmentName>}}` (design §11, appendix
 * C.4 "Secrets moved to env"). It never holds the value.
 */
export interface IMovedSecret {
  /** The environment variable the literal now reads, such as `RUNSCOPE_X_API_KEY`. */
  environmentName: string;
  /**
   * The RFC 6901 JSON Pointer to the value in the mapped file: `/steps/…` and `/variables/…` in the check file,
   * `/environments/…` in `environments.yml`. A URL's user info and query values point at the URL.
   */
  sourcePath: string;
}
