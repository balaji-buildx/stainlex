import type { IOpenApiSchema } from '@stainlex/openapi';

/**
 * One object schema whose properties an envelope has: the envelope itself, or one of its inline or
 * undeclared `allOf` entries (F6).
 */
export interface IEnvelopePart {
  /** The object schema, resolved if it was a `$ref`. */
  schema: IOpenApiSchema;
  /** The JSON pointer segments of where it is written, which locate its properties' findings. */
  location: readonly string[];
}
