import { describe, expect, it } from 'vitest';

import { FixtureCheck } from './enums/fixture-check.enum.js';
import { FixtureLanguage } from './enums/fixture-language.enum.js';
import { FixtureTier } from './enums/fixture-tier.enum.js';
import { fixtureMatrix } from './fixture-matrix.ts';
import type { IParityFixture } from './interfaces/i-parity-fixture.js';
import type { IPairingSurface } from './interfaces/i-pairing-surface.js';
import { probePairing } from './pairing-probe.ts';

/**
 * The rows of one tier.
 *
 * @param tier - the tier asked for.
 * @returns the matrix rows at that tier, in matrix order.
 */
function rowsOf(tier: FixtureTier): IParityFixture[] {
  return fixtureMatrix.filter((row) => row.tier === tier);
}

describe('the M7 fixture matrix: appendix A as updated by task 600', () => {
  it('names every row once and cites its source', () => {
    const ids = fixtureMatrix.map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const row of fixtureMatrix) {
      expect(row.source.length).toBeGreaterThan(0);
    }
  });

  it('gives every tier C row no wire check', () => {
    const tierC = rowsOf(FixtureTier.c);
    expect(tierC.map((row) => row.id)).toEqual([
      'onebusaway-python-1.31.0',
      'onebusaway-go-1.16.0',
    ]);
    for (const row of tierC) {
      expect(row.checks).not.toContain(FixtureCheck.check3Wire);
      expect(row.countedChecks).toEqual([]);
    }
  });

  it('labels every tier B row derived config, counting on check 1 only', () => {
    const tierB = rowsOf(FixtureTier.b);
    expect(tierB).toHaveLength(3);
    for (const row of tierB) {
      expect(row.label).toBe('derived config');
      expect(row.countedChecks).toEqual([FixtureCheck.check1]);
      expect(row.adopt).toBe(false);
    }
  });

  it('runs adopt on no row whose public generated/next pair is UNCONFIRMED', () => {
    const unconfirmed = fixtureMatrix.filter((row) =>
      row.note.includes('Whether a generated/next pair is public at the pin: UNCONFIRMED'),
    );
    expect(unconfirmed.map((row) => row.id)).toEqual(['honcho-python-core-9be4f056']);
    // lumaai's public pair is confirmed (reference-sdks-v2 §4, 2026-12-06); what its note still
    // marks UNCONFIRMED is whether the pin lies on those branches, which a constructed layout does not need.
    const lumaai = fixtureMatrix.find((row) => row.id === 'lumaai-python-6360134a');
    expect(lumaai?.note).toContain('Public pair: generated and next are public branches');
    expect(lumaai?.note).toContain('UNCONFIRMED');
    for (const row of unconfirmed) {
      expect(row.adopt).toBe(false);
    }
  });

  it('counts the tier A fixtures per language as tasks 600 and 600b recorded', () => {
    const count = (language: FixtureLanguage): number =>
      rowsOf(FixtureTier.a).filter((row) => row.language === language).length;
    expect(count(FixtureLanguage.typescript)).toBe(3);
    expect(count(FixtureLanguage.python)).toBe(3);
    expect(count(FixtureLanguage.go)).toBe(1);
  });
});

describe('the tier C pairing probe', () => {
  const tierCRow = fixtureMatrix.find((row) => row.tier === FixtureTier.c);
  if (tierCRow === undefined) {
    throw new Error('The matrix has no tier C row to probe.');
  }
  const r0: IPairingSurface = {
    endpointCount: 3,
    resourceMethods: ['stops.list', 'stops.retrieve', 'agencies.list'],
  };

  it('pairs a fixture whose count and method set equal R0, in any order', () => {
    const stainlex: IPairingSurface = {
      endpointCount: 3,
      resourceMethods: ['agencies.list', 'stops.retrieve', 'stops.list'],
    };
    const outcome = probePairing(tierCRow, stainlex, r0);
    expect(outcome.paired).toBe(true);
    expect(outcome.demotionReason).toBeNull();
    expect(outcome.checksToRun).toEqual(tierCRow.checks);
  });

  it('demotes a scripted probe mismatch, with its reason, and runs no check', () => {
    const stainlex: IPairingSurface = {
      endpointCount: 2,
      resourceMethods: ['stops.list', 'routes.list'],
    };
    const outcome = probePairing(tierCRow, stainlex, r0);
    expect(outcome.paired).toBe(false);
    expect(outcome.checksToRun).toEqual([]);
    expect(outcome.demotionReason).toBe(
      'endpoint count 2 differs from R0 3; missing from stainlex: agencies.list, stops.retrieve; extra in stainlex: routes.list',
    );
  });
});
