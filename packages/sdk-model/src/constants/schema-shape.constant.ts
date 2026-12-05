import type { IOpenApiSchema } from '@stainlex/openapi';

/** The object keywords that name a schema's fields: `properties` and `additionalProperties`. */
export const fieldKeywords = ['properties', 'additionalProperties'] as const;

/**
 * Whether a schema has fields of its own: `properties` or `additionalProperties`.
 *
 * @param schema - the schema.
 * @returns `true` when it declares either.
 */
export const hasOwnFields = (schema: IOpenApiSchema): boolean =>
  fieldKeywords.some((keyword) => schema[keyword] !== undefined);

/**
 * Whether a schema is only a `oneOf` or `anyOf`: one with fields or an `allOf` beside it is an
 * object that composes the union instead.
 *
 * @param schema - the schema.
 * @returns `true` for a union and nothing beside it.
 */
export const isPureUnion = (schema: IOpenApiSchema): boolean => {
  const hasUnion = schema.oneOf !== undefined || schema.anyOf !== undefined;
  return hasUnion && schema.allOf === undefined && !hasOwnFields(schema);
};

/**
 * Whether a schema is one `allOf` entry and nothing that would add fields or a union beside it.
 *
 * @param schema - the schema.
 * @returns `true` for a lone `allOf` entry.
 */
export const isLoneAllOf = (schema: IOpenApiSchema): boolean => {
  const hasUnion = schema.oneOf !== undefined || schema.anyOf !== undefined;
  return schema.allOf?.length === 1 && !hasUnion && !hasOwnFields(schema);
};

/**
 * Whether a schema is typed as an object: `type: object`, an `allOf`, fields of its own, or
 * `x-stainless-empty-object` without a `type` (F8, F19), and not an array or a bare `oneOf` /
 * `anyOf`. The one classification the type builder, the body parameters and envelope unwrapping
 * share (F6, F7).
 *
 * Fields beside `type: string` do not make an object: the schema follows its `type` and
 * `PrimitiveModelService` reports the fields as `Schema/KeywordIgnoredForType` (T18, ruling
 * 2026-11-06; stainlex's own rule, UNCONFIRMED against Stainless).
 *
 * @param schema - the schema, already resolved if it was a `$ref`.
 * @returns whether it is an object, possibly one whose fields cannot all be named.
 */
export const isObjectSchema = (schema: IOpenApiSchema): boolean => {
  if (schema.type === 'array' || isPureUnion(schema)) {
    return false;
  }
  return (
    schema.type === 'object' ||
    schema.allOf !== undefined ||
    (hasOwnFields(schema) && schema.type !== 'string') ||
    (schema['x-stainless-empty-object'] === true && schema.type === undefined)
  );
};

/**
 * Whether the normalizer may share a referenced schema as one type (V2) or warn of its copies (V1):
 * an object (`isObjectSchema`) with `properties` that is not `x-stainless-any`.
 *
 * @param schema - the schema a `$ref` points at.
 * @returns `true` for such an object; `false` for any other schema, a `type: string` that lists
 *   `properties` among them, which is typed as a string (T18, D5 review M6).
 */
export const isShareableSchema = (schema: IOpenApiSchema): boolean =>
  schema.properties !== undefined && isObjectSchema(schema) && schema['x-stainless-any'] !== true;

/** The `format` that marks a string as raw bytes (F15). */
export const binaryFormat = 'binary';

/** The `openapi` version prefix of the specs whose `contentMediaType` marks a file (F15). */
export const openApi31Prefix = '3.1';

/**
 * Whether a schema is a file when it sits in a `multipart/form-data` body: a `type: string` with
 * `format: binary`, or, in an OpenAPI 3.1 spec, with `contentMediaType` (F15; the 3.1 rule is
 * stainlex's, Stainless's handling of it is UNCONFIRMED). OpenAPI 3.0 has no `contentMediaType`, so
 * there the keyword changes nothing.
 *
 * @param schema - the schema, already resolved if it was a `$ref`.
 * @param isOpenApi31 - whether the spec is OpenAPI 3.1 (`openapi` starts `3.1`).
 * @returns `true` for such a string; `false` for any other schema.
 */
export const isFileSchema = (schema: IOpenApiSchema, isOpenApi31: boolean): boolean =>
  schema.type === 'string' &&
  (schema.format === binaryFormat || (isOpenApi31 && schema.contentMediaType !== undefined));

/**
 * Whether a schema may be a string, read as `IMethodModel.isResponseSchemaMaybeString` says: it
 * states `type: string`, or is a `$ref` or a composition, which is not followed (moved out of
 * `MethodBindingService` in task 639, unchanged).
 *
 * @param schema - the success response's schema, or `null` when it has none.
 * @returns whether it may be a string.
 */
export const isSchemaMaybeString = (schema: IOpenApiSchema | null): boolean => {
  if (schema === null) {
    return false;
  }
  const isUnfollowed = [schema.$ref, schema.allOf, schema.anyOf, schema.oneOf].some(
    (part) => part !== undefined,
  );
  return isUnfollowed || [schema.type ?? []].flat().includes('string');
};
