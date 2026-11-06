import type { IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IArrayTypeReference } from '../interfaces/i-array-type-reference.js';
import type { IModelTypeReference } from '../interfaces/i-model-type-reference.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISchemaTypeBuilder } from '../interfaces/i-schema-type-builder.js';
import type { ISchemaWalk } from '../interfaces/i-schema-walk.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { ITypeReferenceParts } from '../interfaces/i-type-reference-parts.js';

/**
 * Turns spec schemas into SDK-model type references (F7): the one place a schema walk recurses.
 *
 * @remarks
 * - Every `$ref` reached goes through `ReferenceResolverService`, so a dangling one is reported as
 *   `OAS/ReferenceNotFound` rather than silently becoming a hole in the SDK (F1). A reference to a
 *   declared model becomes a model reference without being opened, so models are shared. A chain of
 *   references is followed hop by hop. A schema a model's `deduplicate` lists is that model where it
 *   is written inline too. An undeclared reference is expanded inline; one met again
 *   while it is still being expanded is a recursive schema that is not a model,
 *   `Schema/RecursiveMustBeModel`, and a schema that is its own `$ref` is
 *   `Schema/DirectlyReferencesSelf`. Both are ignored: their type is `unknown`, the first marked
 *   `isRecursionCut` (ruling D1-a), where a test value has no valid derivation.
 * - `x-stainless-any` makes a schema `unknown` and silences `Schema/ObjectHasNoProperties`, which a
 *   bare `{}` and an object schema with no properties raise.
 * - A `const` or an `enum` is typed by `EnumModelService`; `oneOf` and `anyOf` by
 *   `UnionModelService`; an object and its `allOf` by `ObjectModelService`. Those take this service
 *   as their `ISchemaTypeBuilder` per call, so none of them depends on it.
 * - A single `allOf` entry with no properties beside it is that entry's type, made nullable by the
 *   outer schema (UNCONFIRMED, D38: the common "`$ref` with a description" wrapper). The scalar
 *   keywords and the `required` beside it apply to that type (T2, `ObjectModelService.buildLoneAllOf`). A `required` beside a `oneOf` or
 *   `anyOf` applies to every object variant, or to the one entry it collapses to (T2).
 * - Under normalizer V2 a `$ref`'d object schema that is not a model is one shared type, named by
 *   `NormalizerService` at each use; under V1 it is expanded at each use, with
 *   `Schema/NormalizerV1Difference` (D34, D42). The root of a method's or model's type and an
 *   `allOf` entry are never shared: one keeps its inferred name, the other is merged.
 * - Scalars are typed by `PrimitiveModelService`, with `format` and their value constraints;
 *   arrays carry `minItems` and `maxItems`.
 */
export class TypeReferenceService implements ISchemaTypeBuilder {
  /**
   * @param parts - the reference resolver, the pointer service, the schema diagnostics and the enum,
   *   union and object services.
   */
  constructor(private readonly parts: ITypeReferenceParts) {}

  /**
   * Builds the type reference of one schema.
   *
   * @param node - the schema, a 3.1 boolean schema, or `undefined` when the spec gives none.
   * @param context - the spec, the collector, the declared models and the variant-naming order.
   * @param location - the JSON pointer segments of where the schema sits, which locate its findings.
   * @returns the type reference. A missing, boolean or unresolvable schema is `unknown`.
   */
  buildTypeReference(
    node: OpenApiSchemaNode | undefined,
    context: ISchemaContext,
    location: readonly string[],
  ): TypeReference {
    const walk = this.startWalk(location);
    if (node !== undefined && typeof node !== 'boolean' && node.$ref !== undefined) {
      const type = this.buildFromReference(node, context, walk, false);
      return this.parts.schemaExtensionService.applySchemaExtensions(
        type,
        node,
        walk.jsonPointer,
        context,
      );
    }
    return this.buildType(node, context, walk);
  }

