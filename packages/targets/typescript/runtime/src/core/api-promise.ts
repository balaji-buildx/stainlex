import type { BaseStainlexClient } from '../client';
import { requestIDHeader } from '../internal/headers';
import {
  addRequestID,
  defaultParseResponse,
  type APIResponseProps,
  type WithRequestID,
} from '../internal/parse';
import type { PromiseOrValue } from '../internal/types';

/** How an `APIPromise` turns a sent request into its value. */
export type ParseResponse<T> = (
  client: BaseStainlexClient,
  props: APIResponseProps,
) => PromiseOrValue<WithRequestID<T>>;

/** What `withResponse()` resolves to: the parsed body, the raw response and the request's ID. */
export type APIResponseWithData<T> = {
  data: T;
  response: Response;
  request_id: string | null | undefined;
};

/**
 * The promise every client method returns. Awaited, it resolves to the parsed response body; it also
 * offers the raw `Response`, with or without the parsed body.
 *
 * The body is parsed lazily, once, on the first `then`, `catch` or `finally`, so `asResponse()` alone
 * leaves it unread.
 */
export class APIPromise<T> extends Promise<WithRequestID<T>> {
  private parsedPromise: Promise<WithRequestID<T>> | undefined;
  #client: BaseStainlexClient;

  constructor(
    client: BaseStainlexClient,
    private responsePromise: Promise<APIResponseProps>,
    private parseResponse: ParseResponse<T> = defaultParseResponse,
  ) {
    // The base promise is never settled: `then`, `catch` and `finally` are overridden to read the
    // parsed body instead, so constructing one never reads the response.
    super(() => undefined);
    this.#client = client;
  }

  /**
   * A promise over the same request whose value is `transform` applied to this one's, such as the
   * property a method unwraps from a response envelope. The result keeps the request ID.
   */
  _thenUnwrap<U>(transform: (data: T, props: APIResponseProps) => U): APIPromise<U> {
    return new APIPromise<U>(this.#client, this.responsePromise, async (client, props) =>
      addRequestID(transform(await this.parseResponse(client, props), props), props.response),
    );
  }

  /**
   * Resolves to the raw `Response` without reading its body.
   *
   * To read the body as well, use {@link withResponse()}.
   */
  asResponse(): Promise<Response> {
    return this.responsePromise.then((props) => props.response);
  }

  /**
   * Resolves to the parsed body, the raw `Response`, and the request's ID from its response header,
   * which helps when reporting a problem with a request.
   *
   * To get the raw `Response` alone, use {@link asResponse()}.
   */
  async withResponse(): Promise<APIResponseWithData<T>> {
    const [data, response] = await Promise.all([this.parse(), this.asResponse()]);
    return { data, response, request_id: response.headers.get(requestIDHeader) };
  }

  /** Parses the response once, however often the promise is awaited. */
  private parse(): Promise<WithRequestID<T>> {
    this.parsedPromise ??= this.responsePromise.then((props) => this.parseResponse(this.#client, props));
    return this.parsedPromise;
  }

  override then<TResult1 = WithRequestID<T>, TResult2 = never>(
    onfulfilled?: ((value: WithRequestID<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.parse().then(onfulfilled, onrejected);
  }

  override catch<TResult = never>(
    onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null,
  ): Promise<WithRequestID<T> | TResult> {
    return this.parse().catch(onrejected);
  }

  override finally(onfinally?: (() => void) | null): Promise<WithRequestID<T>> {
    return this.parse().finally(onfinally);
  }
}
