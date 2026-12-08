#!/usr/bin/env node
// Seeds the offline pyright the Python type-check gate runs (`f22-acceptance-5`, M5 task 427).
//
// THIS SCRIPT USES THE NETWORK. It installs the exact npm package in `tools/seeds/pyright.txt` into
// `.cache/pyright/` with npm, which checks the tarball against the registry's integrity, and records
// the cache key there. Every run after that is offline: the gate gives `@stainlex/core`'s
// `ToolchainService` the seeded entry point as `STAINLEX_TOOLCHAIN_PYRIGHT` when that variable is
// unset, and runs it on Node.
//
// pyright is pure JavaScript, so the cache is the same on every platform and its key is the pins
// alone. It has its own directory and key, apart from the wheelhouse (`pnpm seed:python`), so adding
// it re-seeds nothing else.
//
// Usage: node tools/seed-pyright.mjs      (or `pnpm seed:pyright`)

import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { loadPins, markSeeded } from './lib/seed-cache.mjs';

/** The pnpm script that seeds this cache, named in the failure on a miss. */
export const seedCommand = 'pnpm seed:pyright';

/** The pin list, relative to the repository root. */
export const pinFile = 'tools/seeds/pyright.txt';

/** The cache, relative to the repository root. */
const pyrightCache = '.cache/pyright';

/**
 * Where the seeded pyright's entry point is: the `pyright` bin of the npm package, a Node script.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {string} the absolute path of `node_modules/pyright/index.js` under the cache.
 */
export function resolvePyrightEntry(repositoryRoot) {
  return join(repositoryRoot, pyrightCache, 'node_modules', 'pyright', 'index.js');
}

/**
 * Plans the seed without running it.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {import('./interfaces/seed-plan.interface.ts').IPyrightSeedPlan} the cache, its key, the
 *   pinned version, the entry point the gate runs and the one online npm install.
 */
export function planPyrightSeed(repositoryRoot) {
  const cacheDirectory = join(repositoryRoot, pyrightCache);
  const { pins, cacheKey } = loadPins(join(repositoryRoot, pinFile));
  return {
    cacheDirectory,
    cacheKey,
    version: pins.map((pin) => pin.slice(pin.lastIndexOf('@') + 1)).join(' '),
    entryPath: resolvePyrightEntry(repositoryRoot),
    installCommand: {
      command: 'npm',
      args: [
        'install',
        '--prefix',
        '.',
        '--save-exact',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        ...pins,
      ],
      cwd: cacheDirectory,
    },
  };
}

/**
 * Empties the cache, installs the pinned package online, and records the cache key.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @throws {Error} when npm does not exit 0.
 *
 * npm is a `.cmd` shim on Windows, which Node starts only through a shell; the arguments are the
 * plan's own constants, never user input, and no path is among them (npm runs in the cache).
 */
export function seedPyright(repositoryRoot) {
  const plan = planPyrightSeed(repositoryRoot);
  rmSync(plan.cacheDirectory, { recursive: true, force: true });
  mkdirSync(plan.cacheDirectory, { recursive: true });
  const { command, args, cwd } = plan.installCommand;
  const outcome = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (outcome.status !== 0) {
    throw new Error(`seed step failed (${String(outcome.status)}): ${command} ${args.join(' ')}`);
  }
  markSeeded(plan.cacheDirectory, plan.cacheKey);
  console.log(`pyright seeded: ${plan.entryPath}`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedPyright(fileURLToPath(new URL('..', import.meta.url)));
}
