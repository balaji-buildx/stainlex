import type { IParityDifference } from './i-parity-difference.js';

/**
 * What check 1's compile step found: the baseline tests that no longer compile against the new SDK,
 * and the ones that do not compile against the baseline SDK itself.
 */
export interface IParityCompileFindings {
  /** One difference per baseline test the new SDK breaks, in the compile step's order. */
  differences: IParityDifference[];
  /**
   * The baseline test files, sorted, whose compile errors the baseline SDK has too: no regression,
   * so they are listed here and never as differences. Empty when none.
   */
  failingOnBaseline: string[];
}
