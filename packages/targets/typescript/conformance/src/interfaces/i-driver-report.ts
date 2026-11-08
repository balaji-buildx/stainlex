import type { IDriverCallOutcome } from './i-driver-call-outcome';

/**
 * What the driver writes to its report file, `argv[3]` (builder's call H-2).
 *
 * @remarks
 * Mirrors `IDriverReport` in `@stainlex/conformance` (see `i-json-value.ts`); the harness validates it
 * against `driverReportSchema`.
 */
export interface IDriverReport {
  /** One per call, in call order. */
  outcomes: IDriverCallOutcome[];
  /** Every origin the fetch guard saw, once each, in first-use order. */
  requestedOrigins: string[];
  /** The origins the fetch guard refused. */
  refusedOrigins: string[];
  /** Driver-side faults, such as a method the SDK lacks or an unknown option. */
  faults: string[];
  /** The client's log lines, in order; empty unless the input set `captureLogs`. */
  logs: string[];
}
