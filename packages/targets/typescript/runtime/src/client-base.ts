import * as Errors from './core/error';
import { APIPromise } from './core/api-promise';
import { PagePromise, type AbstractPage, type PageConstructor } from './core/pagination';
import { castToError, isAbortError } from './internal/errors';
import { buildHeaders, type HeadersLike, type NullableHeaders } from './internal/headers';
import type { APIResponseProps } from './internal/parse';
import type { FinalRequestOptions, RequestOptions } from './internal/request-options';
import type {
  EncodedBody,
  FinalizedRequest,
  FinalizedRequestInit,
  HTTPMethod,
  PromiseOrValue,
  RequestTarget,
} from './internal/types';
import { readEnv } from './internal/utils/env';
import { stringifyQuery } from './internal/utils/query';
import { sleep } from './internal/utils/sleep';
import { isAbsoluteURL, isEmptyObj, safeJSON } from './internal/utils/values';
// @stainlex-slot clientImports
// @stainlex-slot-end

// @stainlex-slot environments
const environments = {
  production: 'https://api.example.invalid',
};

type Environment = keyof typeof environments;
// @stainlex-slot-end

export interface ClientOptions {
  // @stainlex-slot clientOptions
  /**
   * Defaults to process.env['STAINLEX_API_KEY'].
   */
  apiKey?: string | undefined;

  /**
   * Which named environment to send requests to. The first is the default.
   */
  environment?: Environment | undefined;

  /**
   * A base URL to use instead of the environment's. It cannot be combined with `environment`.
   *
   * Defaults to process.env['STAINLEX_BASE_URL'].
   */
  baseURL?: string | null | undefined;
  // @stainlex-slot-end

  /**
   * The time limit on each attempt of a request, in milliseconds.
   *
   * A timed-out attempt is retried, so a whole call can take several times this long.
   *
   * @unit milliseconds
   */
  timeout?: number | undefined;

  /**
   * The `fetch` function requests are sent with. If not given, the global `fetch` is used.
   */
  fetch?: Fetch | undefined;

  /**
   * How many times a request is retried after a transient failure: a lost connection, a
   * timeout, or a 408, 409, 429 or 5xx response.
   */
  maxRetries?: number | undefined;
}

/** A function with the signature of the global `fetch`, which the client sends requests with. */
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** The longest server-directed delay before a retry (`retry-after-ms` / `retry-after`) that is honoured. */
const maxServerRetryDelayMs = 60 * 1000;

/**
 * The base class of the StainlexClient API client: its options, its credentials and the request loop.
 * The client class extends it with the API's resources.
 */
export class BaseStainlexClient {
  // @stainlex-slot statics
  static StainlexClient = this;

  static StainlexError = Errors.StainlexError;
  static APIError = Errors.APIError;
  // @stainlex-slot-end
  static DEFAULT_TIMEOUT = /* @stainlex-slot defaultTimeout */ 60000;

  // @stainlex-slot optionFields
  apiKey: string;
  // @stainlex-slot-end

  baseURL: string;
  maxRetries: number;
  timeout: number;

  private fetch: Fetch;

  /**
   * Builds a client. Each option not given is read from its environment variable, and a required one
   * that resolves to nothing throws `StainlexError`, naming it. Nothing is sent until a request is made.
   */
  constructor({
    // @stainlex-slot constructorOptions
    baseURL = readEnv('STAINLEX_BASE_URL'),
    apiKey = readEnv('STAINLEX_API_KEY'),
    // @stainlex-slot-end
    ...opts
  }: ClientOptions = {}) {
    // @stainlex-slot requiredChecks
    if (apiKey === undefined) {
      throw new Errors.StainlexError('The STAINLEX_API_KEY environment variable is missing or empty.');
    }
    // @stainlex-slot-end
    // @stainlex-slot baseUrl
    if (baseURL !== undefined && baseURL !== null && opts.environment !== undefined) {
      throw new Errors.StainlexError('Ambiguous URL; give either `baseURL` or `environment`.');
    }
    this.baseURL = baseURL ?? environments[opts.environment ?? 'production'];
    // @stainlex-slot-end
    this.timeout = opts.timeout ?? BaseStainlexClient.DEFAULT_TIMEOUT;
    this.maxRetries = opts.maxRetries ?? /* @stainlex-slot defaultMaxRetries */ 2;
    // A bare global `fetch` called as a method of this client would get the wrong `this`, which
    // browsers reject, so the default calls it as a plain function.
    this.fetch = opts.fetch ?? ((url, init): Promise<Response> => fetch(url, init));
    // @stainlex-slot optionAssignments
    this.apiKey = apiKey;
    // @stainlex-slot-end
  }

