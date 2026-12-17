#!/usr/bin/env node
// Seeds the pinned Postman converter specs and CI load offline (F49, task 1419).
//
// THIS SCRIPT USES THE NETWORK. It is the only place the converter is fetched for specs: it copies the pinned
// `package.json` and `package-lock.json` (`packages/postman/converter/`) into `.cache/postman-converter/` and runs
// `npm ci --ignore-scripts` there, which refuses any tarball whose integrity differs from the lock's. It installs from
// `NPM_CONFIG_REGISTRY` when set (npm reads it itself).
//
// The directory is exactly what `stainlex postman setup` makes: the two files, `node_modules`, and the `.seed-key`
// marker holding the SHA-256 of the lock's bytes (no newline), so setup and the loader trust it as installed. The key is
// that hash, not `computeCacheKey` of pin lines, because setup compares the marker to it.
//
// Usage: node tools/seed-postman-converter.mjs      (or `pnpm seed:postman`)

import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  npmCiArguments,
  pinnedConverterDirectory,
  pinnedConverterFileNames,
  pinnedConverterLockFileName,
  postmanConverterMarkerName,
  seededConverterCachePath,
} from '@stainlex/postman';

import { requireSeeded, runStep } from './lib/seed-cache.mjs';

/** The pnpm script that seeds this cache, named in the failure on a miss. */
export const seedCommand = 'pnpm seed:postman';

/**
 * Hashes the pinned lock's bytes into the cache key, the value `stainlex postman setup` records as its marker.
 *
 * @param {string} [pinnedDirectory] - the directory holding the lock; defaults to the pinned one.
 * @returns {string} the 64-character hex key.
 */
export function computePostmanCacheKey(pinnedDirectory = pinnedConverterDirectory) {
  return createHash('sha256')
    .update(readFileSync(join(pinnedDirectory, pinnedConverterLockFileName)))
    .digest('hex');
}

/**
 * Plans the seed without running it.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {string} [pinnedDirectory] - the directory holding the pinned files; defaults to the pinned one.
 * @returns {import('./interfaces/seed-plan.interface.ts').IPostmanSeedPlan} the plan.
 */
export function planPostmanSeed(repositoryRoot, pinnedDirectory = pinnedConverterDirectory) {
  const converterDirectory = join(repositoryRoot, seededConverterCachePath);
  return {
    pinnedDirectory,
    converterDirectory,
    cacheKey: computePostmanCacheKey(pinnedDirectory),
    installCommand: {
      command: 'npm',
      args: [...npmCiArguments],
      cwd: converterDirectory,
      shell: process.platform === 'win32',
    },
  };
}

/**
 * Fails, naming `pnpm seed:postman`, unless the converter was seeded for the pinned lock.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {string} [pinnedDirectory] - the directory holding the pinned files; defaults to the pinned one.
 * @throws {Error} when the directory is missing or was seeded for another lock.
 */
export function requirePostmanSeed(repositoryRoot, pinnedDirectory = pinnedConverterDirectory) {
  const { converterDirectory, cacheKey } = planPostmanSeed(repositoryRoot, pinnedDirectory);
  requireSeeded(converterDirectory, cacheKey, seedCommand, postmanConverterMarkerName);
}

/**
 * Replaces the seeded directory with a fresh `npm ci` of the pinned files and writes the marker last, so a failed
 * install never leaves a trusted directory.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {(step: import('./interfaces/seed-plan.interface.ts').ISeedCommand) => void} [runInstall] - runs `npm ci`;
 *   defaults to `runStep`.
 * @param {string} [pinnedDirectory] - the directory holding the pinned files; defaults to the pinned one.
 * @returns {string} the cache key.
 * @throws {Error} when `npm ci` fails.
 */
export function seedPostman(
  repositoryRoot,
  runInstall = runStep,
  pinnedDirectory = pinnedConverterDirectory,
) {
  const plan = planPostmanSeed(repositoryRoot, pinnedDirectory);
  rmSync(plan.converterDirectory, { recursive: true, force: true });
  mkdirSync(plan.converterDirectory, { recursive: true });
  for (const fileName of pinnedConverterFileNames) {
    copyFileSync(join(pinnedDirectory, fileName), join(plan.converterDirectory, fileName));
  }
  runInstall(plan.installCommand);
  writeFileSync(join(plan.converterDirectory, postmanConverterMarkerName), plan.cacheKey);
  return plan.cacheKey;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
  const cacheKey = seedPostman(repositoryRoot);
  console.log(
    `postman converter seeded: ${planPostmanSeed(repositoryRoot).converterDirectory} (key ${cacheKey})`,
  );
}
