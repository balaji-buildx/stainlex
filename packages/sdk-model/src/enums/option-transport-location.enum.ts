/**
 * Where a client option's resolved value is sent on every request (F10 target contract 6), from the
 * option's `send_in_header`, `send_as_query_param`, `send_as_body_param` or `send_as_path_param`.
 *
 * @remarks
 * How a target writes each one is UNCONFIRMED against Stainless (ruling N6, D82).
 */
export enum OptionTransportLocation {
  /** `send_in_header`: a header. */
  header = 'header',
  /** `send_as_query_param`: a query parameter. */
  query = 'query',
  /** `send_as_body_param`: a property of every JSON-object request body. */
  body = 'body',
  /** `send_as_path_param`: a path parameter, which the call may still give itself. */
  path = 'path',
}
