import type { IParityExpectation } from './interfaces/i-parity-expectation.js';

/**
 * The Go parity proof's verdicts (task 635, 2026-12-04), one per checked Go row of the fixture matrix,
 * in its order. Every Go build refuses, so no check runs on any of them. A refusing code is a fix row
 * for the M7 fix rounds (tasks 636–639): each `Unsupported/NotYetWritten` names F23 (M5), a phase 2
 * owner, so none is re-owned under D107. A round that changes a verdict updates its entry here. The
 * per-code messages are in `test/parity/results/go/<fixture>/build-refusal.json`, and held exactly by
 * `go-parity-refusals.ts`.
 *
 * Fix round 1, Go part A (task 636, 2026-12-04): formats and maps write, so anthropic falls from 162 to
 * 144, hypeman from 104 to 9 and OneBusAway from 60 to 36 `Unsupported/NotYetWritten`; no new refusal
 * surfaced. Every Go build still refuses, so no check runs.
 */
export const goParityExpectations: readonly IParityExpectation[] = [
  {
    fixtureId: 'anthropic-sdk-go-1.31.0',
    refusingCodes: [{ code: 'Unsupported/NotYetWritten', count: 144 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: null,
    ownerReason: null,
  },
  {
    fixtureId: 'hypeman-go-0.21.0',
    refusingCodes: [{ code: 'Unsupported/NotYetWritten', count: 9 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: null,
    ownerReason: null,
  },
  {
    fixtureId: 'onebusaway-go-1.16.0',
    refusingCodes: [
      { code: 'Config/KeyNotApplicable', count: 1 },
      { code: 'Unsupported/NotYetWritten', count: 36 },
    ],
    checkStatuses: [],
    differenceCounts: [],
    owner: null,
    ownerReason: null,
  },
];
