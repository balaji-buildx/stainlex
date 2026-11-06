import type { IForbiddenAlternativesSchema } from '../interfaces/i-forbidden-alternatives-schema.js';
import type { IForbiddenPropertySetSchema } from '../interfaces/i-forbidden-property-set-schema.js';
import type { IOpenApiSchema, OpenApiSchemaNode } from '../interfaces/i-openapi-schema.js';

/**
 * The keys a modelled `not` may hold besides `required`. Its `properties` may narrow what it forbids
 * (`not: {required: [a, b], properties: {a: {enum: [false]}}}` forbids only a disabled `a` beside
 * `b`), but leaving one of the `required` names out of the value satisfies the `not` whatever they
 * say, so the reading is conservative: it may leave out, or refuse, more than the spec needs.
 */
const forbiddenPropertySetKeys: readonly string[] = [
  'required',
  'type',
  'properties',
  'description',
  'title',
];

/** The keys a modelled `not` of alternatives may hold besides `anyOf`. */
const forbiddenAlternativesKeys: readonly string[] = ['anyOf', 'type', 'description', 'title'];

/**
 * Whether a `not` is a forbidden set (T6): a non-empty `required` list, with at most `type: object`,
 * `properties`, `description` and `title` beside it. Such a `not` forbids the listed properties from
 * all being present at once.
 *
 * @param node - the `not` schema as written.
 * @returns the narrowing.
 */
const isForbiddenPropertySet = (node: OpenApiSchemaNode): node is IForbiddenPropertySetSchema =>
  typeof node !== 'boolean' &&
  node.required !== undefined &&
  node.required.length > 0 &&
  (node.type === undefined || node.type === 'object') &&
  Object.keys(node).every((key) => forbiddenPropertySetKeys.includes(key));

/**
 * Whether a `not` is an `anyOf` of forbidden sets, with at most `type: object`, `description` and
 * `title` beside it.
 *
 * @param node - the `not` schema as written.
 * @returns the narrowing.
 */
const isForbiddenAlternatives = (node: IOpenApiSchema): node is IForbiddenAlternativesSchema =>
  node.anyOf !== undefined &&
  node.anyOf.length > 0 &&
  (node.type === undefined || node.type === 'object') &&
  Object.keys(node).every((key) => forbiddenAlternativesKeys.includes(key)) &&
  node.anyOf.every(isForbiddenPropertySet);

/**
 * Reads a `not` into the sets of properties it forbids from all being present at once (T6,
 * 2026-11-06 ruling). Two forms are modelled: a forbidden set (`not: {required: [a, b]}`) gives one
 * set, and a `not` whose body is an `anyOf` of forbidden sets gives one set per entry, because
 * `not (A or B)` is `not A and not B`. Any other `not` raises `Unsupported/NotKeyword` and gives none.
 *
 * @param node - the `not` schema as written.
 * @returns the forbidden sets, in spec order; empty when the `not` is not modelled.
 * @remarks
 * Only `anyOf`: a `not` of a `oneOf` allows both alternatives together, a different meaning, and
 * an `allOf` is not modelled. The reading is stainlex's own, UNCONFIRMED against Stainless: no source
 * says how Stainless reads `not`.
 */
export const listForbiddenPropertySets = (node: OpenApiSchemaNode): string[][] => {
  if (typeof node === 'boolean') {
    return [];
  }
  if (isForbiddenPropertySet(node)) {
    return [node.required];
  }
  return isForbiddenAlternatives(node) ? node.anyOf.map(({ required }) => required) : [];
};
