/**
 * What a request carries beside the params argument's own fields: the `key: value` entries the SDK
 * adds to the `query` and the `body` (the constants it fills in, and the positional arguments sent
 * there, F19), the local holding a body sent whole, and how the body is encoded.
 */
export interface IRequestFills {
  /** The entries added to the query. */
  query: readonly string[];
  /** The entries added to the body. */
  body: readonly string[];
  /** The local of the positional argument holding a body sent whole, or `null` when there is none. */
  wholeBodyLocal: string | null;
  /**
   * Whether the body travels form-urlencoded, so it is sent as `URLSearchParams` built with the
   * runtime's `stringifyQuery` rather than as JSON (F15).
   */
  isFormBody: boolean;
  /** Whether a params argument sent as the body may be `null`, because the caller need not pass it. */
  isParamsNullable: boolean;
}