  // @stainlex-slot authMembers
  /**
   * Checks the merged headers of a request before it is sent. No credential is required yet.
   */
  protected validateHeaders(_headers: NullableHeaders): void {
    // Every credential is optional at send time until authentication is checked here (F11).
  }

  /**
   * The credentials a request carries: each security scheme's headers, merged in order.
   */
  protected async authHeaders(opts: FinalRequestOptions): Promise<NullableHeaders | undefined> {
    return buildHeaders([await this.bearerAuth(opts)]);
  }

  /**
   * The headers of the `BearerAuth` security scheme.
   */
  protected bearerAuth(_opts: FinalRequestOptions): Promise<NullableHeaders | undefined> {
    return Promise.resolve(buildHeaders([{ Authorization: `Bearer ${this.apiKey}` }]));
  }
  // @stainlex-slot-end

  /**
   * Encodes a request's query string. Override it to encode a query another way.
   */
  protected stringifyQuery(query: object): string {
    return stringifyQuery(query);
  }

  /**
   * Builds the error a failed response is thrown as: the status class for its status, or `APIError`.
   */
  protected makeStatusError(
    status: number,
    error: object | undefined,
    message: string | undefined,
    headers: Headers,
  ): Errors.APIError {
    return Errors.APIError.generate(status, error, message, headers);
  }

  /**
   * The URL a request is sent to: the path on the base URL, unless it is absolute, with the query the
   * path already carries overlaid by the call's own.
   */
  buildURL(path: string, query: object | null | undefined): string {
    const url =
      isAbsoluteURL(path) ?
        new URL(path)
      : new URL(this.baseURL + (this.baseURL.endsWith('/') && path.startsWith('/') ? path.slice(1) : path));
    if (query !== null && query !== undefined && !isEmptyObj(query)) {
      const pathQuery = Object.fromEntries(url.searchParams);
      url.search = this.stringifyQuery({ ...pathQuery, ...query });
    }
    return url.toString();
  }

  /**
   * Runs before each attempt is built, and may change its options. It does nothing unless overridden.
   */
  protected prepareOptions(_options: FinalRequestOptions): Promise<void> {
    return Promise.resolve();
  }

  /**
   * Runs on each built attempt before it is sent, and may change it, for example to add a header that
   * depends on the method or URL. It does nothing unless overridden.
   */
  protected prepareRequest(_request: RequestInit, _target: RequestTarget): Promise<void> {
    return Promise.resolve();
  }

  get<Rsp>(path: string, opts?: PromiseOrValue<RequestOptions>): APIPromise<Rsp> {
    return this.methodRequest('get', path, opts);
  }

  post<Rsp>(path: string, opts?: PromiseOrValue<RequestOptions>): APIPromise<Rsp> {
    return this.methodRequest('post', path, opts);
  }

  patch<Rsp>(path: string, opts?: PromiseOrValue<RequestOptions>): APIPromise<Rsp> {
    return this.methodRequest('patch', path, opts);
  }

  put<Rsp>(path: string, opts?: PromiseOrValue<RequestOptions>): APIPromise<Rsp> {
    return this.methodRequest('put', path, opts);
  }

  delete<Rsp>(path: string, opts?: PromiseOrValue<RequestOptions>): APIPromise<Rsp> {
    return this.methodRequest('delete', path, opts);
  }

  private methodRequest<Rsp>(
    method: HTTPMethod,
    path: string,
    opts?: PromiseOrValue<RequestOptions>,
  ): APIPromise<Rsp> {
    return this.request(
      Promise.resolve(opts).then((resolved): FinalRequestOptions => ({ method, path, ...resolved })),
    );
  }

