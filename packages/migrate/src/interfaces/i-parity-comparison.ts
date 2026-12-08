import type { IParityTestChecks } from './i-parity-test-checks.js';

/**
 * What the three parity checks found between a baseline SDK and a new one.
 */
export interface IParityComparison extends IParityTestChecks {
  /**
   * The baseline's test files, sorted, that were laid over the new SDK: the target reader's
   * `baselineTests` layout. Empty when the baseline holds none.
   */
  checkedFiles: string[];
}
