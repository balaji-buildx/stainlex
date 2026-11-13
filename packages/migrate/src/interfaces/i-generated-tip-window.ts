import type { IDatedCommit } from '@stainlex/repo';

/**
 * G0 and the generated commit before it: the span rung 4 looks for a config change in.
 */
export interface IGeneratedTipWindow {
  /** G0, the tip of `generated`. */
  tip: IDatedCommit;
  /** G0's first parent, or `null` when G0 is a root commit. */
  parent: IDatedCommit | null;
}
