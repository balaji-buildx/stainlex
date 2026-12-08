import { describe, expect, it } from 'vitest';

import {
  buildConflictMeasurement,
  classifyConflictedPath,
  conflictClasses,
  measureFixtureConflicts,
  type ConflictedRegeneration,
} from './d15-conflict-measurement.js';
import { ConflictClass } from './enums/conflict-class.enum.js';
import { ConflictMeasurementVerdict } from './enums/conflict-measurement-verdict.enum.js';

/**
 * Builds the part of a regeneration record the measurement reads.
 *
 * @param index - its number.
 * @param resolvedPaths - the paths its review resolved, or `null` when it did not conflict.
 * @returns the record.
 */
function regeneration(index: number, resolvedPaths: string[] | null): ConflictedRegeneration {
  return {
    index,
    isConflicted: resolvedPaths !== null,
    resolution: resolvedPaths === null ? null : { resolvedPaths, keptCustomCode: [] },
  };
}

describe('the D15 conflict measurement', () => {
  it('classes each conflicted path into exactly one class', () => {
    const cases: Array<[string, ConflictClass]> = [
      ['README.md', ConflictClass.readmeSections],
      ['docs/README.md', ConflictClass.other],
      ['readme.md', ConflictClass.other],
      ['src/lib/cp.ts', ConflictClass.lib],
      ['lib/index.ts', ConflictClass.lib],
      ['src/lib/README.md', ConflictClass.lib],
      ['src/library/x.ts', ConflictClass.other],
      ['src/lib.ts', ConflictClass.other],
      ['src/resources/lib/x.ts', ConflictClass.other],
      ['examples/basic.ts', ConflictClass.examples],
      ['examples/README.md', ConflictClass.examples],
      ['example/basic.ts', ConflictClass.other],
      ['scripts/lint', ConflictClass.scripts],
      ['scripts/utils/format.sh', ConflictClass.scripts],
      ['src/scripts/x.ts', ConflictClass.other],
      ['src/resources/images.ts', ConflictClass.other],
      ['package.json', ConflictClass.other],
    ];
    for (const [path, expected] of cases) {
      const matches = conflictClasses.filter((each) => each === classifyConflictedPath(path));
      expect(classifyConflictedPath(path), path).toBe(expected);
      expect(matches, path).toHaveLength(1);
    }
  });

  it('counts every conflicted path once, in its class, per fixture', () => {
    const measurement = measureFixtureConflicts('fixture', [
      regeneration(1, null),
      regeneration(2, ['src/resources/a.ts', 'README.md', 'src/lib/b.ts']),
      regeneration(3, ['examples/c.ts', 'scripts/d.sh', 'src/resources/e.ts']),
    ]);

    expect(measurement.conflictedRegenerations).toEqual([2, 3]);
    expect(measurement.countsByClass).toEqual({
      readmeSections: 1,
      lib: 1,
      examples: 1,
      scripts: 1,
      other: 2,
    });
    expect(measurement.conflictedPaths).toHaveLength(6);
    expect(measurement.verdict).toBe(ConflictMeasurementVerdict.measured);
  });

  it('labels a single conflict thin, no conflict as none, and an unadopted fixture as not measured', () => {
    const thin = measureFixtureConflicts('thin', [regeneration(9, ['src/resources/a.ts'])]);
    const none = measureFixtureConflicts('none', [regeneration(1, null)]);
    const { table, conclusion } = buildConflictMeasurement(
      [thin, none],
      [{ fixtureId: 'unadopted', reason: 'preview writer', owner: 'task 520' }],
    );

    expect(thin.verdict).toBe(ConflictMeasurementVerdict.thin);
    expect(thin.note).toContain('inconclusive');
    expect(none.verdict).toBe(ConflictMeasurementVerdict.noConflicts);
    expect(table.map(({ fixtureId, verdict }) => [fixtureId, verdict])).toEqual([
      ['none', ConflictMeasurementVerdict.noConflicts],
      ['thin', ConflictMeasurementVerdict.thin],
      ['unadopted', ConflictMeasurementVerdict.notMeasured],
    ]);
    expect(table[2]?.countsByClass).toBeNull();
    // The conclusion names the regenerated fixtures from the data, never a hard-coded list.
    expect(conclusion).toContain('Only none, thin were adopted and regenerated 10 times');
  });
});
