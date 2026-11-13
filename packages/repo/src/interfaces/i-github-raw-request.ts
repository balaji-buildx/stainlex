import type { IGithubApiCall } from './i-github-api-call.js';

/**
 * A request as the client puts it on the wire: the call, where it goes and what it carries.
 */
export interface IGithubRawRequest {
  /** The method and the route below the repository. */
  readonly call: IGithubApiCall;
  /** The origin to send to. */
  readonly baseUrl: string;
  /** The raw body, when there is one. */
  readonly body: string | Uint8Array | undefined;
  /** The body's `Content-Type`. */
  readonly contentType: string;
  /** Error statuses the caller reads for itself instead of having them raised. */
  readonly acceptedErrors: readonly number[];
}
