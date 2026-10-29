import type { IOpenApiSchema } from './i-openapi-schema.js';
import type { IOpenApiSecurityScheme } from './i-openapi-security-scheme.js';

/**
 * The `components` object: the two maps stainlex reads.
 */
export interface IOpenApiComponents {
  schemas?: Record<string, IOpenApiSchema>;
  securitySchemes?: Record<string, IOpenApiSecurityScheme>;
}
