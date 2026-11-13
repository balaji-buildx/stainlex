import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

import { createStainlexCore } from '../../../core/src/index.js';
import type { IMigrationReport } from '../interfaces/i-migration-report.js';
import type { IRealConfigIndex } from '../interfaces/i-real-config-index.js';

const realDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/config/real/', import.meta.url),
);
/** The real configs ship without their specs; every run reads this stand-in, so only config findings are compared. */
const specFixture = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/openapi.yml', import.meta.url),
);

/** Sums the per-status counts of one section of a report. */
function sumStatuses(statuses: IMigrationReport['summary']['keyStatuses']): number {
  return statuses.reduce((total, { count }) => total + count, 0);
}

/** F46 acceptance 1 (compatibility mode §6): `stainlex migrate` over every real public config. */
describe('F46 acceptance 1', () => {
  const scratchRoot = mkdtempSync(join(tmpdir(), 'stainlex-f46-'));

  afterAll(() => {
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  /** Runs `migrate` through the real composition root on a copy of one real config. */
  async function reportOver(name: string): Promise<IMigrationReport> {
    const directory = join(scratchRoot, name);
    cpSync(join(realDirectory, name), directory, { recursive: true });
    cpSync(specFixture, join(directory, 'openapi.yml'));
    const outcome = await createStainlexCore({
      clock: { now: () => new Date(0) },
      random: { nextFloat: () => 0.5 },
    }).migrate({
      startDirectory: directory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
      isWrite: false,
    });
    return outcome.report;
  }

  it('f46-acceptance-1', async () => {
    const index = JSON.parse(
      readFileSync(join(realDirectory, 'index.json'), 'utf8'),
    ) as IRealConfigIndex;
    const indexedNames = index.configs.map(({ name }) => name);
    const directoryNames = readdirSync(realDirectory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    expect(directoryNames).toEqual(indexedNames);
    expect(new Set(indexedNames).size).toBe(indexedNames.length);

    for (const name of indexedNames) {
      const report = await reportOver(name);

      expect(report.summary.keyCount, name).toBe(report.keys.length);
      expect(sumStatuses(report.summary.keyStatuses), name).toBe(report.summary.keyCount);
      expect(report.summary.extensionCount, name).toBe(report.extensions.length);
      expect(sumStatuses(report.summary.extensionStatuses), name).toBe(
        report.summary.extensionCount,
      );
    }
  }, 300_000);
});
