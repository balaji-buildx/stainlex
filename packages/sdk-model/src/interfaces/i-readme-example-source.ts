import type { IMethodModel } from './i-method-model.js';
import type { IModelDefinition } from './i-model-definition.js';
import type { IResourceModel } from './i-resource-model.js';

/**
 * What the README examples are resolved against: the methods they call, and the models those
 * methods' parameters refer to.
 */
export interface IReadmeExampleSource {
  /** The SDK model's resources, each method with its page set. */
  resources: readonly IResourceModel[];
  /** The client's own methods. */
  clientMethods: readonly IMethodModel[];
  /** Every declared model, with its wire use recorded. */
  models: readonly IModelDefinition[];
}
