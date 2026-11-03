import type { INamingOverrideModel } from './i-naming-override-model.js';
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
  /**
   * The variant's deprecation, as an enum member's: the message, an empty string for `deprecated:
   * true` without one, or `null` when it is not deprecated. The reference SDK writes nothing for it
   * (F8).
   */
  deprecation: string | null;
  /**
   * The targets the variant is excluded from, by its schema's `x-stainless-skip`,
   * `x-stainless-model-skip` and `x-stainless-model-only`, as a property's; empty when it is written
   * for every target. A writer omits it from the union.
   */
  excludedTargets: readonly string[];
  /**
   * The `x-stainless-naming` overrides of the variant's own schema when its type cannot carry them:
   * a variant that is a `$ref` (Anthropic's Go `variant_constructor`), a constant or a scalar.
   * Empty when its type, an object, union, enum or array, carries them (F7, F8; erratum 33-R1).
   */
  namingOverrides: readonly INamingOverrideModel[];
}
