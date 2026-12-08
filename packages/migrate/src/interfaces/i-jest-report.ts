import type { IJestTestFileResult } from './i-jest-test-file-result.js';

/**
 * jest's JSON report (`--json --outputFile`): the fields stainlex reads of jest 29.7.0's
 * `FormattedTestResults` (`@jest/test-result` 29.7.0 `build/index.d.ts`). `numTodoTests` is not in
 * that type but is in the report, observed on jest 29.7.0 with hypeman-ts 22f83f9d's suite.
 */
export interface IJestReport {
  /** Every test jest collected. */
  readonly numTotalTests: number;
  /** The tests that were skipped (`test.skip`, `describe.skip`). */
  readonly numPendingTests: number;
  /** The tests declared with `test.todo`. */
  readonly numTodoTests: number;
  /** Every test file jest ran. */
  readonly numTotalTestSuites: number;
  /** Each test file's result. */
  readonly testResults: readonly IJestTestFileResult[];
}
