import type { IJestFileCount } from './i-jest-file-count.js';

/**
 * What one jest run reports, read from its JSON report with every path made relative to the tree it
 * ran in, so nothing in it names a scratch directory or a timing (P3).
 */
export interface IJestRunReport {
  /** Each failing test as `<test file> › <describe titles> › <title>`, in the report's order. */
  readonly failingTests: readonly string[];
  /** Each test file that failed to run (a missing module, a syntax error), in the report's order. */
  readonly brokenFiles: readonly string[];
  /** Every test jest collected. */
  readonly totalTests: number;
  /** The tests skipped or left to do (`test.skip`, `test.todo`). */
  readonly skippedTests: number;
  /** Each test file's test and skip counts, in the report's order. */
  readonly fileCounts: readonly IJestFileCount[];
}
