import type { ITestOmittedValue } from './i-test-omitted-value.js';
import type { ITestValueOmission } from './i-test-value-omission.js';

/**
 * What is left of a test value, or of what is written from it, once every value with no valid
 * derivation is taken out (`TestValueOmissionService`, T11, D4).
 *
 * @typeParam TResult - what is left: a value, its text in the target, the arguments of a call.
 */
export interface ITestValueOutcome<TResult> {
  /** What is left; meaningless when `blocking` is not empty. */
  result: TResult;
  /** The optional entries and parameters left out, in the order met. */
  leftOut: ITestValueOmission[];
  /** The values that no optional holder could leave out, which skip the test, in the order met. */
  blocking: ITestOmittedValue[];
}
