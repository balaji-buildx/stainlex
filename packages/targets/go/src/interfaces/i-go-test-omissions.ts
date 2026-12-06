import type { IGoTestOmission } from './i-go-test-omission.js';

/** What one generated Go test's call leaves out (M5b task 466), collected while it is written. */
export interface IGoTestOmissions {
  /** The optional values left out of the test with optional params, in the order met. */
  leftOut: IGoTestOmission[];
  /** The required values not written, which skip the test, in the order met. */
  blocking: IGoTestOmission[];
  /** The path arguments with no value, which leave the test out: a call is never written without one. */
  unfilledArguments: IGoTestOmission[];
}
