/**
 * The shape of a query parameter's value that decides how the SDK writes it into the query string
 * (F19): an array as one comma-separated value, an object as bracketed keys, anything else as a plain
 * `name=value` pair.
 */
export enum QueryValueShape {
  /** A list: `ids=a,b`. */
  array = 'array',
  /** An object: `metadata[key]=value`. */
  object = 'object',
  /** A string, number, boolean or enum: `name=value`. */
  scalar = 'scalar',
}
