#!/usr/bin/env node
// Seeds the offline Python wheelhouse that the generated Python SDK's conformance and e2e install from.
//
// THIS SCRIPT USES THE NETWORK. It is the only place the Python toolchain reads it (D97): it downloads
// the exact wheels in `tools/seeds/python-wheels.txt` into `.cache/wheelhouse/`, with an exact pip run
// through uv's Python, and pip checks every download against the sha256 hashes in that file. Every
// install after that is offline and hash-checked:
//
//   uv pip install --offline --no-index --require-hashes --find-links .cache/wheelhouse
//     -r <requirements from renderInstallRequirements>
//
// The wheels are platform wheels for the machine that seeds them. The cache key therefore covers the
// pins, the platform, the CPU architecture, the Python ABI tag and the pip version; a wheelhouse
// restored on another platform misses and names `pnpm seed:python`. Each pin is downloaded on its own
// with `--no-deps`: pydantic v1 and v2 are both pinned (the Pydantic matrix) and cannot be resolved
// together, and the list names the transitive wheels itself. Re-seeding empties the wheelhouse first,
// so it holds exactly the pinned wheels.
//
// Usage: node tools/seed-python-wheelhouse.mjs      (or `pnpm seed:python`)

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { loadPins, markSeeded, requireSeeded, runStep } from './lib/seed-cache.mjs';

/** The pnpm script that seeds this cache, named in the failure on a miss. */
export const seedCommand = 'pnpm seed:python';

/** The pin list, relative to the repository root. */
export const pinFile = 'tools/seeds/python-wheels.txt';

/** The Python the wheels are downloaded for; uv provides it. */
export const PYTHON_VERSION = '3.12';

/** The CPython ABI tag of `PYTHON_VERSION`, which compiled wheels (pydantic-core) are built for. */
const PYTHON_ABI_TAG = 'cp312';

/** The exact pip the downloads run with. */
const PIP_VERSION = '24.3.1';

/**
 * What decides which wheel files a download fetches, as cache key lines.
 *
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} host - the machine seeding.
 * @returns {string[]} the platform, architecture, Python ABI and pip version.
 */
function describeWheelTarget(host) {
  return [
    `platform=${host.platform}`,
    `arch=${host.arch}`,
    `python=${PYTHON_VERSION}/${PYTHON_ABI_TAG}`,
    `pip=${PIP_VERSION}`,
  ];
}

/**
 * Computes the wheelhouse cache key: the pins plus the platform, architecture, Python ABI and pip.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} [host] - the machine; defaults to
 *   this one.
 * @returns {string} the 64-character hex key.
 */
export function computePythonCacheKey(repositoryRoot, host = currentHost()) {
  return loadPins(join(repositoryRoot, pinFile), describeWheelTarget(host)).cacheKey;
}

/**
 * The machine this process runs on.
 *
 * @returns {import('./interfaces/seed-plan.interface.ts').ISeedHost} its platform and architecture.
 */
function currentHost() {
  return { platform: process.platform, arch: process.arch };
}

/**
 * Plans the seed without running it.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {string} scratchDirectory - where the per-pin requirement files are written during the seed.
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} [host] - the machine; defaults to
 *   this one.
 * @returns {import('./interfaces/seed-plan.interface.ts').IPythonSeedPlan} the wheelhouse, its key,
 *   one hash-checked download per pin, and the flags every offline install adds.
 */
export function planPythonSeed(repositoryRoot, scratchDirectory, host = currentHost()) {
  const wheelhouseDirectory = join(repositoryRoot, '.cache/wheelhouse');
  const { pins } = loadPins(join(repositoryRoot, pinFile));
  const requirementFiles = pins.map((pin, index) => ({
    path: join(scratchDirectory, `pin-${String(index)}.txt`),
    content: `${pin}\n`,
  }));
  return {
    wheelhouseDirectory,
    cacheKey: computePythonCacheKey(repositoryRoot, host),
    requirementFiles,
    downloadCommands: requirementFiles.map(({ path }) => ({
      command: 'uv',
      args: [
        'run',
        '--no-project',
        '--python',
        PYTHON_VERSION,
        '--with',
        `pip==${PIP_VERSION}`,
        'python',
        '-m',
        'pip',
        'download',
        '--no-deps',
        '--only-binary=:all:',
        '--require-hashes',
        '--dest',
        wheelhouseDirectory,
        '-r',
        path,
      ],
      cwd: repositoryRoot,
    })),
    installFlags: [
      '--offline',
      '--no-index',
      '--require-hashes',
      '--find-links',
      wheelhouseDirectory,
    ],
  };
}

/**
 * Renders the hash-pinned requirements an offline install passes with `-r`, for one Pydantic major.
 * The pin list holds both majors, which cannot be installed together, so the other major's lines are
 * left out; every other pin stays, and `--require-hashes` needs them all.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {1 | 2} pydanticMajor - the Pydantic major to install.
 * @returns {string} the requirements file content.
 */
export function renderInstallRequirements(repositoryRoot, pydanticMajor) {
  const { pins } = loadPins(join(repositoryRoot, pinFile));
  const otherMajorLine = pydanticMajor === 1 ? /^pydantic(-core)?==2\./u : /^pydantic==1\./u;
  return `${pins.filter((pin) => !otherMajorLine.test(pin)).join('\n')}\n`;
}

/**
 * Fails, naming `pnpm seed:python`, unless the wheelhouse was seeded for the current pin list. Call it
 * before an offline install so a miss is explained instead of surfacing as a resolver error.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @throws {Error} when the wheelhouse is missing or was seeded for other pins.
 */
export function requirePythonWheelhouse(repositoryRoot) {
  requireSeeded(
    join(repositoryRoot, '.cache/wheelhouse'),
    computePythonCacheKey(repositoryRoot),
    seedCommand,
  );
}

/**
 * Downloads every pinned wheel into the wheelhouse, online, and records the cache key.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 */
export function seedPythonWheelhouse(repositoryRoot) {
  const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-seed-py-'));
  try {
    const plan = planPythonSeed(repositoryRoot, scratchDirectory);
    rmSync(plan.wheelhouseDirectory, { recursive: true, force: true });
    mkdirSync(plan.wheelhouseDirectory, { recursive: true });
    plan.requirementFiles.forEach(({ path, content }) => {
      writeFileSync(path, content);
    });
    plan.downloadCommands.forEach(runStep);
    markSeeded(plan.wheelhouseDirectory, plan.cacheKey);
    console.log(`wheelhouse seeded: ${plan.wheelhouseDirectory} (key ${plan.cacheKey})`);
  } finally {
    rmSync(scratchDirectory, { recursive: true, force: true });
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedPythonWheelhouse(fileURLToPath(new URL('..', import.meta.url)));
}
