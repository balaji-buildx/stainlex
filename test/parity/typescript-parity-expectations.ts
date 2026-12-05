import { ParityCheckStatus } from '@stainlex/migrate';

import type { IParityExpectation } from './interfaces/i-parity-expectation.js';
import { phase3Owner, phase3Reason } from './parity-run-support.js';

/** Check 1 failed at its compile step, check 2 failed, check 3 not run because the compile failed. */
const compileFailedStatuses: readonly ParityCheckStatus[] = [
  ParityCheckStatus.failed,
  ParityCheckStatus.failed,
  ParityCheckStatus.notRun,
];

/**
 * The TS parity proof's verdicts (task 633, 2026-11-28; re-recorded with the TypeScript suite route,
 * 2026-12-05), one per TypeScript row of the fixture matrix, in its order. Each failing check is a fix
 * row for the M7 fix rounds (tasks 636–639); a round that changes a verdict updates its entry here.
 * The per-difference detail is in `test/parity/results/typescript/<fixture>/`.
 *
 * @remarks
 * Check 1's compile step now resolves the baseline's own test toolchain, installed offline from its
 * pinned lockfile, and the new SDK carries the baseline's `src/lib`, `src/helpers` and `src/_vendor`
 * (633's carried rulings). That cleared hypeman's H2 and H3, and anthropic's `zod` and
 * `deep-object-diff` imports and all of A1 but `src/tools/memory/node`; anthropic's `nock` (not
 * seeded) and `@modelcontextprotocol/sdk/types.js` (not resolved under the SDK's `node` module
 * resolution) remain. Both still fail their compile step, so the jest suite does not run on either and
 * check 3 stays not run.
 */
export const typescriptParityExpectations: readonly IParityExpectation[] = [
  {
    fixtureId: 'anthropic-sdk-typescript-0.85.0',
    refusingCodes: [],
    checkStatuses: compileFailedStatuses,
    differenceCounts: [50, 1897, 0],
    owner: null,
    ownerReason: null,
  },
  {
    fixtureId: 'isaacus-typescript-3c85fd30',
    refusingCodes: [{ code: 'Config/NotYetHonoured', count: 4 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: phase3Owner,
    ownerReason: phase3Reason,
  },
  {
    fixtureId: 'hypeman-ts-22f83f9d',
    refusingCodes: [],
    checkStatuses: compileFailedStatuses,
    differenceCounts: [17, 144, 0],
    owner: null,
    ownerReason: null,
  },
  {
    fixtureId: 'grid-js-sdk-f876a478',
    // Task 636 (Python part): its README pagination slot, with no paginated method, is a Warning now.
    refusingCodes: [
      { code: 'Config/NotYetHonoured', count: 2 },
      { code: 'Pagination/MissingProperty', count: 1 },
      { code: 'Unsupported/NotYetWritten', count: 45 },
    ],
    checkStatuses: [],
    differenceCounts: [],
    owner: phase3Owner,
    ownerReason: phase3Reason,
  },
];
