import type { IJsonObject } from './i-json-value';

/**
 * The generated SDK's client class: the default export of `src/index.ts`, built with
 * `new Client(options)` (harness plan, cross-plan assumption 4). Unconfirmed name.
 */
export type ClientClass = new (options: IJsonObject) => object;

/**
 * The generated SDK's entry module, `build/sdk/src/index`, as far as the driver relies on it.
 * Unconfirmed name.
 */
export interface ISdkModule {
  /** The client class. */
  default: ClientClass;
}
