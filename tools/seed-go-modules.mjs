#!/usr/bin/env node
// Seeds the offline Go module cache that the generated Go SDK's conformance and e2e build from.
//
// THIS SCRIPT USES THE NETWORK. It is the only place the Go toolchain reads it (D97): it writes a
// scratch module requiring the exact pins in `tools/seeds/go-modules.txt` and runs `go mod download`
// into a repo-local `GOMODCACHE` (`.cache/gomod/`). Go keeps a file-layout module proxy inside that
// cache, at `.cache/gomod/cache/download`; every later build points `GOPROXY` at it:
//
//   GOMODCACHE=<repo>/.cache/gomod  GOPROXY=file:///<abs>/.cache/gomod/cache/download
//   GOSUMDB=off  GOFLAGS=-mod=mod  GOWORK=off
//
// Those variables live in `tools/seeds/go-environment.json` (`tools/lib/go-environment.mjs`), which
// the Go conformance driver reads too.
//
// Go selects, for each module, the highest version any requirement asks for, so a consumer's build may
// need a lower version's zip than the one the scratch module selects (gjson 1.18.0 asks for
// tidwall/pretty v1.2.0 while the pins hold v1.2.1). The seed therefore also downloads every
// module@version in the pinned modules' whole graph (`go mod graph`), so any consumer go.mod that
// requires only these modules, direct or indirect, builds offline. `GOTOOLCHAIN=local` stops Go
// fetching a toolchain, which is a network read too.
//
// The module cache key is the pins alone: the cache holds source modules, which are the same on every
// platform, so a Go cache restored on another operating system is valid.
//
// The cache also holds one Go toolchain module per version in `goToolchainVersions`, so
// `GOTOOLCHAIN=go1.22.12` switches to a toolchain from the file proxy and runs offline: 1.22.12 for the
// declared-version runs, and 1.24.0 as the source of the vendored `encoding/json` (M5 task 465). A
// toolchain module is named `golang.org/toolchain@v0.0.1-go<version>.<GOOS>-<GOARCH>`: the M5 design and Go
// plan record that name, but no Go docs page is in the wiki to cite it from, so the format (Go's toolchain
// module convention, go.dev/doc/toolchain) is UNCONFIRMED. This task could not read it (no network); it is
// the name `tools/check-toolchains.mjs` already looks up. The first online `pnpm seed:go` (2026-11-14, task 447)
// downloaded both modules under it, which confirms the format.
//
// The toolchain modules have their own key and marker (`TOOLCHAIN_MARKER`): a toolchain module is a
// per-platform binary distribution whose name carries the OS and architecture, so only that key varies
// by platform, and a module cache seeded before they were added stays valid. Only the Go 1.22 matrix
// legs and the vendored `encoding/json` need the toolchain modules.
//
// `file:///C:/...` is the Windows form of that URL; it is built with `pathToFileURL`. `GOSUMDB=off` is
// needed because the checksum database is unreachable offline.
//
// The cache also holds the modules the Go parity baselines' own tests build with (D106 amendment,
// 2026-12-04), listed in `tools/seeds/go-baselines.json`. Their versions come only from each baseline's
// pinned `go.mod` and `go.sum`: the seed fetches the baseline's pinned tree (`pnpm reference:fetch`), copies it
// into a scratch directory and runs `go mod download` there, which downloads the modules needed to build and
// test its packages and checks each against the pinned `go.sum`. Those `go.mod` and `go.sum` hashes join the
// module cache key, so a changed baseline pin re-seeds.
//
// Usage: node tools/seed-go-modules.mjs      (or `pnpm seed:go`)

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { moduleCache, resolveGoEnvironment } from './lib/go-environment.mjs';
import {
  captureStep,
  computeCacheKey,
  loadPins,
  markSeeded,
  requireSeeded,
  runStep,
} from './lib/seed-cache.mjs';

/** The pnpm script that seeds this cache, named in the failure on a miss. */
export const seedCommand = 'pnpm seed:go';

/** The pin list, relative to the repository root. */
export const pinFile = 'tools/seeds/go-modules.txt';

