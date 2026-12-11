import { MonitorCommandNotBuiltException } from '../exceptions/monitor-command-not-built.exception.js';
import type { ITimer } from '../ports/timer.port.js';

/**
 * The `ITimer` binding until task 913 binds `NodeTimer`: every method raises {@link MonitorCommandNotBuiltException}.
 *
 * @remarks
 * Core's `monitor.wiring.ts` binds it, and its task deletes it when it binds the real adapter (pre-flight C3).
 */
export class NotBuiltTimer implements ITimer {
  /**
   * Refuses to wait.
   *
   * @returns a promise rejected with {@link MonitorCommandNotBuiltException}.
   */
  wait(): Promise<void> {
    return Promise.reject(new MonitorCommandNotBuiltException('timer'));
  }
}
