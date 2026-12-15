import type { IHttpRedirectListener } from './i-http-redirect-listener.js';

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
  /**
   * The hosts (`host[:port]`) a redirect may lead to besides the request's own: the check's, from its pre-flight. A
   * redirect to any other host is refused, so the step's headers never reach a host the check does not name.
   */
  allowedHosts: readonly string[];
  /** Hears each allowed redirect target before it is fetched; absent when no one needs to (only setup listens). */
  redirectListener?: IHttpRedirectListener;
}
