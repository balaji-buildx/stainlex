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
 * Tells whether a schema is itself nullable: `nullable: true`, a 3.1 `type` list holding `'null'`,
 * or a `oneOf` or `anyOf` with a null entry.
 *
 * @param schema - the schema, as the spec writes it.
 * @returns `true` for a nullable schema.
 * @remarks
 * A component that is itself nullable, and used only as object properties, is declared without
 * `null`, and each property takes it (parity round 5, task ants5; `nullable-component.constant.ts`): AN 0.85.0 writes `type BetaIterationsUsage = Array<…>` with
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
