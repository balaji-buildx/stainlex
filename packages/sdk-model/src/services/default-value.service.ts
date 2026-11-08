import { isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IArrayTypeReference } from '../interfaces/i-array-type-reference.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { IMergedObjectProperties } from '../interfaces/i-merged-object-properties.js';
import type { IModelTypeReference } from '../interfaces/i-model-type-reference.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IUnionTypeReference } from '../interfaces/i-union-type-reference.js';
import type { SpecPointerService } from '@stainlex/openapi';

import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/**
 * Checks a parameter's schema `default` against the parameter's type, for
 * `x-stainless-useDefault` (F19).
 *
 * @remarks
 * A default the SDK would send must be a value the type allows, or the request would carry a value
 * the API refuses. The rules, by kind of type: a scalar default is the scalar kind (an integer is a
 * whole number), an enum default is a member, a constant default is the constant, an array default
 * has items that fit the item type, an object default has only keys the object declares (or any key
 * when it has `additionalProperties`) with values that fit, a union default fits one variant, and
 * `null` fits only a nullable type. A declared model is
 * resolved to its schema's type and checked as that type; an object that composes models is checked
 * against its own properties merged with the composed models' (M2a task 51; that Stainless checks
 * them is UNCONFIRMED, D38). A model that cannot be resolved, and a composition with a part no object
 * can merge, accept any default. A default that does not fit is `OAS/InvalidDefault` (Note) and is
 * ignored.
 */
