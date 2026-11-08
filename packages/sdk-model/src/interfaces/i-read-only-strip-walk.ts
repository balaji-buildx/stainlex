import type { IModelDefinition } from './i-model-definition.js';

/**
 * Where the read-only walk of an example's value stands.
 */
export interface IReadOnlyStripWalk {
  /** Every declared model. */
  models: readonly IModelDefinition[];
  /** The wire names from the params field down to the value. */
  path: readonly string[];
}
