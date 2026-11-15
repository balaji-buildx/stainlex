import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IConflictResolver } from './i-conflict-resolver.js';

/**
 * How cherry-picking the queue settles conflicts: the resolver, and the collector its notes go to.
 * They come as a pair, so a settled pick's notes always have somewhere to go.
 */
export interface IQueueConflictResolution {
  /** Settles a pick's unmerged files, all or none (the AST merge). */
  readonly resolver: IConflictResolver;
  /**
   * Receives each landed pick's `Repo/SemanticMergeApplied` notes, recorded only after the pick is
   * on the branch.
   */
  readonly collector: DiagnosticCollector;
}
