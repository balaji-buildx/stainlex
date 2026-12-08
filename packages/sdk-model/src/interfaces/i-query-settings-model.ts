import type { ArrayFormat } from '../enums/array-format.enum.js';
import type { NestedFormat } from '../enums/nested-format.enum.js';
import type { ITargetQueryDefaultModel } from './i-target-query-default-model.js';

/**
 * How the SDK encodes its query strings, from `query_settings` with Stainless's defaults filled in
 * (F19 contracts 1 and 2): every target writer sends every value.
 */
export interface IQuerySettingsModel {
  /** How an array is written: `query_settings.array_format`, `comma` by default. */
  arrayFormat: ArrayFormat;
  /** How a nested object is written: `query_settings.nested_format`, `brackets` by default. */
  nestedFormat: NestedFormat;
  /**
   * The formats a target uses when the config does not set them, in target order: only a target
   * with a settled default is listed, and a format the config sets is left off (task 320). Empty
   * until task 307 settles Python's.
   */
  targetDefaults: readonly ITargetQueryDefaultModel[];
}
