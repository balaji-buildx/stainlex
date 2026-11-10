#!/usr/bin/env node
// Seeds the offline Go module cache that the generated Go SDK's conformance and e2e build from.
//
// THIS SCRIPT USES THE NETWORK. It is the only place the Go toolchain reads it (D97): it writes a
// scratch module requiring the exact pins in `tools/seeds/go-modules.txt` and runs `go mod download`
// into a repo-local `GOMODCACHE` (`.cache/gomod/`). Go keeps a file-layout module proxy inside that
// cache, at `.cache/gomod/cache/download`; every later build points `GOPROXY` at it:
//
//   GOMODCACHE=<repo>/.cache/gomod  GOPROXY=file:///<abs>/.cache/gomod/cache/download
//   GOSUMDB=off  GOFLAGS=-mod=mod
//
// `file:///C:/...` is the Windows form of that URL; it is built with `pathToFileURL`. `GOSUMDB=off` is
// needed because the checksum database is unreachable offline.
//
// Usage: node tools/seed-go-modules.mjs      (or `pnpm seed:go`)

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { loadPins, markSeeded, requireSeeded, runStep } from './lib/seed-cache.mjs';

/** The pnpm script that seeds this cache, named in the failure on a miss. */
export const seedCommand = 'pnpm seed:go';

/** The pin list, relative to the repository root. CI hashes this file for its cache key. */
export const pinFile = 'tools/seeds/go-modules.txt';

/**
 * Writes the `go.mod` of the scratch module that requires every pin.
 *
 * @param {readonly string[]} pins - `module@version` pins.
 * @returns {string} the file's content.
 */
export function renderScratchGoMod(pins) {
  const requirements = pins.map((pin) => `\t${pin.replace('@', ' ')}`);
  return [
    'module stainlex.invalid/seed',
    '',
    'go 1.24.0',
    '',
    'require (',
    ...requirements,
    ')',
    '',
  ].join('\n');
}

/**
 * Plans the seed without running it.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {import('./interfaces/seed-plan.interface.ts').IGoSeedPlan} the module cache, its key,
 *   the scratch `go.mod`, the online download, and the environment every offline build adds.
 */
export function planGoSeed(repositoryRoot) {
  const moduleCacheDirectory = join(repositoryRoot, '.cache/gomod');
  const { pins, cacheKey } = loadPins(join(repositoryRoot, pinFile));
  return {
    moduleCacheDirectory,
    cacheKey,
    scratchGoMod: renderScratchGoMod(pins),
    downloadEnv: { GOMODCACHE: moduleCacheDirectory, GOFLAGS: '-mod=mod' },
    offlineEnv: {
      GOMODCACHE: moduleCacheDirectory,
      GOPROXY: pathToFileURL(join(moduleCacheDirectory, 'cache/download')).href,
      GOSUMDB: 'off',
      GOFLAGS: '-mod=mod',
    },
  };
}

/**
 * Fails, naming `pnpm seed:go`, unless the module cache was seeded for the current pin list.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @throws {Error} when the cache is missing or was seeded for other pins.
 */
export function requireGoModuleCache(repositoryRoot) {
  const { moduleCacheDirectory, cacheKey } = planGoSeed(repositoryRoot);
  requireSeeded(moduleCacheDirectory, cacheKey, seedCommand);
}

/**
 * Downloads every pinned module and its module graph into the cache, online, and records the key.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 */
export function seedGoModules(repositoryRoot) {
  const plan = planGoSeed(repositoryRoot);
  mkdirSync(plan.moduleCacheDirectory, { recursive: true });
  const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-seed-go-'));
  try {
    writeFileSync(join(scratchDirectory, 'go.mod'), plan.scratchGoMod);
    runStep({
      command: 'go',
      args: ['mod', 'download'],
      cwd: scratchDirectory,
      env: plan.downloadEnv,
    });
  } finally {
    rmSync(scratchDirectory, { recursive: true, force: true });
  }
  markSeeded(plan.moduleCacheDirectory, plan.cacheKey);
  console.log(`go module cache seeded: ${plan.moduleCacheDirectory} (key ${plan.cacheKey})`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedGoModules(fileURLToPath(new URL('..', import.meta.url)));
}
