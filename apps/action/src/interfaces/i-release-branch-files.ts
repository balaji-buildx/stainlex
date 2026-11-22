import type { IReleaseConfig, IReleaseManifest } from '@stainlex/release';

/** The release files as the release branch holds them: where the last release landed. */
export interface IReleaseBranchFiles {
  /** `release-please-config.json`. */
  readonly config: IReleaseConfig;
  /** `.release-please-manifest.json`, or `null` when there is none (the first release). */
  readonly manifest: IReleaseManifest | null;
  /** The root package's version in the manifest, or `null` when there is none. */
  readonly currentVersion: string | null;
  /** `CHANGELOG.md`, or `null` when there is none. */
  readonly changelog: string | null;
}
