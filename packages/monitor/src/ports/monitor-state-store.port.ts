import type { IMonitorState } from '../interfaces/i-monitor-state.js';
import type { IMonitorStateRead } from '../interfaces/i-monitor-state-read.js';

/**
 * Reads and writes the monitor's state file (F48, design §3.2 and §7, appendix C.1 and D.1).
 *
 * @remarks
 * Production binds `JsonFileMonitorStateStore` (task 937), which writes to `<file>.tmp` and renames.
 */
export interface IMonitorStateStore {
  /**
   * Reads the state.
   *
   * @param path - the state file.
   * @returns the state, empty when the file is missing or unreadable, with the problem that made it unreadable
   *   (`Monitor/StateUnreadable`).
   */
  read(path: string): IMonitorStateRead;

  /**
   * Writes the state, replacing the file whole.
   *
   * @param path - the state file.
   * @param state - the state to keep.
   */
  write(path: string, state: IMonitorState): void;
}
