import type { OpenApiSchemaNode } from '@stainlex/openapi';

/**
 * Tells whether a union entry is `{type: 'null'}`, or 3.1's `{type: ['null']}`: it makes the union
 * nullable rather than being a variant.
 *
 * @param entry - one `oneOf` or `anyOf` entry, as written.
 * @returns `true` for a null entry; a `$ref` never is one.
 */
export const isNullSchema = (entry: OpenApiSchemaNode): boolean => {
  if (typeof entry === 'boolean' || entry.$ref !== undefined) {
    return false;
  }
  const { type } = entry;
  return type === 'null' || (Array.isArray(type) && type.length === 1 && type[0] === 'null');
};
