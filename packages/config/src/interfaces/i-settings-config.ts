/**
 * The `settings` section of `stainless.yml`, as far as the edition opt-outs read it.
 *
 * @remarks
 * The schema types every documented `settings` key; this interface lists only the two that
 * `EditionService` reads. `normalizer` accepts `v1` and `v2` (D34).
 */
export interface ISettingsConfig {
  /** `false` opts out of per-endpoint security, which edition `2026-01-30` switches on (F11). */
  readonly per_endpoint_security?: boolean;
  /** `v1` opts out of the V2 normalizer, which edition `2026-05-06` switches on (F7). */
  readonly normalizer?: 'v1' | 'v2';
}
