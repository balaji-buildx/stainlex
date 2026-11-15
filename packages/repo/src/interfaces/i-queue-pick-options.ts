import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IConflictResolver } from './i-conflict-resolver.js';

/**
 * What cherry-picking the queue does beside the picks: record each one, and settle conflicts.
 */
export interface IQueuePickOptions {
  /**
   * Called with each integrated commit right after it lands and before the next pick, for example to
   * record it (ON-48); `null` when nothing is recorded.
   */
  readonly onPicked: ((integratedCommit: string) => Promise<void>) | null;
  /** Settles a pick's unmerged files, all or none (the AST merge); `null` sends every conflict to review. */
  readonly resolver: IConflictResolver | null;
  /**
   * Receives each landed pick's `Repo/SemanticMergeApplied` notes, recorded only after the pick is
   * on the branch; `null` when nothing is recorded.
   */
  readonly collector: DiagnosticCollector | null;
}
