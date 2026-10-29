/**
 * The `targets.typescript.options` section of `stainless.yml`, as far as the edition opt-outs read
 * it.
 */
export interface ITypeScriptOptions {
  /** The package manager the generated SDK uses. `typescript.2025-10-10` makes `pnpm` the default. */
  readonly package_manager?: 'pnpm' | 'yarn' | 'npm';
}
