import type { IJsonObject } from '@stainlex/config';
import type { IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';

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
 * Tells whether a schema is itself nullable: `nullable: true`, a 3.1 `type` list holding `'null'`,
 * or a `oneOf` or `anyOf` with a null entry.
 *
 * @param schema - the schema, as the spec writes it.
 * @returns `true` for a nullable schema.
 * @remarks
 * A component that is itself nullable is declared without `null`, and each property that `$ref`s it
 * takes `null` (parity round 5, task ants5); other positions are UNCONFIRMED and keep the reference as
 * written: AN 0.85.0 writes `type BetaIterationsUsage = Array<…>` with
 * `iterations: BetaIterationsUsage | null` (`src/resources/beta/messages/messages.ts:1163,1572`),
 * hypeman-ts `interface GPUResourceStatus` with `gpu?: GPUResourceStatus | null`
 * (`src/resources/resources.ts:88,299`), anthropic-sdk-python 0.90.0 `BetaIterationsUsage =
 * List[…]` with `Optional[BetaIterationsUsage]`, and hypeman-go `api:"nullable"` at the use.
 */
export const isNullableSchema = (schema: IOpenApiSchema): boolean => {
  const { type } = schema;
  return (
    schema.nullable === true ||
    (Array.isArray(type) && type.includes('null')) ||
    [...(schema.oneOf ?? []), ...(schema.anyOf ?? [])].some(isNullSchema)
  );
};

/**
 * Makes a property that `$ref`s a component that is itself nullable take the `null` its model's
 * declaration leaves out (`ModelDefinitionService.buildFields`).
 *
 * @param type - the property's type.
 * @param target - the schema at the end of the property's `$ref` chain, or `null` for a property
 *   that is no `$ref`.
 * @returns the type, nullable when it names a model whose schema is nullable.
 * @remarks
 * Only a property use takes it, the one position the four pins show (AN, hypeman-ts,
 * anthropic-sdk-python, hypeman-go; typescript output observed 2, AN-M7 9). A response, a union
 * variant or an array item keeps the reference as written: what Stainless writes there is
 * UNCONFIRMED (parity round 5, fix round 1).
 */
export const applyComponentNullability = (
  type: TypeReference,
  target: IOpenApiSchema | null,
): TypeReference =>
  type.kind === TypeReferenceKind.model && target !== null && isNullableSchema(target)
    ? { ...type, isNullable: true }
    : type;
