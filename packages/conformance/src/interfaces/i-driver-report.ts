import type { IDriverCallOutcome } from './i-driver-call-outcome.js';

/**
 * What a conformance driver writes to its report file after running a scenario's calls.
 *
 * @remarks
 * The driver writes it to the file the runner names, not to stdout, because the child-process runner
 * keeps only a capped tail of the output (builder's call H-2). It is validated against
 * `driverReportSchema` before the request-log comparison reads it.
 */
export interface IDriverReport {
  /** One per call, in call order. */
  outcomes: IDriverCallOutcome[];
  /** Every origin the driver's fetch guard saw before rewriting it, once each, in first-use order. */
  requestedOrigins: string[];
  /** The origins the fetch guard refused because they were not conformance hosts; any one fails. */
  refusedOrigins: string[];
  /** Driver-side faults, such as a method the SDK lacks or an unknown option; any one fails. */
  faults: string[];
  /**
   * The client's log lines, in order, each its message and details as printed; empty unless the
   * input set `captureLogs`.
   */
  logs: string[];
}
