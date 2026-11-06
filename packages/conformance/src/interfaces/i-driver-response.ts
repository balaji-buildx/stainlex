/**
 * The raw response a `withResponse` call reported.
 */
export interface IDriverResponse {
  /** The status code. */
  status: number;
  /** The response headers, by lower-case name. */
  headers: Record<string, string>;
}
