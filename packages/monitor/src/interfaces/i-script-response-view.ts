/**
 * The response as an after script sees it, the shim's `response` (F48, appendix D.1).
 *
 * @remarks
 * The members are the six raw 11 §3.2 lists for Runscope's `response`, in stainlex's camelCase; the shim exposes them
 * under Runscope's names (`response_time_ms`, `size_bytes`), task 957.
 */
export interface IScriptResponseView {
  /** The body as text. */
  body: string;
  /** The headers. */
  headers: Record<string, string[]>;
  /** The status line's reason phrase. */
  reason: string;
  /** How long the exchange took, in milliseconds. */
  responseTimeMs: number;
  /** The body's size in bytes. */
  sizeBytes: number;
  /** The HTTP status code. */
  status: number;
}
