/**
 * One open release PR of the repository being adopted, as the report lists it.
 */
export interface IAdoptionReportPullRequest {
  /** The forge's identifier for the PR. */
  id: string;
  /** The PR's title. */
  title: string;
  /** Whether it is older than 60 days, so `Adoption/StaleReleasePr` was raised for it. */
  isStale: boolean;
}
