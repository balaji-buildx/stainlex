import type { JsonValue } from './i-json-value';
import type { SdkMethod } from './i-sdk-method';

/**
 * A call resolved against the client and ready to run. Unconfirmed name.
 */
export interface IPreparedCall {
  /** The resource that owns the method, bound as its `this`. */
  owner: object;
  /** The method. */
  method: SdkMethod;
  /** The arguments: positional values, then the params object if any, then the request options. */
  arguments: Array<JsonValue | undefined>;
}
