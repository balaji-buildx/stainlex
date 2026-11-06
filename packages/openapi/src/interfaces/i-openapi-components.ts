import type { IOpenApiParameter } from './i-openapi-parameter.js';
import type { IOpenApiRequestBody } from './i-openapi-request-body.js';
import type { IOpenApiResponse } from './i-openapi-response.js';
import type { IOpenApiSchema } from './i-openapi-schema.js';
import type { IOpenApiSecurityScheme } from './i-openapi-security-scheme.js';

/**
 * The `components` object: the two maps stainlex reads.
 */
export interface IOpenApiComponents {
  schemas?: Record<string, IOpenApiSchema>;
  parameters?: Record<string, IOpenApiParameter>;
  requestBodies?: Record<string, IOpenApiRequestBody>;
  responses?: Record<string, IOpenApiResponse>;
  securitySchemes?: Record<string, IOpenApiSecurityScheme>;
}
