import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { ToolchainService } from '@stainlex/core';
import type { ParityRunnerService } from '@stainlex/migrate';
import { type IToolchain, ToolchainKind } from '@stainlex/writer-kit';

import type { IPreviewParityTarget } from './interfaces/i-preview-parity-target.js';
import {
  childProcessService,
  createParityRunner,
  envService,
  repositoryRoot,
} from './parity-run-support.js';
import { installPython } from '../../packages/targets/python/test/python-process.js';
import { requireSeeded } from '../../tools/lib/seed-cache.mjs';
import { planPyrightSeed, seedCommand } from '../../tools/seed-pyright.mjs';

/** The scratch directory the builds, the venv and the baseline repositories are made in (git-ignored). */
const scratchRoot = join(repositoryRoot, 'test/parity/.tmp/m7-python');

/** The one seeded venv every fixture's suites and checks run on, created on first use. */
let pythonVenv: Promise<string> | null = null;

/**
 * Resolves each toolchain as production does, except two seeded ones:
 * - Python is the seeded venv: the runner's checks and suites need the baselines' test
 *   dependencies, which only the offline wheelhouse holds. No SDK is installed into it, so each
 *   tree's own package is what the import guard finds;
 * - pyright, which check 1's compile step runs (`ToolchainKind.pyright`), is the seeded npm pyright
 *   in `.cache/pyright/`. An unseeded cache fails the run with the seed command named, an
 *   environment error no recorded verdict matches.
 */
class SeededPythonToolchain implements IToolchain {
  /** Production's resolution, for every other toolchain. */
  private readonly toolchainService = new ToolchainService(envService);

  /**
   * @param pythonExecutable - the venv's Python.
   */
  constructor(private readonly pythonExecutable: string) {}

  resolve(kind: ToolchainKind): string {
    if (kind === ToolchainKind.python) {
      return this.pythonExecutable;
    }
    return kind === ToolchainKind.pyright
      ? this.resolveSeededPyright()
      : this.toolchainService.resolve(kind);
  }

  resolveModulesDirectory(): string | null {
    return this.toolchainService.resolveModulesDirectory();
  }

  /**
   * The seeded pyright's entry point, a Node script the compile check runs on Node.
   *
   * @throws Error naming `pnpm seed:pyright` when `.cache/pyright/` is not seeded for the pin list.
   */
  private resolveSeededPyright(): string {
    const { cacheDirectory, cacheKey, entryPath } = planPyrightSeed(repositoryRoot);
    requireSeeded(cacheDirectory, cacheKey, seedCommand);
    return entryPath;
  }
}

/**
 * Creates the seeded Pydantic v2 venv every fixture shares, offline from the wheelhouse.
 *
 * @returns the venv's Python.
 */
function installSeededPython(): Promise<string> {
  const venvRoot = join(scratchRoot, 'python');
  rmSync(venvRoot, { recursive: true, force: true });
  mkdirSync(venvRoot, { recursive: true });
  return installPython(venvRoot, 2);
}

/**
 * Creates the parity runner on the seeded venv, creating the venv on first use.
 *
 * @returns the runner.
 */
async function createPythonParityRunner(): Promise<ParityRunnerService> {
  pythonVenv ??= installSeededPython();
  return createParityRunner(new SeededPythonToolchain(await pythonVenv), childProcessService);
}

/**
 * The Python parity proof's target (M7 task 634): results in `test/parity/results/python/`, byte-code
 * caches never part of a baseline, and the runner on the seeded venv.
 */
export const pythonParityTarget: IPreviewParityTarget = {
  targetKey: 'python',
  resultsDirectory: join(repositoryRoot, 'test/parity/results/python'),
  scratchRoot,
  excludedBaselineNames: ['__pycache__'],
  customCodeDirectories: [],
  carryCustomCodeRequirements: (): Promise<readonly string[]> => Promise.resolve([]),
  createParityRunner: createPythonParityRunner,
};
