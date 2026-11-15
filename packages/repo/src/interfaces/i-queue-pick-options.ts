import type { IQueueConflictResolution } from './i-queue-conflict-resolution.js';

/**
 * What cherry-picking the queue does beside the picks: record each one, and settle conflicts.
 */
export interface IQueuePickOptions {
  /**
   * Called with each integrated commit right after it lands and before the next pick, for example to
   * record it (ON-48); `null` when nothing is recorded.
   */
  readonly onPicked: ((integratedCommit: string) => Promise<void>) | null;
  /**
   * The resolver and the collector for its notes; `null` sends every conflict to review.
   */
  readonly resolution: IQueueConflictResolution | null;
}
