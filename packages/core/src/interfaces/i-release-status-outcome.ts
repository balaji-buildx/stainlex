import type { IDiagnostic } from '@stainlex/diagnostics';
import type { IMaturityPosition } from '@stainlex/release';

/**
 * What `stainlex release status` found in the local repository (F38, F42).
 *
 * @remarks
 * Read from the repository's release files, its git history and a lint pass; nothing is fetched and
 * nothing is written.
 */
export interface IReleaseStatusOutcome {
  /** The root package's version in `.release-please-manifest.json`, or `null` when there is none. */
  currentVersion: string | null;
  /** The version the next release carries, or `null` when no commit would change the changelog. */
  nextVersion: string | null;
  /**
   * The `CHANGELOG.md` section the next release would add, or `null` when there is nothing to
   * release. With no manifest it is the heading alone: with no release to start from, there is no
   * history to list (UNCONFIRMED: Stainless's first-release changelog was not observed).
   */
  changelogPreview: string | null;
  /** Where the SDK stands on the maturity ladder. */
  maturity: IMaturityPosition;
  /** The findings behind the maturity position: the lint pass's and the release config's. */
  diagnostics: readonly IDiagnostic[];
  /** Whether a finding is at or above `--fail-on`: the same rule `lint` applies. */
  isFailing: boolean;
}