export class DefaultValueService {
  /**
   * @param schemaDiagnosticService - raises the finding at the default, once per pointer.
   * @param typeReferenceService - types a declared model's schema, to check a default against it.
   * @param specPointerService - parses the model schema's pointer into its location.
   */
  constructor(
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly typeReferenceService: TypeReferenceService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Checks a default against the type of the parameter it belongs to.
   *
   * @param type - the parameter's type.
   * @param value - the schema's `default`.
   * @param jsonPointer - the JSON pointer of the `default`, which locates the finding.
   * @param context - the spec and the collector.
   * @returns the default when it fits the type, else `null`, with `OAS/InvalidDefault` raised.
   */
  checkDefault(
    type: TypeReference,
    value: JsonValue,
    jsonPointer: string,
    context: ISchemaContext,
  ): JsonValue | null {
    if (this.fits(type, value, context)) {
      return value;
    }
    this.schemaDiagnosticService.report(context, {
      code: 'OAS/InvalidDefault',
      severity: DiagnosticSeverity.note,
      message: `The default ${JSON.stringify(value)} does not fit the schema it is on, so it is ignored and the SDK sends nothing when the caller omits the value.`,
      jsonPointer,
      fix: 'Change the default to a value the schema allows.',
    });
    return null;
  }

  /** Whether a JSON value is one the type allows. */
  private fits(type: TypeReference, value: JsonValue, context: ISchemaContext): boolean {
    if (value === null) {
      return type.isNullable || this.isUnknown(type);
    }
    return this.isComposite(type)
      ? this.fitsComposite(type, value, context)
      : this.fitsSingleValue(type, value, context);
  }

  /** Whether a type is an array, an object or a union, which hold other types. */
  private isComposite(
    type: TypeReference,
  ): type is IArrayTypeReference | IObjectTypeReference | IUnionTypeReference {
    return (
      type.kind === TypeReferenceKind.array ||
      type.kind === TypeReferenceKind.object ||
      type.kind === TypeReferenceKind.union
    );
  }

  /** Whether a non-null JSON value fits a scalar, an enum, a constant or a declared model. */
  private fitsSingleValue(
    type: Exclude<TypeReference, IArrayTypeReference | IObjectTypeReference | IUnionTypeReference>,
    value: JsonValue,
    context: ISchemaContext,
  ): boolean {
    switch (type.kind) {
      case TypeReferenceKind.primitive:
        return this.fitsPrimitive(type.primitive, value);
      case TypeReferenceKind.enum:
        return type.members.some((member) => member.value === value);
      case TypeReferenceKind.constant:
        return type.value === value;
      case TypeReferenceKind.model:
        return this.fitsModel(type, value, context);
    }
  }

  /** Whether a non-null JSON value fits an array, an object or a union. */
  private fitsComposite(
    type: IArrayTypeReference | IObjectTypeReference | IUnionTypeReference,
    value: JsonValue,
    context: ISchemaContext,
  ): boolean {
    switch (type.kind) {
      case TypeReferenceKind.array:
        return isJsonArray(value) && value.every((item) => this.fits(type.items, item, context));
      case TypeReferenceKind.object:
        return this.fitsObject(type, value, context);
      case TypeReferenceKind.union:
        return type.variants.some((variant) => this.fits(variant.type, value, context));
    }
  }

  /** Whether a type is `unknown`, which any value, `null` included, fits. */
  private isUnknown(type: TypeReference): boolean {
    return type.kind === TypeReferenceKind.primitive && type.primitive === PrimitiveKind.unknown;
  }

  /** Whether a non-null JSON value is of a scalar kind; no JSON value is a file (F15). */
  private fitsPrimitive(primitive: PrimitiveKind, value: JsonValue): boolean {
    switch (primitive) {
      case PrimitiveKind.string:
        return typeof value === 'string';
      case PrimitiveKind.integer:
        return Number.isInteger(value);
      case PrimitiveKind.number:
        return typeof value === 'number';
      case PrimitiveKind.boolean:
        return typeof value === 'boolean';
      case PrimitiveKind.unknown:
        return true;
      case PrimitiveKind.file:
        return false;
    }
  }

  /**
   * Whether a non-null JSON value fits a declared model, checked as the model's schema typed on its
   * own. A model that cannot be resolved accepts any value: every declared or shared model has a
   * reference in the context, so this is a dangling `$ref`, which typing the schema already reports
   * (so no second finding is raised here, and it is not reachable from a built spec to test).
   */
  private fitsModel(type: IModelTypeReference, value: JsonValue, context: ISchemaContext): boolean {
    const resolved = this.resolveModelType(type.name, context);
    return resolved === null || this.fits({ ...resolved, isNullable: false }, value, context);
  }

  /**
   * Types a declared model's schema as `ModelDefinitionService` does, so its properties are the
   * ones the model declares.
   *
   * @returns the type, or `null` when no reference names the model or its schema does not resolve.
   */
  private resolveModelType(name: string, context: ISchemaContext): TypeReference | null {
    const references = [
      ...context.modelNamesByReference,
      ...(context.sharedTypes?.namesByReference ?? []),
    ];
    const reference = references.find(([, modelName]) => modelName === name)?.[0];
    const schema =
      reference === undefined
        ? null
        : this.typeReferenceService.findSchema({ $ref: reference }, context);
    if (reference === undefined || schema === null) {
      return null;
    }
    const ownModelPointer = reference.slice('#'.length);
    return this.typeReferenceService.buildTypeReference(
      schema,
      { ...context, ownModelPointer, direction: null },
      this.specPointerService.parse(ownModelPointer) ?? [],
    );
  }

  /**
   * Merges an object's properties with those of the declared models it composes, recursively.
   *
   * @param type - the object.
   * @param context - the schema context.
   * @param visited - the models being merged, which a composition cycle must not re-enter.
   * @returns the merged properties, or `null` when a part cannot be checked: a composed model that
   *   does not resolve to an object, or a part no object can merge.
   */
  private mergeProperties(
    type: IObjectTypeReference,
    context: ISchemaContext,
    visited: ReadonlySet<string>,
  ): IMergedObjectProperties | null {
    if (type.unmergedTypes.length > 0) {
      return null;
    }
    const parts: IMergedObjectProperties[] = [type];
    for (const { name } of type.composedModels.filter(({ name: model }) => !visited.has(model))) {
      const resolved = this.resolveModelType(name, context);
      const merged =
        resolved?.kind === TypeReferenceKind.object
          ? this.mergeProperties(resolved, context, new Set([...visited, name]))
          : null;
      if (merged === null) {
        return null;
      }
      parts.push(merged);
    }
    return {
      properties: parts.flatMap(({ properties }) => properties),
      additionalProperties:
        parts.find(({ additionalProperties }) => additionalProperties !== null)
          ?.additionalProperties ?? null,
    };
  }

  /**
   * Whether a JSON value is an object whose keys the object declares, each with a fitting value.
   * The declared keys include those of the models the object composes.
   */
  private fitsObject(
    type: IObjectTypeReference,
    value: JsonValue,
    context: ISchemaContext,
  ): boolean {
    if (!isJsonObject(value)) {
      return false;
    }
    const merged = this.mergeProperties(type, context, new Set());
    if (merged === null) {
      return true;
    }
    return Object.entries(value).every(([key, item]) => {
      const property = merged.properties.find(({ wireName }) => wireName === key);
      const valueType = property?.type ?? merged.additionalProperties;
      return valueType !== null && this.fits(valueType, item, context);
    });
  }
}
