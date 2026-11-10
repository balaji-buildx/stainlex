/**
 * One baseline test that no longer type-checks against a new build's output.
 */
export interface IBaselineTestFailure {
  /** The test file's path relative to the SDK's root, with forward slashes. */
  readonly testFile: string;
  /** The SDK symbol the failing line names (`create`, `MessageParams`), or `null` when the error names none. */
  readonly symbol: string | null;
  /** The check tool's message for the failure. */
  readonly message: string;
}
