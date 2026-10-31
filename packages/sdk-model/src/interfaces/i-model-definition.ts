import type { IModelTypeReference } from './i-model-type-reference.js';
import type { IPropertyModel } from './i-property-model.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * A model declared under `resources.<r>.models` (F7): one named type that every method using its
 * schema shares.
 */
export interface IModelDefinition {
  /** The type name, PascalCase: `account` in the config becomes `Account`. */
  name: string;
  /**
   * The snake_case name of the resource that declares it, for example `accounts`, so a target
   * writer can place the model in that resource's file without reading the config.
   */
  resourceName: string;
  /** The schema's properties, in the order the spec lists them, with its `allOf` merged in. */
  properties: readonly IPropertyModel[];
  /**
   * The type of the properties `properties` does not list, from `additionalProperties`, or `null`
   * when it is absent or `false` (D41).
   */
  additionalProperties: TypeReference | null;
  /** The declared models the schema's `allOf` composes into it, in `allOf` order (F7). */
  composedModels: readonly IModelTypeReference[];
  /** The schema's `description`, or `null` when it has none. */
  description: string | null;
}
