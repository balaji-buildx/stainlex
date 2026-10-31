import type { IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

import type { ISchemaContext } from './i-schema-context.js';
import type { ISchemaWalk } from './i-schema-walk.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * The recursive half of typing a schema, handed to the services that type a schema's parts (an
 * object's `allOf`, a union's entries) so they can type each part without depending on the service
 * that depends on them.
 *
 * @remarks
 * `TypeReferenceService` implements it and passes itself per call, so the services never form a
 * construction cycle.
 */
export interface ISchemaTypeBuilder {
  /**
   * Types a schema met during a walk.
   *
   * @param node - the schema; `undefined` or a boolean schema is `unknown`.
   * @param context - the build's schema context.
   * @param walk - where the schema sits and the references being expanded around it.
   * @returns its type.
   */
  buildType(
    node: OpenApiSchemaNode | undefined,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): TypeReference;

  /**
   * Takes one hop along an undeclared reference, stopping a cycle.
   *
   * @param reference - the `$ref`.
   * @param context - the build's schema context.
   * @param walk - the walk the reference is met in.
   * @returns the schema it points at, or `null` when it loops or dangles (both reported).
   */
  followUndeclared(
    reference: string,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): IOpenApiSchema | null;

  /**
   * Starts the walk inside the schema an undeclared reference points at.
   *
   * @param reference - the `$ref` being expanded.
   * @param walk - the walk the reference is met in.
   * @returns a walk at the referenced schema, with the reference being expanded.
   */
  enterReference(reference: string, walk: ISchemaWalk): ISchemaWalk;

  /**
   * Steps a walk into a child of the current schema.
   *
   * @param walk - the current walk.
   * @param keys - the child's keys below the current schema, for example `properties`, `id`.
   * @returns the child's walk.
   */
  enterChild(walk: ISchemaWalk, ...keys: readonly string[]): ISchemaWalk;
}
