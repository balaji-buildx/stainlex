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
  /**
   * Whether the store could not be reached or read (network, permission, a 5xx, a token), so `state` is a stand-in
   * and the run keeps the stored state rather than write over it. Absent or `false` for a read that reached the
   * object, including one whose content is invalid: that state is overwritten, which heals it.
   */
  isAccessFailure?: boolean;
}
