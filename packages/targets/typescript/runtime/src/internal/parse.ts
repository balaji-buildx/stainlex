import type { BaseStainlexClient } from '../client';
import { APIUserAbortError } from '../core/error';
import type { AbstractPage } from '../core/pagination';
import { requestIDHeader } from './headers';
import type { FinalRequestOptions } from './request-options';

/**
 * What a sent request produced: its response, body unread, the options it was sent with, the
 * controller that aborts it, and what its log lines share: the attempt's log ID, the ID of the call's
 * first attempt when it was a retry, and when it was sent.
 */
export type APIResponseProps = {
  response: Response;
  options: FinalRequestOptions;
  controller: AbortController;
  requestLogID: string;
  retryOfRequestLogID: string | undefined;
  startTime: number;
};

/**
 * A parsed body with the request ID the response carried, as `_request_id`. Arrays, raw responses and
 * pages are left as they are.
 */
export type WithRequestID<T> =
  T extends object ?
    T extends readonly unknown[] | Response | AbstractPage<unknown> ?
      T
    : T & { _request_id?: string | null }
  : T;

/**
 * Reads a sent request's response body: nothing for a 204 or an empty JSON body, the parsed value
 * (with its request ID) for JSON, else the text.
 *
 * The caller's signal stays linked to the request while the body is read, so an abort then surfaces as
 * `APIUserAbortError` rather than as a failed read.
 */
export async function defaultParseResponse<T>(
  _client: BaseStainlexClient,
  props: APIResponseProps,
): Promise<WithRequestID<T>> {
  try {
    return await readBody<T>(props.response);
  } catch (error) {
    if (props.options.signal?.aborted === true) {
      throw new APIUserAbortError();
    }
    throw error;
  }
}

/** Reads one response body as `defaultParseResponse` describes. */
async function readBody<T>(response: Response): Promise<WithRequestID<T>> {
  if (response.status === 204) {
    return undefined as WithRequestID<T>;
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (!/application\/(.*\+)?json/.test(contentType)) {
    return (await response.text()) as WithRequestID<T>;
  }
  if (response.headers.get('content-length') === '0') {
    return undefined as WithRequestID<T>;
  }
  const text = await response.text();
  if (text === '') {
    return undefined as WithRequestID<T>;
  }
  const json: unknown = JSON.parse(text);
  return addRequestID(json as T, response);
}

/**
 * Records the request's ID on a parsed object, as `_request_id`, read from the response's request-ID
 * header. The property is not enumerable, so it shows in neither a spread nor `JSON.stringify`.
 * Arrays and anything that is not an object are returned untouched.
 */
export function addRequestID<T>(value: T, response: Response): WithRequestID<T> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const requestID = response.headers.get(requestIDHeader);
    Object.defineProperty(value, '_request_id', { value: requestID, enumerable: false });
  }
  return value as WithRequestID<T>;
}
