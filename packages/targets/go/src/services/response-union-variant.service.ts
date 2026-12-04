import {
  type IModelDefinition,
  type IUnionTypeReference,
  type IUnionVariantModel,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { goTarget } from '../constants/go-target.constant.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { IGoUnionVariant } from '../interfaces/i-go-union-variant.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoTypeService } from './go-type.service.js';

/**
 * Resolves the variants of a v2 flattened response union and names them for its `AsAny` switch and
 * `As` methods (task 448; moved out of `ResponseTypeService` in task 636 fix round 1, unchanged).
 *
 * @remarks
 * A variant is written only as a declared object model that carries the union's discriminator as the
 * constant of its discriminator value (A:message.go:5384-5431@80df704).
 */
export class ResponseUnionVariantService {
  /**
   * @param goTypeService - finds declared models and reads Go naming overrides.
   * @param goNamingService - names each variant's `As` method.
   */
  constructor(
    private readonly goTypeService: GoTypeService,
    private readonly goNamingService: GoNamingService,
  ) {}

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
        ? this.goTypeService.findModel(variant.type.name, context)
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
}
