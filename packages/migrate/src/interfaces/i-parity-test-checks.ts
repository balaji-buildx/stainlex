import type { IParityCheckOutcome } from './i-parity-check-outcome.js';
import type { IParityDifference } from './i-parity-difference.js';

/**
 * What some of the parity checks found, before the checked files are added: checks 1 and 3 from a
 * suite run, or check 3 alone.
 */
export interface IParityTestChecks {
  /** One outcome per check, in check order (1, 2, 3). */
  checks: IParityCheckOutcome[];
  /** Every difference, in check order, each check's in the order it found them. */
  differences: IParityDifference[];
  /**
   * The baseline tests that fail on the mock against both SDKs, in the new SDK's order, after the
   * test files whose compile errors the baseline SDK has too: no regression, so they are listed here
   * and never as differences. Empty when none.
   */
  failingOnBaseline: string[];
}
