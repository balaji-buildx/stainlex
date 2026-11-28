/**
 * The test runner a baseline's suite runs on, which decides how its exit code and output are read.
 */
export enum ParityTestRunner {
  /** pytest, as a Stainless-generated Python SDK's `scripts/test` runs it. */
  pytest = 'pytest',
  /** `go test`, as a Stainless-generated Go SDK's `scripts/test` runs it. */
  goTest = 'goTest',
}
