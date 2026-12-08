import type { VersioningStrategy } from '../enums/versioning-strategy.enum.js';

/**
 * The release-please settings that decide the next version, named as the keys of
 * `release-please-config.json` (release workflow observed, §2).
 *
 * @remarks
 * `prerelease` and `prerelease-type` are read by release-please's prerelease strategy
 * (`prerelease.ts:179-186@ea20bc26`); the observed configs set `prerelease: true` and no type.
 */
export interface IVersionRules {
  /** The config's `versioning`: `prerelease` in every observed Stainless repo. */
  readonly versioning: VersioningStrategy;
  /**
   * The config's `prerelease` under the `prerelease` versioning. When `false`, the pre-release part
   * of every bumped version is dropped (`prerelease.ts:239-246@ea20bc26`). Ignored by `default`.
   */
  readonly prerelease: boolean;
  /**
   * The config's `prerelease-type`: the pre-release part a bump of a stable version starts
   * (`prerelease.ts:99-105@ea20bc26`). `null` when unset, as in every observed repo: a stable
   * version then bumps to a stable one.
   */
  readonly prereleaseType: string | null;
  /** The config's `bump-minor-pre-major`: before `1.0.0` a breaking change bumps minor, not major. */
  readonly bumpMinorPreMajor: boolean;
  /** The config's `bump-patch-for-minor-pre-major`: before `1.0.0` a `feat` bumps patch, not minor. */
  readonly bumpPatchForMinorPreMajor: boolean;
  /**
   * The commit types the changelog shows: the config's `changelog-sections` without the `hidden`
   * ones. A range with none of them releases nothing. See {@link observedChangelogCommitTypes}.
   */
  readonly changelogCommitTypes: readonly string[];
}
