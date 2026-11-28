import {
  type IEnumTypeReference,
  type IMethodModel,
  type IModelDefinition,
  type IParameterModel,
  type IUnionTypeReference,
  type IUnionVariantModel,
  ModelWireUse,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { DiagnosticSeverity, type ITargetWarning } from '@stainlex/writer-kit';

import { goTarget } from '../constants/go-target.constant.js';
import {
  listBodyFields,
  listRequestProperties,
  listResponseProperties,
} from '../constants/go-written-scope.constant.js';
import { goV1SharedUnionTypes } from '../constants/go-v1-shared-union-types.constant.js';
import { goV1StringFormats } from '../constants/go-v1-string-formats.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoTypeService } from './go-type.service.js';

/** What a response union's interface name ends with (L:card.go:971@008aeaf). */
const responseUnionSuffix = 'Union';

/** What the params form of a declared union model's interface name ends with (L:authrulev2.go:4558@008aeaf). */
const paramUnionSuffix = 'UnionParam';

/** The catalogued Note for a name Go does not allow (stainless-diagnostics, F23). */
const nameNotAllowedCode = 'Go/NameNotAllowed';

/**
 * Writes the Go types of the v1 surface, and says which it cannot write yet: one rule for the
 * writers and the shape finder, so a type is written or refused, never dropped (P1).
 *
 * @remarks
 * Sources are the v1 pins O (OneBusAway `f279718`), L (lithic-go `008aeaf`) and K (knock-go
 * `4b86a0d`); go-output-observed-v1 and v1-3.
 * - **Responses.** A primitive (with a `format` only as `goV1StringFormats` lists), a declared
 *   model, a list of those (with no format on its items), an inline
 *   string enum (`<Owner><Property>`, O:reportproblemwithstop.go:74@f279718) and an inline union
 *   (`<Owner><Property>Union`, L:card.go:971@008aeaf).
 * - **Params.** Every field is `param.Field[T]` (L:card.go:1197-1325@008aeaf): T is a primitive, a
 *   list of primitives, an inline string enum, a declared enum model (`param.Field[EventStream]`,
 *   L:authrulev2.go:9916@008aeaf) or a declared union model's `…UnionParam`
 *   (L:authrulev2.go:1186@008aeaf), or a declared object model's params form, `<Model>Param`
 *   (`param.Field[AddressUpdateParam]`, L:accountholder.go:2950@008aeaf). A model in the
 *   `shared` package (`shared.CarrierParam`, L:card.go:1215@008aeaf) is not written yet. Anything
 *   nullable is refused: no pin tags a v1 params field nullable.
 * - **Unions.** Only the interface form whose markers are exported (`Implements<Union>()`), which
 *   is the form of every union with a primitive variant, since `shared.Union*` lives in another
 *   package (L:shared/union.go:11-28@008aeaf). A union of objects only is written by L as a
 *   flattened struct with an unexported marker (L:card.go:990-1043@008aeaf); when it takes that
 *   form is UNCONFIRMED, so it is refused, as is a discriminated union and an inline union in a
 *   method's params (L writes those as `…ParamsBodyUnion` structs, L:authrulev2.go:10609@008aeaf).
 */
export class V1TypeService {
  /**
   * @param goNamingService - names enum types, their constants and inline type names.
   * @param goTypeService - writes the primitives, the same on both surfaces.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly goTypeService: GoTypeService,
  ) {}

  /**
   * Writes the type of a response field.
   *
   * @param type - the field's type.
   * @param ownerName - the Go type that holds the field, which names an inline enum or union.
   * @param propertyName - the field's snake_case name.
   * @param context - the SDK model and its naming.
   * @returns the Go type, or `null` when v1 cannot write it yet.
   */
  toResponseType(
    type: TypeReference,
    ownerName: string,
    propertyName: string,
    context: IGoTypeContext,
  ): string | null {
    if (type.kind === TypeReferenceKind.enum) {
      const enumName = this.toInlineTypeName(ownerName, propertyName, context);
      return this.toEnumConstantNames(type, enumName, context) === null ? null : enumName;
    }
    if (type.kind === TypeReferenceKind.union) {
      return this.isWrittenResponseUnion(type, context)
        ? `${this.toInlineTypeName(ownerName, propertyName, context)}${responseUnionSuffix}`
        : null;
    }
    return this.toElementType(type, false, context);
  }

  /**
   * Writes the type of a method's params field: `param.Field[T]`, required or not.
   *
   * @param type - the field's type.
   * @param ownerName - the params type, which names an inline enum.
   * @param propertyName - the field's snake_case name.
   * @param context - the SDK model and its naming.
   * @returns the Go type, or `null` when v1 cannot write it yet.
   */
  toParamsFieldType(
    type: TypeReference,
    ownerName: string,
    propertyName: string,
    context: IGoTypeContext,
  ): string | null {
    if (type.isNullable || type.kind === TypeReferenceKind.union) {
      return null;
    }
    const valueType =
      type.kind === TypeReferenceKind.enum
        ? this.toResponseType(type, ownerName, propertyName, context)
        : this.toElementType(type, true, context);
    return valueType === null ? null : `param.Field[${valueType}]`;
  }

  /**
   * Whether v1 writes a query parameter as a field of its method's query params struct: the method
   * has no JSON body fields, the SDK sends no default of its own and it is not soft-required (no v1
   * pin shows either), and its type is one O or L sends in a query, a primitive (`time.Time` for a
   * `date-time`, O:arrivalanddeparture.go:779@f279718), an enum (L:accountactivity.go:1572@008aeaf;
   * `EventStream`, L:authrulev2.go:10516@008aeaf), or a list of primitives (`[]string`,
   * L:externalbankaccount.go:1623@008aeaf), through `toParamsFieldType`. A nested object is pinned in
   * a query (K:message.go:1380,1434-1452@4b86a0d) but not written yet: no conformance fixture builds
   * on v1 by it alone (task 464); a model has no v1 pin in a query. A list of enums is pinned (`[]EventListParamsEventType`,
   * L:event.go:776@008aeaf) but `toParamsFieldType` refuses it, as in a JSON body; it stays refused.
   *
   * @param method - the written method.
   * @param parameter - its query parameter.
   * @param ownerName - its params type, which names an inline enum.
   * @param context - the SDK model and its naming.
   * @returns whether it is written.
   */
  isWrittenQueryField(
    method: IMethodModel,
    parameter: IParameterModel,
    ownerName: string,
    context: IGoTypeContext,
  ): boolean {
    const { type } = parameter;
    return (
      listBodyFields(method).length === 0 &&
      !parameter.isDefaultSent &&
      !parameter.isSoftRequired &&
      this.isQueryType(type, context) &&
      this.toParamsFieldType(type, ownerName, parameter.name, context) !== null
    );
  }

  /** Whether a type, or a list's items, is a primitive or an enum, inline or declared. */
  private isQueryType(type: TypeReference, context: IGoTypeContext): boolean {
    const element = type.kind === TypeReferenceKind.array ? type.items : type;
    if (element.kind === TypeReferenceKind.model) {
      return this.findModel(element.name, context)?.nonObjectType?.kind === TypeReferenceKind.enum;
    }
    return element.kind === TypeReferenceKind.primitive || element.kind === TypeReferenceKind.enum;
  }

  /**
   * Names an inline enum or union's type, `<Owner><Property>` (O:reportproblemwithstop.go:74@f279718).
   *
   * @param ownerName - the Go type that holds the property.
   * @param propertyName - the property's snake_case name.
   * @param context - the SDK model and its naming.
   * @returns the type name, without a union's suffix.
   */
  toInlineTypeName(ownerName: string, propertyName: string, context: IGoTypeContext): string {
    return `${ownerName}${this.goNamingService.toExportedName(propertyName, context.namingContext)}`;
  }

  /**
   * Names a declared object model's params form, `<Model>Param` (L:accountholder.go:679@008aeaf).
   *
   * @param modelName - the model's type name.
   * @returns for example `AddressUpdateParam`.
   */
  toParamFormName(modelName: string): string {
    return this.goTypeService.toParamFormName(modelName);
  }

  /**
   * Writes the `format` tag a field keeps (`goV1StringFormats`).
   *
   * @param type - the field's type.
   * @returns ` format:"<format>"` for a formatted primitive, else `''`.
   */
  toFormatTag(type: TypeReference): string {
    return type.kind === TypeReferenceKind.primitive && type.format !== null
      ? ` format:"${type.format}"`
      : '';
  }

  /**
   * Whether a field's Go type is `time.Time`, which its file imports `time` for.
   *
   * @param type - the field's type.
   * @returns whether it is a `date-time` string.
   */
  isTimeType(type: TypeReference): boolean {
    return this.toPrimitiveType(type) === goV1StringFormats.get('date-time');
  }

  /**
   * Names a struct field, exported.
   *
   * @param name - the property's or parameter's snake_case name.
   * @param context - the SDK model and its naming.
   * @returns for example `SpendLimit`.
   */
  toFieldName(name: string, context: IGoTypeContext): string {
    return this.goNamingService.toExportedName(name, context.namingContext);
  }

  /**
   * Names a response union's or a union model's params form's interface.
   *
   * @param baseName - the inline type name or the model's name.
   * @param isParam - whether it is the params form.
   * @returns `<base>Union` or `<base>UnionParam`.
   */
  toUnionName(baseName: string, isParam: boolean): string {
    return `${baseName}${isParam ? paramUnionSuffix : responseUnionSuffix}`;
  }

  /**
   * Writes the type a v1 method's `res` points at: a response object model (`res *Card`,
   * L:card.go:64@008aeaf), a list of them (`res *[]Message`, K:messagebatch.go:41@4b86a0d) or a
   * string (`res *string`, K:audience.go:38@4b86a0d). No pin shows another primitive, an enum or a
   * union as a whole response, so those are refused.
   *
   * @param method - the method.
   * @param context - the SDK model and its naming.
   * @returns the Go type, `null` for a method with no response body, or `undefined` when v1 cannot
   *   write its response.
   */
  toMethodResultType(method: IMethodModel, context: IGoTypeContext): string | null | undefined {
    const resultType = this.goTypeService.toMethodResultType(method);
    const { responseType } = method;
    if (resultType === null || resultType === undefined || responseType === null) {
      return resultType;
    }
    const elementType =
      responseType.kind === TypeReferenceKind.array ? responseType.items : responseType;
    const isWritten =
      elementType.kind === TypeReferenceKind.model
        ? this.isObjectModelType(elementType, context)
        : resultType === 'string';
    return isWritten ? resultType : undefined;
  }

  /**
   * Finds why a string enum cannot be written: a value with no Go name a pin shows (ON-50), which
   * `GoNamingService.toEnumConstantName` leaves to its caller. The shape is refused beside it (Go
   * plan correction 5), as Python's `findNameNote` pairs with its refusal.
   *
   * @param type - the enum.
   * @param enumName - its Go type name.
   * @param specPointer - the JSON pointer of its spec node, or `null`.
   * @param context - the SDK model and its naming.
   * @returns the `Go/NameNotAllowed` finding naming the first such value, or `null`.
   */
  findNameNote(
    type: IEnumTypeReference,
    enumName: string,
    specPointer: string | null,
    context: IGoTypeContext,
  ): ITargetWarning | null {
    const memberWithoutName = type.members.find(
      ({ value }) =>
        this.goNamingService.toEnumConstantName(enumName, String(value), context.namingContext) ===
        null,
    );
    return type.primitive === PrimitiveKind.string && memberWithoutName !== undefined
      ? {
          code: nameNotAllowedCode,
          severity: DiagnosticSeverity.note,
          specPointer,
          description: `enum ${enumName}: the value '${String(memberWithoutName.value)}' has no Go name a pinned SDK shows (ON-50)`,
        }
      : null;
  }

  /**
   * Names each constant of a string enum, `<Type><Value>`, through the naming service's v1 rule.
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
    return this.goTypeService.toEnumConstantNames(type, enumName, context);
  }

  /**
   * Says which declared models v1 writes, and as what.
   *
   * @param definition - a declared model.
   * @param context - the SDK model and its naming.
   * @returns its kind, or `null` when v1 cannot write it yet: an alias, an `allOf` composition (no
   *   embedded field is written), additional properties, or a non-object type other than a written
   *   string enum or union.
   */
  resolveModelKind(definition: IModelDefinition, context: IGoTypeContext): GoModelKind | null {
    const type = definition.nonObjectType;
    if (this.goTypeService.isComposedModel(definition)) {
      return null;
    }
    if (type === null) {
      return GoModelKind.object;
    }
    if (type.kind === TypeReferenceKind.enum) {
      const names = this.toEnumConstantNames(type, definition.name, context);
      return names === null || type.isNullable ? null : GoModelKind.enum;
    }
    return type.kind === TypeReferenceKind.union &&
      this.isWrittenUnionModel(definition, type, context)
      ? GoModelKind.union
      : null;
  }

  /**
   * Lists the properties of an object model v1 cannot write on a side of the wire that uses it: its
   * response struct (`listResponseProperties`), its params form (`listRequestProperties`), or both.
   * A property neither side declares is never refused.
   *
   * @param definition - a declared object model.
   * @param context - the SDK model and its naming.
   * @returns their wire names, in model order.
   */
  listUnwrittenProperties(definition: IModelDefinition, context: IGoTypeContext): string[] {
    const { name, wireUse, properties } = definition;
    const responseProperties =
      wireUse === ModelWireUse.request ? [] : listResponseProperties(properties);
    const requestProperties =
      wireUse === ModelWireUse.response ? [] : listRequestProperties(properties);
    return properties
      .filter(
        (property) =>
          (responseProperties.includes(property) &&
            this.toResponseType(property.type, name, property.wireName, context) === null) ||
          (requestProperties.includes(property) &&
            this.toParamsFieldType(property.type, name, property.wireName, context) === null),
      )
      .map(({ wireName }) => wireName);
  }

  /**
   * A union's variants written for Go, in spec order.
   *
   * @param type - the union.
   * @returns the variants not excluded from Go.
   */
  listWrittenVariants(type: IUnionTypeReference): IUnionVariantModel[] {
    return type.variants.filter(({ excludedTargets }) => !excludedTargets.includes(goTarget));
  }

  /**
   * Finds the declared model a reference names.
   *
   * @param name - the model's type name.
   * @param context - the SDK model.
   * @returns the model, or `undefined` when none has the name.
   */
  findModel(name: string, context: IGoTypeContext): IModelDefinition | undefined {
    return context.model.models.find((definition) => definition.name === name);
  }

  /**
   * Whether a union is written as a response union: undiscriminated, two or more variants, at least
   * one primitive, and each either a primitive or a declared object model, no two alike.
   *
   * @param type - the union.
   * @param context - the SDK model and its naming.
   * @returns whether v1 writes it.
   */
  isWrittenResponseUnion(type: IUnionTypeReference, context: IGoTypeContext): boolean {
    const variants = this.listWrittenVariants(type);
    return (
      this.isPlainUnion(type, variants) &&
      variants.some((variant) => this.isPrimitiveVariant(variant)) &&
      variants.every(
        (variant) =>
          this.isPrimitiveVariant(variant) || this.isObjectModelType(variant.type, context),
      )
    );
  }

  /**
   * Whether a union model's params form is written: its variants are all primitives, since a
   * declared object model's params form is not written yet.
   *
   * @param type - the union.
   * @returns whether v1 writes it.
   */
  isWrittenParamUnion(type: IUnionTypeReference): boolean {
    const variants = this.listWrittenVariants(type);
    return (
      this.isPlainUnion(type, variants) &&
      variants.every((variant) => this.isPrimitiveVariant(variant))
    );
  }

  /**
   * Whether a variant is a primitive a `shared.Union*` type carries.
   *
   * @param variant - the variant.
   * @returns whether it is.
   */
  isPrimitiveVariant(variant: IUnionVariantModel): boolean {
    const { type } = variant;
    return (
      type.kind === TypeReferenceKind.primitive &&
      !type.isNullable &&
      this.goTypeService.toPrimitiveType(type) !== null &&
      goV1SharedUnionTypes.has(type.primitive)
    );
  }

  /** Whether a union model is written on each side of the wire that uses it. */
  private isWrittenUnionModel(
    definition: IModelDefinition,
    type: IUnionTypeReference,
    context: IGoTypeContext,
  ): boolean {
    const isResponseWritten =
      definition.wireUse === ModelWireUse.request || this.isWrittenResponseUnion(type, context);
    const isParamWritten =
      definition.wireUse === ModelWireUse.response || this.isWrittenParamUnion(type);
    return !type.isNullable && isResponseWritten && isParamWritten;
  }

  /** A union with no discriminator, no Go naming override and two or more variants, none twice. */
  private isPlainUnion(
    type: IUnionTypeReference,
    variants: readonly IUnionVariantModel[],
  ): boolean {
    const keys = variants.map(({ type: variantType }) =>
      variantType.kind === TypeReferenceKind.model
        ? variantType.name
        : variantType.kind + this.toPrimitiveKey(variantType),
    );
    return (
      type.discriminatorProperty === null &&
      !this.goTypeService.hasGoNamingOverride(type.namingOverrides) &&
      variants.length >= 2 &&
      new Set(keys).size === keys.length
    );
  }

  /** A variant type's primitive kind, or `''`, so two variants of one primitive collide. */
  private toPrimitiveKey(type: TypeReference): string {
    return type.kind === TypeReferenceKind.primitive ? type.primitive : '';
  }

  /** Whether a type is a non-nullable declared model written as a response struct. */
  private isObjectModelType(type: TypeReference, context: IGoTypeContext): boolean {
    if (type.kind !== TypeReferenceKind.model || type.isNullable) {
      return false;
    }
    const definition = this.findModel(type.name, context);
    return (
      definition?.nonObjectType === null &&
      definition.wireUse !== ModelWireUse.request &&
      this.resolveModelKind(definition, context) === GoModelKind.object
    );
  }

  /**
   * A primitive, a declared model or a list of either, the same in responses and params but for a
   * model: a response names it, and params name only an enum model or a union model's params form.
   */
  private toElementType(
    type: TypeReference,
    isParams: boolean,
    context: IGoTypeContext,
  ): string | null {
    if (type.kind === TypeReferenceKind.array) {
      const hasPlainItems = !type.items.isNullable && this.toFormatTag(type.items) === '';
      const itemType = hasPlainItems ? this.toElementType(type.items, isParams, context) : null;
      return itemType === null || type.items.kind === TypeReferenceKind.array
        ? null
        : `[]${itemType}`;
    }
    if (type.kind === TypeReferenceKind.model) {
      return this.toModelType(type.name, isParams, context);
    }
    return this.toPrimitiveType(type);
  }

  /** A primitive: the shared Go type, or a string `format` v1 writes (`goV1StringFormats`). */
  private toPrimitiveType(type: TypeReference): string | null {
    if (type.kind !== TypeReferenceKind.primitive || type.format === null) {
      return this.goTypeService.toPrimitiveType(type);
    }
    return type.primitive === PrimitiveKind.string
      ? (goV1StringFormats.get(type.format) ?? null)
      : null;
  }

  /** A declared model's Go type: its name, a union's `…Union`, or a params field's form of it. */
  private toModelType(name: string, isParams: boolean, context: IGoTypeContext): string | null {
    const definition = this.findModel(name, context);
    const kind = definition === undefined ? null : this.resolveModelKind(definition, context);
    if (kind === GoModelKind.enum) {
      return name;
    }
    const unusedSide = isParams ? ModelWireUse.response : ModelWireUse.request;
    if (kind === null || definition?.wireUse === unusedSide) {
      return null;
    }
    return this.toSideName(name, kind, isParams);
  }

  /**
   * Names a union or object model on one side of the wire: `…Union`/`…UnionParam`, or the
   * name/`…Param`; an enum's name on either side.
   *
   * @param name - the declared model's name.
   * @param kind - what v1 writes it as (`resolveModelKind`).
   * @param isParams - whether the side is the params side.
   * @returns the Go type name.
   */
  toSideName(name: string, kind: GoModelKind, isParams: boolean): string {
    if (kind === GoModelKind.union) {
      return this.toUnionName(name, isParams);
    }
    return isParams ? this.toParamFormName(name) : name;
  }
}
