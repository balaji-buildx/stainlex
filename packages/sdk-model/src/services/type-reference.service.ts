import type { IOpenApiSchema, ReferenceResolverService } from '@stainlex/openapi';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';

/** The scalar each JSON Schema `type` names. A multi-type union is not resolved in M0. */
const primitiveKindBySchemaType: ReadonlyMap<string, PrimitiveKind> = new Map([
  ['string', PrimitiveKind.string],
  ['integer', PrimitiveKind.integer],
  ['number', PrimitiveKind.number],
  ['boolean', PrimitiveKind.boolean],
]);

/**
 * Turns spec schemas into SDK-model type references.
 *
 * @remarks
 * Every `$ref` reached goes through `ReferenceResolverService`, so a dangling one is reported as
 * `OAS/ReferenceNotFound` rather than silently becoming a hole in the SDK (F1). A reference to a
 * declared model becomes a model reference without being opened, so models are shared (F7). An
 * undeclared reference is expanded inline; one met again while it is still being expanded is a
 * cycle, and becomes `unknown` instead of recursing forever (`Schema/RecursiveMustBeModel` is not
 * catalogued yet).
 *
 * Unions and compositions (`oneOf`, `anyOf`, `allOf`) and multi-type schemas become `unknown`
 * until the normaliser resolves them (F7).
 */
export class TypeReferenceService {
  /**
   * @param referenceResolverService - resolves a `$ref` one hop, reporting one that dangles.
   */
  constructor(private readonly referenceResolverService: ReferenceResolverService) {}

  /**
   * Builds the type reference of one schema.
   *
   * @param node - the schema, a 3.1 boolean schema, or `undefined` when the spec gives none.
   * @param context - the spec, the collector and the declared models.
   * @returns the type reference. A missing, boolean or unresolvable schema is `unknown`.
   */
  buildTypeReference(
    node: IOpenApiSchema | boolean | undefined,
    context: ISchemaContext,
  ): TypeReference {
    return this.buildFrom(node, context, []);
  }

  /**
   * Builds the properties of an object schema.
   *
   * @param schema - the object schema, already resolved if it was a `$ref`.
   * @param context - the spec, the collector and the declared models.
   * @returns one property per entry of `properties`, in the spec's order.
   */
  buildProperties(schema: IOpenApiSchema, context: ISchemaContext): IPropertyModel[] {
    return this.buildPropertiesFrom(schema, context, []);
  }

  /**
   * Follows a schema's `$ref`, if it has one.
   *
   * @param schema - a schema that may be a bare reference.
   * @param context - the spec and the collector, which receives a dangling reference.
   * @returns the schema itself, the schema its reference points at, or `null` when it dangles.
   */
  resolveSchema(schema: IOpenApiSchema, context: ISchemaContext): IOpenApiSchema | null {
    return schema.$ref === undefined
      ? schema
      : this.referenceResolverService.resolve(context.spec, schema.$ref, context.collector);
  }

  private buildFrom(
    node: IOpenApiSchema | boolean | undefined,
    context: ISchemaContext,
    expandingReferences: readonly string[],
  ): TypeReference {
    if (node === undefined || typeof node === 'boolean') {
      return this.toUnknown(false);
    }
    if (node.$ref !== undefined) {
      return this.buildFromReference(
        node.$ref,
        node.nullable === true,
        context,
        expandingReferences,
      );
    }
    return this.buildFromSchema(node, context, expandingReferences);
  }

  private buildFromReference(
    reference: string,
    isNullable: boolean,
    context: ISchemaContext,
    expandingReferences: readonly string[],
  ): TypeReference {
    const modelName = context.modelNamesByReference.get(reference);
    if (modelName !== undefined) {
      return { kind: TypeReferenceKind.model, name: modelName, isNullable };
    }
    if (expandingReferences.includes(reference)) {
      return this.toUnknown(isNullable);
    }
    const target = this.referenceResolverService.resolve(
      context.spec,
      reference,
      context.collector,
    );
    if (target === null) {
      return this.toUnknown(isNullable);
    }
    const resolved = this.buildFromSchema(target, context, [...expandingReferences, reference]);
    return isNullable ? { ...resolved, isNullable } : resolved;
  }

  private buildFromSchema(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    expandingReferences: readonly string[],
  ): TypeReference {
    const isNullable = schema.nullable === true;
    if (schema.type === 'array') {
      const items = this.buildFrom(schema.items, context, expandingReferences);
      return { kind: TypeReferenceKind.array, items, isNullable };
    }
    if (schema.type === 'object' || schema.properties !== undefined) {
      const properties = this.buildPropertiesFrom(schema, context, expandingReferences);
      return { kind: TypeReferenceKind.object, properties, isNullable };
    }
    const primitive =
      typeof schema.type === 'string' ? primitiveKindBySchemaType.get(schema.type) : undefined;
    return primitive === undefined
      ? this.toUnknown(isNullable)
      : { kind: TypeReferenceKind.primitive, primitive, isNullable };
  }

  private buildPropertiesFrom(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    expandingReferences: readonly string[],
  ): IPropertyModel[] {
    const required = schema.required ?? [];
    return Object.entries(schema.properties ?? {}).map(([wireName, node]) => ({
      wireName,
      type: this.buildFrom(node, context, expandingReferences),
      isRequired: required.includes(wireName),
      description: typeof node === 'boolean' ? null : (node.description ?? null),
    }));
  }

  private toUnknown(isNullable: boolean): TypeReference {
    return { kind: TypeReferenceKind.primitive, primitive: PrimitiveKind.unknown, isNullable };
  }
}
