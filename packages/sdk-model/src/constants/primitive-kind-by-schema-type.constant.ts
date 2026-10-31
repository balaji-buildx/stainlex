import { PrimitiveKind } from '../enums/primitive-kind.enum.js';

/**
 * The scalar each JSON Schema `type` names.
 *
 * @remarks
 * Shared by plain scalars and enums, so a `type` reads the same wherever it sits. A multi-type
 * union such as `[integer, number]` names no single scalar and is not in the map.
 */
export const primitiveKindBySchemaType: ReadonlyMap<string, PrimitiveKind> = new Map([
  ['string', PrimitiveKind.string],
  ['integer', PrimitiveKind.integer],
  ['number', PrimitiveKind.number],
  ['boolean', PrimitiveKind.boolean],
]);
