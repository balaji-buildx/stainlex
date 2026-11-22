import type { IQueueConflictResolution } from './i-queue-conflict-resolution.js';
import type { IQueuePickVetting } from './i-queue-pick-vetting.js';

/**
 * What cherry-picking the queue does beside the picks: record each one, settle conflicts, and vet
 * each pick before it lands.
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
  /**
   * The type check each pick passes before it lands, else it goes to review like a conflict;
   * `null` lands every pick git or the resolver merged.
   */
  readonly vetting: IQueuePickVetting | null;
}
