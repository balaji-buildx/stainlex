import type { IMethodModel } from './i-method-model.js';

/**
 * A method with its dotted path through the resource tree, for findings that name it.
 */
export interface ILocatedMethod {
  /** The resource names and the method name, joined by dots, for example `accounts.create`. */
  methodPath: string;
  /** The method. */
  method: IMethodModel;
}
