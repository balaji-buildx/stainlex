import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type {
  IOpenApiDiscriminator,
  IOpenApiSchema,
  OpenApiEnumMember,
  OpenApiSchemaNode,
} from '@stainlex/openapi';

import { isNullSchema } from '../constants/null-schema.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { ILocatedSchemaNode } from '../interfaces/i-located-schema-node.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISchemaTypeBuilder } from '../interfaces/i-schema-type-builder.js';
import type { ISchemaWalk } from '../interfaces/i-schema-walk.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IUnionTypeReference } from '../interfaces/i-union-type-reference.js';
import type { IUnionVariantModel } from '../interfaces/i-union-variant-model.js';
import type { IUnionVariantSource } from '../interfaces/i-union-variant-source.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { NamingOverrideExtensionService } from './naming-override-extension.service.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { SchemaExtensionService } from './schema-extension.service.js';

/** A reference to a component schema, whose last segment is the variant's ref name. */
const componentSchemaReferencePattern = /^#\/components\/schemas\/([^/]+)$/;

/**
 * Models a `oneOf` or `anyOf`: collapses a single entry beside `{type: 'null'}` to that entry made
 * nullable, and otherwise names each variant and reads the discriminator (F7).
 *
 * @remarks
 * - `oneOf` and `anyOf` are both a union; `oneOf` is read when a schema has both. A single
 *   non-null entry collapses to that entry, unless the schema has a `discriminator`, which a
 *   one-variant union keeps rather than drops.
 * - A variant's name is its model name, else `x-stainless-variantName`, else its `title` and its
 *   ref name, title first from edition `2026-02-23` (`prefer_title_over_refnames: false` restores
 *   ref name first), else, for a located union only, its fallback name cased as a title (a webhook
 *   event's name, F17; the order is UNCONFIRMED, D38), else `UnionVariant<n>` with
 *   `Schema/CannotInferUnionVariantName` (S10, S11).
 * - A title or ref name is PascalCased like any type name (`card payment` → `CardPayment`); an
 *   `x-stainless-variantName` is used as written. `<n>` is the entry's index in the spec's list,
 *   from 0, so it matches the entry's JSON pointer. Both are UNCONFIRMED (D38): no source shows
 *   Stainless's spelling.
 * - A variant's discriminator value is its `discriminator.mapping` key, else the `const` or one-member
 *   `enum` of its discriminator property, else its ref name (OpenAPI's implicit mapping), else
 *   `null`. A variant without the discriminator property is
 *   `Schema/DiscriminatedUnionVariantMissingProperty`.
 * - Each entry is typed by the `ISchemaTypeBuilder` passed in, so recursion stays in one place.
 */
export class UnionModelService {
  /**
   * @param modelNamingService - PascalCases a title or ref name.
   * @param schemaDiagnosticService - raises the union findings once per entry.
   * @param schemaExtensionService - reads a variant's deprecation and excluded targets.
   * @param namingOverrideExtensionService - reads the naming overrides a variant carries itself.
   */
  constructor(
    private readonly modelNamingService: ModelNamingService,
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly schemaExtensionService: SchemaExtensionService,
    private readonly namingOverrideExtensionService: NamingOverrideExtensionService,
  ) {}

  /**
   * Types a schema's `oneOf` or `anyOf`.
   *
   * @param schema - the schema that holds the list, and its `discriminator`.
   * @param context - the spec, the collector, the declared models and the variant-naming order.
   * @param walk - where the schema sits.
   * @param builder - types each entry and follows each `$ref` entry.
   * @returns a union of the non-null entries in spec order; the one non-null entry's type when there
   *   is only one; `unknown` when there is none. A `{type: 'null'}` entry makes it nullable.
   */
  buildUnion(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): TypeReference {
    const variants = this.buildVariantSources(schema, context, walk, builder);
    const isNullable = schema.nullable === true || variants.length < this.countEntries(schema);
    const [onlyVariant, ...otherVariants] = variants;
    if (otherVariants.length === 0 && schema.discriminator === undefined) {
      if (onlyVariant !== undefined) {
        this.namingOverrideExtensionService.reportCollapsedVariantNamingOverrides(
          onlyVariant.type,
          onlyVariant.written,
          onlyVariant.jsonPointer,
          context,
        );
      }
      const type = onlyVariant?.type ?? builder.buildType(undefined, context, walk);
      return isNullable ? { ...type, isNullable } : type;
    }
    return this.toUnion(schema, variants, isNullable, context);
  }

