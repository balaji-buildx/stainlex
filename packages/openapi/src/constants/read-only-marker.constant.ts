import type { IJsonObject, JsonValue } from '@stainlex/config';

import type { IOpenApiSchema, OpenApiSchemaNode } from '../interfaces/i-openapi-schema.js';

/** Whether a schema node, typed or plain JSON, is an object rather than a boolean, `null` or a list. */
const isSchemaObject = (
  node: OpenApiSchemaNode | JsonValue | undefined,
): node is IOpenApiSchema | IJsonObject =>
  typeof node === 'object' && node !== null && !Array.isArray(node);

/** Whether an `allOf` value, typed or plain JSON, is a list of entries. */
const isEntryList = (
  value: OpenApiSchemaNode[] | JsonValue | undefined,
): value is OpenApiSchemaNode[] | readonly JsonValue[] => Array.isArray(value);

/**
 * Whether a property's schema marks it `readOnly` for a request (T3, ruling 2026-11-05): `readOnly:
 * true` written on the property's own schema (`{$ref: Id, readOnly: true}` included) or on one of its
 * `allOf` entries (`allOf: [{$ref: Id}, {readOnly: true}]`, or `allOf: [{$ref: Id, readOnly: true}]`):
 * wherever it is written beside the `$ref`. A `readOnly` reached only through a `$ref`'s target is not
 * read: a reused component (an `*_identifier` schema) marked `readOnly` for its responses must not
 * take a field out of every request that names it.
 *
 * @param node - the property's schema as written: a typed schema, or the bundled document's JSON.
 * @returns the reading the SDK model's request types and the mock spec's `required` lists share.
 * @remarks
 * The reading is stainlex's own, UNCONFIRMED against Stainless.
 */
export const isRequestReadOnly = (node: OpenApiSchemaNode | JsonValue | undefined): boolean => {
  if (!isSchemaObject(node)) {
    return false;
  }
  const entries = isEntryList(node.allOf) ? node.allOf : [];
  const isMarkedBeside = entries.some((entry) => isSchemaObject(entry) && entry.readOnly === true);
  return node.readOnly === true || isMarkedBeside;
};
