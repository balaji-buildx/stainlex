import type { IPythonParityExpectation } from './interfaces/i-python-parity-expectation.js';
import { phase3Owner, phase3Reason } from './parity-run-support.js';

/**
 * What stops the parity runner on a Python SDK that builds: check 1's compile step runs
 * `python -m pyright --outputjson` (surface's `pythonBaselineCheckCommands`), the seeded wheelhouse
 * holds no `pyright` module, so the command prints `No module named pyright` and its output is no
 * JSON report. `pnpm seed:pyright` should not lift it (read from the code; not run): that seed
 * installs npm pyright for `STAINLEX_TOOLCHAIN_PYRIGHT`, which `python -m pyright` never runs.
 */
const pyrightMissing = 'The pyright output could not be read: it is not a JSON report.';

/**
 * The Python parity proof's verdicts (task 634, 2026-11-28), one per checked Python row of the fixture
 * matrix, in its order. A refusing code is a fix row for the M7 fix rounds (tasks 636–639); a round,
 * or a seeded tool, that changes a verdict updates its entry here. The per-code messages are in
 * `test/parity/results/python/<fixture>/build-refusal.json`.
 */
export const pythonParityExpectations: readonly IPythonParityExpectation[] = [
  {
    fixtureId: 'anthropic-sdk-python-0.90.0',
    refusingCodes: [{ code: 'Unsupported/NotYetWritten', count: 8 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: null,
    ownerReason: null,
    runBlockedBy: null,
  },
  {
    fixtureId: 'isaacus-python-12b6674c',
    refusingCodes: [{ code: 'Config/NotYetHonoured', count: 4 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: phase3Owner,
    ownerReason: phase3Reason,
    runBlockedBy: null,
  },
  {
    fixtureId: 'onebusaway-python-1.31.0',
    refusingCodes: [{ code: 'Config/KeyNotApplicable', count: 1 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: null,
    ownerReason: null,
    runBlockedBy: null,
  },
  {
    fixtureId: 'honcho-python-core-9be4f056',
    refusingCodes: [
      { code: 'Config/NotYetHonoured', count: 3 },
      { code: 'Unsupported/NotYetWritten', count: 29 },
    ],
    checkStatuses: [],
    differenceCounts: [],
    owner: phase3Owner,
    ownerReason: phase3Reason,
    runBlockedBy: null,
  },
  {
    fixtureId: 'lumaai-python-6360134a',
    refusingCodes: [],
    checkStatuses: [],
    differenceCounts: [],
    owner: null,
    ownerReason: null,
    runBlockedBy: pyrightMissing,
  },
];
