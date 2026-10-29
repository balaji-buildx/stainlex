import type { IOpenApiMediaType } from './i-openapi-media-type.js';

/**
 * One response of an operation, keyed by media type.
 */
export interface IOpenApiResponse {
  $ref?: string;
  description?: string;
  content?: Record<string, IOpenApiMediaType>;
}
