import {
  type IEnumTypeReference,
  type IModelDefinition,
  type IMethodModel,
  type INamingOverrideModel,
  type IPropertyModel,
  type IUnionTypeReference,
  type IUnionVariantModel,
  PrimitiveKind,
  ResponseKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { goTarget, sharedPackageName } from '../constants/go-target.constant.js';
import { isSharedModel } from '../constants/go-written-scope.constant.js';
import { GoParamsEncoding } from '../enums/go-params-encoding.enum.js';
import type { IGoNamingContext } from '../interfaces/i-go-naming-context.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { GoNamingService } from './go-naming.service.js';

/** What a declared object model's params form is named with (H:ingress.go:149@8dd4897). */
const paramFormSuffix = 'Param';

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
 * Covered: the four primitives without a `format`, declared models, and lists of those; a params
 * field of a declared model, as its `<Model>Param` form; the names of a string enum's constants
 * and of a string constant's type. Which declared models a v2 response writes, and its enums,
 * unions and constants as fields, are `ResponseTypeService`'s (task 448). A `format` (`time.Time`
 * for `date-time`, H:image.go:84@8dd4897), inline objects, maps and arrays of nullable items
 * (whether they are pointers is `nullable_map_items`, which the Go edition `go.2026-04-15` turns
 * on) are M5 work.
 */
