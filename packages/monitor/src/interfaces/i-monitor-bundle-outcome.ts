import type { IMonitorBundleSummary } from './i-monitor-bundle-summary.js';
import type { IMonitorWriteOutcome } from './i-monitor-write-outcome.js';

/**
 * What `monitor bundle` did (F48, M16 design §6): the write outcome, every copied file and directory included in its
 * paths, and what the bundle holds.
 */
export interface IMonitorBundleOutcome extends IMonitorWriteOutcome {
  /** What the bundle holds; `null` when it was refused. */
  summary: IMonitorBundleSummary | null;
}
