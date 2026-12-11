import type { IMonitorState } from './i-monitor-state.js';

/**
 * What reading the state file gave (F48, appendix D.1).
 */
export interface IMonitorStateRead {
  /** The state; empty when the file is missing or unreadable. */
  state: IMonitorState;
  /** Why the file was unreadable, raised as `Monitor/StateUnreadable`; `null` when it was read or is missing. */
  problem: string | null;
}
