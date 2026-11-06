import type { HeadersLike } from './headers';
import type { HTTPMethod } from './types';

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
   * Cancels the call when aborted. An aborted call is never retried.
   */
  signal?: AbortSignal | undefined | null;
};
