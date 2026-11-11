import type { IDiffChange } from './i-diff-change.js';

/**
 * Every change to one target's public surface between the two builds.
 */
export interface IDiffTargetChanges {
  /** The target the surfaces belong to. */
  target: string;
  /** The changes, sorted by ordinal path. */
  changes: readonly IDiffChange[];
}
