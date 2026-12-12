import type { ITimer } from '../ports/timer.port.js';

/**
 * The production adapter of the `ITimer` port: a real wait on the global `setTimeout`, which Node and Workers both
 * provide (F48, appendix D.1).
 */
export class GlobalTimer implements ITimer {
  /**
   * Waits for `durationMs`, or less when `signal` aborts.
   *
   * @param durationMs - how long to wait, in milliseconds.
   * @param signal - ends the wait early.
   * @returns once the time has passed or `signal` aborted; never rejects.
   */
  wait(durationMs: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const finish = (): void => {
        clearTimeout(handle);
        signal.removeEventListener('abort', finish);
        resolve();
      };
      const handle = setTimeout(finish, durationMs);
      signal.addEventListener('abort', finish, { once: true });
    });
  }
}
