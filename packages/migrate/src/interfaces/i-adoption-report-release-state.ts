import type { IAdoptionReportPullRequest } from './i-adoption-report-pull-request.js';

/**
 * The release-state section of the adoption report (repo adoption §5).
 */
export interface IAdoptionReportReleaseState {
  /** The version in the integrated branch's manifest, or `null` when it has none. */
  version: string | null;
  /** Whether the integrated branch has a `release-please-config.json`. */
  hasConfig: boolean;
  /** The open release PRs, in the order the forge gave them. */
  openPullRequests: readonly IAdoptionReportPullRequest[];
}
