import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IIntegratedTreeCheck } from '../ports/integrated-tree-check.port.js';
import type { IPickVetLog } from './i-pick-vet-log.js';

/**
 * How cherry-picking the queue vets each pick before it lands (F37 post-merge vetting): the
 * target's type check, the target it runs for, the collector its findings go to, and the run's log
 * of picks that landed unvetted. Made once per run and target.
 */
export interface IQueuePickVetting {
  /** The target's type check over a tree. */
  readonly check: IIntegratedTreeCheck;
  /** The target the clone holds, named on each diagnostic. */
  readonly target: string;
  /**
   * Receives `Repo/MergeVetFailed`, and, once the queue run ends, `Repo/MergeVetAlreadyFailing` and
   * `Repo/MergeVetInconclusive`.
   */
  readonly collector: DiagnosticCollector;
  /** The picks this run landed unvetted, raised as one Warning per kind when the queue run ends. */
  readonly log: IPickVetLog;
  /**
   * Whether a pick that fails the check opens a conflict review: `true` on the integrated branch,
   * `false` on a config branch's `integrated/<B>`, where it stops the queue as
   * `configBranchConflict` instead (ON-61, 569-W). `Repo/MergeVetFailed` is worded for each.
   */
  readonly isOpeningReview: boolean;
}
