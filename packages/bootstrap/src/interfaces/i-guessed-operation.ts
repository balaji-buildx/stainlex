import type { IWalkedOperation } from './i-walked-operation.js';

/**
 * An operation placed in a guessed resource, with the path facts method naming needs.
 */
export interface IGuessedOperation extends IWalkedOperation {
  /** Whether the path ends in a parameter (an item path); otherwise it is a collection path. */
  isItem: boolean;
  /**
   * The last literal segment left after the shared prefix is stripped, snake_cased; `null` when the
   * path has none.
   */
  lastLiteralSegment: string | null;
}
