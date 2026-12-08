#!/usr/bin/env node
// Seeds pnpm's store with the test toolchain of each TypeScript parity baseline (D106), at the exact versions
// the baseline's own pinned lockfile resolves, so the baseline's test suite can be installed offline.
//
// Each baseline's `reference.json` pins its lockfile (`pnpm-lock.yaml` or `yarn.lock`) and `jest.config.ts`
// at the baseline's commit. The seed copies that lockfile into a scratch directory outside the repository
// beside a pruned `package.json`: the baseline's runtime dependencies, plus only the devDependencies the jest
// toolchain needs (`tools/seeds/typescript-baseline-tests.json`). Linters, formatters and the `tsc-multi`
// tarball are left out. pnpm keeps every version the lockfile names (a `yarn.lock` goes through
// `pnpm import`). The seed resolves first, writing only the lockfile, and refuses when the resolution holds any
// `name@version` the pinned lockfile does not, before any package is fetched into the store; only then does it
// install from that lockfile, frozen. So no version floats to the newest in range.
//
// THIS SCRIPT USES THE NETWORK. It is for CI and a developer's deliberate, online run, never for a test. It
// fetches each baseline's pinned files first (`pnpm reference:fetch` / `pnpm parity:fetch`, which download
// only a missing or mismatching file). pnpm's store and metadata cache are where the environment puts them
// (`pnpm_config_store_dir`, `pnpm_config_cache_dir`), as for `tools/seed-sdk-store.mjs`.
//
// The offline install a test suite runs is the same plan with `offline: true`: `planBaselineTestInstall`.
//
// Usage: node tools/seed-baseline-tests.mjs      (or `pnpm seed:baseline-tests`)

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { parse, stringify } from 'yaml';

import { computeCacheKey } from './lib/seed-cache.mjs';

/** The pnpm script that seeds the baseline test toolchains, named in a miss. */
export const seedCommand = 'pnpm seed:baseline-tests';

/** The seed manifest, relative to the repository root. */
export const manifestFile = 'tools/seeds/typescript-baseline-tests.json';

/** The keys of the workspace's supply-chain block that the scratch install keeps, so it is held to the same rules. */
const supplyChainKeys = [
  'minimumReleaseAge',
  'trustPolicy',
  'trustPolicyExclude',
  'blockExoticSubdeps',
];

/** The lockfiles a baseline may pin, and how pnpm installs from each. */
const lockfileNames = ['pnpm-lock.yaml', 'yarn.lock'];

/**
 * Reads the seed manifest.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {import('./interfaces/seed-plan.interface.ts').IBaselineTestsManifest} the manifest.
 */
export function loadBaselineManifest(repositoryRoot) {
  return JSON.parse(readFileSync(join(repositoryRoot, manifestFile), 'utf8'));
}

/**
 * Lists the baselines the seed installs: every one the manifest names, except one it marks `unseededBaselines`.
 *
 * @param {import('./interfaces/seed-plan.interface.ts').IBaselineTestsManifest} manifest - the seed manifest.
 * @returns {import('./interfaces/seed-plan.interface.ts').IBaselineTestsEntry[]} the seeded baselines, in order.
 */
export function listSeededBaselines(manifest) {
  return manifest.baselines.filter((baseline) => baseline.unseededBaselines === undefined);
}

/**
 * The message a baseline seed or install fails with when the pinned files or the store are missing.
 *
 * @param {import('./interfaces/seed-plan.interface.ts').IBaselineTestsEntry} baseline - the baseline.
 * @param {string} reason - what is missing.
 * @returns {string} the reason, the fetch command and the seed command.
 */
export function baselineMissHint(baseline, reason) {
  return (
    `The test toolchain of ${baseline.fixture} cannot be installed offline: ${reason}. ` +
    `Run \`${baseline.fetchCommand}\` and \`${seedCommand}\` (both use the network) to seed it.`
  );
}

/**
 * Finds a baseline's pinned tree, lockfile and manifest in its reference cache.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {import('./interfaces/seed-plan.interface.ts').IBaselineTestsEntry} baseline - the baseline.
 * @returns {import('./interfaces/seed-plan.interface.ts').IBaselineSource} the cached tree, its lockfile
 *   and the `package.json` the install starts from.
 * @throws {Error} naming the fetch command when the lockfile is not pinned or not cached.
 */
export function resolveBaselineSource(repositoryRoot, baseline) {
  const reference = JSON.parse(readFileSync(join(repositoryRoot, baseline.referencePath), 'utf8'));
  const directory = join(repositoryRoot, baseline.cacheRoot, reference.tests.cacheDirectory);
  const pinnedPaths = reference.tests.files.map((file) => file.path);
  const lockfileName = lockfileNames.find((name) => pinnedPaths.includes(name));
  if (lockfileName === undefined || !existsSync(join(directory, lockfileName))) {
    throw new Error(baselineMissHint(baseline, `its lockfile is not cached in ${directory}`));
  }
  const packageManifest =
    baseline.packageManifest ?? JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
  return {
    directory,
    lockfileName,
    lockfile: readFileSync(join(directory, lockfileName), 'utf8'),
    packageManifest,
  };
}

