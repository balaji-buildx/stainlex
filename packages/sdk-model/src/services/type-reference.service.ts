import type { JsonValue } from '@stainlex/config';
import type { IOpenApiSchema, OpenApiSchemaNode } from '@stainlex/openapi';

import { primitiveKindBySchemaType } from '../constants/primitive-kind-by-schema-type.constant.js';
import { schemaTypingKeys } from '../constants/schema-typing-keys.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IArrayTypeReference } from '../interfaces/i-array-type-reference.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISchemaTypeBuilder } from '../interfaces/i-schema-type-builder.js';
import type { ISchemaWalk } from '../interfaces/i-schema-walk.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { ITypeReferenceParts } from '../interfaces/i-type-reference-parts.js';
import type { IValueConstraintsModel } from '../interfaces/i-value-constraints-model.js';

/**
 * Turns spec schemas into SDK-model type references (F7): the one place a schema walk recurses.
 *
 * @remarks
 * - Every `$ref` reached goes through `ReferenceResolverService`, so a dangling one is reported as
 *   `OAS/ReferenceNotFound` rather than silently becoming a hole in the SDK (F1). A reference to a
 *   declared model becomes a model reference without being opened, so models are shared. A chain of
 *   references is followed hop by hop. An undeclared reference is expanded inline; one met again
 *   while it is still being expanded is a recursive schema that is not a model,
 *   `Schema/RecursiveMustBeModel`, and a schema that is its own `$ref` is
 *   `Schema/DirectlyReferencesSelf`. Both are ignored: their type is `unknown`.
 * - `x-stainless-any` makes a schema `unknown` and silences `Schema/ObjectHasNoProperties`, which a
 *   bare `{}` and an object schema with no properties raise.
 * - A `const` or an `enum` is typed by `EnumModelService`; `oneOf` and `anyOf` by
 *   `UnionModelService`; an object and its `allOf` by `ObjectModelService`. Those take this service
 *   as their `ISchemaTypeBuilder` per call, so none of them depends on it.
 * - A single `allOf` entry with no properties beside it is that entry's type, made nullable by the
 *   outer schema (UNCONFIRMED, D38: the common "`$ref` with a description" wrapper).
 * - Scalars carry `format` and their value constraints; arrays carry `minItems` and `maxItems`.
 * - A multi-type schema (`[integer, number]`) stays `unknown`.
 */
