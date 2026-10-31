import type { IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

import { schemaTypingKeys } from '../constants/schema-typing-keys.constant.js';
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
  unmergedTypes: [],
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
 * - Each entry is typed as a whole. An object entry, inline or behind an undeclared `$ref`, is merged.
 *   A declared model is composed, not merged: it goes to `composedModels`, so the model stays one
 *   shared type. Any other entry (a union, an enum, a constant, a scalar, an array) goes to
 *   `unmergedTypes`, for the writer to refuse rather than drop. A fragment with no type of its own
 *   adds only its `required`.
 * - A `oneOf` or `anyOf` beside the object's own fields is one more part, so it too is merged when
 *   it is an object and kept as an unmerged type otherwise.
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
    const parts = [
      ...(schema.allOf ?? []).map((entry, index) =>
        this.buildAllOfEntry(
          entry,
          context,
          builder.enterChild(walk, 'allOf', String(index)),
          builder,
        ),
      ),
      ...this.buildSiblingUnion(schema, context, walk, builder),
    ];
    const required = this.listRequired(schema);
    const properties = this.mergeProperties([
      ...parts.flatMap((part) => part.properties),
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
        parts.find((part) => part.additionalProperties !== null)?.additionalProperties ??
        null,
      composedModels: parts.flatMap((part) => part.composedModels),
      unmergedTypes: parts.flatMap((part) => part.unmergedTypes),
      isNullable: schema.nullable === true,
    };
  }

  /**
   * Builds one `allOf` entry as a part to merge: the entry typed as a whole, so a union, enum,
   * constant or scalar entry is kept as an unmerged type rather than lost. A fragment with no type
   * of its own (only `required` or documentation) adds no fields.
   */
  private buildAllOfEntry(
    entry: OpenApiSchemaNode,
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): IObjectTypeReference {
    if (typeof entry === 'boolean' || this.isFragment(entry)) {
      return emptyObject;
    }
    return this.toPart(builder.buildType(entry, context, walk));
  }

  /**
   * Types a `oneOf` or `anyOf` written beside the object's own fields or `allOf`, as one more part:
   * the object is then the intersection of its fields and the union.
   */
  private buildSiblingUnion(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): IObjectTypeReference[] {
    if (schema.oneOf === undefined && schema.anyOf === undefined) {
      return [];
    }
    const { oneOf, anyOf, discriminator } = schema;
    const union: IOpenApiSchema = { oneOf, anyOf, discriminator };
    return [this.toPart(builder.buildType(union, context, walk))];
  }

  /**
   * Turns a part's type into what merging takes from it: an object's fields, a declared model to
   * compose, or anything else as an unmerged type.
   */
  private toPart(type: TypeReference): IObjectTypeReference {
    if (type.kind === TypeReferenceKind.object) {
      return type;
    }
    if (type.kind === TypeReferenceKind.model) {
      return { ...emptyObject, composedModels: [{ ...type, isNullable: false }] };
    }
    return { ...emptyObject, unmergedTypes: [type] };
  }

  /**
   * Lists the required names: the schema's own, and those its inline `allOf` entries require of
   * properties another entry defines.
   */
  private listRequired(schema: IOpenApiSchema): string[] {
    const entryRequired = (schema.allOf ?? []).flatMap((entry) =>
      typeof entry === 'boolean' || entry.$ref !== undefined ? [] : (entry.required ?? []),
    );
    return [...(schema.required ?? []), ...entryRequired];
  }

  /** Whether an `allOf` entry has no type of its own: no `$ref` and none of the typing keys. */
  private isFragment(entry: IOpenApiSchema): boolean {
    return entry.$ref === undefined && !schemaTypingKeys.some((key) => entry[key] !== undefined);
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
