import type { ParityCheckStatus } from '@stainlex/migrate';

import type { IExpectedRefusingCode } from './i-expected-refusing-code.js';

/**
 * What one Python fixture's parity run showed when the Python parity proof (M7 task 634) recorded it:
 * the verdict its `it` holds the run to, so a fix round or a newly seeded tool that changes it must
 * update it here.
 */
export interface IPythonParityExpectation {
  /** The fixture matrix row's `id`. */
  fixtureId: string;
  /** The codes that refused the build, sorted, with their counts; empty when it wrote an SDK. */
  refusingCodes: readonly IExpectedRefusingCode[];
  /** Checks 1, 2 and 3's statuses, in order; empty when the build refused. */
  checkStatuses: readonly ParityCheckStatus[];
  /** How many differences each check found, in check order; empty when the build refused. */
  differenceCounts: readonly number[];
  /**
   * The message the run fails with when an environment block, not the new SDK, stops the parity
   * runner before it writes a result (for example pyright not installed for check 1's compile step);
   * `null` when the run ends with a result or a refusal.
   */
  runBlockedBy: string | null;
}
