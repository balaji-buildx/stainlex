import type { IJsonObject } from '@stainlex/config';

/**
 * One README example request, resolved to the SDK method it calls (F34).
 *
 * @remarks
 * Resolved when the SDK model is built, so `lint` reports an example that does not fit the SDK as
 * `build` does (G47-I3). Only an example that fits is here: its endpoint is a configured method and
 * every positional and required parameter has a value.
 */
export interface IReadmeExampleModel {
  /** The `readme.example_requests` slot, for example `default`. */
  name: string;
  /** The snake_case resource names from the client down to the method's resource; empty for a `$client` method. */
  resourcePath: readonly string[];
  /** The method's snake_case name: the method itself, not an alias, when both share the endpoint. */
  methodName: string;
  /** The call's arguments by wire name, in the config's order, without any the method does not take. */
  params: IJsonObject;
}
