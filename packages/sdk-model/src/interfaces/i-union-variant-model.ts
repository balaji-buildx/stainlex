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
}
