/**
 * One member of an `enum`: any JSON value, because OpenAPI allows object and array members.
 */
export type OpenApiEnumMember =
  string | number | boolean | null | OpenApiEnumMember[] | IOpenApiEnumObject;

/**
 * An object-valued `enum` member. An interface, because a type alias cannot refer to itself
 * through `Record`.
 */
export interface IOpenApiEnumObject {
  [key: string]: string | number | boolean | null | OpenApiEnumMember[] | IOpenApiEnumObject;
}

/**
 * A schema in a nested position: an `IOpenApiSchema`, or the boolean schema `true` ("anything") or
 * `false` ("nothing") that OpenAPI 3.1 allows.
 */
export type OpenApiSchemaNode = IOpenApiSchema | boolean;

/**
 * An OpenAPI schema object, as far as stainlex reads it.
 *
 * @remarks
 * A typed subset: keys stainlex does not read are still present at runtime (the document is a
 * spread copy of the parsed spec) but are not typed. Children are `IOpenApiSchema` themselves, so
 * a cycle is a graph edge, never an expansion: a `$ref` stays a string until the caller resolves it.
 */
export interface IOpenApiSchema {
  /** A reference such as `#/components/schemas/Account`. Never followed on read. */
  $ref?: string;
  /**
   * The JSON type. A 3.1 `[T, "null"]` is already normalised to `T` plus `nullable: true`, so an
   * array here is a genuine multi-type union (for example `[integer, number]`).
   */
  type?: string | string[];
  format?: string;
  /** `true` for a 3.0 `nullable: true` and for a normalised 3.1 `[T, "null"]` (F19). */
  nullable?: boolean;
  description?: string;
  enum?: OpenApiEnumMember[];
  required?: string[];
  properties?: Record<string, OpenApiSchemaNode>;
  items?: OpenApiSchemaNode;
  /** `true` or `false` is the boolean form; a schema types the extra properties. */
  additionalProperties?: OpenApiSchemaNode;
  /** Not supported: any value raises `Unsupported/PropertyNames`. */
  propertyNames?: OpenApiSchemaNode;
  allOf?: OpenApiSchemaNode[];
  anyOf?: OpenApiSchemaNode[];
  oneOf?: OpenApiSchemaNode[];
}
