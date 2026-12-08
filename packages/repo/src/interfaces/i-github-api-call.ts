import type { IGithubRequestBody } from './i-github-request-bodies.js';

/**
 * One request to the GitHub REST API, below `/repos/{owner}/{repo}`.
 */
export interface IGithubApiCall {
  /** The HTTP method. */
  readonly method: 'GET' | 'POST' | 'PATCH';
  /** The path after the repository, such as `/pulls`, with its query when it has one. */
  readonly route: string;
  /** The JSON body, when the request has one. */
  readonly body?: IGithubRequestBody;
}
