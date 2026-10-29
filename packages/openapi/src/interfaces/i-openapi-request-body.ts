import type { IOpenApiMediaType } from './i-openapi-media-type.js';

/**
 * The request body of an operation, keyed by media type.
 */
export interface IOpenApiRequestBody {
  $ref?: string;
  description?: string;
  required?: boolean;
  content?: Record<string, IOpenApiMediaType>;
}
