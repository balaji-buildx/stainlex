import type { VersioningStrategy } from '../enums/versioning-strategy.enum.js';

/**
 * The release-please settings that decide the next version: the four fields of
 * `release-please-config.json` that bear on versions (release workflow observed, §2).
 */
export interface IVersionRules {
  /** The config's `versioning`: `prerelease` in every observed Stainless repo. */
  readonly versioning: VersioningStrategy;
  /**
   * The word of a first version's pre-release part, as in `0.1.0-alpha.1`. The config's own
   * `prerelease` field is a boolean in every observed repo, so where this word is configured is
   * UNCONFIRMED; the first version's `alpha` is observed (`v0.1.0-alpha.1`).
   */
  readonly prereleaseWord: string;
  /** The config's `bump-minor-pre-major`: before `1.0.0` a breaking change bumps minor, not major. */
  readonly bumpMinorPreMajor: boolean;
  /** The config's `bump-patch-for-minor-pre-major`: before `1.0.0` a `feat` bumps patch, not minor. */
  readonly bumpPatchForMinorPreMajor: boolean;
}
