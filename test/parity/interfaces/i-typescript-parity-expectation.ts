import type { ParityCheckStatus } from '@stainlex/migrate';

/**
 * What one TypeScript fixture's parity run showed when the TS parity proof (M7 task 633) recorded it:
 * the verdict its `it` holds the run to, so a fix round that changes it must update it here.
 */
export interface ITypescriptParityExpectation {
  /** The fixture matrix row's `id`. */
  fixtureId: string;
  /** The codes that refused the build, sorted, with their counts; empty when it wrote an SDK. */
  refusingCodes: readonly IExpectedRefusingCode[];
  /** Checks 1, 2 and 3's statuses, in order; empty when the build refused. */
  checkStatuses: readonly ParityCheckStatus[];
  /** How many differences each check found, in check order; empty when the build refused. */
  differenceCounts: readonly number[];
}

/**
 * One refusing code and how often the build raised it.
 */
export interface IExpectedRefusingCode {
  /** The code. */
  code: string;
  /** How many times it was raised. */
  count: number;
}
