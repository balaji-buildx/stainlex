import type { IJsonObject } from './i-json-value';

/**
 * Options renamed from neutral names to the SDK's, with the names the map does not know. Unconfirmed
 * name.
 */
export interface IMappedOptions {
  /** The options by SDK member name. */
  options: IJsonObject;
  /** The neutral names with no pair, in input order. */
  unknownNames: string[];
}
