import type { HeadersLike } from './headers';
import type { HTTPMethod, MergedRequestInit } from './types';

/**
 * One way a request may authenticate: the security schemes it sends together, each by its key (the
 * scheme's name in camelCase), with `true`, or the OAuth2 scopes it asks for. `{}` sends no
 * credential.
 */
export type SecurityRequirement = Record<string, true | readonly string[]>;

export type FinalRequestOptions = RequestOptions & { method: HTTPMethod; path: string };

export type RequestOptions = {
  /**
   * Values appended to the URL's query string. An array becomes one comma-separated value.
   */
  query?: object | undefined | null;

  /**
   * The request body, sent as JSON. A `URLSearchParams` body is sent as it is, form-encoded.
   */
  body?: unknown;

  /**
   * HTTP headers to include with the request. A `null` value removes a header the client would send.
   */
  headers?: HeadersLike;

  /**
   * Overrides the client's retry count for this call. Only transient failures are retried: a lost
   * connection, a timeout, or a 408, 409, 429 or 5xx response.
   */
  maxRetries?: number;

  /**
   * Overrides the client's time limit, in milliseconds, on each attempt of this call. A retried call
   * can therefore take longer than this in total.
   *
   * @unit milliseconds
   */
  timeout?: number;

  /**
   * The key sent in the client's idempotency header on a non-GET request, so the server can tell a
   * retry from a new call. Without it, the client generates one per call and sends it on every
   * attempt. A client with no idempotency header sends none.
   */
  idempotencyKey?: string;

  /**
   * Extra `RequestInit` options passed to `fetch` for this call. They are laid over the client's
   * `fetchOptions`, so a property given here wins.
   */
  fetchOptions?: MergedRequestInit;

  /**
   * Cancels the call when aborted. An aborted call is never retried.
   */
  signal?: AbortSignal | undefined | null;

  /**
   * @internal
   * The credentials this request may send, written by the SDK for each method: one requirement, or
   * several tried in order, the first whose client options are all set being sent. Without it, every
   * credential the client has is sent.
   */
  __security?: SecurityRequirement | readonly SecurityRequirement[];
};
