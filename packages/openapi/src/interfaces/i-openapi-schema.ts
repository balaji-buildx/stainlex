import type { JsonValue } from '@stainlex/config';

import type { IOpenApiDiscriminator } from './i-openapi-discriminator.js';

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
  /** How a `oneOf` or `anyOf` picks its variant at runtime. */
  discriminator?: IOpenApiDiscriminator;
  /** The schema's title, which can name a union variant (F7). */
  title?: string;
  /** A 3.1 `const`: the one value the schema allows. */
  const?: OpenApiEnumMember;
  minimum?: number;
  maximum?: number;
  /** A 3.0 boolean, which makes `minimum` exclusive, or a 3.1 number, the exclusive bound itself. */
  exclusiveMinimum?: boolean | number;
  /** A 3.0 boolean, which makes `maximum` exclusive, or a 3.1 number, the exclusive bound itself. */
  exclusiveMaximum?: boolean | number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  minItems?: number;
  maxItems?: number;
  /** Names the schema when it is a union variant (F8). */
  'x-stainless-variantName'?: string;
  /** Gives enum members names: each key is a member's name, its value the member (F8). */
  'x-stainless-renameMap'?: Record<string, OpenApiEnumMember>;
  /** Parallel to `enum`: `false`, or `true` or a message to deprecate that member (F8). */
  'x-stainless-enum-deprecations'?: Array<boolean | string>;
  /** `true` promises a one-member enum never grows (F8). */
  'x-stainless-const'?: boolean;
  /** `true` confirms an untyped schema means any JSON value (F8). */
  'x-stainless-any'?: boolean;
  /** Marks the schema deprecated; on a declared model, so is the model (F7). */
  deprecated?: boolean;
  /**
   * Declares the schema a model: `<resource>.<model>`, or an object with that `path` and any model
   * config key (F8). Typed as plain JSON because it is untrusted: its shape is checked where it is
   * read, into an `IOpenApiModelExtension`.
   */
  'x-stainless-model'?: JsonValue;
  /** Leaves the schema out of every SDK (`true`), or out of the listed languages (F8). */
  'x-stainless-skip'?: boolean | string[];
  /** Keeps the schema from becoming a named model, in every language or the listed ones (F8). */
  'x-stainless-model-skip'?: boolean | string[];
  /** Makes the schema a named model only in the listed languages (F8). */
  'x-stainless-model-only'?: string[];
  /** The deprecation message of a deprecated schema (F8). */
  'x-stainless-deprecation-message'?: string;
  /** On a request body's schema: a name for its params type, or `false` for none (F8). */
  'x-stainless-param'?: string | boolean;
  /** Parallel to `enum`: each member's description (S11). */
  'x-enum-descriptions'?: string[];
}
