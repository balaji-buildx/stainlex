import {
  type IUnionTypeReference,
  type IUnionVariantModel,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { goTarget } from './go-target.constant.js';

/**
 * A union's variants written for Go, in spec order (moved from `V1TypeService` in task 636 B3-v1,
 * unchanged).
 *
 * @param type - the union.
 * @returns the variants not excluded from Go.
 */
export const listWrittenVariants = (type: IUnionTypeReference): IUnionVariantModel[] =>
  type.variants.filter(({ excludedTargets }) => !excludedTargets.includes(goTarget));

/**
 * Whether a union has no discriminator and two or more variants, none twice: two variants of one
 * declared model, or of one primitive kind, collide (`V1TypeService`'s plain union, moved here in
 * task 636 B3-v1, unchanged).
 *
 * @param type - the union.
 * @param variants - its written variants.
 * @returns whether it has.
 */
export const hasDistinctVariants = (
  type: IUnionTypeReference,
  variants: readonly IUnionVariantModel[],
): boolean => {
  const keys = variants.map(({ type: variantType }) => {
    if (variantType.kind === TypeReferenceKind.model) {
      return variantType.name;
    }
    return variantType.kind === TypeReferenceKind.primitive
      ? variantType.kind + variantType.primitive
      : variantType.kind;
  });
  return (
    type.discriminatorProperty === null &&
    variants.length >= 2 &&
    new Set(keys).size === keys.length
  );
};
