import { ConflictClass } from './enums/conflict-class.enum.js';
import { ConflictMeasurementVerdict } from './enums/conflict-measurement-verdict.enum.js';
import type { IAdoptionRegeneration } from './interfaces/i-adoption-regeneration.js';
import type { IClassifiedConflictPath } from './interfaces/i-classified-conflict-path.js';
import type { IConflictMeasurement } from './interfaces/i-conflict-measurement.js';
import type { IConflictTableRow } from './interfaces/i-conflict-table-row.js';
import type { IFixtureConflictMeasurement } from './interfaces/i-fixture-conflict-measurement.js';
import type { IUnadoptedFixture } from './interfaces/i-unadopted-fixture.js';

/** The classes, in table column order. */
export const conflictClasses: ConflictClass[] = [
  ConflictClass.readmeSections,
  ConflictClass.lib,
  ConflictClass.examples,
  ConflictClass.scripts,
  ConflictClass.other,
];

/**
 * Fewer conflicted paths than this say nothing about how conflicts spread over the classes. D15's
 * measurement is observational (ON-13 item 8), so this is a label on the data, not a gate.
 */
export const thinConflictedPaths = 5;

/** The part of a regeneration record the measurement reads. */
export type ConflictedRegeneration = Pick<
  IAdoptionRegeneration,
  'index' | 'isConflicted' | 'resolution'
>;

/** The directory each directory class is, as a path prefix. */
const directoryClasses: Array<[string, ConflictClass]> = [
  ['lib/', ConflictClass.lib],
  ['src/lib/', ConflictClass.lib],
  ['examples/', ConflictClass.examples],
  ['scripts/', ConflictClass.scripts],
];

/**
 * Classes a conflicted path into exactly one class: a directory class when it lies under that
 * directory (so `examples/README.md` is `examples`), the root `README.md` as `readmeSections`,
 * anything else as `other`. Paths are repository-relative with `/` separators.
 *
 * @param path - the conflicted path.
 * @returns its class.
 */
export function classifyConflictedPath(path: string): ConflictClass {
  const directoryClass = directoryClasses.find(([prefix]) => path.startsWith(prefix));
  if (directoryClass !== undefined) {
    return directoryClass[1];
  }
  return path === 'README.md' ? ConflictClass.readmeSections : ConflictClass.other;
}

/**
 * Counts classified paths per class.
 *
 * @param paths - the classified paths.
 * @returns every class with its count (zero when none).
 */
function countByClass(paths: readonly IClassifiedConflictPath[]): Record<ConflictClass, number> {
  const counts: Record<ConflictClass, number> = {
    [ConflictClass.readmeSections]: 0,
    [ConflictClass.lib]: 0,
    [ConflictClass.examples]: 0,
    [ConflictClass.scripts]: 0,
    [ConflictClass.other]: 0,
  };
  for (const { conflictClass } of paths) {
    counts[conflictClass] += 1;
  }
  return counts;
}

/**
 * Measures one fixture's conflicts from 641's regeneration records: each path a conflicted
 * regeneration's human resolved, classed.
 *
 * @param fixtureId - the fixture matrix row's id.
 * @param regenerations - the fixture's regeneration records.
 * @returns the fixture's measurement.
 */
export function measureFixtureConflicts(
  fixtureId: string,
  regenerations: readonly ConflictedRegeneration[],
): IFixtureConflictMeasurement {
  const conflicted = regenerations.filter(({ isConflicted }) => isConflicted);
  const conflictedPaths = conflicted.flatMap(({ index, resolution }) =>
    [...(resolution?.resolvedPaths ?? [])].sort().map((path) => ({
      regeneration: index,
      path,
      conflictClass: classifyConflictedPath(path),
    })),
  );
  const [verdict, note] = judge(conflicted.length, conflictedPaths.length);
  return {
    fixtureId,
    regenerations: regenerations.length,
    conflictedRegenerations: conflicted.map(({ index }) => index),
    conflictedPaths,
    countsByClass: countByClass(conflictedPaths),
    verdict,
    note,
  };
}

/**
 * Decides what a fixture's conflicts allow the measurement to say.
 *
 * @param conflictedRegenerations - how many regenerations conflicted.
 * @param conflictedPaths - how many paths they conflicted on.
 * @returns the verdict and its note.
 */
function judge(
  conflictedRegenerations: number,
  conflictedPaths: number,
): [ConflictMeasurementVerdict, string] {
  if (conflictedPaths === 0) {
    return [ConflictMeasurementVerdict.noConflicts, 'No regeneration conflicted.'];
  }
  if (conflictedPaths < thinConflictedPaths) {
    return [
      ConflictMeasurementVerdict.thin,
      `Thin and inconclusive: ${String(conflictedPaths)} conflicted path(s) in ${String(conflictedRegenerations)} of 10 regenerations, below the ${String(thinConflictedPaths)} needed to read a spread over the classes.`,
    ];
  }
  return [ConflictMeasurementVerdict.measured, 'Enough conflicted paths to read a spread.'];
}

/**
 * Builds the whole measurement and the table parity report v2 prints.
 *
 * @param measured - the regenerated fixtures' measurements.
 * @param unadopted - the adoption fixtures that were not regenerated, with their reasons.
 * @returns the measurement, fixtures and rows sorted by id.
 */
export function buildConflictMeasurement(
  measured: readonly IFixtureConflictMeasurement[],
  unadopted: readonly IUnadoptedFixture[],
): IConflictMeasurement {
  const fixtures = [...measured].sort((a, b) => a.fixtureId.localeCompare(b.fixtureId));
  const rows: IConflictTableRow[] = [
    ...fixtures.map((fixture) => ({
      fixtureId: fixture.fixtureId,
      conflictedRegenerations: fixture.conflictedRegenerations.length,
      countsByClass: fixture.countsByClass,
      totalPaths: fixture.conflictedPaths.length,
      verdict: fixture.verdict,
      note: fixture.note,
    })),
    ...unadopted.map(({ fixtureId, reason }) => ({
      fixtureId,
      conflictedRegenerations: null,
      countsByClass: null,
      totalPaths: null,
      verdict: ConflictMeasurementVerdict.notMeasured,
      note: `Not adopted and regenerated: ${reason}`,
    })),
  ].sort((a, b) => a.fixtureId.localeCompare(b.fixtureId));
  return {
    decision: 'D15',
    classes: conflictClasses,
    fixtures,
    table: rows,
    conclusion: summarise(fixtures),
  };
}

/**
 * States plainly what the measurement can say.
 *
 * @param fixtures - the measured fixtures.
 * @returns the conclusion.
 */
function summarise(fixtures: readonly IFixtureConflictMeasurement[]): string {
  const total = fixtures.reduce((sum, { conflictedPaths }) => sum + conflictedPaths.length, 0);
  if (fixtures.every(({ verdict }) => verdict === ConflictMeasurementVerdict.measured)) {
    return `${String(total)} conflicted path(s) over ${String(fixtures.length)} fixture(s); observational (ON-13 item 8).`;
  }
  const regenerated = fixtures.map(({ fixtureId }) => fixtureId).join(', ');
  return `Thin or inconclusive: ${String(total)} conflicted path(s) over ${String(fixtures.length)} regenerated fixture(s). Only ${regenerated} ${fixtures.length === 1 ? 'was' : 'were'} adopted and regenerated 10 times, and their conflicts come from a synthetic custom-code overlay laid on purpose to cause one, so they say nothing about where real customers' edits fall. Whether matching the structure of commonly edited files reduces conflict PRs cannot be read from this; observational only (ON-13 item 8).`;
}
