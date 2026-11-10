import type { ISdkMethodEntry } from './i-sdk-method-entry.js';

/**
 * One method present on both sides whose model differs.
 */
export interface ISdkMethodChange extends ISdkMethodEntry {
  /**
   * The names of the {@link import('./i-method-model.js').IMethodModel} fields that differ, in
   * ordinal order. The method's own timeout and retries are not listed here: they are reported in
   * {@link import('./i-sdk-model-diff.js').ISdkModelDiff.changedDefaults}.
   */
  changedFields: readonly string[];
}
