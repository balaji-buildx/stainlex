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
 * One `readme.example_requests.<slot>` entry: the request a README code example is rendered from
 * (F34).
 *
 * @remarks
 * `response_property` and `assign_to` are not yet honoured and are reported as such.
 */
export interface IReadmeExampleRequestConfig {
  /** The entry kind. Stainless has one, `request`. */
  readonly type?: 'request';
  /** The `"<verb> <path>"` of a configured method, for example `post /accounts`. */
  readonly endpoint: string;
  /** The call's arguments by wire name: path parameters, then body or query fields. */
  readonly params?: Record<string, ReadmeExampleParamValue>;
}
