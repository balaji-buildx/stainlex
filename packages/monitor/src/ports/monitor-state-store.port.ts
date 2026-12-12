import type { IMonitorState } from '../interfaces/i-monitor-state.js';
import type { IMonitorStateRead } from '../interfaces/i-monitor-state-read.js';
import type { IMonitorStateWriteOutcome } from '../interfaces/i-monitor-state-write-outcome.js';

/**
 * Reads and writes the monitor's state (F48, design §3.2 and §7, appendix C.1 and D.1; async since M16 appendix
 * §A.1).
 *
 * @remarks
 * The CLI and the daemon bind `JsonFileMonitorStateStore` (task 937), which writes to `<file>.tmp` and renames.
 * A failed write may reach the run two ways. A file store rejects with the file system's error, as it did before
 * M16, so the CLI's run and the daemon's pass fail as they did. A serverless store answers `isWritten: false` with
 * the problem instead, which the run raises as `Monitor/StateConflict` or `Monitor/StateUnwritable`, keeping its
 * report and Slack.
 */
export interface IMonitorStateStore {
  /**
   * Reads the state.
   *
   * @param path - where the state is kept.
   * @returns the state, empty when it is missing or unreadable, with the problem that made it unreadable
   *   (`Monitor/StateUnreadable`) and the store's revision of what it read.
   */
  read(path: string): Promise<IMonitorStateRead>;

  /**
   * Writes the state, replacing it whole.
   *
   * @param path - where the state is kept.
   * @param state - the state to keep.
   * @param revision - the revision the run read, or `null`; a store with preconditions refuses to write over a
   *   different one.
   * @returns whether it was written, and why not.
   */
  write(
    path: string,
    state: IMonitorState,
    revision: string | null,
  ): Promise<IMonitorStateWriteOutcome>;
}