  /**
   * Types schemas that sit apart in the spec as one exclusive union, named and discriminated as a
   * `oneOf` of them would be, each typed and located where it sits.
   *
   * @param entries - the schemas, in variant order, with their locations.
   * @param discriminator - the discriminator the union is read with, or `undefined` for none.
   * @param context - the spec, the collector, the declared models and the variant-naming order.
   * @param builder - types each entry and follows each `$ref` entry.
   * @returns the union, kept a union even with one variant, never nullable.
   * @remarks
   * Used for a webhook-unwrap method's event union (F17), whose variants are the request bodies of
   * several `webhooks` operations, so no `oneOf` list holds them.
   */
  buildLocatedUnion(
    entries: readonly ILocatedSchemaNode[],
    discriminator: IOpenApiDiscriminator | undefined,
    context: ISchemaContext,
    builder: ISchemaTypeBuilder,
  ): IUnionTypeReference {
    const rootWalk: ISchemaWalk = { jsonPointer: '', expandingReferences: [] };
    const variants = entries.map(({ node, location, fallbackName }, index) => ({
      ...this.buildVariantSource(node, context, builder.enterChild(rootWalk, ...location), builder),
      index,
      fallbackName,
    }));
    const schema: IOpenApiSchema = {
      oneOf: entries.map(({ node }) => node),
      ...(discriminator === undefined ? {} : { discriminator }),
    };
    return this.toUnion(schema, variants, false, context);
  }

  /** Counts the entries of a schema's `oneOf`, or else its `anyOf`, `null` ones included. */
  private countEntries(schema: IOpenApiSchema): number {
    return (schema.oneOf ?? schema.anyOf ?? []).length;
  }

  /**
   * Lists where each variant of a schema's union is written: its non-null `oneOf`, or else `anyOf`,
   * entries, in spec order, as `buildUnion` types them.
   *
   * @param schema - the union's schema.
   * @param jsonPointer - the schema's pointer.
   * @returns one pointer per variant, `<jsonPointer>/<oneOf|anyOf>/<index>`.
   */
  listVariantPointers(schema: IOpenApiSchema, jsonPointer: string): string[] {
    const listKey = schema.oneOf === undefined ? 'anyOf' : 'oneOf';
    return (schema[listKey] ?? []).flatMap((entry, index) =>
      isNullSchema(entry) ? [] : [`${jsonPointer}/${listKey}/${String(index)}`],
    );
  }

  /**
   * Types the non-null entries of a schema's `oneOf`, or else its `anyOf`, in spec order.
   */
  private buildVariantSources(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): IUnionVariantSource[] {
    const listKey = schema.oneOf === undefined ? 'anyOf' : 'oneOf';
    return (schema[listKey] ?? []).flatMap((entry, index) => {
      if (isNullSchema(entry)) {
        return [];
      }
      const entryWalk = builder.enterChild(walk, listKey, String(index));
      return [
        {
          ...this.buildVariantSource(entry, context, entryWalk, builder),
          index,
          fallbackName: null,
        },
      ];
    });
  }

  /**
   * Builds a union of two or more typed entries: names each and reads the discriminator.
   */
  private toUnion(
    schema: IOpenApiSchema,
    variants: readonly IUnionVariantSource[],
    isNullable: boolean,
    context: ISchemaContext,
  ): IUnionTypeReference {
    const discriminatorProperty = schema.discriminator?.propertyName ?? null;
    return {
      kind: TypeReferenceKind.union,
      variants: variants.map((variant) =>
        this.buildVariant(schema, variant, discriminatorProperty, context),
      ),
      discriminatorProperty,
      isExclusive: schema.oneOf !== undefined,
      isNullable,
      namingOverrides: [],
    };
  }

