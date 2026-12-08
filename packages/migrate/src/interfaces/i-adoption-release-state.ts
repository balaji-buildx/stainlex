import type { IReleaseConfig } from '@stainlex/release';

/**
 * The release state `adopt` carries across (repo adoption §5): read, never rewritten.
 */
export interface IAdoptionReleaseState {
  /** The root package's version in N0's manifest; `null` when N0 has no manifest or no root entry. */
  version: string | null;
  /** N0's `release-please-config.json`, as the release package reads it; `null` when N0 has none. */
  config: IReleaseConfig | null;
  /** The identifiers of the open release PRs older than 60 days, in the order given. */
  stalePullRequestIds: readonly string[];
}
