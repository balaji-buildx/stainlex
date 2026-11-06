import { performance } from 'node:perf_hooks';

import type { IMonotonicClock } from '../ports/monotonic-clock.port.js';

/**
 * The production adapter of the `IMonotonicClock` port: Node's high-resolution `performance.now()`.
 *
 * @remarks
 * Monotonic, so a request gap measured from two of its readings is never skewed by a wall-clock change.
 */
export class PerformanceClock implements IMonotonicClock {
  /**
   * @returns milliseconds since the process's time origin, with sub-millisecond precision.
   */
  nowMs(): number {
    return performance.now();
  }
}
