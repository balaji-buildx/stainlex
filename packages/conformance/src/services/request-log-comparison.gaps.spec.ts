import { describe, expect, it } from 'vitest';

import {
  backoffJitterFloor,
  gapToleranceAboveMs,
  gapToleranceBelowMs,
} from '../constants/gap-tolerance.constant.js';
import { GapKind } from '../enums/gap-kind.enum.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IScenarioExpectation } from '../interfaces/i-scenario-expectation.js';
import {
  driverReport,
  expectation,
  expectedRequest,
  recordedRequest,
  requestLogComparisonService,
} from './request-log-comparison.spec-support.js';

describe('RequestLogComparisonService gaps', () => {
  /** A two-request log: the first answered at 1000 ms, the second stamped `measuredMs` later. */
  function recordGap(measuredMs: number, stampLatenessMs: number): IRecordedRequest[] {
    const receivedAtMs = 1000 + measuredMs;
    return [
      recordedRequest({ receivedAtMs: 900, earliestReceivedAtMs: 900, respondedAtMs: 1000 }),
      recordedRequest({ receivedAtMs, earliestReceivedAtMs: receivedAtMs - stampLatenessMs }),
    ];
  }

  /** The expectation of one gap between two requests. */
  function gapExpectation(kind: GapKind, baseMs: number): IScenarioExpectation {
    return expectation({
      requests: [expectedRequest(), expectedRequest()],
      gaps: [{ from: 0, to: 1, kind, baseMs }],
    });
  }

  /** Compares a hand-built log against one backoff gap of base `baseMs`. */
  function compareLog(recorded: IRecordedRequest[], baseMs: number): string[] {
    return requestLogComparisonService.compare(
      gapExpectation(GapKind.backoff, baseMs),
      recorded,
      driverReport(),
    );
  }

  /**
   * Compares one gap of `measuredMs`, stamped up to `stampLatenessMs` late.
   *
   * @returns the failures, and whether the comparison calls the gap stall-inconclusive.
   */
  function compareGap(
    kind: GapKind,
    baseMs: number,
    measuredMs: number,
    stampLatenessMs = 0,
  ): [string[], boolean] {
    const recorded = recordGap(measuredMs, stampLatenessMs);
    const gapsExpected = gapExpectation(kind, baseMs);
    return [
      requestLogComparisonService.compare(gapsExpected, recorded, driverReport()),
      requestLogComparisonService.isStallInconclusive(gapsExpected, recorded),
    ];
  }

  /** The exact D68 band, from the declared constants. */
  function bandOf(kind: GapKind, baseMs: number): string {
    const floor = kind === GapKind.backoff ? backoffJitterFloor : 1;
    return `expected ${floor * baseMs - gapToleranceBelowMs} to ${baseMs + gapToleranceAboveMs} ms`;
  }

  /** The failure for a gap outside its band. */
  function gapFailure(kind: GapKind, baseMs: number, measuredMs: number): string {
    return `gap 0 (request 0 to 1, ${kind} ${baseMs} ms): ${bandOf(kind, baseMs)}, got ${measuredMs} ms`;
  }

  /** The inconclusive failure for a gap a stall may explain. */
  function stallFailure(
    kind: GapKind,
    baseMs: number,
    measuredMs: number,
    stallMs: number,
  ): string {
    return `gap 0 (request 0 to 1, ${kind} ${baseMs} ms): inconclusive: an event-loop stall of ${stallMs} ms covered the retry's arrival (${bandOf(kind, baseMs)}, got ${measuredMs} ms)`;
  }

  it.each<[GapKind, number, number, boolean]>([
    [GapKind.backoff, 500, 350, true],
    [GapKind.backoff, 500, 750, true],
    [GapKind.backoff, 500, 349, false],
    [GapKind.backoff, 500, 751, false],
    [GapKind.directed, 1000, 975, true],
    [GapKind.directed, 1000, 1250, true],
    [GapKind.directed, 1000, 974, false],
    [GapKind.directed, 1000, 1251, false],
  ])('%s %i: a gap of %i ms passes is %s', (kind, baseMs, measuredMs, isPassed) => {
    expect(compareGap(kind, baseMs, measuredMs)).toEqual([
      isPassed ? [] : [gapFailure(kind, baseMs, measuredMs)],
      false,
    ]);
  });

  it('measures from the answer to the earlier request, not from its arrival', () => {
    const answeredLate = recordedRequest({ earliestReceivedAtMs: 0, respondedAtMs: 600 });
    const recorded = [
      answeredLate,
      recordedRequest({ receivedAtMs: 1600, earliestReceivedAtMs: 1600 }),
    ];

    expect(compareLog(recorded, 1000)).toEqual([]);
  });

  it('holds the lower edge to the arrival stamp: 730 ms at base 1000, stamped up to 20 ms late, passes', () => {
    expect(compareGap(GapKind.backoff, 1000, 730, 20)).toEqual([[], false]);
  });

  it('never passes on lateness: 1329 ms at base 1000 under a 632 ms stall is inconclusive', () => {
    expect(compareGap(GapKind.backoff, 1000, 1329, 632)).toEqual([
      [stallFailure(GapKind.backoff, 1000, 1329, 632)],
      true,
    ]);
  });

  it('a doubled delay under a 300 ms stall fails as inconclusive, never passes', () => {
    expect(compareGap(GapKind.backoff, 500, 1000, 300)).toEqual([
      [stallFailure(GapKind.backoff, 500, 1000, 300)],
      true,
    ]);
  });

  it('a gap below the lower edge is a plain failure however late it was stamped', () => {
    expect(compareGap(GapKind.backoff, 1000, 700, 300)).toEqual([
      [gapFailure(GapKind.backoff, 1000, 700)],
      false,
    ]);
  });

  it.each<[string, number, number, number]>([
    ['a doubled delay at U = 0 (1000 ms for base 500)', 500, 1000, 0],
    ['a doubled delay at U = 0 (2000 ms for base 1000)', 1000, 2000, 0],
    ['a doubled delay stamped up to 400 ms late (2000 ms for base 1000)', 1000, 2000, 400],
    ['a missing jitter floor (half the base, 250 ms for base 500)', 500, 250, 0],
    ['a delay that never doubles (500 ms for base 1000)', 1000, 500, 0],
    ['a delay that never doubles, at full jitter (375 ms for base 1000)', 1000, 375, 0],
  ])('fails a wrong backoff outright: %s', (_name, baseMs, measuredMs, stampLatenessMs) => {
    expect(compareGap(GapKind.backoff, baseMs, measuredMs, stampLatenessMs)).toEqual([
      [gapFailure(GapKind.backoff, baseMs, measuredMs)],
      false,
    ]);
  });

  it('fails a gap whose earlier request was never answered', () => {
    const recorded = [
      recordedRequest({ respondedAtMs: null }),
      recordedRequest({ receivedAtMs: 500 }),
    ];

    expect(compareLog(recorded, 500)).toEqual([
      'gap 0 (request 0 to 1, backoff 500 ms): request 0 was never answered, so there is nothing to measure from',
    ]);
  });
});
