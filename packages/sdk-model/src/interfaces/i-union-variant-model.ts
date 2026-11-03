import type { TypeReference } from './i-type-reference.js';

/**
 * One variant of a union (F7).
 */
export interface IUnionVariantModel {
  /**
   * The variant's name: its model name, else `x-stainless-variantName`, else its title and ref name
   * in the order the edition sets, else a `UnionVariant<n>` placeholder.
   */
  name: string;
  /** The variant's type. */
  type: TypeReference;
  /** The discriminator value that selects it, or `null` when the union has none or it is unknown. */
  discriminatorValue: string | null;
  /**
   * The component `$ref` the variant is written as when it names no declared model, which normalizer
   * V1 reads to merge a referenced union's variants into this union; `null` for an inline variant or
   * a declared model.
   */
  reference: string | null;
}
