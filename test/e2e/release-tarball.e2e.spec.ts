import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { stainlexVersion } from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { IToolchainPackageLock } from '../../apps/action/tools/toolchain-lockfile.mjs';
import type { IConformanceJsonReport } from '../../apps/cli/src/interfaces/i-conformance-json-report.js';
import type { IJsonReport } from '../../apps/cli/src/interfaces/i-json-report.js';
import { checkCommandCodes, repositoryRoot, testTimeoutMs } from './e2e-support.js';
import type { IDenoSetupOutcome, IMonitorWriteOutcome } from '../../packages/monitor/src/index.js';
import type { IScriptedServerHandle } from '../../packages/monitor/src/test-support/monitor.spec-support.js';
import type { IDenoMirror, IInstalledCli } from './interfaces/i-release-tarball.js';
import {
  cardsListRoute,
  cardsSourceArguments,
  importBucket,
  listAnnouncedUrls,
  listCheckOutcomes,
  listHostSetupUrls,
  listNonLoopbackUrls,
  listPrintedUrls,
  provideCheckVariables,
  resolveDenoAsset,
  signedQuery,
  startBucketServer,
  startDenoMirror,
  toMonitorRunArguments,
  toSetupEnvironment,
  writeProductionEnvironment,
} from './release-tarball-monitor-support.js';
import {
  hashTimeoutMs,
  installPackedCli,
  listInstalledTree,
  listTreeDifferences,
  runInstalledCli,
  runIsolatedNode,
  suiteScratchRoot,
} from './release-tarball-support.js';

/**
 * Release 0.1, R3, tasks 1122 and 1123: the packed `@stainlex/cli` installed with npm, never pnpm, into an empty
 * project outside the repository, offline, the way a user installs it from a registry; then the
 * installed CLI prints its version, builds the determinism fixtures byte-identical to the repository
 * build, runs the TypeScript checks with the tsc and Jest it installed, and runs a webhook and a
 * WebSocket conformance scenario whose SDKs resolve `ws`, `standardwebhooks` and `@types/ws` from the
 * CLI's own install. How the tarball is published and installed is in `release-tarball-support.ts`.
 *
 * Then every monitor command family runs from the install (task 1123): `import runscope`, `generate` and `run`
 * against scripted servers; `setup` (with `--platform linux-x64` too) from a loopback mirror of the seeded Deno zips
 * and registry files, its refusal of a tampered zip, and a scripted check on what it set up; `init --target github`
 * and `bundle --target aws-lambda`. Nothing leaves the machine. The mirror is in `release-tarball-monitor-support.ts`.
 *
 * Needs `pnpm build` (the pack bundles the build) and `pnpm seed:release-install` (the offline npm
 * cache); the suite fails naming the seed command when the seed is missing.
 */

/** The TypeScript fixture whose build runs the generated SDK's checks. */
const checkedFixture = join(repositoryRoot, 'test/fixtures/acme/m0');

/** The conformance scenarios that need the CLI's own `standardwebhooks`, `ws` and `@types/ws`. */
const dependencyScenarios = ['f17-acceptance-1', 'f14-websocket-exchange'];

/** The project, the copied npm cache and `STAINLEX_CACHE_DIR`: outside the repository. */
const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-release-tarball-'));

let installed: IInstalledCli;

beforeAll(async () => {
  rmSync(suiteScratchRoot, { recursive: true, force: true });
  installed = await installPackedCli(scratchDirectory);
}, testTimeoutMs);

afterAll(() => {
  // `rmSync` removes a link, it never follows one.
  rmSync(scratchDirectory, { recursive: true, force: true });
  rmSync(suiteScratchRoot, { recursive: true, force: true });
});

