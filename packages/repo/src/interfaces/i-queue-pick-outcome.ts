import type { IIntegrationConflict } from './i-integration-conflict.js';

/**
 * How cherry-picking the queue onto the integrated branch ended.
 */
export interface IQueuePickOutcome {
  /** The generated commit the integrated branch carried before the picks: the queue's base, `G_prev`. */
  readonly base: string;
  /** The generated commits that landed, oldest first. */
  readonly landed: readonly string[];
  /** The generated commit the integrated branch carries afterwards: `G_new` for the invariant. */
  readonly newGenerated: string;
  /** The conflict that stopped the queue, or `null` when every commit landed. */
  readonly conflict: IIntegrationConflict | null;
  /** The paths the resolver settled in the picks that landed, sorted and each once. */
  readonly resolvedPaths: readonly string[];
}
