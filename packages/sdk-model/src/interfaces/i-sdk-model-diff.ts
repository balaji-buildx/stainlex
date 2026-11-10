import type { ISdkDefaultChange } from './i-sdk-default-change.js';
import type { ISdkMethodChange } from './i-sdk-method-change.js';
import type { ISdkMethodEntry } from './i-sdk-method-entry.js';

/**
 * What changed between two SDK models, with the config key responsible for each change (F41).
 *
 * @remarks
 * Every list is sorted in ordinal order of the method key (then field), so two diffs of the same
 * pair are deep-equal (P3). Two equal models give four empty lists.
 */
export interface ISdkModelDiff {
  /** The methods only the head model has. */
  addedMethods: readonly ISdkMethodEntry[];
  /** The methods only the base model has. */
  removedMethods: readonly ISdkMethodEntry[];
  /** The methods both have whose model differs. */
  changedMethods: readonly ISdkMethodChange[];
  /** The client-wide and per-method timeout and retry defaults that differ. */
  changedDefaults: readonly ISdkDefaultChange[];
}
