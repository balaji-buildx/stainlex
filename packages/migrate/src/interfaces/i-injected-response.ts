/**
 * A response the recording proxy sends instead of forwarding to Prism, so a case can produce an
 * error status, a retry header or a slow answer.
 */
export interface IInjectedResponse {
  /** The HTTP status. */
  status: number;
  /** Extra response headers, such as `retry-after`. `content-type: application/json` is always sent. */
  headers: Readonly<Record<string, string>>;
  /** The JSON body, already serialised. */
  body: string;
  /** How long to wait before answering, or `0` to answer at once. Used for timeouts and aborts. */
  delayMs: number;
}