/**
 * Prunes a baseline's `package.json` to what its test suite runs on.
 *
 * @remarks
 * Kept: every runtime dependency, each devDependency the manifest's toolchain names, and the `@types`
 * package of each runtime dependency. Everything else (scripts, `packageManager`, the linters, the
 * formatters, `tsc-multi`) is left out, so the install neither switches pnpm version nor fetches a tarball
 * from outside the registry.
 *
 * @param {import('./interfaces/package-manifest.interface.ts').IPackageManifest} packageManifest - the
 *   baseline's `package.json`.
 * @param {readonly string[]} toolchain - the devDependencies the jest toolchain needs.
 * @returns {import('./interfaces/package-manifest.interface.ts').IPackageManifest} the pruned manifest.
 */
export function toBaselineTestManifest(packageManifest, toolchain) {
  const dependencies = packageManifest.dependencies ?? {};
  const typePackages = Object.keys(dependencies).map((name) => `@types/${name}`);
  const devDependencies = Object.fromEntries(
    Object.entries(packageManifest.devDependencies ?? {}).filter(
      ([name]) => toolchain.includes(name) || typePackages.includes(name),
    ),
  );
  return { name: packageManifest.name, dependencies, devDependencies };
}

/**
 * Lists every `name@version` a lockfile resolves, pnpm v9 or yarn v1, for the seed's no-float check.
 *
 * @param {string} lockfileName - `pnpm-lock.yaml` or `yarn.lock`.
 * @param {string} lockfile - its text.
 * @returns {Set<string>} each resolved package as `name@version`.
 */
export function listLockedPackages(lockfileName, lockfile) {
  if (lockfileName === 'pnpm-lock.yaml') {
    return new Set(Object.keys(parse(lockfile).packages ?? {}));
  }
  const locked = new Set();
  for (const block of lockfile.split(/\n\n+/)) {
    const [header = ''] = block.split('\n');
    const version = /\n {2}version "([^"]+)"/.exec(block)?.[1];
    const firstKey = header.split(', ')[0]?.replace(/^"/, '') ?? '';
    const name = firstKey.slice(0, firstKey.indexOf('@', 1));
    if (version !== undefined && name !== '') {
      locked.add(`${name}@${version}`);
    }
  }
  return locked;
}

/**
 * Renders the scratch `pnpm-workspace.yaml`: the workspace's own supply-chain block, with the seed's own
 * trust exclusions appended to the workspace's (the workspace file itself is never changed), the baseline's
 * overrides, the denied install scripts and the architectures whose optional binaries are fetched.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {import('./interfaces/seed-plan.interface.ts').IBaselineTestsManifest} manifest - the seed manifest.
 * @param {import('./interfaces/package-manifest.interface.ts').IPackageManifest} packageManifest - the
 *   baseline's `package.json`, whose `pnpm.overrides` the lockfile was resolved with.
 * @returns {string} the YAML.
 */
function renderScratchWorkspace(repositoryRoot, manifest, packageManifest) {
  const workspace = parse(readFileSync(join(repositoryRoot, 'pnpm-workspace.yaml'), 'utf8'));
  const settings = Object.fromEntries(supplyChainKeys.map((key) => [key, workspace[key]]));
  return stringify({
    ...settings,
    trustPolicyExclude: [...(workspace.trustPolicyExclude ?? []), ...manifest.trustPolicyExclude],
    ...(packageManifest.pnpm?.overrides === undefined
      ? {}
      : { overrides: packageManifest.pnpm.overrides }),
    allowBuilds: Object.fromEntries(manifest.deniedBuilds.map((name) => [name, false])),
    supportedArchitectures: manifest.supportedArchitectures,
  });
}

/**
 * Plans one baseline's test-toolchain install in a scratch directory, online (the seed) or offline (a suite).
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {import('./interfaces/seed-plan.interface.ts').IBaselineTestsEntry} baseline - the baseline.
 * @param {string} scratchDirectory - an empty directory outside the repository, so pnpm does not find
 *   stainlex's own workspace above it.
 * @param {boolean} offline - `true` to install from the seeded store only.
 * @returns {import('./interfaces/seed-plan.interface.ts').IBaselineTestInstallPlan} the files to write,
 *   the resolve that writes only `pnpm-lock.yaml`, and the frozen install from it.
 */
