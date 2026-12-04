import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import type { IParityTestToolchain } from '@stainlex/migrate';

import type {
  IBaselineTestsEntry,
  ISeedCommand,
} from '../../tools/interfaces/seed-plan.interface.ts';
import {
  assertPinnedVersions,
  baselineMissHint,
  loadBaselineManifest,
  planBaselineTestInstall,
} from '../../tools/seed-baseline-tests.mjs';
import { envService, repositoryRoot } from './parity-run-support.js';
import { childOutputLimitChars } from './parity-workspace.js';

/**
 * A proxy nothing listens on, with no retry: any registry request the offline install still made
 * would fail at once, so "no network" is enforced, not hoped for (the seed's own offline check, D106).
 */
const deadProxyEnvironment: Readonly<Record<string, string>> = {
  pnpm_config_https_proxy: 'http://127.0.0.1:9',
  pnpm_config_proxy: 'http://127.0.0.1:9',
  pnpm_config_fetch_retries: '0',
};

/** What a tree's copy into its installed directory leaves out: its installs and git's data. */
const treeCopyExclusions: readonly string[] = ['node_modules', '.git'];

/**
 * Finds a fixture's baseline in the seed manifest (`tools/seeds/typescript-baseline-tests.json`).
 *
 * @param fixtureId - the fixture.
 * @returns its entry.
 * @throws Error when the manifest does not list it.
 */
function requireBaselineEntry(fixtureId: string): IBaselineTestsEntry {
  const entry = loadBaselineManifest(repositoryRoot).baselines.find(
    ({ fixture }) => fixture === fixtureId,
  );
  if (entry === undefined) {
    throw new Error(`${fixtureId} is not in the baseline test seed's manifest.`);
  }
  return entry;
}

/**
 * Runs one planned pnpm command offline behind the dead proxy. pnpm is a `.cmd` shim on Windows,
 * which Node starts only through a shell; the arguments are the plan's own constants.
 *
 * @param baseline - the baseline, named in a miss.
 * @param step - the command.
 * @throws Error naming `pnpm seed:baseline-tests` when it does not exit 0.
 */
function runOfflineStep(baseline: IBaselineTestsEntry, step: ISeedCommand): void {
  const outcome = spawnSync(step.command, step.args, {
    cwd: step.cwd,
    env: {
      ...envService.resolveProcessEnvironment(),
      ...deadProxyEnvironment,
      ...step.env,
    },
    encoding: 'utf8',
    maxBuffer: childOutputLimitChars,
    shell: process.platform === 'win32',
    windowsHide: true,
  });
  if (outcome.status !== 0) {
    const output = `${outcome.stdout}${outcome.stderr}`.slice(-2_000);
    throw new Error(
      baselineMissHint(
        baseline,
        `${step.command} ${step.args.join(' ')} exited ${String(outcome.status)} offline: ${output}`,
      ),
    );
  }
}

/**
 * Installs a baseline's test toolchain offline into a directory, from the store
 * `pnpm seed:baseline-tests` seeded: the plan's resolve, then the no-float check against the pinned
 * lockfile, then the frozen install (D106, seed report §5).
 *
 * @param fixtureId - the fixture whose baseline's toolchain is installed.
 * @param directory - an empty directory outside the repository, so pnpm finds no workspace file of
 *   stainlex's above the plan's own.
 * @throws Error naming the fetch command and `pnpm seed:baseline-tests` when the pinned files or the
 *   seeded store miss anything, or when the resolve holds a version the pinned lockfile does not.
 */
export function installBaselineToolchain(fixtureId: string, directory: string): void {
  const baseline = requireBaselineEntry(fixtureId);
  const plan = planBaselineTestInstall(repositoryRoot, baseline, directory, true);
  for (const file of plan.files) {
    writeFileSync(file.path, file.content);
  }
  runOfflineStep(baseline, plan.resolveCommand);
  assertPinnedVersions(
    baseline,
    plan.source,
    readFileSync(join(directory, 'pnpm-lock.yaml'), 'utf8'),
  );
  runOfflineStep(baseline, plan.installCommand);
}

/**
 * The baseline's own test toolchain for the parity runner's TypeScript suite: each tree gets a new
 * scratch directory with the toolchain installed offline, then the tree laid in. The runner hands it
 * the baseline's tree and the new SDK's suite tree, which already carries the baseline's tests, its
 * `jest.config.*` and the other files under `tests/` (`IParitySuite.baselineSuiteFiles`), so both
 * trees run the baseline's suite on the baseline's pinned packages, each against its own SDK.
 */
export class BaselineTestToolchain implements IParityTestToolchain {
  /**
   * @param fixtureId - the fixture whose baseline's toolchain is installed.
   */
  constructor(private readonly fixtureId: string) {}

  installTree(treeDirectory: string): Promise<string> {
    const directory = mkdtempSync(join(tmpdir(), 'stainlex-parity-ts-tree-'));
    try {
      installBaselineToolchain(this.fixtureId, directory);
      cpSync(treeDirectory, directory, {
        recursive: true,
        filter: (source) => !treeCopyExclusions.includes(basename(source)),
      });
    } catch (error) {
      rmSync(directory, { recursive: true, force: true });
      throw error;
    }
    return Promise.resolve(directory);
  }
}
