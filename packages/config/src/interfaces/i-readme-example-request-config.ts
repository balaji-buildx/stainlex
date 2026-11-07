import type { IJsonObject } from './i-json-value.js';

/**
 * One value in a README example's `params`: any JSON value, because a request body can nest.
 *
 * @remarks
 * Recursive, so the schema leaves the values unconstrained and a reader narrows them by shape.
 */
export type ReadmeExampleParamValue =
  string | number | boolean | null | readonly ReadmeExampleParamValue[] | IReadmeExampleParamObject;

/**
 * A nested object in a README example's `params`.
 */
export interface IReadmeExampleParamObject {
  readonly [name: string]: ReadmeExampleParamValue;
}

/**
 * One `readme.example_requests.<slot>` entry as a slot other than `default` writes it: every key is
 * optional, because a slot inherits what it leaves out from `default` (F34).
 *
 * @remarks
 * `example_properties` is `errors`' alone and `file_param` and `file_path` are `file_uploads`'; the
 * schema accepts each on any slot, and the SDK model reads each wherever it is written.
 */
export interface IReadmeExampleSlotConfig {
  /** The entry kind. Stainless has one, `request`. */
  readonly type?: 'request';
  /** The `"<verb> <path>"` of a configured method, for example `post /accounts`. */
  readonly endpoint?: string;
  /** The call's arguments by wire name: path parameters, then body or query fields. */
  readonly params?: Record<string, ReadmeExampleParamValue>;
  /** The response property the example logs. */
  readonly response_property?: string;
  /** The variable the example assigns the result to. */
  readonly assign_to?: string;
  /** The response properties the `errors` example shows. */
  readonly example_properties?: IJsonObject;
  /** The request parameter that holds the file, for `file_uploads`. */
  readonly file_param?: string;
  /** The path of the file the `file_uploads` example uploads (UNCONFIRMED default `my/file.txt`). */
  readonly file_path?: string;
}

/**
 * The `readme.example_requests.default` entry: the base every other slot inherits, so it must name
 * the `endpoint` (F34).
 */
export interface IReadmeExampleRequestConfig extends IReadmeExampleSlotConfig {
  /** The `"<verb> <path>"` of a configured method, for example `post /accounts`. */
  readonly endpoint: string;
}
