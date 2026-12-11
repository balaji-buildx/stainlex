import { setTimeout as delay } from 'node:timers/promises';

import type { ITimer } from '../ports/timer.port.js';

/**
 * The production adapter of the `ITimer` port: a real wait on Node's timers (F48, appendix D.1).
 */
export class NodeTimer implements ITimer {
  /**
   * Waits for `durationMs`, or less when `signal` aborts.
   *
   * @param durationMs - how long to wait, in milliseconds.
   * @param signal - ends the wait early.
   * @returns once the time has passed or `signal` aborted; never rejects.
   */
  async wait(durationMs: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted) {
      return;
    }
    try {
      await delay(durationMs, undefined, { signal });
    } catch {
      // Only an abort rejects this timer; the port promises an early return, not a rejection.
    }
  }
}
