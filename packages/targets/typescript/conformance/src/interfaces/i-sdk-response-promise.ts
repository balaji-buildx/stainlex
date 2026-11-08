import type { JsonValue } from './i-json-value';

/**
 * The answer of the runtime's `APIPromise.withResponse()`: the parsed data and the raw response.
 * Unconfirmed name.
 */
export interface ISdkResponseWithData {
  /** The parsed data. */
  data: JsonValue;
  /** The raw response. */
  response: Response;
}

/**
 * A call's return value as far as the `withResponse` mode relies on it. Unconfirmed name.
 */
export interface ISdkResponsePromise {
  /** Resolves to the data and the raw response. */
  withResponse(): Promise<ISdkResponseWithData>;
}
