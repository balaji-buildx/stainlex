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
  /** The parts of the schema no object can merge, as `IObjectTypeReference.unmergedTypes` (F7). */
  unmergedTypes: readonly TypeReference[];
  /**
   * The model's type when its schema is not an object (a union, an enum, a constant, a scalar, an
   * array or another model), or `null` for an object model, whose type is its properties.
   */
  nonObjectType: TypeReference | null;
  /** The schema's `description`, or `null` when it has none. */
  description: string | null;
}
