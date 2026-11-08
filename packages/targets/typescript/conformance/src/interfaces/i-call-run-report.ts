import type { IDriverCallOutcome } from './i-driver-call-outcome';

/**
 * The part of the driver report that running the calls produces; the fetch guard supplies the
 * origins. Unconfirmed name.
 */
export interface ICallRunReport {
  /** One per call, in call order. */
  outcomes: IDriverCallOutcome[];
  /** The faults, each naming its call, or the client option it is about. */
  faults: string[];
  /**
   * The client's log lines, each `<level> <message and details>` as `util.format` prints them;
   * empty unless the input set `captureLogs`.
   */
  logs: string[];
}