export function planBaselineTestInstall(repositoryRoot, baseline, scratchDirectory, offline) {
  const manifest = loadBaselineManifest(repositoryRoot);
  const source = resolveBaselineSource(repositoryRoot, baseline);
  const testManifest = toBaselineTestManifest(source.packageManifest, [
    ...manifest.toolchain,
    ...(baseline.testImports ?? []),
  ]);
  const offlineFlags = offline ? ['--offline'] : [];
  // `pnpm import` takes no `--offline` flag, so offline it reads pnpm's `offline` setting from the environment.
  const importEnvironment = offline ? { env: { pnpm_config_offline: 'true' } } : {};
  const resolveCommand =
    source.lockfileName === 'yarn.lock'
      ? { command: 'pnpm', args: ['import'], cwd: scratchDirectory, ...importEnvironment }
      : {
          command: 'pnpm',
          args: ['install', '--lockfile-only', '--ignore-scripts', ...offlineFlags],
          cwd: scratchDirectory,
        };
  return {
    source,
    files: [
      {
        path: join(scratchDirectory, 'package.json'),
        content: `${JSON.stringify(testManifest, null, 2)}\n`,
      },
      { path: join(scratchDirectory, source.lockfileName), content: source.lockfile },
      {
        path: join(scratchDirectory, 'pnpm-workspace.yaml'),
        content: renderScratchWorkspace(repositoryRoot, manifest, source.packageManifest),
      },
    ],
    resolveCommand,
    installCommand: {
      command: 'pnpm',
      args: ['install', '--frozen-lockfile', '--ignore-scripts', ...offlineFlags],
      cwd: scratchDirectory,
    },
  };
}

/**
 * The seed's cache key: the manifest, each seeded baseline's pinned lockfile and `package.json` hashes, and the
 * machine, because the platform binaries fetched differ by OS and CPU.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} host - the machine.
 * @returns {string} the key.
 */
export function buildBaselineSeedKey(repositoryRoot, host = process) {
  const manifestText = readFileSync(join(repositoryRoot, manifestFile), 'utf8');
  const pins = listSeededBaselines(loadBaselineManifest(repositoryRoot)).flatMap((baseline) => {
    const reference = JSON.parse(
      readFileSync(join(repositoryRoot, baseline.referencePath), 'utf8'),
    );
    return reference.tests.files
      .filter((file) => [...lockfileNames, 'package.json'].includes(file.path))
      .map((file) => `${baseline.fixture}:${file.path}:${file.sha256}`);
  });
  return computeCacheKey(
    [manifestText, ...pins],
    [`platform=${host.platform}`, `arch=${host.arch}`],
  );
}

/**
 * Runs one planned pnpm command. pnpm is a `.cmd` shim on Windows, which Node starts only through a shell;
 * the arguments are the plan's own constants and no path is among them (pnpm runs in the scratch directory).
 *
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedCommand} step - the command.
 * @throws {Error} when it does not exit 0.
 */
function runPnpmStep({ command, args, cwd, env }) {
  const outcome = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (outcome.status !== 0) {
    throw new Error(`seed step failed (${String(outcome.status)}): ${command} ${args.join(' ')}`);
  }
}

/**
 * Refuses a resolution that holds a `name@version` the baseline's pinned lockfile does not.
 *
 * @remarks
 * The seed runs it on the resolve's `pnpm-lock.yaml`, before the install fetches anything into the store.
 * A peer suffix (`jest@29.7.0(@types/node@20.19.11)`) is ignored.
 *
 * @param {import('./interfaces/seed-plan.interface.ts').IBaselineTestsEntry} baseline - the baseline.
 * @param {import('./interfaces/seed-plan.interface.ts').IBaselineSource} source - its pinned lockfile.
 * @param {string} resolvedLockfile - the `pnpm-lock.yaml` the resolve wrote.
 * @returns {string[]} every resolved `name@version`, sorted.
 * @throws {Error} naming each package that is not in the pinned lockfile.
 */
export function assertPinnedVersions(baseline, source, resolvedLockfile) {
  const pinned = listLockedPackages(source.lockfileName, source.lockfile);
  const resolved = [...listLockedPackages('pnpm-lock.yaml', resolvedLockfile)].sort();
  const floated = resolved.filter((entry) => !pinned.has(entry.replace(/\(.*$/, '')));
  if (floated.length > 0) {
    throw new Error(
      `${baseline.fixture}: resolved versions its pinned lockfile does not hold: ${floated.join(', ')}`,
    );
  }
  return resolved;
}

/**
 * Fetches each seeded baseline's pinned files, then installs its test toolchain online into pnpm's store. A
 * baseline the manifest marks `unseededBaselines` is skipped, so the seed exits 0 and CI keeps what it seeded.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 */
export function seedBaselineTests(repositoryRoot) {
  for (const baseline of listSeededBaselines(loadBaselineManifest(repositoryRoot))) {
    const [command, ...args] = baseline.fetchCommand.split(' ');
    runPnpmStep({ command, args, cwd: repositoryRoot });
    const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-baseline-tests-'));
    try {
      const plan = planBaselineTestInstall(repositoryRoot, baseline, scratchDirectory, false);
      for (const file of plan.files) {
        writeFileSync(file.path, file.content);
      }
      runPnpmStep(plan.resolveCommand);
      const resolved = assertPinnedVersions(
        baseline,
        plan.source,
        readFileSync(join(scratchDirectory, 'pnpm-lock.yaml'), 'utf8'),
      );
      runPnpmStep(plan.installCommand);
      console.log(
        `${baseline.fixture}: seeded ${String(resolved.length)} packages from its pinned lockfile.`,
      );
    } finally {
      rmSync(scratchDirectory, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedBaselineTests(fileURLToPath(new URL('..', import.meta.url)));
}
