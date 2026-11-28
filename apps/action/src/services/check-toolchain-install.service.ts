import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  type ChildProcessService,
  type EnvService,
  toolchainModulesVariable,
} from '@stainlex/core';
import { type IToolchain, ToolchainKind } from '@stainlex/writer-kit';

import {
  checkToolchainDirectoryName,
  checkToolchainInstallTimeoutMs,
  checkToolchainLockfileName,
  checkToolchainManifestName,
  runnerTempVariable,
} from '../constants/check-toolchain.constant.js';
import { CheckToolchainInstallFailedException } from '../exceptions/check-toolchain-install-failed.exception.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';

/** How much of npm's output a failed install keeps for its message. */
const npmOutputLimitChars = 4000;

/**
 * Makes the check toolchain available to a mode that runs the TypeScript lint and test steps, when
 * the runner has none (F40 acceptance 2, M6 task 596, coordinator rulings of fix rounds 1 and 2).
 *
 * @remarks
 * - A runner checks the action out with no `node_modules`, so tsc, Jest, ts-jest, the `@types`
 *   packages and Prism are not beside the bundle. A workflow whose install step already named them in
 *   `STAINLEX_TOOLCHAIN_NODE_MODULES` (the generated workflows' fast path) is left alone.
 * - Otherwise the bundle's toolchain project (`dist/check-toolchain/`: a `package.json` and a
 *   `package-lock.json` derived from stainlex's own lockfile) is installed with
 *   `npm ci --ignore-scripts`, so every package, the transitive ones too, is at its tested version and
 *   integrity, and no install script runs. The npm is the one bundled with the running Node.
 * - The install is atomic. npm writes into a sibling `<dir>.partial-<pid>`, which is removed on any
 *   failure and renamed onto `<RUNNER_TEMP>/stainlex-toolchain` only after npm exits 0. So a killed,
 *   timed-out or failed install never leaves a directory that a later run reuses. The OS temp
 *   directory is used when `RUNNER_TEMP` is unset.
 * - A directory is reused only when it holds `node_modules` and a `package-lock.json` byte-equal to
 *   the bundle's. A missing, unreadable, truncated or older lockfile means "not installed": the
 *   directory is removed and installed again.
 * - The directory is then named in the variable, so the check runner and the mock server find it.
 * - A run from source has no toolchain project beside it and uses stainlex's own installation, so
 *   nothing is done.
 * - UNCONFIRMED, no pinned read: that a runner has access to the npm registry, and `RUNNER_TEMP`.
 */
export class CheckToolchainInstallService {
  /**
   * @param envService - names the installed directory for every later read.
   * @param childProcessService - runs npm within its time limit.
   * @param toolchain - finds the running Node and its bundled npm.
   * @param projectDirectory - the bundle's toolchain project directory.
   */
  constructor(
    private readonly envService: EnvService,
    private readonly childProcessService: Pick<ChildProcessService, 'run'>,
    private readonly toolchain: IToolchain,
    private readonly projectDirectory: string,
  ) {}

  /**
   * Wraps a mode so the toolchain is ready before it runs.
   *
   * @param runner - a mode that runs the lint or test steps.
   * @returns the same mode, preceded by {@link ensureInstalled}.
   */
  withToolchain(runner: IActionModeRunner): IActionModeRunner {
    return {
      run: async (inputs, environment): Promise<IActionModeOutcome> => {
        await this.ensureInstalled(environment);
        return runner.run(inputs, environment);
      },
    };
  }

