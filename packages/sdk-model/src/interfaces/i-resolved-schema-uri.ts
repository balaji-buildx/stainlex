import type { IOpenApiSchema } from '@stainlex/openapi';

/**
 * The schema a `websocket` method's schema URI names, found in the spec (F14).
 */
export interface IResolvedSchemaUri {
  /** The schema at the end of the reference's `$ref` chain. */
  schema: IOpenApiSchema;
  /** The JSON pointer of the reference, for example `/components/schemas/ClientEvent`. */
  jsonPointer: string;
}
