/**
 * A scalar type in the SDK model: the JSON types a client option or a schema can have, and a file
 * (F15).
 */
export enum PrimitiveKind {
  string = 'string',
  integer = 'integer',
  number = 'number',
  boolean = 'boolean',
  /**
   * Any value: a schema with no `type`, a boolean schema, `x-stainless-any`, a multi-type schema, an
   * enum of mixed member types, or a recursive or self-referencing schema that is not a model (F7).
   */
  unknown = 'unknown',
  /**
   * A file: a `multipart/form-data` body property that is a string with `format: binary` or, in
   * OpenAPI 3.1, with `contentMediaType` (the 3.1 rule is stainlex's, F15), and the one parameter of
   * a binary request body (MB-3).
   */
  file = 'file',
}
