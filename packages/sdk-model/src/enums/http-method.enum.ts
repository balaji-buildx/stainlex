/**
 * The HTTP method of a spec operation, spelled as an OpenAPI path item key and as the verb of a
 * config endpoint (`get /accounts/{account_id}`).
 *
 * @remarks
 * Declaration order is the order endpoint accounting walks a path item's operations in, so the
 * order of `Endpoint/NotConfigured` findings never depends on how a spec spells its keys (P3). It
 * is the order of the OpenAPI path item object.
 */
export enum HttpMethod {
  get = 'get',
  put = 'put',
  post = 'post',
  delete = 'delete',
  options = 'options',
  head = 'head',
  patch = 'patch',
  trace = 'trace',
}
