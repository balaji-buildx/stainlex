import type { ITestOmittedValue } from './i-test-omitted-value.js';

/**
 * An optional entry or parameter left out of a test because it holds a value with no valid
 * derivation (T11, D4), with that value.
 */
export interface ITestValueOmission {
  /** The wire name of the entry or parameter left out: the value's nearest optional holder. */
  wireName: string;
  /** The value that has none, which names why. */
  cause: ITestOmittedValue;
}
