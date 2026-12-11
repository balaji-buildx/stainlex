import type { IMonotonicClock } from '@stainlex/conformance';
import type { IClock } from '@stainlex/writer-kit';

/**
 * The two clocks a run reads (F48, design §3.2): the wall clock stamps the report, the monotonic one measures
 * how long a check ran.
 */
export interface IMonitorRunClocks {
  /** The only source of the current time. */
  clock: IClock;
  /** Measures latency; never an instant. */
  monotonicClock: IMonotonicClock;
}
