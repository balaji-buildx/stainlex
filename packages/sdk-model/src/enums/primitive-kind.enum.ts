/**
 * A scalar type in the SDK model: the JSON types a client option or a schema can have.
 */
export enum PrimitiveKind {
  string = 'string',
  integer = 'integer',
  number = 'number',
  boolean = 'boolean',
  /**
   * Any value: a schema with no `type`, a boolean schema, a union or composition the M0 SDK model
   * does not resolve yet (F7), or a reference cycle through an undeclared schema.
   */
  unknown = 'unknown',
}
