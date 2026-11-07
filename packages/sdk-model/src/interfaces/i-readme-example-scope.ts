import type { IMethodModel } from './i-method-model.js';
import type { IModelDeclarationContext } from './i-model-declaration-context.js';
import type { IResourceModel } from './i-resource-model.js';

/**
 * What every README example slot is resolved against: the methods it may call and where it reports.
 */
export interface IReadmeExampleScope {
  /** The SDK model's resources. */
  resources: readonly IResourceModel[];
  /** The client's own methods. */
  clientMethods: readonly IMethodModel[];
  /** The config and the collector. */
  context: IModelDeclarationContext;
  /** The targets generated, each of which must write the method. */
  generatedTargets: readonly string[];
}
