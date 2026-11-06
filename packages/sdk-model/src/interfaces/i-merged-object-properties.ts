import type { IPropertyModel } from './i-property-model.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * The properties of an object once the declared models its `allOf` composes are resolved and merged
 * in, which `DefaultValueService` checks a default's keys against.
 */
export interface IMergedObjectProperties {
  /** The own properties, then each composed model's, in `allOf` order. */
  properties: readonly IPropertyModel[];
  /**
   * The type of the keys no property lists: the first part's `additionalProperties` that has one,
   * else `null`.
   */
  additionalProperties: TypeReference | null;
}
