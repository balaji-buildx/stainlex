import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { stainlexVersion } from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { IToolchainPackageLock } from '../../apps/action/tools/toolchain-lockfile.mjs';
import type { IConformanceJsonReport } from '../../apps/cli/src/interfaces/i-conformance-json-report.js';
import type { IJsonReport } from '../../apps/cli/src/interfaces/i-json-report.js';
import { checkCommandCodes, repositoryRoot, testTimeoutMs } from './e2e-support.js';
import type { IInstalledCli } from './interfaces/i-release-tarball.js';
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
 * Release 0.1, R3, task 1122: the packed `@stainlex/cli` installed with npm, never pnpm, into an empty
 * project outside the repository, offline, the way a user installs it from a registry; then the
 * installed CLI prints its version, builds the determinism fixtures byte-identical to the repository
 * build, runs the TypeScript checks with the tsc and Jest it installed, and runs a webhook and a
 * WebSocket conformance scenario whose SDKs resolve `ws`, `standardwebhooks` and `@types/ws` from the
 * CLI's own install. How the tarball is published and installed is in `release-tarball-support.ts`.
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
