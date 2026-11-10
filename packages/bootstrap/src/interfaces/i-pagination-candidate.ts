import type { IWalkedOperation } from './i-walked-operation.js';

/**
 * A `list` method `init` tries to match to a pagination scheme.
 */
export interface IPaginationCandidate {
  /** The dotted method path, for example `accounts.list`. */
  methodPath: string;
  /** The operation the method calls. */
  operation: IWalkedOperation;
}
