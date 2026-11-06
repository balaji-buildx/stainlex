import type { IUnionTypeReference } from './i-union-type-reference.js';
import type { IUnionVariantModel } from './i-union-variant-model.js';

/**
 * A union variant that `$ref`s a union, whose variants normalizer V1 merges into the enclosing union
 * (F7).
 */
export interface IReferencedUnionVariant extends IUnionVariantModel {
  /** The referenced union. */
  type: IUnionTypeReference;
  /** The `$ref` the variant is written as. */
  reference: string;
}
