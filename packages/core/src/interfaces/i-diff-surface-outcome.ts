import type { IDiffBaseline } from './i-diff-baseline.js';
import type { IDiffTargetChanges } from './i-diff-target-changes.js';

/**
 * What comparing the two sides' surfaces found, besides the diagnostics it raised.
 */
export interface IDiffSurfaceOutcome {
  /** The changes of every target both sides wrote, in target order. */
  targets: readonly IDiffTargetChanges[];
  /** The baseline compile checks run, in target order. */
  baselines: readonly IDiffBaseline[];
}