  /**
   * Sends a request, retrying transient failures, and returns a promise of its parsed body.
   */
  request<Rsp>(
    options: PromiseOrValue<FinalRequestOptions>,
    remainingRetries: number | null = null,
  ): APIPromise<Rsp> {
    return new APIPromise<Rsp>(this, this.makeRequest(options, remainingRetries));
  }

  /**
   * Sends one attempt and decides what follows: its response, a retry, or the error it is thrown as.
   */
  private async makeRequest(
    optionsInput: PromiseOrValue<FinalRequestOptions>,
    retriesRemaining: number | null,
  ): Promise<APIResponseProps> {
    const options = await optionsInput;
    // A function rather than a property read, so one check does not narrow the next: the caller can
    // abort at any await.
    const isAbortedByCaller = (): boolean => options.signal?.aborted === true;
    const remaining = retriesRemaining ?? options.maxRetries ?? this.maxRetries;

    await this.prepareOptions(options);
    const { req, url, timeout } = await this.buildRequest(options);
    await this.prepareRequest(req, { url, options });

    if (isAbortedByCaller()) {
      throw new Errors.APIUserAbortError();
    }

    const controller = new AbortController();
    const response = await this.fetchWithTimeout(url, req, timeout, controller).catch(castToError);

    if (response instanceof Error) {
      if (isAbortedByCaller()) {
        throw new Errors.APIUserAbortError();
      }
      if (remaining > 0) {
        return this.retryRequest(options, remaining);
      }
      if (controller.signal.aborted || isAbortError(response)) {
        throw new Errors.APIConnectionTimeoutError();
      }
      throw new Errors.APIConnectionError({ cause: response });
    }

    if (!response.ok) {
      const shouldRetry = await this.shouldRetry(response);
      if (remaining > 0 && shouldRetry) {
        // The failed response's body is not needed.
        await response.body?.cancel().catch(() => undefined);
        return this.retryRequest(options, remaining, response.headers);
      }

      // A JSON object body is the error's `error`, any other text its message. An abort while the body
      // is read surfaces as the abort.
      const errText = await response.text().catch(() => {
        if (isAbortedByCaller()) {
          throw new Errors.APIUserAbortError();
        }
        return '';
      });
      const errJSON = safeJSON(errText);
      const errBody = typeof errJSON === 'object' && errJSON !== null ? errJSON : undefined;
      const errMessage = errBody === undefined && errText !== '' ? errText : undefined;
      throw this.makeStatusError(response.status, errBody, errMessage, response.headers);
    }

    return { response, options, controller };
  }

  getAPIList<Item, PageClass extends AbstractPage<Item> = AbstractPage<Item>>(
    path: string,
    Page: PageConstructor<PageClass>,
    opts?: PromiseOrValue<RequestOptions>,
  ): PagePromise<PageClass, Item> {
    return this.requestAPIList(
      Page,
      Promise.resolve(opts).then((resolved): FinalRequestOptions => ({ method: 'get', path, ...resolved })),
    );
  }

  requestAPIList<Item = unknown, PageClass extends AbstractPage<Item> = AbstractPage<Item>>(
    Page: PageConstructor<PageClass>,
    options: PromiseOrValue<FinalRequestOptions>,
  ): PagePromise<PageClass, Item> {
    return new PagePromise<PageClass, Item>(this, this.makeRequest(options, null), Page);
  }

