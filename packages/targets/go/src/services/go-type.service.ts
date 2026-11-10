import {
  type IMethodModel,
  PrimitiveKind,
  ResponseKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

/**
 * The Go type of each primitive the skeleton writes: `int64` and `float64` for numbers, as every
 * observed v2 field is (H:image.go:104@8dd4897, `QueuePosition int64`).
 */
const goPrimitiveTypes: ReadonlyMap<PrimitiveKind, string> = new Map([
  [PrimitiveKind.string, 'string'],
  [PrimitiveKind.integer, 'int64'],
  [PrimitiveKind.number, 'float64'],
  [PrimitiveKind.boolean, 'bool'],
]);

/**
 * Writes the Go types of the v2 surface the skeleton covers, and says which types it cannot write
 * yet: one rule for the writer and the shape finder, so a type is written or refused, never dropped.
 *
 * @remarks
 * Covered: the four primitives without a `format`, declared models, and lists of those. A `format`
 * (`time.Time` for `date-time`, H:image.go:84@8dd4897), enums, unions, constants, inline objects and
 * maps are M5 work.
 */
export class GoTypeService {
  /**
   * Writes the type of a response field or a response.
   *
   * @param type - the SDK model's type.
   * @returns the Go type, or `null` when the skeleton cannot write it.
   */
  toResponseType(type: TypeReference): string | null {
    if (type.kind === TypeReferenceKind.model) {
      return type.name;
    }
    if (type.kind === TypeReferenceKind.array) {
      const itemType = this.toResponseType(type.items);
      return itemType === null ? null : `[]${itemType}`;
    }
    return this.toPrimitiveType(type);
  }

  /**
   * Writes the type of a params field: a required one is the bare type and an optional one
   * `param.Opt[T]` (H:volume.go:151-161@8dd4897).
   *
   * @param type - the field's type.
   * @param isRequired - whether the field is required.
   * @returns the Go type, or `null` when the skeleton cannot write it: anything but a non-nullable
   *   primitive.
   */
  toParamsFieldType(type: TypeReference, isRequired: boolean): string | null {
    const primitiveType = this.toPrimitiveType(type);
    if (primitiveType === null || type.isNullable) {
      return null;
    }
    return isRequired ? primitiveType : `param.Opt[${primitiveType}]`;
  }

  /**
   * Writes the type a method's `res` points at.
   *
   * @param method - the method.
   * @returns the Go type, `null` for a method with no response body, or `undefined` when the
   *   skeleton cannot write its response: one not decoded from JSON, read from an envelope, or of a
   *   type it cannot write.
   */
  toMethodResultType(method: IMethodModel): string | null | undefined {
    if (method.responseKind === ResponseKind.none || method.responseType === null) {
      return method.responseKind === ResponseKind.none ? null : undefined;
    }
    if (method.responseKind !== ResponseKind.json || method.responseEnvelopeProperty !== null) {
      return undefined;
    }
    return this.toResponseType(method.responseType) ?? undefined;
  }

  /**
   * Writes a primitive without a format.
   *
   * @param type - the type.
   * @returns the Go type, or `null` for anything else.
   */
  private toPrimitiveType(type: TypeReference): string | null {
    if (type.kind !== TypeReferenceKind.primitive || type.format !== null) {
      return null;
    }
    return goPrimitiveTypes.get(type.primitive) ?? null;
  }
}
