/**
 * A pull request `adopt --push` or `--rollback` found, opened or closed, as the JSON report names
 * it.
 */
export interface IAdoptJsonPullRequest {
  /** The forge's identifier, such as the pull request number. */
  id: string;
  /** Its web address; `null` on a host that has none (the local host). */
  url: string | null;
}
