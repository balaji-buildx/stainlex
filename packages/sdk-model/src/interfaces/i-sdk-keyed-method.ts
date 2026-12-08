import type { IMethodModel } from './i-method-model.js';

/**
 * A method of an SDK model with its identity across models.
 */
export interface ISdkKeyedMethod {
  /** The {@link import('./i-sdk-method-entry.js').ISdkMethodEntry.methodKey}. */
  key: string;
  /** The method. */
  method: IMethodModel;
}
