import type { IParityExpectation } from './i-parity-expectation.js';

/**
 * What one Python fixture's parity run showed when the Python parity proof (M7 task 634) recorded it.
 */
export interface IPythonParityExpectation extends IParityExpectation {
  /**
   * The message the run fails with when an environment block, not the new SDK, stops the parity
   * runner before it writes a result (for example pyright not installed for check 1's compile step);
   * `null` when the run ends with a result or a refusal.
   */
  runBlockedBy: string | null;
}
