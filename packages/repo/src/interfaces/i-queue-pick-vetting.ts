import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IIntegratedTreeCheck } from '../ports/integrated-tree-check.port.js';

/**
 * How cherry-picking the queue vets each pick before it lands (F37 post-merge vetting): the
 * target's type check, the target it runs for, and the collector its findings go to.
 */
export interface IQueuePickVetting {
  /** The target's type check over a tree. */
  readonly check: IIntegratedTreeCheck;
  /** The target the clone holds, named on each diagnostic. */
  readonly target: string;
  /** Receives `Repo/MergeVetFailed` and `Repo/MergeVetInconclusive`. */
  readonly collector: DiagnosticCollector;
}
