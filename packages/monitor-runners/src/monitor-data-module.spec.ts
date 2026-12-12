import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  bundleDataModuleFileName,
  MonitorBundleTarget,
  PrecompiledValidatorBuilderService,
  renderMonitorDataModule,
} from '@stainlex/monitor';
import { afterAll, describe, expect, it } from 'vitest';

import { buildWorkersRuntime, scanWorkersRuntime } from '../tools/bundle-monitor-runtimes.mjs';
import type * as BundledValidatorsEntry from './fixtures/bundled-validators.entry.js';

const fixturesDirectory = fileURLToPath(new URL('./fixtures/', import.meta.url));
const pointer = '/paths/~1cards/get/responses/200/content/application~1json/schema';
const directories: string[] = [];

afterAll(async () => {
  await Promise.all(directories.map((directory) => rm(directory, { recursive: true })));
});

/** Narrows the imported runtime of `fixtures/bundled-validators.entry.ts` to that entry's exports. */
function isBundledValidatorsRuntime(value: unknown): value is typeof BundledValidatorsEntry {
  return typeof value === 'object' && value !== null && 'default' in value;
}

/** A data module whose one response schema reaches both Ajv helpers. */
function renderSampleDataModule(): string {
  const validators = new PrecompiledValidatorBuilderService().build([
    {
      pointer,
      schema: {
        type: 'object',
        properties: { id: { type: 'string', maxLength: 2 }, kind: { enum: [{ brand: 'visa' }] } },
      },
      openapiVersion: '3.0',
    },
  ]);
  return renderMonitorDataModule({
    target: MonitorBundleTarget.cloudflareWorkers,
    cliVersion: '1.2.3',
    files: [{ path: 'monitors/a.monitor.yml', text: 'name: a\n' }],
    apiModel: null,
    validatorFactorySource: validators.factorySource,
    hasScripts: false,
  });
}

describe("a bundle's data module (F48, M16 task 1011)", () => {
  it('passes the Workers scan of the runtimes', () => {
    expect(scanWorkersRuntime(renderSampleDataModule())).toEqual([]);
  });

  it('builds working validators from the Ajv helpers a Workers runtime bundles', async () => {
    const outDirectory = await mkdtemp(join(tmpdir(), 'monitor-data-module-'));
    directories.push(outDirectory);
    await mkdir(join(outDirectory, 'entry'));
    await writeFile(join(outDirectory, bundleDataModuleFileName), renderSampleDataModule());
    const runtimePath = join(outDirectory, 'entry', 'index.mjs');
    await buildWorkersRuntime(join(fixturesDirectory, 'bundled-validators.entry.ts'), runtimePath);

    const runtime: unknown = await import(pathToFileURL(runtimePath).href);

    expect(isBundledValidatorsRuntime(runtime)).toBe(true);
    if (isBundledValidatorsRuntime(runtime)) {
      const { files, validators } = runtime.default;
      expect(files).toEqual([{ path: 'monitors/a.monitor.yml', text: 'name: a\n' }]);
      expect(validators.checkFile({ name: 'a', steps: [{ pause: '1s' }] })).toBe(true);
      const card = validators.responses[pointer];
      expect(card?.({ id: 'a\u{1F600}', kind: { brand: 'visa' } })).toBe(true);
      expect(card?.({ id: 'abc' })).toBe(false);
      expect(card?.({ id: 'a', kind: { brand: 'amex' } })).toBe(false);
    }
  });
});
