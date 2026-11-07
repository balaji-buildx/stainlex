import type { IDriverLogger } from './i-driver-logger';
import type { JsonValue } from './i-json-value';
import type { ISdkFileOptions } from './i-sdk-file-options';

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
 * The SDK's `toFile`: builds an uploadable file from bytes or an async iterable of bytes (M2b task 64).
 * Unconfirmed name.
 */
export type SdkToFile = (
  value: Uint8Array | AsyncIterable<Uint8Array>,
  name: string,
  options: ISdkFileOptions,
) => Promise<Blob>;

/**
 * The generated SDK's entry module, `build/sdk/src/index`, as far as the driver relies on it.
 * Unconfirmed name.
 */
export interface ISdkModule {
  /** The client class. */
  default: ClientClass;
  /**
   * The SDK's `toFile`, read from the module object, never imported by name, so the driver
   * type-checks with no SDK beside it. An SDK without uploads exports none.
   */
  toFile?: SdkToFile;
}
