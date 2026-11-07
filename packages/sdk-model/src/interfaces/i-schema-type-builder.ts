import type { IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

import type { ISchemaContext } from './i-schema-context.js';
import type { ISchemaWalk } from './i-schema-walk.js';
import type { ISpecContext } from './i-spec-context.js';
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
   * Follows a schema's bare `$ref` chain without reporting, as `TypeReferenceService.findSchema`
   * does: for a second read of a schema whose type build reports a dangling or looping reference.
   *
   * @param schema - a schema that may be a bare reference.
   * @param context - the spec.
   * @returns the first schema in the chain that is not a reference, or `null`.
   */
  findSchema(schema: IOpenApiSchema, context: ISpecContext): IOpenApiSchema | null;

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
   * Types an undeclared reference at this use, once `followUndeclared` has taken its hop: the target
   * expanded inline under the reference, made nullable by a `nullable` beside the `$ref`. When the
   * hop stopped at a cycle, the type is the recursion cut (`isRecursionCut`, ruling D1-a); when it
   * dangled, `unknown`. Both keep that `nullable`.
   *
   * @param node - the schema holding the `$ref`, with any `nullable` beside it.
   * @param target - what `followUndeclared` returned for it.
   * @param context - the build's schema context.
   * @param walk - the walk the reference is met in.
   * @returns the type.
   */
  expandUndeclared(
    node: IOpenApiSchema,
    target: IOpenApiSchema | null,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): TypeReference;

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
