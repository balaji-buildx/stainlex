/**
 * One baseline test that no longer type-checks against a new build's output, or a check that failed
 * with no test to blame.
 */
export interface IBaselineTestFailure {
  /**
   * The test file's path relative to the SDK's root, with forward slashes; `null` when the check
   * exited non-zero and none of its errors is in a baseline test file (a crash, a config error, an
   * error in the new SDK's own code).
   */
  readonly testFile: string | null;
  /** The SDK symbol the failing line names (`create`, `MessageParams`), or `null` when the error names none. */
  readonly symbol: string | null;
  /** The check tool's message for the failure. */
  readonly message: string;
}
