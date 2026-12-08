import type { IGitlabRequestBody } from './i-gitlab-request-bodies.js';

/**
 * One request to the GitLab REST API, below its base URL.
 */
export interface IGitlabApiCall {
  /** The HTTP method. */
  readonly method: 'GET' | 'POST' | 'PUT';
  /** The path after the base URL, such as `/projects/acme%2Fnode/merge_requests`, with its query. */
  readonly route: string;
  /** The JSON body, when the request has one. */
  readonly body?: IGitlabRequestBody;
}
