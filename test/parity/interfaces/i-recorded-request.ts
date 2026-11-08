/**
 * One request as the recording proxy received it.
 */
export interface IRecordedRequest {
  /** The HTTP method, upper case. */
  method: string;
  /** The path, without the query. */
  path: string;
  /** The query, with its parameters sorted by name, so their order never makes a difference. */
  query: string;
  /**
   * The body parsed as JSON, the raw text when it is not JSON, the parsed parts (`IRecordedPart`)
   * of a multipart form, or `null` when there was none. It is only ever compared whole, so it stays
   * `unknown`.
   */
  body: unknown;
  /** Every header, lower-cased, with a repeated header joined by `, `. */
  headers: Readonly<Record<string, string>>;
}
