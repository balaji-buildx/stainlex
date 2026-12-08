/**
 * What the GitLab adapter needs to know about where it talks and as whom.
 */
export interface IGitlabHostSettings {
  /** The project's full path, such as `acme/acme-node` (sent URL-encoded as the project id). */
  readonly projectPath: string;
  /** The token the CI input carries, or `undefined` when it is not set. */
  readonly tokenInput: string | undefined;
  /** The value of `GITLAB_TOKEN`, or `undefined` when it is not set. */
  readonly environmentToken: string | undefined;
  /** The REST API's base URL, ending in `/api/v4`; GitLab.com's own when omitted. */
  readonly apiBaseUrl?: string;
}
