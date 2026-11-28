import type { IParityCheckOutcome } from './i-parity-check-outcome.js';
import type { IParityDifference } from './i-parity-difference.js';

/**
 * What the three parity checks found between a baseline SDK and a new one.
 */
export interface IParityComparison {
  /** One outcome per check, in check order (1, 2, 3). */
  checks: IParityCheckOutcome[];
  /** Every difference, in check order, each check's in the order it found them. */
  differences: IParityDifference[];
  /**
   * The baseline's test files, sorted, that were laid over the new SDK: the target reader's
   * `baselineTests` layout. Empty when the baseline holds none.
   */
  checkedFiles: string[];
  /**
   * The baseline tests that fail on the mock against both SDKs, in the new SDK's order: no
   * regression, so they are listed here and never as differences. Empty when none.
   */
  failingOnBaseline: string[];
}
