import type { IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISchemaTypeBuilder } from '../interfaces/i-schema-type-builder.js';
import type { ISchemaWalk } from '../interfaces/i-schema-walk.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';

/** An object with nothing in it: what an `allOf` entry that adds nothing contributes. */
const emptyObject: IObjectTypeReference = {
  kind: TypeReferenceKind.object,
  properties: [],
  additionalProperties: null,
  composedModels: [],
  isNullable: false,
};

/**
 * Types an object schema, merging its `allOf` (F7; closes P12's `allOf` drop).
 *
 * @remarks
 * - The `allOf` entries' properties come first, in `allOf` order, then the schema's own. A later
 *   property of the same name replaces the earlier one in its place, and is required when either is.
 *   The schema's own `required` applies to every merged property. Merge order and replacement are
 *   UNCONFIRMED (D38): no source states them.
 * - An entry that is a declared model is composed, not merged: it goes to `composedModels`, so the
 *   model stays one shared type. An undeclared `$ref` entry is followed and merged like an inline one.
 * - `additionalProperties` is the schema's own, else the first entry's; `true` is `unknown`, and an
 *   absent or `false` one is `null`.
 * - The type of each part comes from the `ISchemaTypeBuilder` passed in, so recursion stays in one
 *   place.
 */
export class ObjectModelService {
  /**
   * Builds an object schema as an object.
   *
   * @param schema - the schema, already resolved if it was a `$ref`.
   * @param context - the build's schema context.
   * @param walk - where the schema sits.
   * @param builder - types each property and follows each `$ref` entry.
   * @returns its merged properties, its extra-properties type and its composed models.
   */
  buildObject(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): IObjectTypeReference {
    const entries = (schema.allOf ?? []).map((entry, index) =>
      this.buildAllOfEntry(
        entry,
        context,
        builder.enterChild(walk, 'allOf', String(index)),
        builder,
      ),
    );
    const required = schema.required ?? [];
    const properties = this.mergeProperties([
      ...entries.flatMap((entry) => entry.properties),
      ...this.buildOwnProperties(schema, context, walk, builder),
    ]).map((property) =>
      required.includes(property.wireName) ? { ...property, isRequired: true } : property,
    );
    const ownAdditionalProperties = this.buildAdditionalProperties(
      schema.additionalProperties,
      context,
      builder.enterChild(walk, 'additionalProperties'),
      builder,
    );
    return {
      kind: TypeReferenceKind.object,
      properties,
      additionalProperties:
        ownAdditionalProperties ??
        entries.find((entry) => entry.additionalProperties !== null)?.additionalProperties ??
        null,
      composedModels: entries.flatMap((entry) => entry.composedModels),
      isNullable: schema.nullable === true,
    };
  }

  /**
   * Builds one `allOf` entry as an object to merge.
   */
  private buildAllOfEntry(
    entry: OpenApiSchemaNode,
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): IObjectTypeReference {
    if (typeof entry === 'boolean') {
      return emptyObject;
    }
    const reference = entry.$ref;
    if (reference === undefined) {
      return this.buildObject(entry, context, walk, builder);
    }
    const modelName = context.modelNamesByReference.get(reference);
    if (modelName !== undefined) {
      const model = { kind: TypeReferenceKind.model, name: modelName, isNullable: false } as const;
      return { ...emptyObject, composedModels: [model] };
    }
    const target = builder.followUndeclared(reference, context, walk);
    return target === null
      ? emptyObject
      : this.buildObject(target, context, builder.enterReference(reference, walk), builder);
  }

  private buildOwnProperties(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): IPropertyModel[] {
    const required = schema.required ?? [];
    return Object.entries(schema.properties ?? {}).map(([wireName, node]) => ({
      wireName,
      type: builder.buildType(node, context, builder.enterChild(walk, 'properties', wireName)),
      isRequired: required.includes(wireName),
      description: typeof node === 'boolean' ? null : (node.description ?? null),
    }));
  }

  /**
   * Merges properties in order: a later one of the same name replaces the earlier in its place, and
   * is required when either is.
   */
  private mergeProperties(properties: readonly IPropertyModel[]): IPropertyModel[] {
    const merged: IPropertyModel[] = [];
    for (const property of properties) {
      const index = merged.findIndex(({ wireName }) => wireName === property.wireName);
      const earlier = merged[index];
      if (earlier === undefined) {
        merged.push(property);
      } else {
        merged[index] = { ...property, isRequired: property.isRequired || earlier.isRequired };
      }
    }
    return merged;
  }

  /**
   * Types `additionalProperties`: `unknown` for `true` and for `{}`, `null` when absent or `false`.
   *
   * @remarks
   * `{}` is typed without walking it, because the spec stage already reports it as
   * `Unsupported/EmptyAdditionalProperties`; walking it would add `Schema/ObjectHasNoProperties` for
   * the same node.
   */
  private buildAdditionalProperties(
    node: OpenApiSchemaNode | undefined,
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): TypeReference | null {
    if (node === undefined || node === false) {
      return null;
    }
    const isUntyped = node === true || Object.keys(node).length === 0;
    return builder.buildType(isUntyped ? undefined : node, context, walk);
  }
}
