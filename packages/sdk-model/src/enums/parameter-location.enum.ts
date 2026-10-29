/**
 * Where a method parameter travels on the wire.
 *
 * @remarks
 * `path`, `query`, `header` and `cookie` are OpenAPI's `in` values. `body` is one property of the
 * JSON request body: the SDK model flattens an object body into one parameter per property, so a
 * target writer can build the params type and its tests from parameters alone.
 */
export enum ParameterLocation {
  path = 'path',
  query = 'query',
  header = 'header',
  cookie = 'cookie',
  body = 'body',
}
