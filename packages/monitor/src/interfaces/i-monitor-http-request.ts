/**
 * One resolved HTTP request a check step sends (F48, appendix D.1).
 */
export interface IMonitorHttpRequest {
  /** The HTTP method, upper case. */
  method: string;
  /** The absolute URL, every template resolved. */
  url: string;
  /** The headers to send, every template resolved. */
  headers: Record<string, string>;
  /** The encoded body, or `null` for none. */
  body: Uint8Array | null;
  /** How long to wait for the whole exchange, in milliseconds. */
  timeoutMs: number;
}
