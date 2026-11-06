import type { IOpenApiSchema } from '@stainlex/openapi';

import type { ISchemaContext } from './i-schema-context.js';

/**
 * One walk over a multipart body's schemas, through every `$ref`, looking for one kind of schema
 * (F15): a `format: binary` that is not a string, or a declared model that holds a file.
 *
 * @remarks
 * `IUploadSchemaWalk` is an unconfirmed name (M2b task 67, fix round 1).
 */
export interface IUploadSchemaWalk {
  /** The spec, the declared models by reference and by `deduplicate` pointer, and the spec version. */
  context: ISchemaContext;
  /** The `$ref`s followed so far, so a recursive schema is walked once. */
  followedReferences: Set<string>;
  /**
   * Tells whether one schema is what the walk looks for.
   *
   * @param schema - the schema as the spec writes it there, a `$ref` included.
   * @param jsonPointer - where it sits.
   * @returns the pointer to report, or `null` to walk on.
   */
  findAt: (schema: IOpenApiSchema, jsonPointer: string) => string | null;
}
