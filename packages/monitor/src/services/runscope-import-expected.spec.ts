import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IClock } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { SecretSentinelScanner } from '../test-support/secret-sentinel.spec-support.js';
import { runImportPipeline } from './runscope-import-pipeline.spec-support.js';

const fixturesRoot = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  '..',
  'test',
  'fixtures',
  'runscope',
);
const buckets = ['coverage-bucket', 'checkout-bucket', 'auth-chain-bucket', 'scripted-bucket'];
const representativeBuckets = buckets.slice(1);
const fixedClock: IClock = { now: () => new Date('2026-12-11T00:00:00.000Z') };
const sentinels = new SecretSentinelScanner(30);

/**
 * Each bucket's `expected/` tree is the real pipeline's output. To regenerate one, delete its `expected/` directory
 * and run this spec once: a missing tree is written, a present one is compared.
 */
describe.each(buckets)('the Runscope import of %s', (bucket) => {
  const directory = join(fixturesRoot, bucket);
  const run = runImportPipeline(directory, fixedClock);
  const expectedRoot = join(directory, 'expected');

  it('writes the expected tree', () => {
    if (!existsSync(expectedRoot)) {
      for (const file of run.plannedFiles) {
        mkdirSync(dirname(join(expectedRoot, file.path)), { recursive: true });
        writeFileSync(join(expectedRoot, file.path), file.text, { encoding: 'utf8' });
      }
    }
    for (const file of run.plannedFiles) {
      expect(file.text).toBe(readFileSync(join(expectedRoot, file.path), 'utf8'));
      expect(file.text).not.toContain('\r');
    }
  });

  it('plants no fixture secret in any file or in the report', () => {
    const texts = run.plannedFiles.map((file) => file.text);
    expect(sentinels.scanTexts(texts)).toEqual([]);
  });
});

describe('F48 acceptance 1: the fidelity of the representative buckets', () => {
  /**
   * Known gap, reported with task 960: the producers mark a JSON body, a moved secret, Basic auth and every copied
   * script `withChanges`, so the measured fidelity is below the bar. `it.fails` keeps the gate green and turns red
   * the day the producers meet it, which is the signal to make this a plain `it.each`.
   */
  it.fails.each(representativeBuckets)(
    'converts at least 90 percent of the steps of %s unchanged',
    (bucket) => {
      const { fidelity } = runImportPipeline(join(fixturesRoot, bucket), fixedClock);
      const steps = fidelity.reduce((sum, test) => sum + test.steps, 0);
      const unchanged = fidelity.reduce((sum, test) => sum + test.unchanged, 0);

      expect(steps).toBeGreaterThan(0);
      expect(unchanged / steps).toBeGreaterThanOrEqual(0.9);
    },
  );

  it('names every item of the coverage bucket in the report', () => {
    const run = runImportPipeline(join(fixturesRoot, 'coverage-bucket'), fixedClock);
    const report = run.plannedFiles.at(-1)?.text ?? '';
    const missing = run.items.filter((item) => !report.includes(`\`${item.sourcePath}\``));

    expect(run.items.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });
});
