import type { IOpenApiSchema } from './i-openapi-schema.js';

/**
 * A path, query, header or cookie parameter of an operation.
 *
 * @remarks
 * `name` and `in` are optional because a parameter may be a bare `$ref` into
 * `components.parameters`, which this subset does not model.
 */
export interface IOpenApiParameter {
  $ref?: string;
  name?: string;
  /** `path`, `query`, `header` or `cookie`. */
  in?: string;
  required?: boolean;
  description?: string;
  schema?: IOpenApiSchema;
  /** Required in the method signature, without being enforced on the wire (F6). */
  'x-stainless-soft-required'?: boolean;
}
