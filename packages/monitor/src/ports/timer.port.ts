/**
 * The monitor's only way to wait (F48, design §3.2, appendix D.1): pauses, retries and the daemon's schedule.
 *
 * @remarks
 * Production binds `NodeTimer` (task 913); specs bind `FakeTimer`, which advances a fake `IClock` with it.
 */
export interface ITimer {
  /**
   * Waits.
   *
   * @param durationMs - how long to wait, in milliseconds.
   * @param signal - ends the wait early.
   * @returns once the time has passed, or early, without rejecting, when `signal` aborts.
   */
  wait(durationMs: number, signal: AbortSignal): Promise<void>;
}
