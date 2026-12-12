import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import { buildMonitorRuntimes, buildWorkersRuntime } from '../tools/bundle-monitor-runtimes.mjs';
import type { IMonitorRuntimeExports } from './interfaces/i-monitor-runtime-exports.js';

const fixturesDirectory = fileURLToPath(new URL('./fixtures/', import.meta.url));
const runtimeTargets = ['aws-lambda', 'cloudflare-workers'];
const directories: string[] = [];

/** Makes a scratch directory that the next `afterEach` removes. */
async function createScratchDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'monitor-runtimes-'));
  directories.push(directory);
  return directory;
}

/** Narrows an imported runtime to the Ajv helpers it exports. */
function isRuntimeWithHelpers(value: unknown): value is IMonitorRuntimeExports {
  return typeof value === 'object' && value !== null && 'ajvRuntimeHelpers' in value;
}

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true })));
});

describe('the monitor runtime build', () => {
  it('fails the build on a node: import in the Workers runtime', async () => {
    const outFile = join(await createScratchDirectory(), 'index.mjs');

    await expect(
      buildWorkersRuntime(join(fixturesDirectory, 'node-import.entry.ts'), outFile),
    ).rejects.toThrow(/imports the Node built-in "node:path"/);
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
    await buildMonitorRuntimes(outDirectory);

    for (const target of runtimeTargets) {
      const path = join(outDirectory, target, 'index.mjs');
      const runtime: unknown = await import(pathToFileURL(path).href);

      // Ajv's helpers carry their own `require("ajv/…")` text as a string for its code generator; only a module load
      // of Ajv would need a `node_modules` the runtime does not have.
      expect(await readFile(path, 'utf8')).not.toMatch(
        /(?:\bfrom\s*|\bimport\(\s*|(?<!['"])\brequire\(\s*)["']ajv/,
      );
      expect(isRuntimeWithHelpers(runtime)).toBe(true);
      if (isRuntimeWithHelpers(runtime)) {
        expect(runtime.ajvRuntimeHelpers.ucs2length('a\u{1F600}')).toBe(2);
        expect(runtime.ajvRuntimeHelpers.equal({ list: [1, 2] }, { list: [1, 2] })).toBe(true);
        expect(runtime.ajvRuntimeHelpers.equal({ list: [1] }, { list: [2] })).toBe(false);
      }
    }
  });
});
