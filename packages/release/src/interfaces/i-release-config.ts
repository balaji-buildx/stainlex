import type { VersioningStrategy } from '../enums/versioning-strategy.enum.js';
import type { IChangelogSection } from './i-changelog-section.js';
import type { ReleaseExtraFile } from './i-release-extra-file.js';
import type { IReleaseFileFormat } from './i-release-file-format.js';

/**
 * `release-please-config.json` as stainlex supports it: exactly the fields observed in the eight
 * pinned Stainless SDKs and listed in M6 design §3.2.7 (release workflow observed, §2), for the
 * single root package those SDKs have. A field outside this set is `Release/UnsupportedOption`.
 *
 * @remarks
 * Property order is the order the observed files write the keys in.
 */
export interface IReleaseConfig {
  /** The config's `$schema`: a URL in the `stainless-api/release-please` fork, never fetched. */
  readonly schema: string;
  /** `include-v-in-tag`: `true` in every Stainless SDK. */
  readonly includeVInTag: boolean;
  /** `include-component-in-tag`: `false` in every Stainless SDK but the multi-package one. */
  readonly includeComponentInTag: boolean;
  /** `versioning`: `prerelease`, the only value observed. */
  readonly versioning: VersioningStrategy;
  /** `prerelease`: `true` in every observed config. */
  readonly prerelease: boolean;
  /** `bump-minor-pre-major`: `true` in every observed config. */
  readonly bumpMinorPreMajor: boolean;
  /** `bump-patch-for-minor-pre-major`: `false` at every pin; `true` is recorded in `anthropic-sdk-python`'s history (release workflow observed, §2). */
  readonly bumpPatchForMinorPreMajor: boolean;
  /** `pull-request-header`: `Automated Release PR` in every observed config. */
  readonly pullRequestHeader: string;
  /** `pull-request-title-pattern`: `release: ${version}` in every observed config. */
  readonly pullRequestTitlePattern: string;
  /** `changelog-sections`, in file order. */
  readonly changelogSections: readonly IChangelogSection[];
  /** `release-type` of the root package: `python`, `node` or `go`. */
  readonly releaseType: string;
  /** `extra-files` of the root package, in file order. */
  readonly extraFiles: readonly ReleaseExtraFile[];
  /** The file's indentation and trailing newline, kept for the write. */
  readonly format: IReleaseFileFormat;
}
