import type { IOpenApiMediaType } from './i-openapi-media-type.js';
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
  /**
   * The parameter's value by media type, which OpenAPI 3 allows in place of `schema` for a
   * parameter serialised as, for example, JSON. It has one entry.
   */
  content?: Record<string, IOpenApiMediaType>;
  /** Required in the method signature, without being enforced on the wire (F6). */
  'x-stainless-soft-required'?: boolean;
  /** Sends the schema's `default` when the caller omits the value (F8, F19). */
  'x-stainless-useDefault'?: boolean;
  /** Marks the parameter's object schema as deliberately empty, not unknown (F8, F19). */
  'x-stainless-empty-object'?: boolean;
}