  /**
   * Types one entry and gathers what naming it needs: the model it names, or the schema it points
   * at, followed once so a dangling reference is reported once.
   */
  private buildVariantSource(
    entry: OpenApiSchemaNode,
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): Omit<IUnionVariantSource, 'index' | 'fallbackName'> {
    const { jsonPointer } = walk;
    if (typeof entry === 'boolean' || entry.$ref === undefined) {
      const target = typeof entry === 'boolean' ? null : entry;
      return {
        written: entry,
        target,
        modelName: null,
        type: builder.buildType(entry, context, walk),
        jsonPointer,
      };
    }
    const modelName = context.modelNamesByReference.get(entry.$ref) ?? null;
    if (modelName !== null) {
      const target = builder.followUndeclared(entry.$ref, context, {
        ...walk,
        expandingReferences: [],
      });
      const type = builder.buildType(entry, context, walk);
      return { written: entry, target, modelName, type, jsonPointer };
    }
    const target = builder.followUndeclared(entry.$ref, context, walk);
    const type = builder.expandUndeclared(entry, target, context, walk);
    return { written: entry, target, modelName, type, jsonPointer };
  }

  private buildVariant(
    schema: IOpenApiSchema,
    variant: IUnionVariantSource,
    discriminatorProperty: string | null,
    context: ISchemaContext,
  ): IUnionVariantModel {
    if (discriminatorProperty !== null && this.isMissingProperty(variant, discriminatorProperty)) {
      this.schemaDiagnosticService.report(context, {
        code: 'Schema/DiscriminatedUnionVariantMissingProperty',
        severity: DiagnosticSeverity.warning,
        message: `The union is discriminated by ${discriminatorProperty}, but this variant has no ${discriminatorProperty} property.`,
        jsonPointer: variant.jsonPointer,
        fix: `Add the ${discriminatorProperty} property to the variant.`,
      });
    }
    const use = this.schemaExtensionService.readUseExtensions(
      variant.written,
      variant.jsonPointer,
      context,
    );
    return {
      name: this.resolveName(variant, context),
      type: variant.type,
      discriminatorValue:
        discriminatorProperty === null
          ? null
          : this.resolveDiscriminatorValue(schema, variant, discriminatorProperty),
      reference: variant.modelName === null ? (this.readReference(variant) ?? null) : null,
      deprecation: use.deprecation?.defaultMessage ?? null,
      excludedTargets: use.excludedTargets,
      namingOverrides: this.namingOverrideExtensionService.readVariantNamingOverrides(
        variant.type,
        variant.written,
        variant.jsonPointer,
        context,
      ),
    };
  }

  /**
   * Names a variant by the first source that gives a name, in the edition's order.
   */
  private resolveName(variant: IUnionVariantSource, context: ISchemaContext): string {
    const fallbackName =
      variant.fallbackName === null
        ? null
        : this.modelNamingService.resolveTitleName(variant.fallbackName, context.casing);
    const name =
      variant.modelName ??
      this.readVariantName(variant) ??
      this.resolveTitleOrReferenceName(variant, context) ??
      fallbackName;
    if (name !== null && name !== '') {
      return name;
    }
    const placeholder = `UnionVariant${String(variant.index)}`;
    this.schemaDiagnosticService.report(context, {
      code: 'Schema/CannotInferUnionVariantName',
      severity: DiagnosticSeverity.warning,
      message: `No model, x-stainless-variantName, title or ref name names this union variant, so it is named ${placeholder}.`,
      jsonPointer: variant.jsonPointer,
      fix: 'Give the variant a title or an x-stainless-variantName.',
    });
    return placeholder;
  }

