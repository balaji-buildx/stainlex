import type { JsonValue } from '@stainlex/config';

import type { IOpenApiSchema } from './i-openapi-schema.js';

/**
 * One media type entry of a request body or a response, such as `application/json`.
 */
export interface IOpenApiMediaType {
  schema?: IOpenApiSchema;
  /**
   * The languages that use this media type, and no others (F8). Plain JSON, because its shape is
   * checked where it is read.
   */
  'x-stainless-only'?: JsonValue;
}
