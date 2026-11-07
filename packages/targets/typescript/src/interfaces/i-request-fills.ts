/**
 * What a request carries beside the params argument's own fields: the `key: value` entries the SDK
 * adds to the `query` and the `body` (the constants it fills in, and the positional arguments sent
 * there, F19), the entries every JSON-object body starts with (the options sent as body
 * properties, F10), the local holding a body sent whole, and how the body is encoded.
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
  /**
   * The local holding a body sent whole: its positional argument's, or its params field's beside a
   * path field (CF-M2c 1); `null` when there is none, or when it spreads into its variants.
   */
  wholeBodyLocal: string | null;
  /**
   * Whether the body travels form-urlencoded, so it is sent as the string the runtime's
   * `stringifyQuery` builds rather than as JSON (F15).
   */
  isFormBody: boolean;
  /** Whether a params argument sent as the body may be `null`, because the caller need not pass it. */
  isParamsNullable: boolean;
}
