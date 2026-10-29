/**
 * The `targets.typescript` section of `stainless.yml`: the M0 subset stainlex validates.
 */
export interface ITypeScriptTargetConfig {
  /** The npm package name. Required for an enabled target (D21). */
  readonly package_name: string;
}
