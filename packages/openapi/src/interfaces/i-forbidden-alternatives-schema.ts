import type { IForbiddenPropertySetSchema } from './i-forbidden-property-set-schema.js';
import type { IOpenApiSchema } from './i-openapi-schema.js';

/**
 * A `not` schema whose body is an `anyOf` of forbidden sets (T6, 2026-11-06).
 */
export interface IForbiddenAlternativesSchema extends IOpenApiSchema {
  /** The forbidden sets, each of which the value must avoid. */
  anyOf: IForbiddenPropertySetSchema[];
}
