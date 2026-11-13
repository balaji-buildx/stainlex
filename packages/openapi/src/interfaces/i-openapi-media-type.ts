import type { JsonValue } from '@stainlex/config';

import type { IOpenApiEncoding } from './i-openapi-encoding.js';
import type { IOpenApiSchema } from './i-openapi-schema.js';

/**
 * One media type entry of a request body or a response, such as `application/json`.
 */
export interface IOpenApiMediaType {
  schema?: IOpenApiSchema;
  /**
   * What a multipart body says of each of its parts, by property name (OpenAPI 3.x Encoding
   * Object); only `contentType` is read (F15).
   */
  encoding?: Readonly<Record<string, IOpenApiEncoding>>;
  /**
   * The languages that use this media type, and no others (F8). Plain JSON, because its shape is
   * checked where it is read.
   */
  'x-stainless-only'?: JsonValue;
}
