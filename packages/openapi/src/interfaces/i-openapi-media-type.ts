import type { IOpenApiSchema } from './i-openapi-schema.js';

/**
 * One media type entry of a request body or a response, such as `application/json`.
 */
export interface IOpenApiMediaType {
  schema?: IOpenApiSchema;
}
