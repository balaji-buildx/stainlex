import type { IMethodModel } from './i-method-model.js';

/**
 * The SDK method a README example's endpoint is bound to, with the resources that lead to it.
 */
export interface IReadmeExampleTarget {
  /** The snake_case resource names from the client down to the method's resource. */
  resourcePath: readonly string[];
  /** The method. */
  method: IMethodModel;
}
