import type { IIntegratedTreeCheckOutcome } from './i-integrated-tree-check-outcome.js';

/**
 * One tree post-merge vetting checked (F37, 570-V): the check, and which of the paths looked up in
 * the tree it lacks.
 */
export interface IVettedTree {
  /** How the type check over the tree ended. */
  readonly outcome: IIntegratedTreeCheckOutcome;
  /** The looked-up repo-relative paths the tree has no file at, in the order given. */
  readonly absentPaths: readonly string[];
}
