import type { IDriverLogger } from './i-driver-logger';
import type { JsonValue } from './i-json-value';

/**
 * What the driver builds a client with: the options by SDK member name, and the recording `logger`
 * when the input sets `captureLogs`. Unconfirmed name.
 */
export type SdkClientOptions = Record<string, JsonValue | IDriverLogger>;

/**
 * The generated SDK's client class: the default export of `src/index.ts`, built with
 * `new Client(options)` (harness plan, cross-plan assumption 4). Unconfirmed name.
 */
export type ClientClass = new (options: SdkClientOptions) => object;

/**
 * The generated SDK's entry module, `build/sdk/src/index`, as far as the driver relies on it.
 * Unconfirmed name.
 */
export interface ISdkModule {
  /** The client class. */
  default: ClientClass;
}
