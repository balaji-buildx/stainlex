import type { IJsonObject } from '@stainlex/config';

/**
 * One README example request, resolved to the SDK method it calls (F34).
 *
 * @remarks
 * Resolved when the SDK model is built, so `lint` reports an example that does not fit the SDK as
 * `build` does (G47-I3). Only an example that fits is here: its endpoint is a configured method and
 * every positional and required parameter has a value. A slot other than `default` is the slot's
 * own keys over `default`'s, key by key (UNCONFIRMED, D38: the config reference says only that a
 * slot inherits `default`).
 */
export interface IReadmeExampleModel {
  /** The `readme.example_requests` slot, for example `default` or `errors`. */
  name: string;
  /** The snake_case resource names from the client down to the method's resource; empty for a `$client` method. */
  resourcePath: readonly string[];
  /** The method's snake_case name: the method itself, not an alias, when both share the endpoint. */
  methodName: string;
  /** The call's arguments by wire name, in the config's order, without any the method does not take. */
  params: IJsonObject;
  /** The response property the example logs, from `response_property`, or `null`. */
  responseProperty: string | null;
  /** The variable the example assigns the result to, from `assign_to`, or `null`. */
  assignTo: string | null;
  /** The request parameter that holds the file, from `file_param`, or `null`. */
  fileParam: string | null;
  /**
   * The path of the file the example uploads, from `file_path`, or `null`: the writer picks the
   * default. UNCONFIRMED: the schema capture's `my/file.txt` is the only source for it.
   */
  filePath: string | null;
  /** The response properties the example shows, from `example_properties`, or `null`. */
  exampleProperties: IJsonObject | null;
}
