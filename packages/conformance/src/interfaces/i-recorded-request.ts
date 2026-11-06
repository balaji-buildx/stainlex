import type { ResponseEnd } from '../enums/response-end.enum.js';

/**
 * One request the scripted server received, as the request-log comparison reads it.
 */
export interface IRecordedRequest {
  /** The HTTP method, as sent (Node upper-cases it). */
  method: string;
  /** The pathname, everything in the request target before the first `?`, unnormalised. */
  path: string;
  /** Everything after the first `?`, undecoded; empty when there is none. */
  rawQuery: string;
  /** The request body, read in full and decoded as UTF-8; empty when there is none. */
  body: string;
  /** Header names lower-cased; a repeated header's values joined with `, `, in the order sent. */
  headers: Record<string, string>;
  /** The server's monotonic stamp, in milliseconds, taken when the request head arrived. */
  receivedAtMs: number;
  /** Which connection carried it: 0 for the server's first connection, counting up. */
  connectionIndex: number;
  /** True when no scripted response was left for it, so it was answered 599. */
  isUnmatched: boolean;
  /**
   * How a `chunks` response ended: `closedByClient` when the socket closed before the response was fully
   * written, else `finished`. `null` for every other action, and while the chunks are still going out.
   */
  responseEnd: ResponseEnd | null;
  /** How many chunks of a `chunks` response were fully written before it ended; 0 for other actions. */
  chunksWritten: number;
}
