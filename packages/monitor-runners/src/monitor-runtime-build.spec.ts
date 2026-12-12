import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  MonitorBundleTarget,
  PrecompiledValidatorBuilderService,
  renderMonitorDataModule,
} from '@stainlex/monitor';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildMonitorRuntimes, buildWorkersRuntime } from '../tools/bundle-monitor-runtimes.mjs';
import type * as AjvHelpersEntry from './fixtures/ajv-helpers.entry.js';

const fixturesDirectory = fileURLToPath(new URL('./fixtures/', import.meta.url));
const runtimeTargets = ['aws-lambda', 'cloudflare-workers'];
const directories: string[] = [];

/** Makes a scratch directory that the next `afterEach` removes. */
async function createScratchDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'monitor-runtimes-'));
  directories.push(directory);
  return directory;
}

/** Narrows the imported runtime of `fixtures/ajv-helpers.entry.ts` to that entry's exports. */
function isAjvHelpersRuntime(value: unknown): value is typeof AjvHelpersEntry {
  return typeof value === 'object' && value !== null && 'default' in value;
}

/**
 * Builds a fixture entry as a Workers runtime and expects the build to fail.
 *
 * @param entryName - the fixture entry's file name.
 * @param finding - what the failure must name.
 */
async function expectWorkersBuildToFail(entryName: string, finding: RegExp): Promise<void> {
  const outFile = join(await createScratchDirectory(), 'index.mjs');
  await expect(buildWorkersRuntime(join(fixturesDirectory, entryName), outFile)).rejects.toThrow(
    finding,
  );
}

/** Imports a built runtime module by its path. */
async function importRuntime(path: string): Promise<unknown> {
  const runtime: unknown = await import(pathToFileURL(path).href);
  return runtime;
}

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true })));
});

describe('the monitor runtime build', () => {
  it('fails the build on a node: import in the Workers runtime', async () => {
    await expectWorkersBuildToFail('node-import.entry.ts', /imports the Node built-in "node:path"/);
  });

  it("fails the build on a bundled CommonJS module's require of a Node built-in", async () => {
    await expectWorkersBuildToFail('cjs-require.entry.ts', /imports the Node built-in "fs"/);
    await expectWorkersBuildToFail('cjs-require.entry.ts', /calls __require\(\)/);
  });

  it('fails the build on the Node process global', async () => {
    await expectWorkersBuildToFail('process-global.entry.ts', /names process/);
  });

  it('keeps the run path of @stainlex/monitor free of Node built-ins, eval, new Function and Buffer', async () => {
    const outFile = join(await createScratchDirectory(), 'index.mjs');

    await buildWorkersRuntime(join(fixturesDirectory, 'run-path.entry.ts'), outFile);

    const runtime = await readFile(outFile, 'utf8');
    expect(runtime).toContain('from "./monitor-data.mjs"');
    expect(runtime).not.toMatch(
      /ajv-compiling|runscope-test-export|script-shim-result|monitor-daemon/,
    );
  });

  it('builds the same runtime bytes twice', async () => {
    const first = await createScratchDirectory();
    const second = await createScratchDirectory();

    await buildMonitorRuntimes(first);
    await buildMonitorRuntimes(second);

    for (const target of runtimeTargets) {
      const firstBytes = await readFile(join(first, target, 'index.mjs'));
      const secondBytes = await readFile(join(second, target, 'index.mjs'));
      expect(firstBytes.equals(secondBytes)).toBe(true);
      expect(firstBytes.includes('\r')).toBe(false);
    }
  });

  it('resolves the Ajv runtime helpers inside the Workers runtime', async () => {
    const outDirectory = await createScratchDirectory();
    const outFile = join(outDirectory, 'index.mjs');
    await buildWorkersRuntime(join(fixturesDirectory, 'ajv-helpers.entry.ts'), outFile);
    await copyFile(
      join(fixturesDirectory, 'monitor-data.mjs'),
      join(outDirectory, 'monitor-data.mjs'),
    );

    const runtime = await importRuntime(outFile);

    // Ajv's helpers carry their own `require("ajv/…")` text as a string for its code generator; only a module load
    // of Ajv would need a `node_modules` the runtime does not have.
    expect(await readFile(outFile, 'utf8')).not.toMatch(
      /(?:\bfrom\s*|\bimport\(\s*|(?<!['"])\brequire\(\s*)["']ajv/,
    );
    expect(isAjvHelpersRuntime(runtime)).toBe(true);
    if (isAjvHelpersRuntime(runtime)) {
      const { validateCheckFile } = runtime.default;
      expect(validateCheckFile('a\u{1F600}', ['a', 'b'])).toBe(true);
      expect(validateCheckFile('abc', ['a', 'b'])).toBe(false);
      expect(validateCheckFile('a', ['b', 'a'])).toBe(false);
    }
  });

  it('exports only the handler from each runtime', async () => {
    const outDirectory = await createScratchDirectory();
    await buildMonitorRuntimes(outDirectory);

    const dataModule = renderMonitorDataModule({
      target: MonitorBundleTarget.awsLambda,
      cliVersion: '1.2.3',
      files: [],
      apiModel: null,
      validatorFactorySource: new PrecompiledValidatorBuilderService().build([]).factorySource,
      hasScripts: false,
    });
    await writeFile(join(outDirectory, 'aws-lambda', 'monitor-data.mjs'), dataModule);
    vi.stubEnv('STAINLEX_MONITOR_BUCKET', 'monitor-bucket');
    const lambda = await importRuntime(join(outDirectory, 'aws-lambda', 'index.mjs'));
    const workers = await importRuntime(join(outDirectory, 'cloudflare-workers', 'index.mjs'));

    expect(Object.keys(lambda ?? {})).toEqual(['handler']);
    expect(Object.keys(workers ?? {})).toEqual(['default']);
  });
});
