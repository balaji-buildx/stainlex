import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  createStainlexCore,
  CryptoRandom,
  type IConformanceReport,
  type IStainlexCore,
  SystemClock,
} from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { testTimeoutMs } from './e2e-support.js';
import { scenariosDirectory } from '../../packages/conformance/src/index.js';

/**
 * M2a conformance, end to end (harness plan task 19, F20): every scenario under
 * `packages/conformance/scenarios/<row>/<id>.yml` runs through `runConformance` against the
 * TypeScript target, each against the SDK the pipeline builds from its fixture. The run names every
 * scenario id as a pattern, so it is filtered and the row audit does not run: rows still without a
 * scenario do not fail it until the coverage assertions land (M2b task 85).
 *
 * There is one `it` per scenario id, read from the scenarios directory when the file is collected,
 * so adding a scenario needs no edit here (plan page, "Adding a scenario"). `vitest run --project e2e
 * -t <id>` runs one. The run happens once, in `beforeAll`; the fixtures' SDKs are left in
 * `packages/conformance/.fixtures/` on purpose, because a second run in the same checkout must pass
 * without any cleanup (Review Focus 4).
 */

/** The file extension of a scenario. */
const scenarioExtension = '.yml';

/**
 * Lists every scenario id, `<id>` of `scenarios/<row>/<id>.yml`, synchronously, so Vitest can
 * declare one test per id when it collects the file.
 *
 * @returns the ids, sorted by code unit.
 */
function listScenarioIds(): string[] {
  return readdirSync(scenariosDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((row) => readdirSync(join(scenariosDirectory, row.name)))
    .filter((fileName) => fileName.endsWith(scenarioExtension))
    .map((fileName) => fileName.slice(0, -scenarioExtension.length))
    .sort();
}

const scenarioIds = listScenarioIds();

describe('M2a conformance: every scenario against the TypeScript target', () => {
  const core: IStainlexCore = createStainlexCore({
    clock: new SystemClock(),
    random: new CryptoRandom(),
  });
  let report: IConformanceReport;

  beforeAll(async () => {
    report = await core.runConformance({
      target: 'typescript',
      scenarioPatterns: scenarioIds,
      runtime: null,
    });
  }, testTimeoutMs);

  afterAll(async () => {
    await core.stop();
  });

  it.each(scenarioIds)(
    '%s',
    (id) => {
      const result = report.results.find((candidate) => candidate.id === id);
      if (result === undefined) {
        throw new Error(`the conformance report has no result for the scenario '${id}'`);
      }
      expect(result.failures).toEqual([]);
    },
    testTimeoutMs,
  );

  it(
    'every listed scenario has a result',
    () => {
      const reportedIds = report.results.map((result) => result.id).sort();
      expect(reportedIds).toEqual(scenarioIds);
    },
    testTimeoutMs,
  );

  it(
    'a second run in the same checkout passes',
    async () => {
      const rerun = await core.runConformance({
        target: 'typescript',
        scenarioPatterns: scenarioIds,
        runtime: null,
      });
      expect(rerun.results.flatMap((result) => result.failures)).toEqual([]);
      expect(rerun.isFailing).toBe(false);
    },
    testTimeoutMs,
  );
});
