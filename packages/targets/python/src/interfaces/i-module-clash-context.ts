import type { ICasingModel, IModelDefinition } from '@stainlex/sdk-model';

/**
 * What a model's module is checked against for a clash: the written models before it, and the
 * modules the written methods' response aliases and params take (task 432-C).
 */
export interface IModuleClashContext {
  /** The written models, in model order. */
  models: readonly IModelDefinition[];
  /** The module names of the written methods' response aliases and classes. */
  responseModuleNames: ReadonlySet<string>;
  /** The dotted paths of the written methods' params modules. */
  paramsModulePaths: ReadonlySet<string>;
  /** The SDK model's casing, which names each module. */
  casing: ICasingModel;
}
