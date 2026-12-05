import { ParityCheckStatus } from '@stainlex/migrate';

import type { IParityExpectation } from './interfaces/i-parity-expectation.js';
import { phase3Owner, phase3Reason } from './parity-run-support.js';

/**
 * Check 1 failed at its compile step (pyright reports errors in the baseline's tests), check 2
 * failed, and check 3 did not run: the compile failed, or, for a tier C row, the matrix runs none.
 */
const compileFailedStatuses: readonly ParityCheckStatus[] = [
  ParityCheckStatus.failed,
  ParityCheckStatus.failed,
  ParityCheckStatus.notRun,
];

/**
 * The Python parity proof's verdicts (task 634, 2026-11-28; fix round 1, task 636, and round 2, task 637, 2026-12-05), one
 * per checked Python row of the fixture matrix, in its order. A refusing code or a failing check is a
 * fix row for the M7 fix rounds (tasks 636–639); a round, or a seeded tool, that changes a verdict
 * updates its entry here. The per-code messages are in
 * `test/parity/results/python/<fixture>/build-refusal.json`, the differences in its
 * `parity-result.json`. Check 1 runs the seeded npm pyright (`pnpm seed:pyright`); an unseeded one
 * fails the run with that command named, matching no verdict.
 */
export const pythonParityExpectations: readonly IParityExpectation[] = [
  {
    fixtureId: 'anthropic-sdk-python-0.90.0',
    refusingCodes: [],
    checkStatuses: compileFailedStatuses,
    // Task 637: check 1 60 → 57, the three `tests/conftest.py` rows of the unresolved
    // `inline_snapshot` import, which the seeded wheelhouse now holds (D106); check 2 1103 → 1100,
    // the package root's `NoneType` and `APIResponse`/`AsyncAPIResponse` rows.
    // Task 638 (Go round 3): check 1 57 → 48. The compile step now repeats against the baseline SDK
    // itself, so `tests/conftest.py`, whose nine errors the baseline has too, is `failingOnBaseline`.
    differenceCounts: [48, 1100, 0],
    owner: null,
    ownerReason: null,
  },
  {
    fixtureId: 'isaacus-python-12b6674c',
    refusingCodes: [{ code: 'Config/NotYetHonoured', count: 4 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: phase3Owner,
    ownerReason: phase3Reason,
  },
  {
    fixtureId: 'onebusaway-python-1.31.0',
    refusingCodes: [],
    checkStatuses: compileFailedStatuses,
    // Task 637: check 2 55 → 52, the package root's three rows. Check 1's four rows are the
    // acronym type names (`RouteIDs…`, `StopIDs…`, follow-up 481-T), which need a ruling.
    differenceCounts: [4, 52, 0],
    owner: null,
    ownerReason: null,
  },
  {
    fixtureId: 'honcho-python-core-9be4f056',
    refusingCodes: [
      { code: 'Config/NotYetHonoured', count: 3 },
      // Task 636: 29 → 10. Its 23 keyword path parameters are written now (beside sent ones as
      // H writes them, fix round 1); the methods they hid show 3 more bodies sent whole and 2 with
      // query and body parameters together.
      { code: 'Unsupported/NotYetWritten', count: 10 },
    ],
    checkStatuses: [],
    differenceCounts: [],
    owner: phase3Owner,
    ownerReason: phase3Reason,
  },
  {
    fixtureId: 'lumaai-python-6360134a',
    refusingCodes: [],
    // Task 637: check 1's compile step judges only the baseline's tests (output parity §7, round 2),
    // so the head's own `noxfile.py` and SDK files no longer fail it; the suite runs and check 3 passes.
    checkStatuses: [ParityCheckStatus.passed, ParityCheckStatus.failed, ParityCheckStatus.passed],
    // Check 2 39 → 36, the package root's three rows (task 637).
    differenceCounts: [0, 36, 0],
    owner: null,
    ownerReason: null,
  },
];
