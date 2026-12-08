import {
  type IParityResult,
  ParityCheckKind,
  ParityCheckStatus,
  publicSurfaceChangedCode,
} from '@stainlex/migrate';
import { describe, expect, it } from 'vitest';

import { FixtureCheck } from './enums/fixture-check.enum.js';
import { FixtureTier } from './enums/fixture-tier.enum.js';
import { restrictToFixtureChecks } from './fixture-check-scope.js';
import { fixtureMatrix } from './fixture-matrix.js';

/** A run whose checks 1 and 2 passed and whose check 3 found one wire difference. */
const wireFailedResult: IParityResult = {
  fixture: 'scripted',
  target: 'go',
  baselineRef: 'refs/tags/v1.0.0',
  baselineRevision: '0'.repeat(40),
  hasParity: false,
  checks: [
    { check: ParityCheckKind.compiledTests, status: ParityCheckStatus.passed, reason: null },
    { check: ParityCheckKind.surface, status: ParityCheckStatus.passed, reason: null },
    { check: ParityCheckKind.wire, status: ParityCheckStatus.failed, reason: null },
  ],
  differences: [
    { check: ParityCheckKind.wire, subject: 'POST /v1/records', detail: 'the body differs' },
  ],
  checkedFiles: ['client_test.go'],
  failingOnBaseline: [],
};

describe('restrictToFixtureChecks (M7 task 635)', () => {
  it('records check 3 as not run and drops its differences and codes for every tier C row', () => {
    const tierCRows = fixtureMatrix.filter(({ tier }) => tier === FixtureTier.c);
    expect(tierCRows.map(({ id }) => id)).toEqual([
      'onebusaway-python-1.31.0',
      'onebusaway-go-1.16.0',
    ]);

    for (const { checks } of tierCRows) {
      const outcome = restrictToFixtureChecks(wireFailedResult, [publicSurfaceChangedCode], checks);

      expect(outcome.result?.checks.map(({ status }) => status)).toEqual([
        ParityCheckStatus.passed,
        ParityCheckStatus.passed,
        ParityCheckStatus.notRun,
      ]);
      expect(outcome.result?.differences).toEqual([]);
      expect(outcome.result?.hasParity).toBe(false);
      expect(outcome.parityCodes).toEqual([]);
    }
  });

  it('keeps every check of a row that runs all three', () => {
    const allChecks = [FixtureCheck.check1, FixtureCheck.check2, FixtureCheck.check3Wire];

    const outcome = restrictToFixtureChecks(
      wireFailedResult,
      [publicSurfaceChangedCode],
      allChecks,
    );

    expect(outcome.result).toEqual(wireFailedResult);
    expect(outcome.parityCodes).toEqual([publicSurfaceChangedCode]);
  });
});
