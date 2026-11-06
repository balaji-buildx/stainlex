import type { Stream } from '../core/streaming';
import type { HeadersLike } from './headers';
import type { HTTPMethod } from './types';

export type FinalRequestOptions = RequestOptions & { method: HTTPMethod; path: string };

export type RequestOptions = {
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
   * Cancels the call when aborted. An aborted call is never retried.
   */
  signal?: AbortSignal | undefined | null;

  /**
   * Reads the response as a stream of server-sent events: the call resolves to a `Stream` once the
   * response headers arrive, and the body is read as it is iterated.
   */
  stream?: boolean | undefined;

  /**
   * Gives the call's `Response` itself, its body unread, instead of a parsed value: the caller reads
   * the bytes, streams them or writes them to a file.
   */
  __binaryResponse?: boolean | undefined;

  /** The `Stream` class a `stream` response is read with, in place of `Stream` itself. */
  __streamClass?: typeof Stream;
};
