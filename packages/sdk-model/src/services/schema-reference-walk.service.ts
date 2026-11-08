import type {
  IOpenApiSchema,
  ReferenceResolverService,
  SpecPointerService,
} from '@stainlex/openapi';

import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISchemaWalk } from '../interfaces/i-schema-walk.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';

import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/**
 * Walks `$ref`s for the type builder (F7): follows a chain of references, takes one hop along an
 * undeclared reference while stopping a cycle, and tracks where a walk is and which references it
 * is expanding.
 *
 * @remarks
 * Every `$ref` reached goes through `ReferenceResolverService`, so a dangling one is reported as
 * `OAS/ReferenceNotFound` (F1). A schema that is its own `$ref` is `Schema/DirectlyReferencesSelf`;
 * a longer loop is `Schema/RecursiveMustBeModel`. `TypeReferenceService` builds the types on top
 * of this and hands these steps to the services that type a schema's parts.
 */
export class SchemaReferenceWalkService {
  /**
   * @param referenceResolverService - resolves a `$ref` one hop, reporting one that dangles.
   * @param schemaDiagnosticService - raises the loop findings and writes a reference's pointer.
   * @param specPointerService - writes the pointer of each child schema walked.
   */
  constructor(
    private readonly referenceResolverService: ReferenceResolverService,
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Follows a schema's `$ref` chain to the schema at its end.
   *
   * @param schema - a schema that may be a bare reference, possibly to another bare reference.
   * @param context - the spec and the collector, which receives each dangling reference and each
   *   loop: `Schema/DirectlyReferencesSelf` for a schema that is its own `$ref`,
   *   `Schema/RecursiveMustBeModel` for a longer one.
   * @returns the first schema in the chain that is not a reference, or `null` when a hop dangles or
   *   the chain loops back on itself.
   * @remarks
   * Declared models are not a stopping point here: this reads a schema's own content (a request
   * body's properties, a model's definition), not the type a use of it should name.
   */
  resolveSchema(schema: IOpenApiSchema, context: ISpecContext): IOpenApiSchema | null {
    return this.followReferences(schema, context, true);
  }

  /**
   * Follows a schema's `$ref` chain as `resolveSchema` does, without reporting anything: for a
   * second read of a schema whose type build reports a dangling or looping reference.
   *
   * @param schema - a schema that may be a bare reference.
   * @param context - the spec.
   * @returns the first schema in the chain that is not a reference, or `null`.
   */
  findSchema(schema: IOpenApiSchema, context: ISpecContext): IOpenApiSchema | null {
    return this.followReferences(schema, context, false);
  }

  /**
   * Follows a `$ref` chain to the first schema that is not a reference.
   *
   * @param isReported - whether a dangling hop and a loop are reported.
   */
  private followReferences(
    schema: IOpenApiSchema,
    context: ISpecContext,
    isReported: boolean,
  ): IOpenApiSchema | null {
    const followedReferences: string[] = [];
    let current: IOpenApiSchema | null = schema;
    while (current?.$ref !== undefined) {
      const reference: string = current.$ref;
      if (followedReferences.includes(reference)) {
        if (isReported) {
          const isDirect = reference === followedReferences.at(-1);
          this.schemaDiagnosticService.reportLoop(context, reference, isDirect);
        }
        return null;
      }
      current = isReported
        ? this.referenceResolverService.resolve(context.spec, reference, context.collector)
        : this.referenceResolverService.lookUp(context.spec, reference);
      followedReferences.push(reference);
    }
    return current;
  }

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
  ): IOpenApiSchema | null {
    if (walk.expandingReferences.includes(reference)) {
      this.schemaDiagnosticService.reportLoop(context, reference, false);
      return null;
    }
    const target = this.referenceResolverService.resolve(
      context.spec,
      reference,
      context.collector,
    );
    if (target?.$ref === reference) {
      this.schemaDiagnosticService.reportLoop(context, reference, true);
      return null;
    }
    return target;
  }

  /**
   * Starts the walk inside the schema an undeclared reference points at.
   *
   * @param reference - the `$ref` being expanded.
   * @param walk - the walk the reference is met in.
   * @returns a walk at the referenced schema, with the reference being expanded.
   */
  enterReference(reference: string, walk: ISchemaWalk): ISchemaWalk {
    return {
      jsonPointer: this.schemaDiagnosticService.toSchemaPointer(reference),
      expandingReferences: [...walk.expandingReferences, reference],
    };
  }

  /**
   * Steps a walk into a child of the current schema.
   *
   * @param walk - the current walk.
   * @param keys - the child's keys below the current schema, for example `properties`, `id`.
   * @returns the child's walk.
   */
  enterChild(walk: ISchemaWalk, ...keys: readonly string[]): ISchemaWalk {
    const jsonPointer = keys.reduce(
      (pointer, key) => this.specPointerService.childOf(pointer, key),
      walk.jsonPointer,
    );
    return { ...walk, jsonPointer };
  }

  /**
   * Starts a walk at the root of a schema.
   *
   * @param location - the JSON pointer segments of where the schema sits.
   * @returns a walk at that pointer, expanding no reference.
   */
  startWalk(location: readonly string[]): ISchemaWalk {
    return { jsonPointer: this.specPointerService.format(location), expandingReferences: [] };
  }
}
