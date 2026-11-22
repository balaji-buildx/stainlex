/**
 * An open release PR of the repository being adopted, as the caller read it from the forge.
 */
export interface IAdoptionOpenReleasePullRequest {
  /** The forge's identifier for the PR, named in the finding. */
  readonly id: string;
  /** The PR's title, such as `release: 1.3.0`, named in the finding. */
  readonly title: string;
  /** When the PR was opened. */
  readonly openedAt: Date;
}
