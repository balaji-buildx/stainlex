import type { Stream } from '../core/streaming';
import type { HeadersLike } from './headers';
import type { HTTPMethod, MergedRequestInit } from './types';

// @stainlex-slot securityRequirementType
/**
 * One way a request may authenticate: the security schemes it sends together, each by its key (the
 * scheme's name in camelCase), with `true`, or the OAuth2 scopes it asks for. `{}` sends no
 * credential.
 */
export type SecurityRequirement = Record<string, true | readonly string[]>;
// @stainlex-slot-end

export type FinalRequestOptions = RequestOptions & { method: HTTPMethod; path: string };

export type RequestOptions = {
  /**
   * The HTTP method, in place of the one the method sends with.
   */
  method?: HTTPMethod;

  /**
   * The URL path for the request, in place of the one the method sends to.
   *
   * @example "/v1/foo"
   */
  path?: string;

  /**
   * Values appended to the URL's query string. An array becomes one comma-separated value.
   */
  query?: object | undefined | null;

  /**
   * The request body, sent as JSON. A `FormData`, `URLSearchParams`, `Blob`, `ArrayBuffer`, typed
   * array or `ReadableStream` body is sent as it is, and so is a string when the call sets a
   * `Content-Type`. A `Response` or an async iterable, such as a Node read stream, is read into a
   * `File` before the first attempt, so a retry sends the same bytes.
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
   * Reads the response as a stream of server-sent events: the call resolves to a `Stream` once the
   * response headers arrive, and the body is read as it is iterated.
   */
  stream?: boolean | undefined;

  /**
   * Overrides the client's base URL for this call, unless the `baseURL` option or the base URL
   * environment variable set one: the server of the call's own endpoint.
   */
  defaultBaseURL?: string | undefined;

  /**
   * Gives the call's `Response` itself, its body unread, instead of a parsed value: the caller reads
   * the bytes, streams them or writes them to a file.
   */
  __binaryResponse?: boolean | undefined;

  /** The `Stream` class a `stream` response is read with, in place of `Stream` itself. */
  __streamClass?: typeof Stream;

  // @stainlex-slot securityOption
  /**
   * @internal
   * The credentials this request may send, written by the SDK for each method: one requirement, or
   * several tried in order, the first whose client options are all set being sent. Without it, every
   * credential the client has is sent.
   */
  __security?: SecurityRequirement | readonly SecurityRequirement[];
  // @stainlex-slot-end
};
