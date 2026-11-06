import { isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IArrayTypeReference } from '../interfaces/i-array-type-reference.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IUnionTypeReference } from '../interfaces/i-union-type-reference.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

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
 * `null` fits only a nullable type. A declared model is not resolved here, so any default is
 * accepted for one, and so is an object that composes models: whether Stainless checks them is
 * UNCONFIRMED (D38). A default that does not fit is `OAS/InvalidDefault` (Note) and is ignored.
 */
export class DefaultValueService {
  /**
   * @param schemaDiagnosticService - raises the finding at the default, once per pointer.
   */
  constructor(private readonly schemaDiagnosticService: SchemaDiagnosticService) {}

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
    context: ISpecContext,
  ): JsonValue | null {
    if (this.fits(type, value)) {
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
  private fits(type: TypeReference, value: JsonValue): boolean {
    if (value === null) {
      return type.isNullable || this.isUnknown(type);
    }
    return this.isComposite(type)
      ? this.fitsComposite(type, value)
      : this.fitsSingleValue(type, value);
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
  ): boolean {
    switch (type.kind) {
      case TypeReferenceKind.primitive:
        return this.fitsPrimitive(type.primitive, value);
      case TypeReferenceKind.enum:
        return type.members.some((member) => member.value === value);
      case TypeReferenceKind.constant:
        return type.value === value;
      case TypeReferenceKind.model:
        return true;
    }
  }

  /** Whether a non-null JSON value fits an array, an object or a union. */
  private fitsComposite(
    type: IArrayTypeReference | IObjectTypeReference | IUnionTypeReference,
    value: JsonValue,
  ): boolean {
    switch (type.kind) {
      case TypeReferenceKind.array:
        return isJsonArray(value) && value.every((item) => this.fits(type.items, item));
      case TypeReferenceKind.object:
        return this.fitsObject(type, value);
      case TypeReferenceKind.union:
        return type.variants.some((variant) => this.fits(variant.type, value));
    }
  }

  /** Whether a type is `unknown`, which any value, `null` included, fits. */
  private isUnknown(type: TypeReference): boolean {
    return type.kind === TypeReferenceKind.primitive && type.primitive === PrimitiveKind.unknown;
  }

  /** Whether a non-null JSON value is of a scalar kind. */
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
    }
  }

  /** Whether a JSON value is an object whose keys the object declares, each with a fitting value. */
  private fitsObject(type: IObjectTypeReference, value: JsonValue): boolean {
    if (!isJsonObject(value)) {
      return false;
    }
    if (type.composedModels.length > 0 || type.unmergedTypes.length > 0) {
      return true;
    }
    return Object.entries(value).every(([key, item]) => {
      const property = type.properties.find(({ wireName }) => wireName === key);
      const valueType = property?.type ?? type.additionalProperties;
      return valueType !== null && this.fits(valueType, item);
    });
  }
}
