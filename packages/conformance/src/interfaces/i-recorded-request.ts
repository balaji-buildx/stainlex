import type { JsonValue } from '@stainlex/config';

import type { ResponseEnd } from '../enums/response-end.enum.js';
import type { IRecordedBody } from './i-recorded-body.js';

/**
 * One request the scripted server received, as the request-log comparison reads it. The body fields
 * are {@link IRecordedBody}'s.
 */
export interface IRecordedRequest extends IRecordedBody {
  /** The HTTP method, as sent (Node upper-cases it). */
  method: string;
  /** The pathname, everything in the request target before the first `?`, unnormalised. */
  path: string;
  /** Everything after the first `?`, undecoded; empty when there is none. */
  rawQuery: string;
  /** Header names lower-cased; a repeated header's values joined with `, `, in the order sent. */
  headers: Record<string, string>;
  /**
   * The server's monotonic stamp, in milliseconds, taken when Node delivered the request head: the
   * latest the head can have arrived.
   */
  receivedAtMs: number;
  /**
   * The earliest the head can have arrived, in milliseconds on the same clock: the server's
   * event-loop turn before the one that stamped {@link receivedAtMs}. A head that arrives while the
   * loop is blocked or starved of CPU is stamped only when the loop runs again, so the arrival lies
   * in `[earliestReceivedAtMs, receivedAtMs]`; on an idle loop the two are up to two ticks apart. Only
   * a detector of a stall: a gap is never measured from it.
   */
  earliestReceivedAtMs: number;
  /**
   * The server's monotonic stamp, in milliseconds, taken in the same synchronous step as the answer's
   * first write or the connection's reset or end, so the client cannot have any of the answer before
   * it: when the answer starts for `respond`, `binary`, `chunks`, `resetSocket` and `refuse`, and when
   * the timer writes for `delayHeaders`. `null` for `hang` and `webSocket`, and until then.
   */
  respondedAtMs: number | null;
  /** Which connection carried it: 0 for the server's first connection, counting up. */
  connectionIndex: number;
  /**
   * True when it was answered 599: no scripted response was left for it, an upgrade drew a response
   * that is not `webSocket`, or a plain request drew a `webSocket` one.
   */
  isUnmatched: boolean;
  /**
   * How a `chunks` response ended: `closedByClient` when the socket closed before the response was fully
   * written, else `finished`. `null` for every other action, and while the chunks are still going out.
   */
  responseEnd: ResponseEnd | null;
  /** How many chunks of a `chunks` response were fully written before it ended; 0 for other actions. */
  chunksWritten: number;
  /**
   * The client's messages on an accepted WebSocket, in arrival order, each parsed as JSON (a message
   * that is not JSON is kept as its text). `null` for every request that was not upgraded.
   */
  webSocketMessages: JsonValue[] | null;
  /**
   * The close code the server saw on an accepted WebSocket: 1006 when the socket ended with no close
   * frame. `null` while it is open, and for every request that was not upgraded.
   */
  closeCode: number | null;
}
