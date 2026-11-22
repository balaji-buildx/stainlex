import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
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
  runnerTempVariable,
} from '../constants/check-toolchain.constant.js';
import { CheckToolchainInstallFailedException } from '../exceptions/check-toolchain-install-failed.exception.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import type { IInstalledPackageManifest } from '../interfaces/i-installed-package-manifest.js';

/** How much of npm's output a failed install keeps for its message. */
const npmOutputLimitChars = 4000;

/**
 * Makes the check toolchain available to a mode that runs the TypeScript lint and test steps, when
 * the runner has none (F40 acceptance 2, M6 task 596, coordinator ruling).
 *
 * @remarks
 * - A runner checks the action out with no `node_modules`, so tsc, Jest, ts-jest, the `@types`
 *   packages and Prism are not beside the bundle. A workflow whose install step already named them in
 *   `STAINLEX_TOOLCHAIN_NODE_MODULES` (the generated workflows' fast path) is left alone.
 * - Otherwise the packages the bundle lists, at the lockfile's exact versions, are installed with the
 *   npm bundled with the running Node into `<RUNNER_TEMP>/stainlex-toolchain` (the OS temporary
 *   directory when `RUNNER_TEMP` is unset). A directory that already holds every package at its
 *   version is reused without running npm. The directory is then named in the variable, so the check
 *   runner and the mock server find it.
 * - A run from source has no list beside it and uses stainlex's own installation, so nothing is done.
 * - UNCONFIRMED, no pinned read: that a runner has access to the npm registry, and `RUNNER_TEMP`.
 */
export class CheckToolchainInstallService {
  /**
   * @param envService - names the installed directory for every later read.
   * @param childProcessService - runs npm within its time limit.
   * @param toolchain - finds the running Node and its bundled npm.
   * @param specifierFile - the bundle's list of `<name>@<version>` specifiers.
   */
  constructor(
    private readonly envService: EnvService,
    private readonly childProcessService: Pick<ChildProcessService, 'run'>,
    private readonly toolchain: IToolchain,
    private readonly specifierFile: string,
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
   * @throws CheckToolchainInstallFailedException when npm does not install the packages.
   */
  async ensureInstalled(environment: NodeJS.ProcessEnv): Promise<string | null> {
    const named = environment[toolchainModulesVariable];
    if ((named !== undefined && named !== '') || !existsSync(this.specifierFile)) {
      return null;
    }
    const specifiers = JSON.parse(await readFile(this.specifierFile, 'utf8')) as string[];
    const runnerTemp = environment[runnerTempVariable];
    const directory = join(
      runnerTemp === undefined || runnerTemp === '' ? tmpdir() : runnerTemp,
      checkToolchainDirectoryName,
    );
    const modules = join(directory, 'node_modules');
    if (!(await this.isInstalled(modules, specifiers))) {
      await this.install(directory, specifiers);
    }
    this.envService.assignProcessVariable(toolchainModulesVariable, modules);
    return modules;
  }

  /**
   * Tells whether every package is installed in the directory at its pinned version.
   *
   * @param modules - the `node_modules` directory.
   * @param specifiers - the `<name>@<version>` specifiers.
   */
  private async isInstalled(modules: string, specifiers: readonly string[]): Promise<boolean> {
    for (const specifier of specifiers) {
      const separator = specifier.lastIndexOf('@');
      const manifest = join(modules, specifier.slice(0, separator), 'package.json');
      if (!existsSync(manifest)) {
        return false;
      }
      const { version } = JSON.parse(await readFile(manifest, 'utf8')) as IInstalledPackageManifest;
      if (version !== specifier.slice(separator + 1)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Installs the packages with the npm bundled with the running Node.
   *
   * @param directory - the install prefix.
   * @param specifiers - the `<name>@<version>` specifiers.
   * @throws CheckToolchainInstallFailedException when npm does not finish with exit code 0.
   */
  private async install(directory: string, specifiers: readonly string[]): Promise<void> {
    const outcome = await this.childProcessService.run({
      command: this.toolchain.resolve(ToolchainKind.nodePackage),
      args: [
        this.toolchain.resolve(ToolchainKind.npm),
        'install',
        '--no-audit',
        '--no-fund',
        '--prefix',
        directory,
        ...specifiers,
      ],
      cwd: tmpdir(),
      environment: {},
      timeoutMs: checkToolchainInstallTimeoutMs,
      outputLimitChars: npmOutputLimitChars,
      isEnvironmentIsolated: false,
    });
    if (outcome.exitCode === 0 && !outcome.timedOut && outcome.spawnError === null) {
      return;
    }
    let ending = `npm exited with code ${String(outcome.exitCode)}`;
    if (outcome.timedOut) {
      ending = `npm ran past ${String(checkToolchainInstallTimeoutMs)} ms and was stopped`;
    } else if (outcome.spawnError !== null) {
      ending = outcome.spawnError;
    }
    throw new CheckToolchainInstallFailedException(directory, `${ending}\n${outcome.output}`);
  }
}
