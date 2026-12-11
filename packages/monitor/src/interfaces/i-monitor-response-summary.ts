/**
 * The response a step received, as the run report shows it (F48, appendix C.2).
 */
export interface IMonitorResponseSummary {
  /** The HTTP status code. */
  status: number;
  /** How long the exchange took, in milliseconds, from `IMonotonicClock`. */
  timeMs: number;
  /** The body's size in bytes. */
  sizeBytes: number;
  /** The start of the body, redacted: at most 500 characters, then `…` when cut (appendix B.2). */
  excerpt: string;
}
