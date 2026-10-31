import type { IConfigDocument, IStainlessConfig } from '@stainlex/config';

import type { ICasingModel } from './i-casing-model.js';
import type { IConfigKeyOrder } from './i-config-key-order.js';
import type { ISpecContext } from './i-spec-context.js';

/**
 * The resolved inputs that reading the declared models needs, before any type is built.
 */
export interface IModelDeclarationContext extends ISpecContext {
  /** The validated config. */
  config: IStainlessConfig;
  /** The loaded config document, for the positions of config findings. */
  configDocument: IConfigDocument;
  /** The config's key order: resources, then each resource's models. */
  keyOrder: IConfigKeyOrder;
  /** The SDK's casing, which each model's name is cased with. */
  casing: ICasingModel;
}
