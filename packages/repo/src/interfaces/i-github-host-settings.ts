/**
 * What the GitHub adapter needs to know about where it talks and as whom.
 */
export interface IGithubHostSettings {
  /** The repository's owner, such as `acme`. */
  readonly owner: string;
  /** The repository's name, such as `acme-node`. */
  readonly repository: string;
  /** The token the action input carries, or `undefined` when it is not set. */
  readonly tokenInput: string | undefined;
  /** The value of `GITHUB_TOKEN`, or `undefined` when it is not set. */
  readonly environmentToken: string | undefined;
  /** The REST API's base URL; GitHub's own when omitted. */
  readonly apiBaseUrl?: string;
  /** The base URL asset uploads go to; GitHub's own when omitted. */
  readonly uploadBaseUrl?: string;
}
