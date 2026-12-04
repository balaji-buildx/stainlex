import type { IParityExpectation } from './interfaces/i-parity-expectation.js';

/**
 * The Go parity proof's verdicts (task 635, 2026-12-04), one per checked Go row of the fixture matrix,
 * in its order. Every Go build refuses, so no check runs on any of them. A refusing code is a fix row
 * for the M7 fix rounds (tasks 636–639): each `Unsupported/NotYetWritten` names F23 (M5), a phase 2
 * owner, so none is re-owned under D107. A round that changes a verdict updates its entry here. The
 * per-code messages are in `test/parity/results/go/<fixture>/build-refusal.json`.
 */
export const goParityExpectations: readonly IParityExpectation[] = [
  {
    fixtureId: 'anthropic-sdk-go-1.31.0',
    refusingCodes: [{ code: 'Unsupported/NotYetWritten', count: 162 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: null,
    ownerReason: null,
  },
  {
    fixtureId: 'hypeman-go-0.21.0',
    refusingCodes: [{ code: 'Unsupported/NotYetWritten', count: 104 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: null,
    ownerReason: null,
  },
  {
    fixtureId: 'onebusaway-go-1.16.0',
    // Task 636 (Python part): the README pagination slot on an SDK with no paginated method is a
    // Warning now, as O's README shows Stainless building that config, so it refuses no build.
    refusingCodes: [{ code: 'Unsupported/NotYetWritten', count: 60 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: null,
    ownerReason: null,
  },
];
