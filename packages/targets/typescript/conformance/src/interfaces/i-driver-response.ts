/**
 * The raw response a `withResponse` call reported.
 *
 * @remarks
 * Mirrors `IDriverResponse` in `@stainlex/conformance` (see `i-json-value.ts`).
 */
export interface IDriverResponse {
  /** The status code. */
  status: number;
  /** The response headers, by lower-case name. */
  headers: Record<string, string>;
}
