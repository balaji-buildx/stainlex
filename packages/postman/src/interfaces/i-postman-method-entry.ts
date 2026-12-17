import type { IMethodModel } from '@stainlex/sdk-model';

/**
 * One SDK method a request is generated for (F49, design §3.2).
 *
 * @remarks
 * Stand-in for task 1404, which owns this interface (the SDK's `ILocatedMethod` plus `key` and `folderPath`); its
 * version wins at merge.
 */
export interface IPostmanMethodEntry {
  /** The resource names and the method name, joined by dots, for example `accounts.cards.list`. */
  methodPath: string;
  /** The method. */
  method: IMethodModel;
  /** The match key, `<VERB> <path>`. */
  key: string;
  /** The resource names, outermost first; empty for a client method. */
  folderPath: readonly string[];
}
