import type { ArrayFormat } from '../enums/array-format.enum.js';
import type { NestedFormat } from '../enums/nested-format.enum.js';

/**
 * How the SDK encodes its query strings, from `query_settings` with Stainless's defaults filled in
 * (F19 contracts 1 and 2): every target writer sends every value.
 */
export interface IQuerySettingsModel {
  /** How an array is written: `query_settings.array_format`, `comma` by default. */
  arrayFormat: ArrayFormat;
  /** How a nested object is written: `query_settings.nested_format`, `brackets` by default. */
  nestedFormat: NestedFormat;
}
