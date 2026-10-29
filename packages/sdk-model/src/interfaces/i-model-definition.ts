import type { IPropertyModel } from './i-property-model.js';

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
  /** The schema's properties, in the order the spec lists them. */
  properties: readonly IPropertyModel[];
  /** The schema's `description`, or `null` when it has none. */
  description: string | null;
}
