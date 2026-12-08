import {
  githubApiBaseUrl,
  githubTokenEnvironmentVariable,
  githubUploadBaseUrl,
} from '../constants/github-api.constant.js';
import { ForgeRequestFailedException } from '../exceptions/forge-request-failed.exception.js';
import { ForgeTokenMissingException } from '../exceptions/forge-token-missing.exception.js';
import type { IGithubApiCall } from '../interfaces/i-github-api-call.js';
import type { IGithubAssetUpload } from '../interfaces/i-github-asset-upload.js';
import type { IGithubHostSettings } from '../interfaces/i-github-host-settings.js';
import type { IGithubErrorPayload } from '../interfaces/i-github-payloads.js';
import type { IGithubRawRequest } from '../interfaces/i-github-raw-request.js';

/** The status GitHub answers with for something that is not there. */
const notFoundStatus = 404;

/**
 * The only door to the GitHub REST API: every call the adapter makes goes through here, over
 * Node's `fetch`, with the token resolved and checked first.
 *
 * @remarks
 * The token is the action input, else `GITHUB_TOKEN`; with neither, every call raises
 * `ForgeTokenMissingException` before a request is built. A failed request raises
 * `ForgeRequestFailedException`.
 */
export class GithubApiClient {
  /**
   * @param settings - where to talk, and the token sources.
   */
  constructor(private readonly settings: IGithubHostSettings) {}

  /**
   * Sends one JSON request below the repository and reads the JSON answer.
   *
   * @param call - the request.
   * @returns the answer's JSON body.
   * @throws ForgeTokenMissingException when no token is set.
   * @throws ForgeRequestFailedException when GitHub answers with an error or not at all.
   */
  async request<TPayload>(call: IGithubApiCall): Promise<TPayload> {
    const response = await this.send({
      call,
      baseUrl: this.settings.apiBaseUrl ?? githubApiBaseUrl,
      body: call.body === undefined ? undefined : JSON.stringify(call.body),
      contentType: 'application/json',
      acceptedErrors: [],
    });
    return readPayload<TPayload>(response);
  }

  /**
   * Sends one request and reads the answer, taking a `404` to mean "nothing there".
   *
   * @param call - the request.
   * @returns the answer's JSON body, or `null` for a `404`.
   * @throws ForgeTokenMissingException when no token is set.
   * @throws ForgeRequestFailedException when GitHub answers with another error or not at all.
   */
  async requestOrNull<TPayload>(call: IGithubApiCall): Promise<TPayload | null> {
    const response = await this.send({
      call,
      baseUrl: this.settings.apiBaseUrl ?? githubApiBaseUrl,
      body: undefined,
      contentType: 'application/json',
      acceptedErrors: [notFoundStatus],
    });
    return response.status === notFoundStatus ? null : readPayload<TPayload>(response);
  }

  /**
   * Uploads a file to a release as raw bytes (`repos/upload-release-asset`).
   *
   * @param upload - the file and its release.
   * @throws ForgeTokenMissingException when no token is set.
   * @throws ForgeRequestFailedException when GitHub answers with an error or not at all.
   */
  async uploadAsset(upload: IGithubAssetUpload): Promise<void> {
    await this.send({
      call: {
        method: 'POST',
        route: `/releases/${upload.releaseId}/assets?name=${encodeURIComponent(upload.name)}`,
      },
      baseUrl: this.settings.uploadBaseUrl ?? githubUploadBaseUrl,
      body: upload.bytes,
      contentType: upload.contentType,
      acceptedErrors: [],
    });
  }

  /**
   * Sends a request with the token, and raises for any error status that is not accepted.
   *
   * @param raw - the request, its destination and its body.
   * @returns the response, successful or one of the accepted errors.
   */
  private async send(raw: IGithubRawRequest): Promise<Response> {
    const { call, baseUrl, body, contentType, acceptedErrors } = raw;
    const token = this.resolveToken();
    const route = `/repos/${this.settings.owner}/${this.settings.repository}${call.route}`;
    let response: Response;
    try {
      response = await fetch(`${baseUrl}${route}`, {
        method: call.method,
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${token}`,
          'content-type': contentType,
          'user-agent': 'stainlex',
        },
        body,
      });
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : 'the request did not complete';
      throw new ForgeRequestFailedException(call.method, route, null, reason);
    }
    if (!response.ok && !acceptedErrors.includes(response.status)) {
      const error = await readPayload<IGithubErrorPayload>(response).catch(() => undefined);
      throw new ForgeRequestFailedException(
        call.method,
        route,
        response.status,
        error?.message ?? response.statusText,
      );
    }
    return response;
  }

  /**
   * Picks the token: the action input, else `GITHUB_TOKEN`.
   *
   * @returns the first non-empty token.
   * @throws ForgeTokenMissingException when neither is set.
   */
  private resolveToken(): string {
    const token = [this.settings.tokenInput, this.settings.environmentToken].find(
      (candidate) => candidate !== undefined && candidate !== '',
    );
    if (token === undefined) {
      throw new ForgeTokenMissingException('GitHub', githubTokenEnvironmentVariable);
    }
    return token;
  }
}

/**
 * Reads a response's JSON body as the shape the pinned description gives its operation.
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
