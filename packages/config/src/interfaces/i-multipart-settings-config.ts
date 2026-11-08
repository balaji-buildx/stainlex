import type { IQuerySettingsConfig } from './i-query-settings-config.js';

/**
 * The `multipart_settings` section of `stainless.yml`: how arrays are written into a
 * `multipart/form-data` body (F15, F19).
 *
 * @remarks
 * The schema limits `array_format` to the values the reference lists, the same as
 * `query_settings.array_format`; unset means each language keeps its own default (F15 contract 4),
 * which the SDK model fills in.
 */
export interface IMultipartSettingsConfig {
  /** `comma`, `repeat`, `brackets` or `indices`: how arrays are written. */
  readonly array_format?: IQuerySettingsConfig['array_format'];
}
