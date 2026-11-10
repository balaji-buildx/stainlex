import type { ITargetsConfig } from '@stainlex/config';

import type { ArrayFormat } from '../enums/array-format.enum.js';
import type { NestedFormat } from '../enums/nested-format.enum.js';

/**
 * The query format one target uses when `query_settings` does not set it (F19).
 *
 * @remarks
 * Only a value settled by evidence is listed; a format a target has no entry for is the config's,
 * or the shared default in `IQuerySettingsModel`.
 */
export interface ITargetQueryDefaultModel {
  /** The target, for example `python`. */
  target: keyof ITargetsConfig;
  /** How the target writes an array when `query_settings.array_format` is not set. */
  arrayFormat?: ArrayFormat;
  /** How the target writes a nested object when `query_settings.nested_format` is not set. */
  nestedFormat?: NestedFormat;
}
