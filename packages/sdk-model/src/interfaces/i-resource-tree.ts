import type { IMethodModel } from './i-method-model.js';
import type { IResourceModel } from './i-resource-model.js';

/**
 * The resource tree of one config: the resources, and the methods that sit on the client (F6).
 */
export interface IResourceTree {
  /** The top-level resources, `$client` and `$shared` excluded, in the config's source order. */
  resources: readonly IResourceModel[];
  /** The methods of `resources.$client`, in the config's source order. */
  clientMethods: readonly IMethodModel[];
}
