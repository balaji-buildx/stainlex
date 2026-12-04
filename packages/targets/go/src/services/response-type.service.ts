import {
  type IEnumTypeReference,
  type IMethodModel,
  type IModelDefinition,
  type IPropertyModel,
  type IUnionTypeReference,
  type IUnionVariantModel,
  ModelWireUse,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { orderGoFields } from '../constants/go-field-order.constant.js';
import { goTarget } from '../constants/go-target.constant.js';
import { listResponseProperties } from '../constants/go-written-scope.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { IGoUnionField } from '../interfaces/i-go-union-field.js';
import type { IGoUnionVariant } from '../interfaces/i-go-union-variant.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoTypeService } from './go-type.service.js';

/** What a v2 response union's struct name ends with (A:message.go:5384@80df704). */
const responseUnionSuffix = 'Union';

/** The package a v2 constant type lives in (A:message.go:5342@80df704). */
const constantPackage = 'constant';

/** The Go type of a flattened union's discriminator field (A:message.go:5397-5399@80df704). */
const discriminatorType = 'string';

/**
 * Writes the Go types of a v2 response, and says which it cannot write yet: one rule for the
 * writers and the shape finder, so a type is written or refused, never dropped (P1; task 448).
 *
 * @remarks
 * Sources are H (hypeman-go `8dd4897`, the reproduced vintage) and A (anthropic-sdk-go `80df704`,
 * an older vintage with hand edits, the only v2 pin with unions and constants).
 * - **Fields.** A primitive, a declared object model, a list of those or of a declared union model
 *   (`Citations []TextCitationUnion`, A:message.go:5340@80df704), an inline string enum
 *   (`<Owner><Property>`, `ImageStatus`, H:image.go:138@8dd4897), a declared string enum
 *   (`BuildStatus`, H:build.go:176@8dd4897), a string constant (`constant.Text`,
 *   A:message.go:5342@80df704), and an inline or declared union (`<Owner><Property>Union`,
 *   `TextCitationUnion`).
 * - **Unions.** Only the flattened, discriminated form whose every variant is a declared object
 *   model carrying the discriminator as a constant, used only in responses: its fields merge the
 *   variants' in variant order (37 of A's 38 flattened unions; the one other carries a hand edit),
 *   and a property two variants type apart is refused, as the merge rule for it is not shown. An
 *   undiscriminated union (10 in A, no `AsAny`), a union with a primitive variant (A shows them only
 *   beside model variants) and a union used in requests (its `toParamUnion` and params form are task
 *   449's) are refused.
 * - **Params forms** are `ParamStructService`'s.
 */
export class ResponseTypeService {
  /**
   * The unions whose fields are being merged, so a union reached again through one of its own
   * variants' fields counts as written while the outer merge decides; empty between calls.
   */
  private readonly unionsInProgress = new Set<IUnionTypeReference>();

  /**
   * @param goTypeService - writes primitives, params fields and enum and constant names.
   * @param goNamingService - names fields and inline types.
   */
  constructor(
    private readonly goTypeService: GoTypeService,
    private readonly goNamingService: GoNamingService,
  ) {}

  /**
   * Says which declared models v2 writes, and as what.
   *
   * @param definition - a declared model.
   * @param context - the SDK model and its naming.
   * @returns its kind, or `null` when v2 cannot write it yet: an alias, an `allOf` composition,
   *   additional properties, a Go naming override, or a non-object type other than a written
   *   string enum, open enum or response union.
   */
  toModelKind(definition: IModelDefinition, context: IGoTypeContext): GoModelKind | null {
    const type = definition.nonObjectType;
    if (this.goTypeService.isComposedModel(definition)) {
      return null;
    }
    if (type === null) {
      return GoModelKind.object;
    }
    if (type.kind === TypeReferenceKind.enum) {
      return this.goTypeService.toEnumConstantNames(type, definition.name, context) === null
        ? null
        : GoModelKind.enum;
    }
    return this.toUnionKind(definition, context);
  }

  /**
   * Writes the type of a response struct's field. A field of an open enum is written when it is
   * required and not nullable (`Model Model`, A:message.go:3383@80df704); no pin shows another.
   *
   * @param property - the field's property.
   * @param ownerName - the struct's type name, which names an inline enum or union.
   * @param context - the SDK model and its naming.
   * @returns the Go type, or `null` when v2 cannot write it yet.
   */
  toResponseFieldType(
    property: IPropertyModel,
    ownerName: string,
    context: IGoTypeContext,
  ): string | null {
    const { type, wireName } = property;
    switch (type.kind) {
      case TypeReferenceKind.enum:
      case TypeReferenceKind.union:
        return this.toInlineFieldType(
          type,
          `${ownerName}${this.toFieldName(wireName, context)}`,
          context,
        );
      case TypeReferenceKind.constant:
        return this.toConstantFieldType(type, context);
      case TypeReferenceKind.model:
        return this.toModelTypeName(type.name, context, property);
      case TypeReferenceKind.array:
        return this.toListType(type.items, context);
      case TypeReferenceKind.object:
        return this.goTypeService.toMapType(type, context.namingContext.surface);
      case TypeReferenceKind.primitive:
        return this.goTypeService.toFormattedType(type, context.namingContext.surface);
    }
  }

  /**
   * Writes the type a v2 method's `res` points at: a primitive, a declared object model or a list
   * of those (`res *[]Card`, H:volume.go:54@8dd4897). No pin shows an enum or a union as a whole
   * v2 response, so those are refused.
   *
   * @param method - the method.
   * @param context - the SDK model and its naming.
   * @returns the Go type, `null` for a method with no response body, or `undefined` when v2 cannot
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
    if (elementType.kind !== TypeReferenceKind.model) {
      return resultType;
    }
    if (!this.isObjectModel(elementType.name, context)) {
      return undefined;
    }
    const named = this.toModelTypeName(elementType.name, context);
    return responseType.kind === TypeReferenceKind.array ? `[]${named}` : named;
  }

  /**
   * Merges a flattened response union's fields: each variant's response fields in struct order,
   * a property written once where it first appears, the discriminator typed `string`
   * (A:message.go:5384-5431@80df704).
   *
   * @param type - the union.
   * @param context - the SDK model and its naming.
   * @returns the fields, or `null` when v2 does not write the union.
   */
  listUnionFields(type: IUnionTypeReference, context: IGoTypeContext): IGoUnionField[] | null {
    const variants = this.listUnionVariants(type, context);
    if (
      variants === null ||
      type.discriminatorProperty === null ||
      this.listUnionVariantNames(type, context) === null
    ) {
      return null;
    }
    if (this.unionsInProgress.has(type)) {
      return [];
    }
    this.unionsInProgress.add(type);
    try {
      return this.mergeUnionFields(type, variants, context);
    } finally {
      this.unionsInProgress.delete(type);
    }
  }

  /** Merges the variants' fields; `null` when two variants type one property apart. */
  private mergeUnionFields(
    type: IUnionTypeReference,
    variants: readonly IModelDefinition[],
    context: IGoTypeContext,
  ): IGoUnionField[] | null {
    const fields = new Map<string, IGoUnionField>();
    for (const variant of variants) {
      for (const property of orderGoFields(listResponseProperties(variant.properties))) {
        const field = this.toUnionField(type, variant, property, context);
        const known = fields.get(property.wireName);
        if (field === null || (known !== undefined && known.goType !== field.goType)) {
          return null;
        }
        fields.set(property.wireName, {
          ...field,
          variantNames: [...(known?.variantNames ?? []), variant.name],
        });
      }
    }
    return [...fields.values()];
  }

  /** One variant's property as a union field, before it is merged; `null` when v2 cannot write it. */
  private toUnionField(
    type: IUnionTypeReference,
    variant: IModelDefinition,
    property: IPropertyModel,
    context: IGoTypeContext,
  ): IGoUnionField | null {
    const isDiscriminator = property.wireName === type.discriminatorProperty;
    const goType = isDiscriminator
      ? discriminatorType
      : this.toResponseFieldType(property, variant.name, context);
    return goType === null
      ? null
      : {
          wireName: property.wireName,
          goName: this.toFieldName(property.wireName, context),
          goType,
          variantNames: [variant.name],
          isDiscriminator,
        };
  }

  /**
   * The declared object models a flattened response union's variants are, in variant order.
   *
   * @param type - the union.
   * @param context - the SDK model and its naming.
   * @returns the variants, or `null` unless there are two or more, none nullable, each a declared
   *   object model whose discriminator property is the constant of its discriminator value.
   */
  listUnionVariants(type: IUnionTypeReference, context: IGoTypeContext): IModelDefinition[] | null {
    const written = type.variants.filter(
      ({ excludedTargets }) => !excludedTargets.includes(goTarget),
    );
    const definitions = written.map((variant) => this.toVariantModel(type, variant, context));
    const isWritten =
      !type.isNullable &&
      !this.goTypeService.hasGoNamingOverride(type.namingOverrides) &&
      definitions.length >= 2 &&
      definitions.every((definition) => definition !== null && definition.nonObjectType === null);
    return isWritten ? definitions.filter((definition) => definition !== null) : null;
  }

  /**
   * A union variant's declared model, when it carries the discriminator as the constant of its
   * discriminator value.
   *
   * @param type - the union.
   * @param variant - one of its variants.
   * @param context - the SDK model and its naming.
   * @returns the model, or `null`.
   */
  private toVariantModel(
    type: IUnionTypeReference,
    variant: IUnionVariantModel,
    context: IGoTypeContext,
  ): IModelDefinition | null {
    const definition =
      variant.type.kind === TypeReferenceKind.model && !variant.type.isNullable
        ? this.findModel(variant.type.name, context)
        : undefined;
    return definition !== undefined &&
      !this.goTypeService.isComposedModel(definition) &&
      this.isDiscriminatedBy(definition, type, variant)
      ? definition
      : null;
  }

  /** Whether a variant's model carries the union's discriminator as its value's constant. */
  private isDiscriminatedBy(
    definition: IModelDefinition,
    type: IUnionTypeReference,
    variant: IUnionVariantModel,
  ): boolean {
    const discriminator = definition.properties.find(
      ({ wireName }) => wireName === type.discriminatorProperty,
    );
    return (
      discriminator?.type.kind === TypeReferenceKind.constant &&
      discriminator.type.value === variant.discriminatorValue
    );
  }

  /**
   * Names a flattened response union's variants for its `AsAny` switch and `As` methods.
   *
   * @param type - the union.
   * @param context - the SDK model and its naming.
   * @returns the variants in order, or `null` when the union is not written or two discriminator
   *   values give one method name, or one gives none.
   */
  listUnionVariantNames(
    type: IUnionTypeReference,
    context: IGoTypeContext,
  ): IGoUnionVariant[] | null {
    const definitions = this.listUnionVariants(type, context);
    const written = type.variants.filter(
      ({ excludedTargets }) => !excludedTargets.includes(goTarget),
    );
    const variants = written.flatMap(({ discriminatorValue }, index) => {
      const typeName = definitions?.[index]?.name;
      const valueName =
        discriminatorValue === null
          ? null
          : this.goNamingService.toEnumConstantName('', discriminatorValue, context.namingContext);
      return typeName === undefined ||
        discriminatorValue === null ||
        valueName === null ||
        valueName === ''
        ? []
        : [{ typeName, discriminatorValue, methodName: `As${valueName}` }];
    });
    const isNamed =
      variants.length === written.length &&
      new Set(variants.map(({ methodName }) => methodName)).size === variants.length;
    return isNamed ? variants : null;
  }

  /**
   * Lists what v2 cannot write of a declared model's response side, for the shape finder:
   * anything but a plain object of written types, a string enum or a written response union.
   *
   * @param definition - a declared model.
   * @param context - the SDK model and its naming.
   * @returns each part, worded for the shape's description; empty when it is written.
   */
  listUnwrittenModelParts(definition: IModelDefinition, context: IGoTypeContext): string[] {
    const kind = this.toModelKind(definition, context);
    if (kind === null) {
      return [
        'not a plain object, a string enum, an open enum or a discriminated union of object models used only in responses',
      ];
    }
    if (kind !== GoModelKind.object || definition.wireUse === ModelWireUse.request) {
      return [];
    }
    return listResponseProperties(definition.properties)
      .filter((property) => this.toResponseFieldType(property, definition.name, context) === null)
      .map(({ wireName }) => `property ${wireName}`);
  }

  /**
   * Names a struct field.
   *
   * @param wireName - its wire name.
   * @param context - the SDK model and its naming.
   * @returns its exported Go name, for example `CreatedAt`.
   */
  toFieldName(wireName: string, context: IGoTypeContext): string {
    return this.goNamingService.toExportedName(wireName, context.namingContext);
  }

  /**
   * Finds a declared model by its type name.
   *
   * @param name - the type name.
   * @param context - the SDK model and its naming.
   * @returns the model, or `undefined`.
   */
  findModel(name: string, context: IGoTypeContext): IModelDefinition | undefined {
    return context.model.models.find((definition) => definition.name === name);
  }

  /** A union model's kind: an open enum, else a flattened response union, else `null`. */
  private toUnionKind(definition: IModelDefinition, context: IGoTypeContext): GoModelKind | null {
    const type = definition.nonObjectType;
    if (this.goTypeService.toOpenEnum(definition, context) !== null) {
      return GoModelKind.openEnum;
    }
    const isWrittenUnion =
      type?.kind === TypeReferenceKind.union &&
      definition.wireUse === ModelWireUse.response &&
      this.listUnionFields(type, context) !== null;
    return isWrittenUnion ? GoModelKind.union : null;
  }

  /**
   * Whether a model name is a declared enum v2 writes, as a list's element (task 450).
   *
   * @param name - a declared model's name.
   * @param context - the SDK model and its naming.
   * @returns whether it is written as an enum.
   */
  isDeclaredEnum(name: string, context: IGoTypeContext): boolean {
    const definition = this.findModel(name, context);
    return definition !== undefined && this.toModelKind(definition, context) === GoModelKind.enum;
  }

  /** A string constant's type, in package `constant`. */
  private toConstantFieldType(type: TypeReference, context: IGoTypeContext): string | null {
    const constantName = this.goTypeService.toConstantTypeName(type, context.namingContext);
    return constantName === null ? null : `${constantPackage}.${constantName}`;
  }

  /**
   * An inline enum's or union's type: `<Owner><Property>`, a union with `Union` after it. A name
   * another declaration takes is refused by `NameCollisionService`.
   */
  private toInlineFieldType(
    type: IEnumTypeReference | IUnionTypeReference,
    inlineName: string,
    context: IGoTypeContext,
  ): string | null {
    const isEnum = type.kind === TypeReferenceKind.enum;
    const isWritten = isEnum
      ? this.goTypeService.toEnumConstantNames(type, inlineName, context) !== null
      : this.listUnionFields(type, context) !== null;
    const typeName = isEnum ? inlineName : `${inlineName}${responseUnionSuffix}`;
    return isWritten ? typeName : null;
  }

  /**
   * A declared model's Go type: an object or enum by its name, a union with `Union` after it. An open
   * enum is written only as a required, non-nullable field, so only for a `property`.
   */
  private toModelTypeName(
    name: string,
    context: IGoTypeContext,
    property: IPropertyModel | null = null,
  ): string | null {
    const definition = this.findModel(name, context);
    const kind = definition === undefined ? null : this.toModelKind(definition, context);
    if (kind === GoModelKind.union) {
      return this.goTypeService.qualifyModelName(`${name}${responseUnionSuffix}`, name, context);
    }
    const isRefused =
      kind === null ||
      (kind === GoModelKind.openEnum && !this.goTypeService.isOpenEnumResponseField(property));
    return isRefused ? null : this.goTypeService.qualifyModelName(name, name, context);
  }

  /** A list's type: of primitives, declared object or union models, or lists of those. */
  private toListType(items: TypeReference, context: IGoTypeContext): string | null {
    if (items.isNullable) {
      return null;
    }
    if (items.kind === TypeReferenceKind.model) {
      const elementType = this.isDeclaredEnum(items.name, context)
        ? null
        : this.toModelTypeName(items.name, context);
      return elementType === null ? null : `[]${elementType}`;
    }
    const itemType =
      items.kind === TypeReferenceKind.array
        ? this.toListType(items.items, context)
        : this.goTypeService.toPrimitiveType(items);
    return itemType === null ? null : `[]${itemType}`;
  }

  /** Whether a name is a declared object model v2 writes. */
  private isObjectModel(name: string, context: IGoTypeContext): boolean {
    const definition = this.findModel(name, context);
    return definition !== undefined && this.toModelKind(definition, context) === GoModelKind.object;
  }
}
