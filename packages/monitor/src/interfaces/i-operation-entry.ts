import type { IMethodModel } from '@stainlex/sdk-model';

/**
 * One SDK method with the dotted path a `call` names it by.
 */
export interface IOperationEntry {
  /** The resource names, nested, then the method name, joined by `.`, such as `accounts.cards.list`. */
  path: string;
  /** The method. */
  method: IMethodModel;
}