describe('the packed CLI installed with npm', () => {
  it('installs the tarball with npm into an empty project, offline', () => {
    const lock = JSON.parse(
      readFileSync(join(installed.projectDirectory, 'package-lock.json'), 'utf8'),
    ) as IToolchainPackageLock;

    expect(installed.installOutput).toMatch(/added \d+ packages/);
    expect(existsSync(installed.binPath)).toBe(true);
    expect(lock.packages['node_modules/@stainlex/cli']).toMatchObject({
      version: stainlexVersion,
      hasShrinkwrap: true,
    });
  });

  it(
    'installs exactly the shrinkwrapped tree',
    async () => {
      const tree = await listInstalledTree(installed);

      expect(listTreeDifferences(tree, installed.shrinkwrap)).toEqual([]);
    },
    testTimeoutMs,
  );

  it(
    'prints the release version',
    async () => {
      const run = await runInstalledCli(installed, installed.projectDirectory, ['--version']);

      expect(run.exitCode).toBe(0);
      expect(run.stdout.trim()).toBe(stainlexVersion);
    },
    testTimeoutMs,
  );

  it(
    'builds the TypeScript fixture byte-identical to the repository build',
    async () => {
      const manifests = join(installed.scratchDirectory, 'manifests');
      const hash = (label: string, cliPath: string): ReturnType<typeof runIsolatedNode> =>
        runIsolatedNode(
          ['tools/hash-build-output.mjs', '--cli', cliPath, '--out', manifests, '--os', label],
          repositoryRoot,
          { STAINLEX_CACHE_DIR: installed.cacheDirectory },
          hashTimeoutMs,
        );
      const installedRun = await hash('installed', installed.binPath);
      const repositoryRun = await hash('repository', join(repositoryRoot, 'apps/cli/dist/main.js'));
      const comparison = await runIsolatedNode(
        [
          'tools/compare-determinism.mjs',
          join(manifests, 'determinism-repository.json'),
          join(manifests, 'determinism-installed.json'),
        ],
        repositoryRoot,
        {},
      );

      expect([installedRun.exitCode, repositoryRun.exitCode], installedRun.output).toEqual([0, 0]);
      expect(comparison.exitCode, comparison.output).toBe(0);
    },
    hashTimeoutMs * 2 + testTimeoutMs,
  );

  it(
    'runs the TypeScript checks with the installed tsc and jest',
    async () => {
      const directory = join(installed.scratchDirectory, 'acme-m0');
      cpSync(checkedFixture, directory, { recursive: true });

      const run = await runInstalledCli(installed, directory, ['build', '--format', 'json']);
      const report = JSON.parse(run.stdout) as IJsonReport;

      expect(run.exitCode, run.output).toBe(0);
      expect(report.diagnostics.filter(({ code }) => checkCommandCodes.includes(code))).toEqual([]);
      expect(existsSync(join(directory, 'out/typescript/package.json'))).toBe(true);
    },
    testTimeoutMs,
  );

  it(
    'runs a webhook and a WebSocket conformance scenario on its own dependencies',
    async () => {
      const run = await runInstalledCli(installed, installed.scratchDirectory, [
        'conformance',
        '--target',
        'typescript',
        '--isolated',
        ...dependencyScenarios.flatMap((scenario) => ['--scenario', scenario]),
        '--format',
        'json',
      ]);
      const report = JSON.parse(run.stdout) as IConformanceJsonReport;

      expect(run.exitCode, run.output).toBe(0);
      expect(report.results.map(({ id, outcome }) => `${id} ${outcome}`).sort()).toEqual(
        dependencyScenarios.map((id) => `${id} pass`).sort(),
      );
    },
    testTimeoutMs,
  );
});

/** The lines `monitor setup` prints after the URLs once it has set this machine up. */
const setUpLabels = ['Deno', 'Script libraries'];

/** This machine's pinned Deno zip. */
const hostAsset = resolveDenoAsset(`${process.platform}-${process.arch}`);