export class GoTypeService {
  /**
   * @param goNamingService - names enum constants and constant types.
   */
  constructor(private readonly goNamingService: GoNamingService) {}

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
      const itemType = type.items.isNullable ? null : this.toResponseType(type.items);
      return itemType === null ? null : `[]${itemType}`;
    }
    return this.toPrimitiveType(type);
  }

  /**
   * Writes the type of a params field: a required primitive is the bare type and an optional one
   * `param.Opt[T]` (H:volume.go:151-161@8dd4897); a declared model is its params form,
   * `<Model>Param`, bare whether required or not (H:ingress.go:216-217, instance.go:459-461@8dd4897).
   *
   * @param type - the field's type.
   * @param isRequired - whether the field is required.
   * @returns the Go type, or `null` when the skeleton cannot write it: anything but a non-nullable
   *   primitive or model. Whether the model's params form is written is the shape finder's
   *   question (`ParamTypeService.isWrittenParamForm`).
   */
  toParamsFieldType(type: TypeReference, isRequired: boolean): string | null {
    if (type.kind === TypeReferenceKind.model && !type.isNullable) {
      return this.toParamFormName(type.name);
    }
    const primitiveType = this.toPrimitiveType(type);
    if (primitiveType === null || type.isNullable) {
      return null;
    }
    return isRequired ? primitiveType : `param.Opt[${primitiveType}]`;
  }

  /**
   * Writes the type of a response field the shape finder let through.
   *
   * @param type - the field's type.
   * @param subject - what holds it, for the exception.
   * @returns the Go type.
   * @throws UnwritableSdkModelException when the skeleton cannot write it, which means
   *   `GoUnwritableShapeFinder` missed the shape: never an empty type in the output.
   */
  requireResponseType(type: TypeReference, subject: string): string {
    const goType = this.toResponseType(type);
    if (goType === null) {
      throw new UnwritableSdkModelException(goTarget, subject, 'its type');
    }
    return goType;
  }

  /**
   * Writes the type of a params field the shape finder let through.
   *
   * @param type - the field's type.
   * @param isRequired - whether the field is required.
   * @param subject - what holds it, for the exception.
   * @returns the Go type.
   * @throws UnwritableSdkModelException when the skeleton cannot write it (a missed shape).
   */
  requireParamsFieldType(type: TypeReference, isRequired: boolean, subject: string): string {
    const goType = this.toParamsFieldType(type, isRequired);
    if (goType === null) {
      throw new UnwritableSdkModelException(goTarget, subject, 'its type');
    }
    return goType;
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
   * Qualifies a declared model's Go type name by its package: `shared.<Name>` for a `$shared` model
   * written outside package `shared` (H:instance.go:1138@8dd4897), else the name as given.
   *
   * @param goName - the Go type name, for example `Account`, `AccountParam` or `AccountUnion`.
   * @param modelName - the declared model it names.
   * @param context - the SDK model, and the package being written.
   * @returns the name as the file being written spells it.
   */
  qualifyModelName(goName: string, modelName: string, context: IGoTypeContext): string {
    const isShared = context.model.models.some(
      (definition) => definition.name === modelName && isSharedModel(definition),
    );
    return isShared && context.isSharedPackage !== true ? `${sharedPackageName}.${goName}` : goName;
  }

  /**
   * Names a declared object model's params form.
   *
   * @param modelName - the model's type name.
   * @returns `<Model>Param`, for example `IngressMatchParam` (H:ingress.go:149@8dd4897).
   */
  toParamFormName(modelName: string): string {
    return `${modelName}${paramFormSuffix}`;
  }

  /**
   * Names each constant of a string enum, `<Type><Value>`, through the naming service's rule for
   * the surface (v2: H:image.go:138-146@8dd4897; v1: O:reportproblemwithstop.go:73-90@f279718).
   *
   * @param type - the enum.
   * @param enumName - its Go type name.
   * @param context - the SDK model and its naming.
   * @returns the names in member order, or `null` when the enum cannot be written: not a string
   *   enum, a member renamed by `x-stainless-renameMap` or a Go naming override (no pin shows
   *   either), `x-stainless-nominal` (UNCONFIRMED), a value whose name no pin shows (ON-50), or
   *   two values with one name.
   */
  toEnumConstantNames(
    type: IEnumTypeReference,
    enumName: string,
    context: IGoTypeContext,
  ): string[] | null {
    const isPlain =
      type.primitive === PrimitiveKind.string &&
      !type.isNominal &&
      !this.hasGoNamingOverride(type.namingOverrides) &&
      type.members.every(({ name }) => name === null);
    const names = type.members.map(({ value }) =>
      this.goNamingService.toEnumConstantName(enumName, String(value), context.namingContext),
    );
    const written = names.filter((name): name is string => name !== null);
    const isNamed = written.length === names.length && new Set(written).size === written.length;
    return isPlain && isNamed && written.length > 0 ? written : null;
  }

  /**
   * Reads a union as an open enum: one plain string variant, and either one string enum or string
   * constants (A's `AnthropicBeta`, spec anthropic-04225437-openapi.yml:15163-15166, and `Model`,
   * :15492-15577@80df704), as a string enum whose members the constants are.
   *
   * @param definition - a declared model.
   * @param context - the SDK model and its naming.
   * @returns the enum its constants form, a constant's deprecation message being its member's, or
   *   `null` when the model is not an open enum v2 writes: a `oneOf`, a discriminated, nullable or
   *   renamed union, a variant that is not a plain string, a non-string, nominal, nullable or
   *   deprecated-without-message variant, an enum member with a deprecation (no pin shows one), or
   *   a value no constant name is observed for.
   */
  toOpenEnum(definition: IModelDefinition, context: IGoTypeContext): IEnumTypeReference | null {
    const { nonObjectType: type, name } = definition;
    const enumType = type?.kind === TypeReferenceKind.union ? this.readOpenEnumUnion(type) : null;
    const isNamed = enumType !== null && this.toEnumConstantNames(enumType, name, context) !== null;
    return isNamed ? enumType : null;
  }

  /** An open enum union's enum, or `null` when the union is not one. */
  private readOpenEnumUnion(type: IUnionTypeReference): IEnumTypeReference | null {
    const others = type.variants.filter(({ type: variant }) => !this.isPlainStringType(variant));
    const [first] = others;
    if (first === undefined || !this.isOpenEnumShape(type, others)) {
      return null;
    }
    return first.type.kind === TypeReferenceKind.enum
      ? this.toEnumVariantEnum(first.type, others.length)
      : this.toConstantsEnum(others);
  }

  /** Whether a union is one open enum's shape: its non-string variants are plain and unrenamed. */
  private isOpenEnumShape(
    type: IUnionTypeReference,
    others: readonly IUnionVariantModel[],
  ): boolean {
    return (
      others.length === type.variants.length - 1 &&
      !type.isExclusive &&
      !type.isNullable &&
      type.discriminatorProperty === null &&
      type.namingOverrides.length === 0 &&
      others.every(
        ({ namingOverrides, excludedTargets }) =>
          namingOverrides.length === 0 && excludedTargets.length === 0,
      )
    );
  }

  /** An open enum's one enum variant, when it is a plain, undeprecated one. */
  private toEnumVariantEnum(
    type: IEnumTypeReference,
    variantCount: number,
  ): IEnumTypeReference | null {
    const isWritten =
      variantCount === 1 &&
      !type.isNullable &&
      type.members.every(({ deprecation }) => deprecation === null);
    return isWritten ? type : null;
  }

  /** Whether a type is a non-nullable string with no format or constraint: an open enum's open side. */
  private isPlainStringType(type: TypeReference): boolean {
    return (
      type.kind === TypeReferenceKind.primitive &&
      type.primitive === PrimitiveKind.string &&
      type.format === null &&
      type.constraints === null &&
      !type.isNullable
    );
  }

  /**
   * Names the `shared/constant` type of a v2 string constant: its value in PascalCase, the
   * separators dropped and the initialisms kept, as `"char_location"` is `CharLocation`,
   * `"application/pdf"` `ApplicationPDF` and `"bash_20241022"` `Bash20241022`
   * (A:shared/constant/constants.go:34-60@80df704).
   *
   * @param type - a field's type.
   * @param namingContext - the SDK model's casing and the Go surface.
   * @returns the type name, or `null` for anything but a non-nullable, non-nominal string constant
   *   whose value the enum-constant rule names (a digit-leading value is refused on v2, ON-50).
   */
  toConstantTypeName(type: TypeReference, namingContext: IGoNamingContext): string | null {
    if (
      type.kind !== TypeReferenceKind.constant ||
      typeof type.value !== 'string' ||
      type.isNullable ||
      type.isNominal
    ) {
      return null;
    }
    const name = this.goNamingService.toEnumConstantName('', type.value, namingContext);
    return name === '' ? null : name;
  }

  /**
   * Whether a params field is a required open enum in a JSON body, which v2 writes as its alias
   * (`Model Model`, A:message.go:9171@80df704); no pin shows an optional one or another body.
   *
   * @param type - the field's type.
   * @param isRequired - whether the field is required.
   * @param encoding - the params struct's encoding.
   * @param context - the SDK model and its naming.
   * @returns whether the field is written as the open enum's alias.
   */
  isOpenEnumField(
    type: TypeReference,
    isRequired: boolean,
    encoding: GoParamsEncoding,
    context: IGoTypeContext,
  ): boolean {
    const definition =
      type.kind === TypeReferenceKind.model
        ? context.model.models.find(({ name }) => name === type.name)
        : undefined;
    return (
      isRequired &&
      encoding === GoParamsEncoding.json &&
      definition !== undefined &&
      !this.isComposedModel(definition) &&
      this.toOpenEnum(definition, context) !== null
    );
  }

  /**
   * Whether a response field of an open enum is written: required and not nullable, the only form A
   * shows (`Model Model`, A:message.go:3383@80df704).
   *
   * @param property - the field, or `null` where a model is not a field's type (a list's element).
   * @returns whether the field is written.
   */
  isOpenEnumResponseField(property: IPropertyModel | null): boolean {
    return property !== null && property.isRequired && !property.type.isNullable;
  }

  /** The enum of an open enum's string constants, or `null` when any is not a written one. */
  private toConstantsEnum(variants: readonly IUnionVariantModel[]): IEnumTypeReference | null {
    const members = variants.flatMap(({ type, deprecation }) =>
      type.kind === TypeReferenceKind.constant &&
      typeof type.value === 'string' &&
      !type.isNullable &&
      !type.isNominal &&
      deprecation !== ''
        ? [{ value: type.value, name: null, description: null, deprecation }]
        : [],
    );
    return members.length === variants.length
      ? {
          kind: TypeReferenceKind.enum,
          primitive: PrimitiveKind.string,
          members,
          isNullable: false,
          isNominal: false,
          namingOverrides: [],
        }
      : null;
  }

  /**
   * Whether a model is outside what v2 writes as its own declaration: composed, mapped, aliased or
   * carrying a Go naming override.
   *
   * @param definition - a declared model.
   * @returns whether v2 refuses it.
   */
  isComposedModel(definition: IModelDefinition): boolean {
    return (
      definition.composedModels.length > 0 ||
      definition.unmergedTypes.length > 0 ||
      definition.additionalProperties !== null ||
      definition.aliasOf !== null ||
      this.hasGoNamingOverride(definition.namingOverrides)
    );
  }

  /**
   * Whether a Go `x-stainless-naming` override applies; no pin shows one, so its type is refused.
   *
   * @param overrides - a type's or model's naming overrides.
   * @returns whether one targets Go.
   */
  hasGoNamingOverride(overrides: readonly INamingOverrideModel[]): boolean {
    return overrides.some(({ target }) => target === goTarget);
  }

  /**
   * Writes a primitive without a format, the same on both surfaces (v1: O:agency.go:95,104@f279718,
   * L:card.go:1303@008aeaf).
   *
   * @param type - the type.
   * @returns the Go type, or `null` for anything else.
   */
  toPrimitiveType(type: TypeReference): string | null {
    if (type.kind !== TypeReferenceKind.primitive || type.format !== null) {
      return null;
    }
    return goPrimitiveTypes.get(type.primitive) ?? null;
  }
}