  /**
   * Names a variant by its title or its ref name, in the order the edition sets.
   */
  private resolveTitleOrReferenceName(
    variant: IUnionVariantSource,
    context: ISchemaContext,
  ): string | null {
    const title = variant.target?.title;
    const titleName =
      title === undefined ? null : this.modelNamingService.resolveTitleName(title, context.casing);
    const componentName = this.readComponentName(variant);
    const referenceName =
      componentName === undefined
        ? null
        : this.modelNamingService.resolveTypeName(componentName, context.casing);
    return context.isVariantTitleFirst
      ? (titleName ?? referenceName)
      : (referenceName ?? titleName);
  }

  /** Reads `x-stainless-variantName` from the entry as written, else from the schema it points at. */
  private readVariantName(variant: IUnionVariantSource): string | null {
    const written = typeof variant.written === 'boolean' ? undefined : variant.written;
    const name =
      written?.['x-stainless-variantName'] ?? variant.target?.['x-stainless-variantName'];
    return typeof name === 'string' ? name : null;
  }

  /** Reads the `$ref` an entry is written as, if it is one. */
  private readReference(variant: IUnionVariantSource): string | undefined {
    return typeof variant.written === 'boolean' ? undefined : variant.written.$ref;
  }

  /** Reads the component name a `$ref` entry points at, as written. */
  private readComponentName(variant: IUnionVariantSource): string | undefined {
    return this.readReference(variant)?.match(componentSchemaReferencePattern)?.[1];
  }

  /**
   * Tells whether a variant certainly lacks the discriminator property: only when all its
   * properties are visible here and none has that name.
   *
   * @remarks
   * A variant whose properties come partly from elsewhere (an inline object composing a declared
   * model or an unmerged part, a model whose schema has an `allOf` or is an alias, a variant that is
   * itself a union, an unresolved or `unknown` variant)
   * may carry the property there, as OpenAPI's own Pet, Cat and Dog example does, so it is never
   * reported.
   */
  private isMissingProperty(variant: IUnionVariantSource, propertyName: string): boolean {
    const { type, target } = variant;
    if (type.kind === TypeReferenceKind.object) {
      const hasProperty = type.properties.some(({ wireName }) => wireName === propertyName);
      const isComposed = type.composedModels.length > 0 || type.unmergedTypes.length > 0;
      return !hasProperty && !isComposed;
    }
    if (type.kind === TypeReferenceKind.model) {
      return target !== null && this.isMissingFromSchema(target, propertyName);
    }
    const isOpaque =
      type.kind === TypeReferenceKind.union ||
      (type.kind === TypeReferenceKind.primitive && type.primitive === PrimitiveKind.unknown);
    return !isOpaque;
  }

  /** Whether a model's own schema certainly lacks a property: it lists all its properties itself. */
  private isMissingFromSchema(schema: IOpenApiSchema, propertyName: string): boolean {
    const isSelfContained = schema.$ref === undefined && schema.allOf === undefined;
    return isSelfContained && schema.properties?.[propertyName] === undefined;
  }

  private resolveDiscriminatorValue(
    schema: IOpenApiSchema,
    variant: IUnionVariantSource,
    propertyName: string,
  ): string | null {
    const reference = this.readReference(variant);
    const componentName = this.readComponentName(variant);
    const mapping = schema.discriminator?.mapping ?? {};
    const mappedValue = Object.entries(mapping).find(
      ([, target]) => target === reference || target === componentName,
    )?.[0];
    return mappedValue ?? this.readPropertyValue(variant, propertyName) ?? componentName ?? null;
  }

  /** Reads the one value a variant's discriminator property allows: its `const` or one-member `enum`. */
  private readPropertyValue(variant: IUnionVariantSource, propertyName: string): string | null {
    const property = variant.target?.properties?.[propertyName];
    if (property === undefined || typeof property === 'boolean') {
      return null;
    }
    const value = property.const ?? this.readOnlyEnumValue(property);
    return typeof value === 'string' ? value : null;
  }

  /** Reads the member of a one-member `enum`; `undefined` for any other schema. */
  private readOnlyEnumValue(property: IOpenApiSchema): OpenApiEnumMember | undefined {
    const [onlyValue, ...otherValues] = property.enum ?? [];
    return otherValues.length === 0 ? onlyValue : undefined;
  }
}
