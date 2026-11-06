import type { IOpenApiSchema } from './i-openapi-schema.js';

/**
 * A `not` schema that is a forbidden set (T6): it lists at least one `required` name.
 */
export interface IForbiddenPropertySetSchema extends IOpenApiSchema {
  /** The properties that must not all be present at once. */
  required: string[];
}
