import type { IMonotonicClock } from '@stainlex/conformance';

/**
 * The production adapter of the `IMonotonicClock` port for every runner entry: the global `performance.now()`.
 *
 * @remarks
 * On Cloudflare Workers the reading advances only through I/O (raw 12 G12), so it is read only around an HTTP
 * exchange, where it has advanced.
 */
export class GlobalMonotonicClock implements IMonotonicClock {
  /**
   * @returns milliseconds from the runtime's time origin.
   */
  nowMs(): number {
    return performance.now();
  }
}
