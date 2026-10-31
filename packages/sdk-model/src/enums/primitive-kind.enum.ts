/**
 * A scalar type in the SDK model: the JSON types a client option or a schema can have.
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
}
