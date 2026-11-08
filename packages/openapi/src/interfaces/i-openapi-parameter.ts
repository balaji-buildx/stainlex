import type { JsonValue } from '@stainlex/config';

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
  /** Marks the parameter deprecated (M2c task 115). */
  deprecated?: boolean;
  /** How the value is serialised: `form` by default for a query or cookie parameter, else `simple`. */
  style?: string;
  /** Whether an array or object is written as one entry per member (OpenAPI 3). */
  explode?: boolean;
  /** Whether reserved characters in a query value are left unencoded (OpenAPI 3). */
  allowReserved?: boolean;
  schema?: IOpenApiSchema;
  /** An example value of the parameter, which wins over its schema's example (M2c task 123). */
  example?: JsonValue;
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
  /** The message shown with `deprecated: true`; plain JSON, because its kind is checked where it is read. */
  'x-stainless-deprecation-message'?: JsonValue;
  /** A name the SDK gives the parameter in place of `name`, or `false` (F8, erratum 40-R1). */
  'x-stainless-param'?: JsonValue;
}
