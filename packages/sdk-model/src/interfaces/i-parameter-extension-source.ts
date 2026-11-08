import type { IOpenApiParameter, IOpenApiSchema } from '@stainlex/openapi';

/**
 * What `PropertyExtensionService.readParameterExtensions` reads a path, query, header or cookie
 * parameter's carried fields from (M2c task 115).
 */
export interface IParameterExtensionSource {
  /** The parameter, with its schema resolved to the one that types it. */
  parameter: IOpenApiParameter;
  /** The schema its schema's `$ref` chain ends at, or `null`. */
  resolved: IOpenApiSchema | null;
  /** Where the parameter is written, which locates findings about its own `deprecated`. */
  parameterPointer: string;
  /** Where the parameter's own schema is written. */
  schemaPointer: string;
}
