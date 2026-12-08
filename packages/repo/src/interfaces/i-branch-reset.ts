import type { IBranchUpdate } from './i-branch-update.js';

/**
 * One local branch to set back to an earlier commit.
 */
export interface IBranchReset extends IBranchUpdate {
  /** The commit the branch must be at now; the reset fails if it moved. */
  readonly expectedTip: string;
  /** The commit it is set to. */
  readonly target: string;
}
