import type { ISkippableTargetConfig } from './i-skippable-target-config.js';
import type { ITypeScriptOptions } from './i-typescript-options.js';
import type { ITypeScriptPublishConfig } from './i-typescript-publish-config.js';

/**
 * The `targets.typescript` section of `stainless.yml`: the M0 subset stainlex validates.
 */
export interface ITypeScriptTargetConfig extends ISkippableTargetConfig {
  /**
   * The npm package name. Optional in the type because only an enabled target needs one (D21); the
   * schema requires it unless `skip` is `true`.
   */
  readonly package_name?: string;
  /** The TypeScript target edition, `typescript.<YYYY-MM-DD>`. Absent means the oldest (F3). */
  readonly edition?: string;
  /** The README heading as written (F34). UNCONFIRMED: "Acme" or the full "Acme API Library". */
  readonly readme_title?: string;
  /** A demo video URL for the README: .mp4, .webm or .mov (F34). */
  readonly screencast?: string;
  /** Where the SDK is published (F39). */
  readonly publish?: ITypeScriptPublishConfig;
  /** Target options. */
  readonly options?: ITypeScriptOptions;
}