describe('the monitor commands of the installed CLI', () => {
  /** What every command that makes a request printed: `setup`, `run` and `bundle`. */
  const requestingOutputs: string[] = [];
  const servers: IScriptedServerHandle[] = [];
  let mirror: IDenoMirror;

  /**
   * Runs the installed CLI in the scratch directory and keeps what it printed for the loopback case.
   *
   * @param args - the command line after `stainlex`.
   * @param environment - the run's own variables.
   * @returns how it ended.
   */
  async function runRequesting(
    args: readonly string[],
    environment: Readonly<Record<string, string>> = {},
  ): ReturnType<typeof runInstalledCli> {
    const run = await runInstalledCli(installed, installed.scratchDirectory, args, environment);
    requestingOutputs.push(run.output);
    return run;
  }

  beforeAll(async () => {
    mirror = await startDenoMirror();
  });

  afterAll(async () => {
    await Promise.all([mirror.release, mirror.registry, ...servers].map((server) => server.stop()));
  });

  it(
    'imports a Runscope export, generates checks and runs them against the scripted server',
    async () => {
      const server = await startBucketServer('auth-chain-bucket', [cardsListRoute]);
      servers.push(server);
      const imported = join(installed.scratchDirectory, 'auth-chain');
      const generated = join(installed.scratchDirectory, 'cards');

      const importRun = await importBucket(installed, 'auth-chain-bucket', imported, server.origin);
      const generateArgs = ['--format', 'json', ...cardsSourceArguments, 'monitor', 'generate'];
      const generateRun = await runInstalledCli(installed, installed.scratchDirectory, [
        ...generateArgs,
        '--out',
        generated,
      ]);
      writeProductionEnvironment(generated, server.origin);
      const importedRun = await runRequesting(
        toMonitorRunArguments(imported, []),
        provideCheckVariables(imported),
      );
      const generatedRun = await runRequesting(
        [...toMonitorRunArguments(generated, cardsSourceArguments), '--environment', 'production'],
        { CARDS_TOKEN: 'release-tarball-token' },
      );

      expect(importRun.exitCode, importRun.output).toBe(0);
      expect(generateRun.exitCode, generateRun.output).toBe(0);
      expect((JSON.parse(generateRun.stdout) as IMonitorWriteOutcome).writtenPaths.length).toBe(1);
      expect(importedRun.exitCode, importedRun.output).toBe(0);
      expect(listCheckOutcomes(importedRun.stdout)).toEqual([
        'basic-auth-admin passed',
        'header-secrets passed',
        'token-then-resource passed',
      ]);
      expect(generatedRun.exitCode, generatedRun.output).toBe(0);
      expect(listCheckOutcomes(generatedRun.stdout)).toEqual(['cards passed']);
    },
    testTimeoutMs,
  );

  it(
    'writes a GitHub workflow and an aws-lambda bundle',
    async () => {
      const server = await startBucketServer('scripted-bucket');
      servers.push(server);
      const cacheDirectory = join(installed.scratchDirectory, 'bundle-cache');
      const environment = toSetupEnvironment(mirror, cacheDirectory, 'release');
      const checks = join(installed.scratchDirectory, 'scripted-bundle');
      const bundle = join(installed.scratchDirectory, 'bundle');

      const setup = await runRequesting(
        ['monitor', 'setup', '--platform', 'linux-x64'],
        environment,
      );
      const importRun = await importBucket(installed, 'scripted-bucket', checks, server.origin);
      const initArgs = ['monitor', 'init', '--target', 'github', '--dir', checks];
      const init = await runInstalledCli(installed, installed.scratchDirectory, initArgs);
      const bundleRun = await runRequesting(
        ['monitor', 'bundle', '--target', 'aws-lambda', '--dir', checks, '--out', bundle],
        environment,
      );

      expect(setup.exitCode, setup.output).toBe(0);
      expect(listAnnouncedUrls(setup.stdout)).toContain(
        `${mirror.release.origin}/release/${resolveDenoAsset('linux-x64')}`,
      );
      expect(importRun.exitCode, importRun.output).toBe(0);
      expect(init.exitCode, init.output).toBe(0);
      expect(
        readFileSync(
          join(installed.scratchDirectory, '.github/workflows/stainlex-monitor.yml'),
          'utf8',
        ),
      ).toContain('monitor run --due');
      expect(bundleRun.exitCode, bundleRun.output).toBe(0);
      expect(readFileSync(join(bundle, 'layer/bin/deno')).subarray(0, 4)).toEqual(
        Buffer.from([0x7f, 0x45, 0x4c, 0x46]),
      );
      expect(JSON.parse(readFileSync(join(bundle, 'bundle-summary.json'), 'utf8'))).toMatchObject({
        target: 'aws-lambda',
        scripts: 7,
      });
    },
    testTimeoutMs,
  );

  it(
    'sets up Deno from a local server and runs a scripted check',
    async () => {
      const server = await startBucketServer('scripted-bucket');
      servers.push(server);
      const cacheDirectory = join(installed.scratchDirectory, 'setup-cache');
      const environment = toSetupEnvironment(mirror, cacheDirectory, 'release');
      const checks = join(installed.scratchDirectory, 'scripted');

      const setup = await runRequesting(['monitor', 'setup'], environment);
      const importRun = await importBucket(installed, 'scripted-bucket', checks, server.origin);
      const run = await runRequesting(toMonitorRunArguments(checks, []), {
        ...environment,
        ...provideCheckVariables(checks),
      });
      const announced = listAnnouncedUrls(setup.stdout);
      const lines = setup.stdout.trimEnd().split('\n');

      expect(setup.exitCode, setup.output).toBe(0);
      expect([...announced].sort()).toEqual(listHostSetupUrls(mirror));
      expect(lines.slice(0, announced.length)).toEqual(announced.map((url) => `fetching ${url}`));
      expect(lines.slice(announced.length).map((line) => line.split(':')[0])).toEqual(setUpLabels);
      expect(setup.output).not.toContain(signedQuery);
      expect(importRun.exitCode, importRun.output).toBe(0);
      expect(run.exitCode, run.output).toBe(0);
      expect(listCheckOutcomes(run.stdout)).toEqual([
        'collection-checks passed',
        'dates-and-hashes passed',
        'signed-request passed',
      ]);
    },
    testTimeoutMs,
  );

  it(
    'refuses a tampered Deno archive with Monitor/DenoDownloadMismatch',
    async () => {
      const cacheDirectory = join(installed.scratchDirectory, 'tampered-cache');
      const run = await runRequesting(
        ['--format', 'json', 'monitor', 'setup'],
        toSetupEnvironment(mirror, cacheDirectory, 'tampered'),
      );
      const outcome = JSON.parse(run.stdout) as IDenoSetupOutcome;

      expect(run.exitCode, run.output).toBe(1);
      expect(outcome.diagnostics.map(({ code }) => code)).toEqual(['Monitor/DenoDownloadMismatch']);
      expect(outcome.fetchedUrls).toEqual([`${mirror.release.origin}/tampered/${hostAsset}`]);
      expect(existsSync(join(cacheDirectory, 'deno'))).toBe(false);
    },
    testTimeoutMs,
  );

  it('makes no request outside loopback', () => {
    const printed = listPrintedUrls(requestingOutputs);
    const announced = new Set(requestingOutputs.flatMap((output) => listAnnouncedUrls(output)));
    const received = [mirror.release, mirror.registry].flatMap(({ origin, requests }) =>
      requests.map(({ path }) => `${origin}${new URL(path, origin).pathname}`),
    );

    expect(printed.length).toBeGreaterThan(0);
    expect(listNonLoopbackUrls(printed)).toEqual([]);
    expect(received.filter((url) => !announced.has(url))).toEqual([]);
    expect(listHostSetupUrls(mirror).filter((url) => !received.includes(url))).toEqual([]);
  });
});
