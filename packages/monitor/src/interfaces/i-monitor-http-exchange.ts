import type { IMonitorStepFailure } from './i-monitor-step-failure.js';

/**
 * One HTTP exchange as the requester saw it (F48, appendix D.1).
 *
 * @remarks
 * A network failure or a timeout is the `failure` value, never a rejection; the response fields then carry no
 * response, so a reader checks `failure` first.
 */
export interface IMonitorHttpExchange {
  /** The HTTP status code of the response. */
  status: number;
  /** The response headers. */
  headers: Record<string, string>;
  /** The whole response body. */
  body: Uint8Array;
  /** How long the exchange took, in milliseconds, from `IMonotonicClock`. */
  timeMs: number;
  /** Why no response arrived; `null` when one did, whatever its status. */
  failure: IMonitorStepFailure | null;
}
