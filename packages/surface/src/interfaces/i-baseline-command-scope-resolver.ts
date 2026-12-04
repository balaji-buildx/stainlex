import type { IBaselineCommandScope } from './i-baseline-command-scope.js';

/**
 * Works out what a scratch tree adds to its check commands, so a check reads that tree's own SDK and
 * not whatever else the machine has installed.
 *
 * @param treeDirectory - the scratch directory, which holds the new output with the baseline tests
 *   laid over it.
 * @returns the arguments and variables to add.
 */
export type IBaselineCommandScopeResolver = (
  treeDirectory: string,
) => Promise<IBaselineCommandScope>;
