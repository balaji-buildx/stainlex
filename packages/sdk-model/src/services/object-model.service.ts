import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { type IOpenApiSchema, isRequestReadOnly, type OpenApiSchemaNode } from '@stainlex/openapi';

import { schemaTypingKeys } from '../constants/schema-typing-keys.constant.js';
import { mergeStrictestConstraints } from '../constants/value-constraint-merge.constant.js';
import { readValueConstraints } from '../constants/value-constraint-read.constant.js';
import { SchemaDirection } from '../enums/schema-direction.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { IPrimitiveTypeReference } from '../interfaces/i-primitive-type-reference.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISchemaTypeBuilder } from '../interfaces/i-schema-type-builder.js';
import type { ISchemaWalk } from '../interfaces/i-schema-walk.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { NormalizerService } from './normalizer.service.js';
import type { ObjectConstraintService } from './object-constraint.service.js';
import type { PropertyExtensionService } from './property-extension.service.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/**
 * A lower-case letter or digit followed by a capital: a camelCase word boundary.
 *
 * @remarks
 * A property name splits only here, so a capital run stays one word. A union variant's title splits
 * capital runs as well (`ModelNamingService`'s `humpPattern`); the two differ on purpose.
 */
const camelBoundaryPattern = /([a-z0-9])([A-Z])/g;

/** Splits a property name into words. */
const wordSeparatorPattern = /[^A-Za-z0-9]+/;

/** An object with nothing in it: what an `allOf` entry that adds nothing contributes. */
const emptyObject: IObjectTypeReference = {
  kind: TypeReferenceKind.object,
  properties: [],
  additionalProperties: null,
  composedModels: [],
  unmergedTypes: [],
  objectConstraints: null,
  isNullable: false,
  nestedName: null,
  isEmptyObject: false,
  namingOverrides: [],
  hasArraySuffix: false,
};

/**
 * Types an object schema, merging its `allOf` (F7; closes P12's `allOf` drop).
 *
 * @remarks
 * - The `allOf` entries' properties come first, in `allOf` order, then the schema's own. A later
 *   property of the same name replaces the earlier one in its place, and is required when either is.
 *   The schema's own `required` applies to every merged property. Merge order and replacement are
 *   UNCONFIRMED (D38): no source states them. A name any merged entry requires is required,
 *   whichever entry declares it, `$ref`'d entries included (T2).
 * - What the schema says of its properties as a whole (`minProperties`, `maxProperties`, `not`,
 *   alternative required sets, required names no entry declares) is `objectConstraints`
 *   (`ObjectConstraintService`).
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
 * - A property's description is the one the normalizer in force picks (`genericMetadataWins`).
 * - Two properties whose names are one name in snake_case (`fooBar` and `foo_bar`) would be one
 *   property in a target that cases them: `Schema/PropertyNameCollision`.
 * - Each property carries its schema's pagination purpose and Terraform extensions (F8, D31), and
 *   the object its `x-stainless-empty-object`.
 */
export class ObjectModelService {
  /**
   * @param schemaDiagnosticService - reports a property name collision, once per pointer.
   * @param normalizerService - reads each property's description as the normalizer in force does.
   * @param propertyExtensionService - reads each property's pagination and Terraform extensions.
   * @param objectConstraintService - reads the keywords that constrain the object's properties as a
   *   whole.
   */
  constructor(
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly normalizerService: NormalizerService,
    private readonly propertyExtensionService: PropertyExtensionService,
    private readonly objectConstraintService: ObjectConstraintService,
  ) {}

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
    const required = this.objectConstraintService.listRequired(schema, context);
    const properties = this.mergeProperties([
      ...parts.flatMap((part) => part.properties),
      ...this.buildOwnProperties(schema, context, walk, builder),
    ]).map((property) =>
      required.includes(property.wireName) ? { ...property, isRequired: true } : property,
    );
    this.reportNameCollisions(properties, context, walk, builder);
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
      objectConstraints: this.objectConstraintService.buildConstraints(schema, context),
      isNullable: schema.nullable === true,
      nestedName: null,
      isEmptyObject: schema['x-stainless-empty-object'] === true,
      namingOverrides: [],
      hasArraySuffix: false,
    };
  }

  /**
   * Types a schema that is one `allOf` entry and nothing that would add fields beside it as that
   * entry's type, with the keywords beside it applied (T2): `nullable`; for a scalar entry, the
   * `format` it lacks and the bounds and lengths beside it, the strictest of each winning
   * (`mergeStrictestConstraints`), so `{allOf: [{maxLength: 32}], minLength: 32}` is exactly 32 long;
   * and a `required` beside it (`ObjectConstraintService.requireProperties`).
   *
   * @param schema - the schema holding the lone `allOf`.
   * @param context - the build's schema context.
   * @param walk - where the schema sits.
   * @param builder - types the entry.
   * @returns the entry's type with those keywords applied.
   * @remarks
   * A keyword the entry's type cannot take is reported as `Schema/SiblingKeywordNotApplied`
   * (stainlex-only, Warning), never dropped silently: a `pattern` or `format` beside an entry that
   * has a different one (one pattern cannot hold both), and a scalar keyword beside a declared
   * model or a shared type, whose one definition every use shares. Both readings are stainlex's own,
   * UNCONFIRMED against Stainless. A scalar keyword beside an enum, union or inline object entry is
   * neither applied nor reported (D2 n4, left for later): rare, and mostly harmless.
   */
  buildLoneAllOf(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): TypeReference {
    const entry = builder.buildType(
      schema.allOf?.[0],
      context,
      builder.enterChild(walk, 'allOf', '0'),
    );
    const nullableEntry = schema.nullable === true ? { ...entry, isNullable: true } : entry;
    const sibling = readValueConstraints(schema);
    const hasScalarKeywords = sibling !== null || schema.format !== undefined;
    const constrained =
      hasScalarKeywords && nullableEntry.kind === TypeReferenceKind.primitive
        ? this.applySiblingScalarKeywords(nullableEntry, schema, context, walk)
        : nullableEntry;
    if (hasScalarKeywords && nullableEntry.kind === TypeReferenceKind.model) {
      this.reportSiblingKeyword(
        context,
        walk,
        'a scalar keyword beside a model, whose one type every use shares',
      );
    }
    return this.objectConstraintService.requireProperties(constrained, schema, context);
  }

  /**
   * Applies a lone `allOf` entry's sibling scalar keywords to the entry's scalar type: the strictest
   * bounds and lengths, the `format` and `pattern` it lacks; a different one is reported and the
   * entry's own kept.
   */
  private applySiblingScalarKeywords(
    entry: IPrimitiveTypeReference,
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): IPrimitiveTypeReference {
    const sibling = readValueConstraints(schema);
    const patterns = [entry.constraints?.pattern, sibling?.pattern].flatMap((pattern) =>
      pattern === null || pattern === undefined ? [] : [pattern],
    );
    const formats = [entry.format, schema.format].flatMap((format) =>
      format === null || format === undefined ? [] : [format],
    );
    if (new Set(patterns).size > 1 || new Set(formats).size > 1) {
      this.reportSiblingKeyword(
        context,
        walk,
        'a pattern or format beside an entry that has a different one',
      );
    }
    const parts = [entry.constraints, sibling].flatMap((part) => (part === null ? [] : [part]));
    return {
      ...entry,
      format: formats[0] ?? null,
      constraints: mergeStrictestConstraints(parts, patterns[0] ?? null),
    };
  }

  /** Reports a keyword beside a lone `allOf` entry that the entry's type cannot take. */
  private reportSiblingKeyword(context: ISchemaContext, walk: ISchemaWalk, what: string): void {
    this.schemaDiagnosticService.report(context, {
      code: 'Schema/SiblingKeywordNotApplied',
      severity: DiagnosticSeverity.warning,
      message: `The schema writes ${what}, so stainlex does not apply that keyword to the type or its test values.`,
      jsonPointer: walk.jsonPointer,
      fix: 'Move the keyword into the allOf entry, or write the constraint once.',
    });
  }

  /**
   * Builds one `allOf` entry as a part to merge: the entry typed as a whole, so a union, enum,
   * constant or scalar entry is kept as an unmerged type rather than lost. A fragment with no type
   * of its own (only `required` or documentation) adds no fields. An undeclared `$ref` entry is
   * expanded here, never named as a type normalizer V2 shares, because its fields are merged.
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
    if (entry.$ref !== undefined && !context.modelNamesByReference.has(entry.$ref)) {
      const target = builder.followUndeclared(entry.$ref, context, walk);
      const referenceWalk = builder.enterReference(entry.$ref, walk);
      return this.toPart(builder.buildType(target ?? undefined, context, referenceWalk));
    }
    return this.toPart(builder.buildType(entry, context, walk));
  }

  /**
   * Types a `oneOf` or `anyOf` written beside the object's own fields or `allOf`, as one more part:
   * the object is then the intersection of its fields and the union. A name the object requires that
   * only the variants declare is required of each variant (I3).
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
    const required = this.objectConstraintService.listUnionRequired(schema, context);
    const union: IOpenApiSchema = { oneOf, anyOf, discriminator, required };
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
    const entries = Object.entries(schema.properties ?? {}).map(([wireName, node]) => ({
      wireName,
      node,
      isReadOnly: isRequestReadOnly(node),
    }));
    return entries
      .filter(({ node, isReadOnly }) => !this.isOmitted(node, isReadOnly, context.direction))
      .map(({ wireName, node, isReadOnly }) => {
        const propertyWalk = builder.enterChild(walk, 'properties', wireName);
        return {
          wireName,
          specPointer: propertyWalk.jsonPointer,
          type: builder.buildType(node, context, propertyWalk),
          isRequired: required.includes(wireName),
          isReadOnly,
          description: this.normalizerService.resolvePropertyDescription(
            node,
            context,
            propertyWalk.jsonPointer,
          ),
          ...this.propertyExtensionService.readPropertyExtensions(
            node,
            propertyWalk.jsonPointer,
            context,
          ),
        };
      });
  }

  /**
   * Whether a property is left out on this side of the wire: a `readOnly` one from a request, a
   * `writeOnly` one from a response (F19). `readOnly` is read on the property's own schema and its
   * inline `allOf` entries, never through a `$ref` (`isRequestReadOnly`, ruling 2026-11-05);
   * `writeOnly` where the property is written.
   */
  private isOmitted(
    node: OpenApiSchemaNode,
    isReadOnly: boolean,
    direction: SchemaDirection | null,
  ): boolean {
    if (typeof node === 'boolean') {
      return false;
    }
    const isReadOnlyInRequest = direction === SchemaDirection.request && isReadOnly;
    const isWriteOnlyInResponse = direction === SchemaDirection.response && node.writeOnly === true;
    return isReadOnlyInRequest || isWriteOnlyInResponse;
  }

  /**
   * Reports each property whose name, in snake_case, an earlier property already has.
   */
  private reportNameCollisions(
    properties: readonly IPropertyModel[],
    context: ISchemaContext,
    walk: ISchemaWalk,
    builder: ISchemaTypeBuilder,
  ): void {
    const snakeNames = properties.map(({ wireName }) => this.toSnakeName(wireName));
    properties.forEach(({ wireName }, index) => {
      const earlier = properties.find(
        (_property, earlierIndex) =>
          earlierIndex < index && snakeNames[earlierIndex] === snakeNames[index],
      );
      if (earlier !== undefined) {
        this.schemaDiagnosticService.report(context, {
          code: 'Schema/PropertyNameCollision',
          severity: DiagnosticSeverity.error,
          message: `The properties ${earlier.wireName} and ${wireName} are both ${snakeNames[index] ?? ''} in snake_case, so a target that cases them cannot tell them apart.`,
          jsonPointer: builder.enterChild(walk, 'properties', wireName).jsonPointer,
          fix: 'Rename one of the two properties, or remove one with a transform.',
        });
      }
    });
  }

  /** Writes a property name as lower-case snake_case words: `fooBar` and `foo-bar` are `foo_bar`. */
  private toSnakeName(wireName: string): string {
    return wireName
      .replace(camelBoundaryPattern, '$1_$2')
      .split(wordSeparatorPattern)
      .filter((word) => word !== '')
      .map((word) => word.toLowerCase())
      .join('_');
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
