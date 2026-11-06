/**
 * What a request carries beside the params argument's own fields: the `key: value` entries the SDK
 * adds to the `query` and the `body` (the constants it fills in, and the positional arguments sent
 * there, F19), the entries every JSON-object body starts with (the options sent as body
 * properties, F10), and the local holding a body sent whole.
 */
export interface IRequestFills {
  /** The entries added to the query. */
  query: readonly string[];
  /** The entries added to the body. */
  body: readonly string[];
  /**
   * The entries a JSON-object body starts with, under the call's own properties: one per option sent
   * as a body property (F10 contract 6). Never added to a body sent whole.
   */
  bodyDefaults: readonly string[];
  /** The local of the positional argument holding a body sent whole, or `null` when there is none. */
  wholeBodyLocal: string | null;
}
