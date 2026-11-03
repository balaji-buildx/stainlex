/**
 * The `key: value` entries the SDK adds to the `query` and the `body` of a request itself: the
 * constants it fills in (F19). Written beside the entries the caller's own fields make.
 */
export interface IRequestFills {
  /** The entries added to the query. */
  query: readonly string[];
  /** The entries added to the body. */
  body: readonly string[];
}
