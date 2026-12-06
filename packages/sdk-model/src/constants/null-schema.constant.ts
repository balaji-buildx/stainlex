import type { IJsonObject } from '@stainlex/config';
import type { IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

/**
 * Tells whether a union entry is `{type: 'null'}`, or 3.1's `{type: ['null']}`: it makes the union
 * nullable rather than being a variant.
 *
 * @param entry - one `oneOf` or `anyOf` entry, as written, typed or as the extension scan reads it.
 * @returns `true` for a null entry; a `$ref` never is one.
 */
export const isNullSchema = (entry: OpenApiSchemaNode | IJsonObject): boolean => {
  if (typeof entry === 'boolean' || entry.$ref !== undefined) {
    return false;
  }
  const { type } = entry;
  return type === 'null' || (Array.isArray(type) && type.length === 1 && type[0] === 'null');
};

/**
 * Reads the description of a nullable inline schema's one variant, for a schema that has a
 * description of its own: `anyOf` or `oneOf` of exactly one inline schema (no `$ref`) and a null
 * entry (432-D). Without a description of its own, the variant's is not read: no pin shows it.
 *
 * @param schema - the property's schema, as written.
 * @returns the variant's description; `null` for any other schema, a variant without one, or a
 *   schema with no description of its own.
 */
export const readNullableVariantDescription = (schema: IOpenApiSchema): string | null => {
  const variants = (schema.anyOf ?? schema.oneOf ?? []).filter((entry) => !isNullSchema(entry));
  const [variant] = variants;
  if (schema.description === undefined || variants.length !== 1 || typeof variant !== 'object') {
    return null;
  }
  return variant.$ref === undefined ? (variant.description ?? null) : null;
};

/**
 * Finds the `$ref` of a nullable reference: an `anyOf` or `oneOf` of exactly one `$ref` and one
 * null entry.
 *
 * @param schema - the property's schema, as written.
 * @returns the reference; `null` for any other schema.
 */
export const findNullableReference = (schema: IOpenApiSchema): string | null => {
  const entries = schema.anyOf ?? schema.oneOf ?? [];
  const references = entries.flatMap((entry) =>
    typeof entry !== 'boolean' && entry.$ref !== undefined ? [entry.$ref] : [],
  );
  const nullCount = entries.filter((entry) => isNullSchema(entry)).length;
  const [reference] = references;
  return entries.length === 2 && nullCount === 1 && reference !== undefined ? reference : null;
};