export class TypeReferenceService implements ISchemaTypeBuilder {
  /** Each fingerprinted schema's fingerprint, so a schema met again is not serialised again. */
  private readonly fingerprints = new WeakMap<IOpenApiSchema, string>();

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
    return this.buildType(node, context, this.startWalk(location));
  }

  /**
   * Builds an object schema as an object, with its `allOf` merged in.
   *
   * @param schema - the object schema, already resolved if it was a `$ref`.
   * @param context - the spec, the collector, the declared models and the variant-naming order.
   * @param location - the JSON pointer segments of where the schema sits.
   * @returns its properties in spec order, its extra-properties type and its composed models.
   */
  buildObject(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    location: readonly string[],
  ): IObjectTypeReference {
    return this.parts.objectModelService.buildObject(
      schema,
      context,
      this.startWalk(location),
      this,
    );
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
    const followedReferences: string[] = [];
    let current: IOpenApiSchema | null = schema;
    while (current?.$ref !== undefined) {
      const reference: string = current.$ref;
      if (followedReferences.includes(reference)) {
        const isDirect = reference === followedReferences.at(-1);
        this.parts.schemaDiagnosticService.reportLoop(context, reference, isDirect);
        return null;
      }
      current = this.parts.referenceResolverService.resolve(
        context.spec,
        reference,
        context.collector,
      );
      followedReferences.push(reference);
    }
    return current;
  }

  /**
   * Writes a schema's shape as a string that two equal schemas share, whatever their key order.
   *
   * @param schema - the schema, as it is written (a `$ref` is not followed).
   * @returns its JSON with every object's keys sorted. Used to compare shapes, never as output.
   */
  fingerprintSchema(schema: IOpenApiSchema): string {
    const cached = this.fingerprints.get(schema);
    if (cached !== undefined) {
      return cached;
    }
    const fingerprint = JSON.stringify(schema, (_key: string, value: JsonValue): JsonValue =>
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.fromEntries(
            Object.entries(value).sort(([left], [right]) => (left < right ? -1 : 1)),
          )
        : value,
    );
    this.fingerprints.set(schema, fingerprint);
    return fingerprint;
  }

  /** {@inheritDoc ISchemaTypeBuilder.buildType} */
  buildType(
    node: OpenApiSchemaNode | undefined,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): TypeReference {
    if (node === undefined || typeof node === 'boolean') {
      return this.toUnknown(false);
    }
    if (node.$ref !== undefined) {
      return this.buildFromReference(node.$ref, node.nullable === true, context, walk);
    }
    return this.buildFromSchema(node, context, walk);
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

  private buildFromReference(
    reference: string,
    isNullable: boolean,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): TypeReference {
    const modelName = context.modelNamesByReference.get(reference);
    if (modelName !== undefined) {
      return { kind: TypeReferenceKind.model, name: modelName, isNullable };
    }
    const target = this.followUndeclared(reference, context, walk);
    if (target === null) {
      return this.toUnknown(isNullable);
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
      return this.toUnknown(schema.nullable === true);
    }
    const shapeModelName = this.findModelByShape(schema, context, walk);
    if (shapeModelName !== null) {
      return {
        kind: TypeReferenceKind.model,
        name: shapeModelName,
        isNullable: schema.nullable === true,
      };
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
      return this.parts.unionModelService.buildUnion(schema, context, walk, this);
    }
    if (this.isLoneAllOf(schema)) {
      const entry = this.buildType(schema.allOf?.[0], context, this.enterChild(walk, 'allOf', '0'));
      return schema.nullable === true ? { ...entry, isNullable: true } : entry;
    }
    return this.buildStructuredType(schema, context, walk);
  }

  /**
   * Finds the declared model an inline object schema is a copy of, so it is that model (F7). The
   * schema at the root of a model's own definition is that model, not a use of one.
   */
  private findModelByShape(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): string | null {
    const isOwnSchema = walk.jsonPointer === context.ownModelPointer;
    if (schema.properties === undefined || isOwnSchema || context.modelNamesByShape.size === 0) {
      return null;
    }
    return context.modelNamesByShape.get(this.fingerprintSchema(schema)) ?? null;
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
    if (schema.type === 'object' || schema.allOf !== undefined || this.hasOwnFields(schema)) {
      if (schema.allOf === undefined && !this.hasOwnFields(schema)) {
        this.parts.schemaDiagnosticService.reportNoProperties(
          context,
          walk.jsonPointer,
          'The object schema lists no properties',
        );
      }
      return this.parts.objectModelService.buildObject(schema, context, walk, this);
    }
    return this.buildPrimitive(schema, context, walk);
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
    };
  }

  private buildPrimitive(
    schema: IOpenApiSchema,
    context: ISchemaContext,
    walk: ISchemaWalk,
  ): TypeReference {
    const isNullable = schema.nullable === true;
    const primitive =
      typeof schema.type === 'string' ? primitiveKindBySchemaType.get(schema.type) : undefined;
    if (primitive === undefined) {
      if (!schemaTypingKeys.some((key) => schema[key] !== undefined)) {
        this.parts.schemaDiagnosticService.reportNoProperties(
          context,
          walk.jsonPointer,
          'The schema has no type information',
        );
      }
      return this.toUnknown(isNullable);
    }
    return {
      kind: TypeReferenceKind.primitive,
      primitive,
      format: schema.format ?? null,
      constraints: this.buildConstraints(schema),
      isNullable,
    };
  }

  /**
   * Reads a scalar's bounds, lengths and pattern into one form.
   *
   * @returns the constraints, or `null` when the schema states none.
   */
  private buildConstraints(schema: IOpenApiSchema): IValueConstraintsModel | null {
    const { minimum, maximum, exclusiveMinimum, exclusiveMaximum, minLength, maxLength } = schema;
    const stated = [minimum, maximum, exclusiveMinimum, exclusiveMaximum, minLength, maxLength];
    if (stated.every((value) => value === undefined) && schema.pattern === undefined) {
      return null;
    }
    return {
      minimum: this.readBound(minimum, exclusiveMinimum),
      maximum: this.readBound(maximum, exclusiveMaximum),
      isMinimumExclusive: this.isExclusive(exclusiveMinimum),
      isMaximumExclusive: this.isExclusive(exclusiveMaximum),
      minLength: minLength ?? null,
      maxLength: maxLength ?? null,
      pattern: schema.pattern ?? null,
    };
  }

  /**
   * Reads a numeric bound: a 3.1 numeric `exclusiveMinimum` is the bound itself and wins over
   * `minimum`; a 3.0 boolean only marks `minimum` exclusive.
   */
  private readBound(
    inclusive: number | undefined,
    exclusive: boolean | number | undefined,
  ): number | null {
    return typeof exclusive === 'number' ? exclusive : (inclusive ?? null);
  }

  /** Whether a bound is exclusive: a 3.1 number, or a 3.0 `true`. */
  private isExclusive(exclusive: boolean | number | undefined): boolean {
    return exclusive !== undefined && exclusive !== false;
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

  private toUnknown(isNullable: boolean): TypeReference {
    return {
      kind: TypeReferenceKind.primitive,
      primitive: PrimitiveKind.unknown,
      format: null,
      constraints: null,
      isNullable,
    };
  }
}
