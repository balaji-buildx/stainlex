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

/**
 * Whether a `not` is the one form stainlex models (T6): a non-empty `required` list, with at most
 * `type: object`, `properties`, `description` and `title` beside it. Such a `not` forbids the listed
 * properties from all being present at once. Any other form raises `Unsupported/NotKeyword`.
 *
 * @param node - the `not` schema as written.
 * @returns the narrowing.
 * @remarks
 * The reading is stainlex's own, UNCONFIRMED against Stainless: no source says how Stainless reads
 * `not`.
 */
export const isForbiddenPropertySet = (node: OpenApiSchemaNode): node is IOpenApiSchema =>
  typeof node !== 'boolean' &&
  (node.required?.length ?? 0) > 0 &&
  (node.type === undefined || node.type === 'object') &&
  Object.keys(node).every((key) => forbiddenPropertySetKeys.includes(key));
