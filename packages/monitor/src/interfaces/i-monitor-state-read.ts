import type { IMonitorState } from './i-monitor-state.js';

/**
 * What reading the state file gave (F48, appendix D.1, M16 appendix §A.1).
 */
export interface IMonitorStateRead {
  /** The state; empty when the file is missing or unreadable. */
  state: IMonitorState;
  /** Why the file was unreadable, raised as `Monitor/StateUnreadable`; `null` when it was read or is missing. */
  problem: string | null;
  /**
   * The store's opaque version of what it read, which the write that follows passes back so a store with
   * preconditions refuses to overwrite a newer state; `null` for a store without versions and for a missing state.
   */
  revision: string | null;
}
