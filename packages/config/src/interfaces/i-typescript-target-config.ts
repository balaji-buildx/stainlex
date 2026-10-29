import type { ITypeScriptOptions } from './i-typescript-options.js';

/**
 * The `targets.typescript` section of `stainless.yml`: the M0 subset stainlex validates.
 */
export interface ITypeScriptTargetConfig {
  /**
   * The npm package name. Optional in the type because only an enabled target needs one (D21); the
   * schema requires it unless `skip` is `true`.
   */
  readonly package_name?: string;
  /** `true` when the target is listed but not generated (F20). */
  readonly skip?: boolean;
  /** The TypeScript target edition, `typescript.<YYYY-MM-DD>`. Absent means the oldest (F3). */
  readonly edition?: string;
  /** Target options. */
  readonly options?: ITypeScriptOptions;
}
