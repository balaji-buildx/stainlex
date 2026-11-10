#!/usr/bin/env node
// Seeds the offline Python wheelhouse that the generated Python SDK's conformance and e2e install from.
//
// THIS SCRIPT USES THE NETWORK. It is the only place the Python toolchain reads it (D97): it downloads
// the exact wheels in `tools/seeds/python-wheels.txt` into `.cache/wheelhouse/`, with pip run through
// uv's Python. Every install after that is offline:
//
//   uv pip install --offline --no-index --find-links .cache/wheelhouse <requirement...>
//
// The wheels are platform wheels for the machine that seeds them, so the cache is per operating system.
// Each pin is downloaded on its own with `--no-deps`: pydantic v1 and v2 are both pinned (the Pydantic
// matrix) and cannot be resolved together, and the list names the transitive wheels itself.
//
// Usage: node tools/seed-python-wheelhouse.mjs      (or `pnpm seed:python`)

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { loadPins, markSeeded, requireSeeded, runStep } from './lib/seed-cache.mjs';

/** The pnpm script that seeds this cache, named in the failure on a miss. */
export const seedCommand = 'pnpm seed:python';

/** The pin list, relative to the repository root. CI hashes this file for its cache key. */
export const pinFile = 'tools/seeds/python-wheels.txt';

/** The Python the wheels are downloaded for; uv provides it. */
const PYTHON_VERSION = '3.12';

/**
 * Plans the seed without running it.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {import('./interfaces/seed-plan.interface.ts').IPythonSeedPlan} the wheelhouse, its key,
 *   one download per pin, and the flags every offline install adds.
 */
export function planPythonSeed(repositoryRoot) {
  const wheelhouseDirectory = join(repositoryRoot, '.cache/wheelhouse');
  const { pins, cacheKey } = loadPins(join(repositoryRoot, pinFile));
  return {
    wheelhouseDirectory,
    cacheKey,
    downloadCommands: pins.map((pin) => ({
      command: 'uv',
      args: [
        'run',
        '--no-project',
        '--python',
        PYTHON_VERSION,
        '--with',
        'pip',
        'python',
        '-m',
        'pip',
        'download',
        '--no-deps',
        '--only-binary=:all:',
        '--dest',
        wheelhouseDirectory,
        pin,
      ],
      cwd: repositoryRoot,
    })),
    installFlags: ['--offline', '--no-index', '--find-links', wheelhouseDirectory],
  };
}

/**
 * Fails, naming `pnpm seed:python`, unless the wheelhouse was seeded for the current pin list. Call it
 * before an offline install so a miss is explained instead of surfacing as a resolver error.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @throws {Error} when the wheelhouse is missing or was seeded for other pins.
 */
export function requirePythonWheelhouse(repositoryRoot) {
  const { wheelhouseDirectory, cacheKey } = planPythonSeed(repositoryRoot);
  requireSeeded(wheelhouseDirectory, cacheKey, seedCommand);
}

/**
 * Downloads every pinned wheel into the wheelhouse, online, and records the cache key.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 */
export function seedPythonWheelhouse(repositoryRoot) {
  const plan = planPythonSeed(repositoryRoot);
  mkdirSync(plan.wheelhouseDirectory, { recursive: true });
  plan.downloadCommands.forEach(runStep);
  markSeeded(plan.wheelhouseDirectory, plan.cacheKey);
  console.log(`wheelhouse seeded: ${plan.wheelhouseDirectory} (key ${plan.cacheKey})`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedPythonWheelhouse(fileURLToPath(new URL('..', import.meta.url)));
}
