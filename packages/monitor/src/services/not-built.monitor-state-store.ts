import type { IMonitorStateRead } from '../interfaces/i-monitor-state-read.js';
import { MonitorCommandNotBuiltException } from '../exceptions/monitor-command-not-built.exception.js';
import type { IMonitorStateStore } from '../ports/monitor-state-store.port.js';

/**
 * The `IMonitorStateStore` binding until task 937 binds `JsonFileMonitorStateStore`: every method raises {@link MonitorCommandNotBuiltException}.
 *
 * @remarks
 * Core's `monitor.wiring.ts` binds it, and its task deletes it when it binds the real adapter (pre-flight C3).
 */
export class NotBuiltMonitorStateStore implements IMonitorStateStore {
  /**
   * Refuses to read.
   *
   * @returns never.
   * @throws MonitorCommandNotBuiltException always.
   */
  read(): IMonitorStateRead {
    throw new MonitorCommandNotBuiltException('state store');
  }

  /**
   * Refuses to write.
   *
   * @throws MonitorCommandNotBuiltException always.
   */
  write(): void {
    throw new MonitorCommandNotBuiltException('state store');
  }
}
