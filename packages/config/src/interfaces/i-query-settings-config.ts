/**
 * The `query_settings` section of `stainless.yml`: how arrays and nested objects are written into a
 * query string (F19).
 *
 * @remarks
 * The schema limits each key to the values the reference lists; the SDK model honours every value
 * (M2a tasks 47 and 48, superseding ruling R22).
 */
export interface IQuerySettingsConfig {
  /** `brackets` or `dots`: writes nested objects as `a[b]=c` or `a.b=c`. */
  readonly nested_format?: 'brackets' | 'dots';
  /** `comma`, `repeat`, `brackets` or `indices`: how arrays are written. */
  readonly array_format?: 'comma' | 'repeat' | 'brackets' | 'indices';
}
