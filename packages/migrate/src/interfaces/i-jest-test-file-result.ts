import type { IJestAssertionResult } from './i-jest-assertion-result.js';

/**
 * One test file's result in jest's JSON report (`--json`): the fields stainlex reads of jest
 * 29.7.0's `FormattedTestResult` (`@jest/test-result` 29.7.0 `build/index.d.ts`).
 */
export interface IJestTestFileResult {
  /** The test file's absolute path, under the directory jest ran in. */
  readonly name: string;
  /**
   * `failed` when a test failed or the file failed to run, `passed`, `skipped` or `focused`. A file
   * that failed to run (a missing module, a syntax error) is `failed` with no test result.
   */
  readonly status: string;
  /** Each test's result, in the file's order. Empty for a file that failed to run. */
  readonly assertionResults: readonly IJestAssertionResult[];
}