  /**
   * Sends one attempt with `fetch`, aborting it after `ms` milliseconds or when the caller's signal
   * aborts. The caller's signal stays linked once the response arrives, so an abort while the body is
   * read cancels the read too.
   */
  async fetchWithTimeout(
    url: string,
    init: RequestInit | undefined,
    ms: number,
    controller: AbortController,
  ): Promise<Response> {
    const { signal, method, ...rest } = init ?? {};
    const abort = this._makeAbort(controller);
    signal?.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(abort, ms);

    const fetchOptions: RequestInit = {
      signal: controller.signal,
      method: method === undefined ? 'GET' : method.toUpperCase(),
      ...rest,
    };

    try {
      return await this.fetch.call(undefined, url, fetchOptions);
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Whether a failed response is worth retrying: 408, 409, 429 and every 5xx are, unless the server
   * says otherwise with `x-should-retry`.
   */
  private shouldRetry(response: Response): Promise<boolean> {
    const shouldRetryHeader = response.headers.get('x-should-retry');
    if (shouldRetryHeader === 'true' || shouldRetryHeader === 'false') {
      return Promise.resolve(shouldRetryHeader === 'true');
    }
    const { status } = response;
    return Promise.resolve(status === 408 || status === 409 || status === 429 || status >= 500);
  }

  /**
   * Waits, then sends the request again with one retry fewer.
   *
   * A delay the server asks for, `retry-after-ms` and then `retry-after` (seconds or an HTTP date), is
   * honoured when it is between 0 and 60 seconds, `0` included; any other is replaced by the backoff.
   */
  private async retryRequest(
    options: FinalRequestOptions,
    retriesRemaining: number,
    responseHeaders?: Headers,
  ): Promise<APIResponseProps> {
    let timeoutMillis = parseFloat(responseHeaders?.get('retry-after-ms') ?? '');
    const retryAfterHeader = responseHeaders?.get('retry-after') ?? null;
    if (Number.isNaN(timeoutMillis) && retryAfterHeader !== null) {
      const timeoutSeconds = parseFloat(retryAfterHeader);
      timeoutMillis =
        Number.isNaN(timeoutSeconds) ? Date.parse(retryAfterHeader) - Date.now() : timeoutSeconds * 1000;
    }
    if (!(timeoutMillis >= 0 && timeoutMillis <= maxServerRetryDelayMs)) {
      const maxRetries = options.maxRetries ?? this.maxRetries;
      timeoutMillis = this.calculateDefaultRetryTimeoutMillis(retriesRemaining, maxRetries);
    }
    await sleep(timeoutMillis);

    return this.makeRequest(options, retriesRemaining - 1);
  }

  /**
   * The backoff before a retry: `min(initial × 2^n, max)` seconds for the n-th retry (from 0), less a
   * random jitter of up to 25 percent.
   */
  private calculateDefaultRetryTimeoutMillis(retriesRemaining: number, maxRetries: number): number {
    const initialRetryDelay = /* @stainlex-slot initialRetryDelay */ 0.5;
    const maxRetryDelay = /* @stainlex-slot maxRetryDelay */ 8;

    const numRetries = maxRetries - retriesRemaining;
    const sleepSeconds = Math.min(initialRetryDelay * Math.pow(2, numRetries), maxRetryDelay);
    const jitter = 1 - Math.random() * 0.25;

    return sleepSeconds * jitter * 1000;
  }

  /**
   * Builds one attempt of a request: its URL, its `fetch` arguments and its time limit.
   */
  async buildRequest(options: FinalRequestOptions): Promise<FinalizedRequest> {
    const url = this.buildURL(options.path, options.query);
    const { bodyHeaders, body } = this.buildBody(options);
    const req: FinalizedRequestInit = {
      method: options.method,
      headers: await this.buildHeaders(options, bodyHeaders),
      ...(options.signal ? { signal: options.signal } : {}),
      ...(body === undefined ? {} : { body }),
    };
    return { req, url, timeout: options.timeout ?? this.timeout };
  }

  /**
   * Merges a request's headers, later winning: `Accept`, the credentials, the body's headers, then the
   * call's own.
   */
  private async buildHeaders(options: FinalRequestOptions, bodyHeaders: HeadersLike): Promise<Headers> {
    const headers = buildHeaders([
      { Accept: 'application/json' },
      await this.authHeaders(options),
      bodyHeaders,
      options.headers,
    ]);
    this.validateHeaders(headers);
    return headers.values;
  }

  /**
   * Builds the abort callback of one attempt. It is a method of its own so the callback holds only the
   * controller, not the request, while it stays registered on a long-lived caller signal.
   */
  private _makeAbort(controller: AbortController): () => void {
    return () => {
      controller.abort();
    };
  }

  /**
   * Encodes a request's body: JSON, unless it is a `URLSearchParams`, which is sent as it is.
   */
  private buildBody(options: FinalRequestOptions): EncodedBody {
    const { body } = options;
    if (body === undefined) {
      return { bodyHeaders: undefined, body: undefined };
    }
    if (body instanceof URLSearchParams) {
      return { bodyHeaders: undefined, body };
    }
    return { bodyHeaders: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  }
}
