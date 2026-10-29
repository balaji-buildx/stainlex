import type { IMethodModel } from '@stainlex/sdk-model';

/**
 * The SDK method an example request's endpoint is bound to, with the resources that lead to it.
 */
export interface IExampleMethodMatch {
  /** The snake_case resource names from the client down to the method's own resource. */
  resourceNames: readonly string[];
  /** The method. */
  method: IMethodModel;
}
