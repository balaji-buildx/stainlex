import type { IBaselineCommandScope } from './i-baseline-command-scope.js';

/**
 * Works out what a scratch tree adds to its check commands, so a check reads that tree's own SDK and
 * not whatever else the machine has installed.
 *
 * @param treeDirectory - the scratch directory, which holds the new output with the baseline tests
 *   laid over it.
 * @param testFiles - the files laid over the new output (the baseline's tests, for the compile
 *   check), relative to the scratch directory, with forward slashes, sorted. A check that judges only
 *   them names them (Python's pyright, M7 parity round 2).
 * @returns the arguments and variables to add.
 */
export type IBaselineCommandScopeResolver = (
  treeDirectory: string,
  testFiles: readonly string[],
) => Promise<IBaselineCommandScope>;