  /**
   * Installs or reuses the toolchain and names its directory, unless one is already named or the
   * action runs from source.
   *
   * @param environment - the run's environment.
   * @returns the `node_modules` directory named, or `null` when nothing was done.
   * @throws CheckToolchainInstallFailedException when npm does not install the project.
   */
  async ensureInstalled(environment: NodeJS.ProcessEnv): Promise<string | null> {
    const named = environment[toolchainModulesVariable];
    const lockfile = join(this.projectDirectory, checkToolchainLockfileName);
    if ((named !== undefined && named !== '') || !existsSync(lockfile)) {
      return null;
    }
    const runnerTemp = environment[runnerTempVariable];
    const directory = join(
      runnerTemp === undefined || runnerTemp === '' ? tmpdir() : runnerTemp,
      checkToolchainDirectoryName,
    );
    const expectedLockfile = await readFile(lockfile, 'utf8');
    if (!(await this.isInstalled(directory, expectedLockfile))) {
      await this.install(directory);
    }
    const modules = join(directory, 'node_modules');
    this.envService.assignProcessVariable(toolchainModulesVariable, modules);
    return modules;
  }

  /**
   * Tells whether a directory holds a finished install of this exact toolchain project.
   *
   * @param directory - the toolchain directory.
   * @param expectedLockfile - the bundle's lockfile text.
   * @returns `true` when it holds `node_modules` and a byte-equal lockfile; `false` for anything
   *   else, an unreadable lockfile included.
   */
  private async isInstalled(directory: string, expectedLockfile: string): Promise<boolean> {
    if (!existsSync(join(directory, 'node_modules'))) {
      return false;
    }
    try {
      return (
        (await readFile(join(directory, checkToolchainLockfileName), 'utf8')) === expectedLockfile
      );
    } catch {
      return false;
    }
  }

  /**
   * Installs the project into a partial sibling directory with `npm ci --ignore-scripts`, and moves it
   * into place only once npm succeeded.
   *
   * @param directory - where the finished toolchain goes.
   * @throws CheckToolchainInstallFailedException when npm does not finish with exit code 0; the
   *   partial directory is removed first.
   */
  private async install(directory: string): Promise<void> {
    const partial = `${directory}.partial-${String(process.pid)}`;
    await rm(partial, { recursive: true, force: true });
    await mkdir(partial, { recursive: true });
    for (const file of [checkToolchainManifestName, checkToolchainLockfileName]) {
      await copyFile(join(this.projectDirectory, file), join(partial, file));
    }
    const failure = await this.runNpmCi(partial);
    if (failure !== null) {
      await rm(partial, { recursive: true, force: true });
      throw new CheckToolchainInstallFailedException(directory, failure);
    }
    // The old lockfile goes first, so a run killed while the old tree is being removed leaves a
    // directory that is never reused: without its lockfile it reads as "not installed".
    await rm(join(directory, checkToolchainLockfileName), { force: true });
    await rm(directory, { recursive: true, force: true });
    await rename(partial, directory);
  }

  /**
   * Runs `npm ci --ignore-scripts` in a project directory.
   *
   * @param prefix - the project directory.
   * @returns `null` when npm exited 0, else how it ended with the end of its output.
   */
  private async runNpmCi(prefix: string): Promise<string | null> {
    const outcome = await this.childProcessService.run({
      command: this.toolchain.resolve(ToolchainKind.nodePackage),
      args: [
        this.toolchain.resolve(ToolchainKind.npm),
        'ci',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        '--prefix',
        prefix,
      ],
      cwd: prefix,
      environment: {},
      timeoutMs: checkToolchainInstallTimeoutMs,
      outputLimitChars: npmOutputLimitChars,
      isEnvironmentIsolated: false,
    });
    if (outcome.exitCode === 0 && !outcome.timedOut && outcome.spawnError === null) {
      return null;
    }
    let ending = `npm ci --ignore-scripts exited with code ${String(outcome.exitCode)}`;
    if (outcome.timedOut) {
      ending = `npm ci --ignore-scripts ran past ${String(checkToolchainInstallTimeoutMs)} ms and was stopped`;
    } else if (outcome.spawnError !== null) {
      ending = outcome.spawnError;
    }
    return `${ending}\n${outcome.output}`;
  }
}
