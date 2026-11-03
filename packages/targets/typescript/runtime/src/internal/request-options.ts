import { APIUserAbortError, StainlexError } from '../core/error';
import { APIPromise } from '../core/api-promise';
import { buildHeaders, type HeadersLike } from './headers';
import { fetchWithRetries, type Fetch, type RetryPolicy } from './retry';

export type HTTPMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export type FinalRequestOptions = RequestOptions & { method: HTTPMethod; path: string };

export type RequestOptions = {
  /**
   * Values appended to the URL's query string. An array becomes one comma-separated value.
   */
  query?: object | undefined | null;

  /**
   * The request body, sent as JSON.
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

/**
 * What the client contributes to every request: where it is sent, the headers it always carries
 * (authentication among them), and the retry and timeout defaults a request may override.
 */
export type ClientRequestDefaults = RetryPolicy & {
  baseURL: string;
  headers: HeadersLike;
  timeout: number;
  fetch?: Fetch | undefined;
};

/**
 * What a sent request produced: its response, body unread, and the options it was sent with.
 */
export type APIResponseProps = {
  response: Response;
  options: FinalRequestOptions;
};

/**
 * Sends one logical request, with retries, and resolves to its parsed response body.
 */
export const makeRequest = <Rsp>(
  options: FinalRequestOptions,
  defaults: ClientRequestDefaults,
): APIPromise<Rsp> =>
  new APIPromise<Rsp>((resolve, reject) => {
    sendRequest(options, defaults)
      .then((props) => defaultParseResponse<Rsp>(props))
      .then(resolve, reject);
  });

/**
 * Sends one logical request, with retries, and resolves to its response before the body is read.
 */
export const sendRequest = async (
  options: FinalRequestOptions,
  defaults: ClientRequestDefaults,
): Promise<APIResponseProps> => {
  const response = await fetchWithRetries(
    buildURL(defaults.baseURL, options.path, options.query),
    buildRequestInit(options, defaults),
    {
      // Wrapped rather than passed as is: called as a method of the options object, a bare `fetch` would
      // get the wrong `this`, which browsers reject.
      fetch: defaults.fetch ?? ((url: string, init?: RequestInit): Promise<Response> => fetch(url, init)),
      maxRetries: options.maxRetries ?? defaults.maxRetries,
      initialRetryDelayMs: defaults.initialRetryDelayMs,
      maxRetryDelayMs: defaults.maxRetryDelayMs,
      timeout: options.timeout ?? defaults.timeout,
      signal: options.signal,
    },
  );
  return { response, options };
};

/**
 * Reads a sent request's response body: JSON when the response says so, else text.
 */
export const defaultParseResponse = async <Rsp>(props: APIResponseProps): Promise<Rsp> => {
  try {
    return await parseResponse<Rsp>(props.response);
  } catch (error) {
    // The caller's signal stays linked to the request while the body is read, so an abort there
    // surfaces as the abort rather than as a failed read.
    if (props.options.signal?.aborted === true) {
      throw new APIUserAbortError();
    }
    throw error;
  }
};

const isAbsoluteURL = (path: string): boolean => /^[a-z][a-z0-9+.-]*:\/\//i.test(path);

const buildURL = (baseURL: string, path: string, query: object | undefined | null): string => {
  const url =
    isAbsoluteURL(path) ?
      new URL(path)
    : new URL(baseURL + (baseURL.endsWith('/') && path.startsWith('/') ? path.slice(1) : path));
  const entries: Array<[string, unknown]> = Object.entries(query ?? {});
  for (const [name, value] of entries) {
    const encoded = encodeQueryValue(name, value);
    if (encoded !== undefined) {
      url.searchParams.set(name, encoded);
    }
  }
  return url.toString();
};

/**
 * Encodes one query value, joining an array's items with commas: `undefined` is left out and
 * `null` is sent empty. Nested objects are not supported yet, so one is refused rather than dropped.
 */
const encodeQueryValue = (name: string, value: unknown): string | undefined => {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    const items: unknown[] = value;
    return items.map((item) => encodeQueryValue(name, item) ?? '').join(',');
  }
  throw new StainlexError(`Cannot encode the query parameter ${name}: nested objects are not supported.`);
};

const buildRequestInit = (options: FinalRequestOptions, defaults: ClientRequestDefaults): RequestInit => {
  const hasBody = options.body !== undefined;
  const headers = buildHeaders([
    { Accept: 'application/json', 'Content-Type': hasBody ? 'application/json' : undefined },
    defaults.headers,
    options.headers,
  ]);
  return {
    method: options.method.toUpperCase(),
    headers,
    ...(hasBody ? { body: JSON.stringify(options.body) } : {}),
  };
};

const parseResponse = async <Rsp>(response: Response): Promise<Rsp> => {
  if (response.status === 204) {
    return undefined as Rsp;
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (/application\/(.*\+)?json/.test(contentType)) {
    return (await response.json()) as Rsp;
  }
  return (await response.text()) as unknown as Rsp;
};
