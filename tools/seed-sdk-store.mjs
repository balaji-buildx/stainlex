#!/usr/bin/env node
// Seeds the pnpm store and metadata cache that `f34-acceptance-5` installs from, offline.
//
// That test clones a generated SDK (which has no lockfile) and runs its `scripts/bootstrap` with pnpm
// offline. An offline resolve reads pnpm's registry metadata cache as well as the content store, and a
// lockfile-only install fills the store but probably not the metadata (UNVERIFIED until the first CI
// run). So this script does what the clone does, once, online: it builds the `readme` fixture, copies
// the output out of the repository, and runs the SDK's own bootstrap there. pnpm then holds what the
// offline install will ask for.
//
// THIS SCRIPT USES THE NETWORK. It is for CI (and a developer's deliberate, online run), never for a
// test. It uses pnpm's store and cache locations from the environment as pnpm does, so CI points both
// at one directory it caches (`pnpm_config_store_dir`, `pnpm_config_cache_dir`) and the test run reads
// the same two variables.
//
// Usage: node tools/seed-sdk-store.mjs      (after `pnpm build`)

import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * The files whose content decides what the seed holds: the lockfile (stainlex's own toolchain
 * versions) and the SDK's pinned devDependencies. CI hashes exactly these for its cache key, and the
 * spec asserts the workflow still does.
 */
export const seedCacheKeyInputs = [
  'pnpm-lock.yaml',
  'packages/targets/typescript/src/constants/sdk-dev-dependencies.constant.ts',
];

/**
 * Plans the seed without running it: where each step runs and what it runs.
 *
 * @param {string} repositoryRoot - the stainlex checkout, with the CLI built.
 * @param {string} scratchRoot - a directory outside the checkout, so pnpm does not find stainlex's own
 *   workspace above the SDK.
 * @returns {{
 *   fixtureDirectory: string,
 *   generatedOutputPath: string,
 *   sdkPath: string,
 *   buildCommand: { command: string, args: string[], cwd: string },
 *   installCommand: { command: string, args: string[], cwd: string },
 * }} the plan: the fixture to copy, the output it builds, the SDK copy to install in, and the two
 *   commands.
 */
export function planSeed(repositoryRoot, scratchRoot) {
  const fixtureCopyPath = join(scratchRoot, 'fixture');
  const sdkPath = join(scratchRoot, 'acme-typescript');
  return {
    fixtureDirectory: join(repositoryRoot, 'test/fixtures/readme'),
    generatedOutputPath: join(fixtureCopyPath, 'out/typescript'),
    sdkPath,
    buildCommand: {
      command: process.execPath,
      args: [join(repositoryRoot, 'apps/cli/dist/main.js'), 'build', '--skip-tests'],
      cwd: fixtureCopyPath,
    },
    installCommand: { command: 'bash', args: ['scripts/bootstrap'], cwd: sdkPath },
  };
}

/**
 * Runs one planned command, inheriting this process's output and environment.
 *
 * @param {{ command: string, args: string[], cwd: string }} step - the command.
 * @throws {Error} when it does not exit 0.
 */
function runStep({ command, args, cwd }) {
  const outcome = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (outcome.status !== 0) {
    throw new Error(`seed step failed (${String(outcome.status)}): ${command} ${args.join(' ')}`);
  }
}

/**
 * Builds the readme fixture and installs its SDK online into pnpm's store and metadata cache.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 */
export function seedSdkStore(repositoryRoot) {
  const scratchRoot = mkdtempSync(join(tmpdir(), 'stainlex-seed-'));
  try {
    const plan = planSeed(repositoryRoot, scratchRoot);
    cpSync(plan.fixtureDirectory, join(scratchRoot, 'fixture'), { recursive: true });
    runStep(plan.buildCommand);
    cpSync(plan.generatedOutputPath, plan.sdkPath, { recursive: true });
    runStep(plan.installCommand);
  } finally {
    rmSync(scratchRoot, { recursive: true, force: true });
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedSdkStore(fileURLToPath(new URL('..', import.meta.url)));
}
