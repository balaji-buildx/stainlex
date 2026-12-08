import {
  gitlabApiBaseUrl,
  gitlabTokenEnvironmentVariable,
} from '../constants/gitlab-api.constant.js';
import { ForgeRequestFailedException } from '../exceptions/forge-request-failed.exception.js';
import { ForgeTokenMissingException } from '../exceptions/forge-token-missing.exception.js';
import type { IGitlabApiCall } from '../interfaces/i-gitlab-api-call.js';
import type { IGitlabHostSettings } from '../interfaces/i-gitlab-host-settings.js';
import type { IGitlabErrorPayload } from '../interfaces/i-gitlab-payloads.js';

/**
 * The only door to the GitLab REST API: every call the adapter makes goes through here, over
 * Node's `fetch`, with the token resolved and checked first.
 *
 * @remarks
 * The token is the CI input, else `GITLAB_TOKEN`, sent in the `PRIVATE-TOKEN` header
 * (https://docs.gitlab.com/api/rest/authentication/, retrieved 2026-11-14). A CI job token
 * (`JOB-TOKEN`) is not used: GitLab says job tokens reach only specific endpoints, and the merge
 * request and note endpoints are not confirmed among them (UNCONFIRMED). With no token, every call
 * raises `ForgeTokenMissingException` before a request is built.
 */
export class GitlabApiClient {
  /**
   * @param settings - where to talk, and the token sources.
   */
  constructor(private readonly settings: IGitlabHostSettings) {}

  /**
   * Sends one JSON request and reads the JSON answer.
   *
   * @param call - the request.
   * @returns the answer's JSON body.
   * @throws ForgeTokenMissingException when no token is set.
   * @throws ForgeRequestFailedException when GitLab answers with an error or not at all.
   */
  async request<TPayload>(call: IGitlabApiCall): Promise<TPayload> {
    const token = this.resolveToken();
    let response: Response;
    try {
      response = await fetch(`${this.settings.apiBaseUrl ?? gitlabApiBaseUrl}${call.route}`, {
        method: call.method,
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'private-token': token,
          'user-agent': 'stainlex',
        },
        body: call.body === undefined ? undefined : JSON.stringify(call.body),
      });
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : 'the request did not complete';
      throw new ForgeRequestFailedException(call.method, call.route, null, reason);
    }
    if (!response.ok) {
      const error = await readPayload<IGitlabErrorPayload>(response).catch(() => undefined);
      throw new ForgeRequestFailedException(
        call.method,
        call.route,
        response.status,
        error?.message ?? response.statusText,
      );
    }
    return readPayload<TPayload>(response);
  }

  /**
   * Picks the token: the CI input, else `GITLAB_TOKEN`.
   *
   * @returns the first non-empty token.
   * @throws ForgeTokenMissingException when neither is set.
   */
  private resolveToken(): string {
    const token = [this.settings.tokenInput, this.settings.environmentToken].find(
      (candidate) => candidate !== undefined && candidate !== '',
    );
    if (token === undefined) {
      throw new ForgeTokenMissingException('GitLab', gitlabTokenEnvironmentVariable);
    }
    return token;
  }
}

/**
 * Reads a response's JSON body as the shape the documentation gives its endpoint.
 *
 * @remarks
 * The one place a parsed body takes a named type: the shape is the vendor's, not checked at run time.
 *
 * @param response - the response.
 * @returns the parsed body.
 */
async function readPayload<TPayload>(response: Response): Promise<TPayload> {
  return (await response.json()) as TPayload;
}