  /**
   * Builds an object schema as an object, with its `allOf` merged in.
   *
   * @param schema - the object schema, already resolved if it was a `$ref`.
   * @param context - the spec, the collector, the declared models and the variant-naming order.
   * @param location - the JSON pointer segments of where the schema sits.
   * @param written - the schema as the spec writes it there, which may be a `$ref` to `schema`.
   * @returns its properties in spec order, its extra-properties type and its composed models.
   * @remarks
   * Only a request body's fields are read this way, so its type carries nothing. When the body is
   * a declared model's schema (a `$ref` to it, possibly through bare `$ref`s), the model carries the
   * schema's own `x-stainless-naming`; any other body's is reported as not honoured rather than
   * dropped (P1), at the component a `$ref` names.
   */
  buildObject(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    location: readonly string[],
    written: IOpenApiSchema,
  ): IObjectTypeReference {
    const walk = this.startWalk(location);
    const pointer = this.findUncarriedPointer(written, walk.jsonPointer, context);
    if (pointer !== null) {
      this.parts.schemaExtensionService.reportUncarriedNamingOverrides(schema, pointer, context);
    }
    return this.parts.objectModelService.buildObject(schema, context, walk, this);
  }

  /**
   * Finds where a body schema's uncarried `x-stainless-naming` is written, following its chain of
   * bare `$ref`s without reporting, as `findSchema` reads.
   *
   * @param schema - the body schema as written.
   * @param jsonPointer - where it is written.
   * @param context - the spec and the declared models.
   * @returns `null` when the chain reaches a declared model, which carries the overrides; else the
   *   pointer of the component at the chain's end, which holds them, or `jsonPointer` when the
   *   schema is no `$ref`, so the finding points at a node that exists.
   */
  private findUncarriedPointer(
    schema: IOpenApiSchema,
    jsonPointer: string,
    context: ISchemaContext,
  ): string | null {
    const followedReferences: string[] = [];
    let pointer = jsonPointer;
    let current: IOpenApiSchema | null = schema;
    while (current?.$ref !== undefined && !followedReferences.includes(current.$ref)) {
      if (context.modelNamesByReference.has(current.$ref)) {
        return null;
      }
      followedReferences.push(current.$ref);
      pointer = this.parts.schemaDiagnosticService.toSchemaPointer(current.$ref);
      current = this.parts.referenceResolverService.lookUp(context.spec, current.$ref);
    }
    return pointer;
  }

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
          this.parts.schemaDiagnosticService.reportLoop(context, reference, isDirect);
        }
        return null;
      }
      current = isReported
        ? this.parts.referenceResolverService.resolve(context.spec, reference, context.collector)
        : this.parts.referenceResolverService.lookUp(context.spec, reference);
      followedReferences.push(reference);
    }
    return current;
  }

  /**
   * Whether a schema is typed as an object: `type: object`, an `allOf`, fields of its own, or
   * `x-stainless-empty-object` without a `type` (F8, F19), and not an array or a bare `oneOf` /
   * `anyOf`. The one classification the type builder, the body
   * parameters and envelope unwrapping share (F6, F7).
   *
   * @param schema - the schema, already resolved if it was a `$ref`.
   * @returns whether it is an object, possibly one whose fields cannot all be named.
   */
  isObjectSchema(schema: IOpenApiSchema): boolean {
    if (schema.type === 'array' || this.isPureUnion(schema)) {
      return false;
    }
    return (
      schema.type === 'object' ||
      schema.allOf !== undefined ||
      this.hasOwnFields(schema) ||
      (schema['x-stainless-empty-object'] === true && schema.type === undefined)
    );
  }

  /** {@inheritDoc ISchemaTypeBuilder.buildType} */
  buildType(
    node: OpenApiSchemaNode | undefined,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): TypeReference {
    if (node === undefined || typeof node === 'boolean') {
      return this.parts.primitiveModelService.toUnknown(false);
    }
    const type =
      node.$ref === undefined
        ? (this.findDeduplicatedModel(node, context, walk) ??
          this.buildFromSchema(node, context, walk))
        : this.buildFromReference(node, context, walk, true);
    return this.parts.schemaExtensionService.applySchemaExtensions(
      type,
      node,
      walk.jsonPointer,
      context,
    );
  }

  /** {@inheritDoc ISchemaTypeBuilder.followUndeclared} */
  followUndeclared(
    reference: string,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): IOpenApiSchema | null {
    if (walk.expandingReferences.includes(reference)) {
      this.parts.schemaDiagnosticService.reportLoop(context, reference, false);
      return null;
    }
    const target = this.parts.referenceResolverService.resolve(
      context.spec,
      reference,
      context.collector,
    );
    if (target?.$ref === reference) {
      this.parts.schemaDiagnosticService.reportLoop(context, reference, true);
      return null;
    }
    return target;
  }

  /** {@inheritDoc ISchemaTypeBuilder.enterReference} */
  enterReference(reference: string, walk: ISchemaWalk): ISchemaWalk {
    return {
      jsonPointer: this.parts.schemaDiagnosticService.toSchemaPointer(reference),
      expandingReferences: [...walk.expandingReferences, reference],
    };
  }

  /** {@inheritDoc ISchemaTypeBuilder.enterChild} */
  enterChild(walk: ISchemaWalk, ...keys: readonly string[]): ISchemaWalk {
    const jsonPointer = keys.reduce(
      (pointer, key) => this.parts.specPointerService.childOf(pointer, key),
      walk.jsonPointer,
    );
    return { ...walk, jsonPointer };
  }

  /**
   * Types a `$ref`: a declared model, or a type normalizer V2 shares, by name; anything else
   * expanded inline at this use.
   *
   * @param node - the schema holding the `$ref`, with any `nullable` beside it.
   * @param canShare - whether this use may name a shared type: not at the root of a method's or
   *   model's type, which keeps its own inferred name, and not as an `allOf` entry, which is merged.
   */
  private buildFromReference(
    node: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
    canShare: boolean,
  ): TypeReference {
    const reference = node.$ref ?? '';
    const isNullable = node.nullable === true;
    const isEmptyObject = node['x-stainless-empty-object'] === true;
    const modelName = this.findNamedType(reference, context, canShare);
    if (modelName !== null) {
      return { kind: TypeReferenceKind.model, name: modelName, isNullable, isEmptyObject };
    }
    const target = this.followUndeclared(reference, context, walk);
    if (target === null) {
      return walk.expandingReferences.includes(reference)
        ? this.parts.primitiveModelService.toRecursionCut(isNullable)
        : this.parts.primitiveModelService.toUnknown(isNullable);
    }
    const sharedName = canShare ? this.shareReference(reference, target, context, walk) : null;
    if (sharedName !== null) {
      return { kind: TypeReferenceKind.model, name: sharedName, isNullable, isEmptyObject };
    }
    const resolved = this.buildType(target, context, this.enterReference(reference, walk));
    return isNullable ? { ...resolved, isNullable } : resolved;
  }

  private buildFromSchema(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): TypeReference {
    if (schema['x-stainless-any'] === true) {
      return this.parts.primitiveModelService.toUnknown(schema.nullable === true);
    }
    const valueListType = this.parts.enumModelService.buildValueListType(
      schema,
      walk.jsonPointer,
      context,
    );
    if (valueListType !== null) {
      return valueListType;
    }
    if (this.isPureUnion(schema)) {
      const union = this.parts.unionModelService.buildUnion(schema, context, walk, this);
      return this.parts.normalizerService.mergeReferencedUnion(
        this.parts.objectConstraintService.requireProperties(union, schema, context),
        schema,
        context,
        walk.jsonPointer,
      );
    }
    if (this.isLoneAllOf(schema)) {
      return this.parts.objectModelService.buildLoneAllOf(schema, context, walk, this);
    }
    return this.buildStructuredType(schema, context, walk);
  }

  /**
   * Types an inline schema that a declared model's `deduplicate` lists by its pointer as that model.
   *
   * @returns the model reference, or `null` for a schema no model lists, and for the root of the
   *   model being defined, which is the model itself.
   */
  private findDeduplicatedModel(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): IModelTypeReference | null {
    const modelName =
      walk.jsonPointer === context.ownModelPointer
        ? undefined
        : context.modelNamesByDuplicatePointer.get(walk.jsonPointer);
    return modelName === undefined
      ? null
      : {
          kind: TypeReferenceKind.model,
          name: modelName,
          isNullable: schema.nullable === true,
          isEmptyObject: schema['x-stainless-empty-object'] === true,
        };
  }

  /**
   * Names the type a `$ref` already has: a declared model, or, where this use may share, a type
   * normalizer V2 has already shared. A root never takes a shared name, so its inferred name does
   * not depend on whether an earlier use shared the schema (walk order, ruling M37).
   */
  private findNamedType(
    reference: string,
    context: ISchemaContext,
    canShare: boolean,
  ): string | null {
    const declaredName = context.modelNamesByReference.get(reference);
    if (declaredName !== undefined) {
      return declaredName;
    }
    return canShare ? this.parts.normalizerService.findSharedName(reference, context) : null;
  }

  /**
   * Hands a use of a referenced schema to the normalizer when it is one V2 shares: an object with
   * properties that is not `x-stainless-any`.
   *
   * @returns the shared type's name under V2; `null` under V1 (which warns) or for another schema.
   */
  private shareReference(
    reference: string,
    target: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): string | null {
    const isShareable = target.properties !== undefined && target['x-stainless-any'] !== true;
    return isShareable
      ? this.parts.normalizerService.shareReference(reference, target, context, walk.jsonPointer)
      : null;
  }

  /**
   * Types a schema that is neither a value list, a union nor a lone `allOf`: an array, an object or
   * a scalar.
   */
  private buildStructuredType(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): TypeReference {
    if (schema.type === 'array') {
      return this.buildArray(schema, context, walk);
    }
    if (this.isObjectSchema(schema)) {
      const isEmptyByDesign = schema['x-stainless-empty-object'] === true;
      if (schema.allOf === undefined && !this.hasOwnFields(schema) && !isEmptyByDesign) {
        this.parts.schemaDiagnosticService.reportNoProperties(
          context,
          walk.jsonPointer,
          'The object schema lists no properties',
        );
      }
      return this.parts.objectModelService.buildObject(schema, context, walk, this);
    }
    return this.parts.primitiveModelService.buildPrimitive(schema, context, walk);
  }

  private buildArray(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): IArrayTypeReference {
    return {
      kind: TypeReferenceKind.array,
      items: this.buildType(schema.items, context, this.enterChild(walk, 'items')),
      minItems: schema.minItems ?? null,
      maxItems: schema.maxItems ?? null,
      isNullable: schema.nullable === true,
      namingOverrides: [],
    };
  }

  /**
   * Whether a schema is only a `oneOf` or `anyOf`: one with fields or an `allOf` beside it is an
   * object that composes the union instead.
   */
  private isPureUnion(schema: IOpenApiSchema): boolean {
    const hasUnion = schema.oneOf !== undefined || schema.anyOf !== undefined;
    return hasUnion && schema.allOf === undefined && !this.hasOwnFields(schema);
  }

  /** Whether a schema is one `allOf` entry and nothing that would add fields or a union beside it. */
  private isLoneAllOf(schema: IOpenApiSchema): boolean {
    const hasUnion = schema.oneOf !== undefined || schema.anyOf !== undefined;
    return schema.allOf?.length === 1 && !hasUnion && !this.hasOwnFields(schema);
  }

  /** Whether a schema has fields of its own: `properties` or `additionalProperties`. */
  private hasOwnFields(schema: IOpenApiSchema): boolean {
    return schema.properties !== undefined || schema.additionalProperties !== undefined;
  }

  private startWalk(location: readonly string[]): ISchemaWalk {
    return { jsonPointer: this.parts.specPointerService.format(location), expandingReferences: [] };
  }
}
