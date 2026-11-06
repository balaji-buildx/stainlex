/**
 * A place in an OpenAPI document where F8's catalogue allows an `x-stainless-*` extension.
 *
 * @remarks
 * A node can hold several placements at once: an enum property is a `property`, a `schema` and an
 * `enumSchema`. An extension is misplaced only when none of its placements is one of the node's.
 */
export enum ExtensionPlacement {
  /** An operation object. */
  operation = 'operation',
  /** Any schema object. */
  schema = 'schema',
  /** A schema that is a property of an object schema. */
  property = 'property',
  /** A parameter object, in an operation, a path item or `components.parameters`. */
  parameter = 'parameter',
  /** The schema of a request body's media type, or a component schema such a media type references. */
  requestBodySchema = 'requestBodySchema',
  /**
   * A parameter's own schema, or the `x-stainless-override-schema` that replaces it: where
   * Anthropic's spec writes `x-stainless-param` (erratum 40-R1). A component schema it `$ref`s is not.
   */
  parameterSchema = 'parameterSchema',
  /** A media type object. */
  mediaType = 'mediaType',
  /** A schema with an `enum`. */
  enumSchema = 'enumSchema',
  /** A schema whose `enum` holds one value. */
  singleValueEnum = 'singleValueEnum',
  /** A schema that is an item of a `oneOf` or `anyOf`. */
  unionVariant = 'unionVariant',
  /** A property whose schema is an array. */
  arrayProperty = 'arrayProperty',
  /** A property of a pagination response (UNCONFIRMED: any property qualifies, see `ExtensionScanService`). */
  paginationProperty = 'paginationProperty',
  /** An entry of `components.securitySchemes`. */
  securityScheme = 'securityScheme',
}