/** The Go parity baselines whose tests' modules are seeded, relative to the repository root. */
export const baselineFile = 'tools/seeds/go-baselines.json';

/** The files of a baseline's pin that decide which module versions it needs. */
const goModuleFiles = ['go.mod', 'go.sum'];

/** The marker the toolchain modules' key is recorded in, beside the module cache's own `.seed-key`. */
const TOOLCHAIN_MARKER = '.seed-key-toolchains';

/** The Go toolchains whose modules are seeded: the declared-version runs, and the vendored `encoding/json`. */
export const goToolchainVersions = ['1.22.12', '1.24.0'];

/**
 * The machine this process runs on.
 *
 * @returns {import('./interfaces/seed-plan.interface.ts').ISeedHost} its platform and architecture.
 */
function currentHost() {
  return { platform: process.platform, arch: process.arch };
}

/**
 * Names a machine as Go's toolchain modules do (`<GOOS>-<GOARCH>`): Node's `win32` is Go's `windows`,
 * and `x64` is `amd64`.
 *
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} [host] - the machine; defaults to
 *   this one.
 * @returns {string} such as `windows-amd64`.
 */
export function describeGoPlatform(host = currentHost()) {
  const goOs = host.platform === 'win32' ? 'windows' : host.platform;
  const goArch = host.arch === 'x64' ? 'amd64' : host.arch;
  return `${goOs}-${goArch}`;
}

/**
 * Lists the toolchain modules to seed for a machine, as `module@version` pins.
 *
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} [host] - the machine; defaults to
 *   this one.
 * @returns {string[]} one pin per version in `goToolchainVersions`.
 */
export function listToolchainModules(host = currentHost()) {
  return goToolchainVersions.map(
    (version) => `golang.org/toolchain@v0.0.1-go${version}.${describeGoPlatform(host)}`,
  );
}

/**
 * Hashes a machine's toolchain modules into their cache key.
 *
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} [host] - the machine; defaults to
 *   this one.
 * @returns {string} the 64-character hex key.
 */
export function computeGoToolchainCacheKey(host = currentHost()) {
  return computeCacheKey(listToolchainModules(host));
}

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
 * Lists the distinct `module@version` entries of `go mod graph` output. The main module (which has no
 * version) and the `go` and `toolchain` pseudo-modules are not downloadable and are skipped.
 *
 * @param {string} graphText - the output of `go mod graph`.
 * @returns {string[]} the sorted, distinct `module@version` entries.
 */
export function parseModuleGraph(graphText) {
  const entries = graphText
    .split(/\r?\n/u)
    .flatMap((line) => line.split(' '))
    .filter((entry) => entry.includes('@'))
    .filter((entry) => !/^(go|toolchain)@/u.test(entry));
  return [...new Set(entries)].sort();
}

/**
 * Reads the Go parity baselines and the pinned hashes of their `go.mod` and `go.sum`.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {import('./interfaces/seed-plan.interface.ts').IGoBaselineSeed[]} each baseline, its cached
 *   pinned tree and its module-file pins as `<fixture>:<path>:<sha256>`; none when the list is absent.
 */
export function listGoBaselines(repositoryRoot) {
  const listPath = join(repositoryRoot, baselineFile);
  if (!existsSync(listPath)) {
    return [];
  }
  /** @type {import('./interfaces/seed-plan.interface.ts').IBaselineTestsEntry[]} */
  const baselines = JSON.parse(readFileSync(listPath, 'utf8'));
  return baselines.map((baseline) => {
    const reference = JSON.parse(
      readFileSync(join(repositoryRoot, baseline.referencePath), 'utf8'),
    );
    return {
      baseline,
      directory: join(repositoryRoot, baseline.cacheRoot, reference.tests.cacheDirectory),
      modulePins: reference.tests.files
        .filter((file) => goModuleFiles.includes(file.path))
        .map((file) => `${baseline.fixture}:${file.path}:${file.sha256}`),
    };
  });
}

