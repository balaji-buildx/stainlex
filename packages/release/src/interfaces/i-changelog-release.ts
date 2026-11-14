import type { IChangelogCommit } from './i-changelog-commit.js';
import type { IChangelogSection } from './i-changelog-section.js';

/** Everything the changelog writer needs to write one release's `CHANGELOG.md` section (F38). */
export interface IChangelogRelease {
  /** The new version, without a `v`: `1.31.0`. */
  readonly version: string;
  /** The previous release's version, or `null` for the first release, which has no compare link. */
  readonly previousVersion: string | null;
  /** The repository's web address, with no trailing slash: `https://github.com/owner/repo`. */
  readonly repositoryUrl: string;
  /** The config's `include-v-in-tag`: whether the compare link's tags carry a `v`. */
  readonly includeVInTag: boolean;
  /** The config's `changelog-sections`, in file order; a hidden type stays out of the section. */
  readonly sections: readonly IChangelogSection[];
  /**
   * The commits the release covers. Entries of one group are sorted, and a tie keeps this order,
   * as does the breaking-change list.
   */
  readonly commits: readonly IChangelogCommit[];
}
