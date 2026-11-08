/**
 * What a method's params add to the request: the options the HTTP helper is called with, and the
 * entries of the one `headers` object that `buildHeaders` merges under the caller's own headers.
 */
export interface IRequestEntries {
  /** The request options, such as `query` and `body`, without `...options`. */
  options: readonly string[];
  /** The entries of the headers object: one per header parameter, as TypeScript. */
  headers: readonly string[];
}
