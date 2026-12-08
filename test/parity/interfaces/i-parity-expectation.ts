import type { ParityCheckStatus } from '@stainlex/migrate';

import type { IExpectedRefusingCode } from './i-expected-refusing-code.js';
import type { IParityCheckOwner } from './i-parity-check-owner.js';

/**
 * What one fixture's M7 parity run showed when the proof recorded it (tasks 633 and 634): the verdict
 * its `it` holds the run to, so a fix round that changes it must update it here.
 */
export interface IParityExpectation {
  /** The fixture matrix row's `id`. */
  fixtureId: string;
  /** The codes that refused the build, sorted, with their counts; empty when it wrote an SDK. */
  refusingCodes: readonly IExpectedRefusingCode[];
  /** Checks 1, 2 and 3's statuses, in order; empty when the build refused. */
  checkStatuses: readonly ParityCheckStatus[];
  /** How many differences each check found, in check order; empty when the build refused. */
  differenceCounts: readonly number[];
  /**
   * Who owns the fixture's open rows (its refusals, and each check `ownersByCheck` does not name), for
   * example `phase 3`, or the feature and rounds that fix them (Go, task 639: `F23 (M5), parity fix
   * rounds`); `null` when the M7 fix rounds (tasks 636–639) own them and none is named.
   */
  owner: string | null;
  /** Why `owner` owns them; `null` when `owner` is. */
  ownerReason: string | null;
  /**
   * The checks whose open rows an owner other than `owner` holds, in check order (task 639 round
   * 4c); empty when `owner` holds every check's rows.
   */
  ownersByCheck: readonly IParityCheckOwner[];
}
