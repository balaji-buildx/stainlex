import type { OutgoingHttpHeaders } from 'node:http';

/**
 * One request a spec sends through the recording proxy, written out in full so its recording never
 * depends on a client library.
 */
export interface IScriptedRequest {
  /** The HTTP method. */
  method: string;
  /** The path with its query, as sent. */
  path: string;
  /** The headers, a repeated one as an array. */
  headers: OutgoingHttpHeaders;
  /** The body, empty for none. */
  body: string;
}
