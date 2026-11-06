/**
 * The `constants` section of `stainless.yml` (F7).
 */
export interface IConstantsConfig {
  /** Values exported from the SDK's root package, by name. Python and TypeScript only. */
  readonly package?: Readonly<Record<string, string | number | boolean>>;
}
