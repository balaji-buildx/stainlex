import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IClock } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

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
const fixedClock: IClock = { now: () => new Date('2026-12-11T00:00:00.000Z') };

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
    const planted = JSON.parse(readFileSync(join(directory, 'sentinels.json'), 'utf8')) as string[];
    expect(planted.length).toBeGreaterThan(0);
    for (const file of run.plannedFiles) {
      expect(planted.filter((secret) => file.text.includes(secret))).toEqual([]);
      expect(file.text).not.toContain('SENTINEL');
    }
  });
});

describe('F48 acceptance 1: the fidelity of the representative buckets', () => {
  it.each([
    ['checkout-bucket', 30],
    ['auth-chain-bucket', 11],
    ['scripted-bucket', 6],
  ])('converts at least 90 percent of the steps of %s unchanged', (bucket, expectedSteps) => {
    const { fidelity } = runImportPipeline(join(fixturesRoot, bucket), fixedClock);
    const steps = fidelity.reduce((sum, test) => sum + test.steps, 0);
    const unchanged = fidelity.reduce((sum, test) => sum + test.unchanged, 0);

    expect(steps).toBe(expectedSteps);
    expect(unchanged / steps).toBeGreaterThanOrEqual(0.9);
  });

  it('names every item of the coverage bucket in the report', () => {
    const run = runImportPipeline(join(fixturesRoot, 'coverage-bucket'), fixedClock);
    const report = run.plannedFiles.at(-1)?.text ?? '';
    const missing = run.items.filter((item) => !report.includes(`\`${item.sourcePath}\``));

    expect(run.items.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });
});