/**
 * Plans the seed without running it.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} [host] - the machine; defaults to
 *   this one.
 * @returns {import('./interfaces/seed-plan.interface.ts').IGoSeedPlan} the module cache, its key (the pins
 *   and the baselines' module-file pins), the baselines, the scratch `go.mod`, the toolchain modules and their key, the online download, and the
 *   environment every offline build adds.
 */
export function planGoSeed(repositoryRoot, host = currentHost()) {
  const moduleCacheDirectory = join(repositoryRoot, moduleCache);
  const { pins } = loadPins(join(repositoryRoot, pinFile));
  const baselines = listGoBaselines(repositoryRoot);
  return {
    moduleCacheDirectory,
    cacheKey: computeCacheKey([...pins, ...baselines.flatMap((entry) => entry.modulePins)]),
    baselines,
    toolchainModules: listToolchainModules(host),
    toolchainCacheKey: computeGoToolchainCacheKey(host),
    scratchGoMod: renderScratchGoMod(pins),
    downloadEnv: { GOMODCACHE: moduleCacheDirectory, GOFLAGS: '-mod=mod', GOTOOLCHAIN: 'local' },
    offlineEnv: { ...resolveGoEnvironment(repositoryRoot), GOTOOLCHAIN: 'local' },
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
 * Fails, naming `pnpm seed:go`, unless the Go toolchain modules were seeded for this machine.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @throws {Error} when the toolchain modules are missing or were seeded for another platform.
 */
export function requireGoToolchainCache(repositoryRoot) {
  const { moduleCacheDirectory, toolchainCacheKey } = planGoSeed(repositoryRoot);
  requireSeeded(moduleCacheDirectory, toolchainCacheKey, seedCommand, TOOLCHAIN_MARKER);
}

/**
 * Downloads the modules one Go parity baseline's packages and tests build with, at its pinned `go.sum`.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {import('./interfaces/seed-plan.interface.ts').IGoBaselineSeed} entry - the baseline.
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedEnvironment} downloadEnv - the online
 *   download's environment.
 * @throws {Error} when the fetch or the download fails.
 */
function seedGoBaseline(repositoryRoot, entry, downloadEnv) {
  const [command = 'pnpm', ...args] = entry.baseline.fetchCommand.split(' ');
  runStep({ command, args, cwd: repositoryRoot, shell: process.platform === 'win32' });
  const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-seed-go-baseline-'));
  try {
    cpSync(entry.directory, scratchDirectory, { recursive: true });
    runStep({ command: 'go', args: ['mod', 'download'], cwd: scratchDirectory, env: downloadEnv });
  } finally {
    rmSync(scratchDirectory, { recursive: true, force: true });
  }
}

/**
 * Downloads every pinned module, every version in its module graph, each Go parity baseline's modules and the Go toolchain modules into the cache, online, and records the key.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 */
export function seedGoModules(repositoryRoot) {
  const plan = planGoSeed(repositoryRoot);
  mkdirSync(plan.moduleCacheDirectory, { recursive: true });
  const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-seed-go-'));
  try {
    writeFileSync(join(scratchDirectory, 'go.mod'), plan.scratchGoMod);
    const goStep = { command: 'go', cwd: scratchDirectory, env: plan.downloadEnv };
    runStep({ ...goStep, args: ['mod', 'download'] });
    const graph = captureStep({ ...goStep, args: ['mod', 'graph'] });
    runStep({ ...goStep, args: ['mod', 'download', ...parseModuleGraph(graph)] });
    runStep({ ...goStep, args: ['mod', 'download', ...plan.toolchainModules] });
  } finally {
    rmSync(scratchDirectory, { recursive: true, force: true });
  }
  plan.baselines.forEach((entry) => {
    seedGoBaseline(repositoryRoot, entry, plan.downloadEnv);
  });
  markSeeded(plan.moduleCacheDirectory, plan.cacheKey);
  markSeeded(plan.moduleCacheDirectory, plan.toolchainCacheKey, TOOLCHAIN_MARKER);
  console.log(
    `go module cache seeded: ${plan.moduleCacheDirectory} (key ${plan.cacheKey}, toolchains ${plan.toolchainCacheKey})`,
  );
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedGoModules(fileURLToPath(new URL('..', import.meta.url)));
}
