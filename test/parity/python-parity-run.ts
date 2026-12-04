import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

import { ToolchainService } from '@stainlex/core';
import { DiagnosticCollector, diagnosticCatalogue, FailOnThreshold } from '@stainlex/diagnostics';
import { type IToolchain, ToolchainKind } from '@stainlex/writer-kit';
import { isMap, isScalar, parseDocument } from 'yaml';

import type { IBuildRefusal } from './interfaces/i-build-refusal.js';
import type { IParityRunOutcome } from './interfaces/i-parity-run-outcome.js';
import type { IPythonParityInput } from './interfaces/i-python-parity-input.js';
import {
  commitBaselineRepository,
  createParityRunner,
  envService,
  listRefusingCodes,
  noteParityResult,
  readIdempotencyHeader,
  readPinnedFile,
  repositoryRoot,
  requirePinnedSpec,
  writeResultFile,
} from './parity-run-support.js';
import { createPythonBuildService } from './python-build-pipeline.js';
import { installPython } from '../../packages/targets/python/test/python-process.js';

/** Where the Python results go (git-ignored): one directory per fixture. */
export const pythonResultsDirectory = join(repositoryRoot, 'test/parity/results/python');

/** The scratch directory the builds, the venv and the baseline repositories are made in (git-ignored). */
const scratchRoot = join(repositoryRoot, 'test/parity/.tmp/m7-python');

/** The cache `pnpm reference:fetch` stores the Python pins' specs in. */
const referenceCache = 'test/reference/.cache';

/** What the refusal records as the build's route (see `createPythonBuildService`). */
const buildRoute =
  "core's conformance build service for the preview Python writer (ON-22's route); `stainlex build` skips Python until task 520";

/** The python target's key in a config's `targets`. */
const pythonTargetKey = 'python';

/** A tree's byte-code caches, never part of a baseline. */
const bytecodeDirectory = '__pycache__';

const pythonBuildService = createPythonBuildService();

/** The one seeded venv every fixture's suites and checks run on, created on first use. */
let pythonVenv: Promise<string> | null = null;

/**
 * Resolves each toolchain as production does, except Python, which is the seeded venv: the runner's
 * checks and suites need the baselines' test dependencies, which only the offline wheelhouse holds.
 * No SDK is installed into it, so each tree's own package is what the import guard finds.
 */
class SeededPythonToolchain implements IToolchain {
  /** Production's resolution, for every other toolchain. */
  private readonly toolchainService = new ToolchainService(envService);

  /**
   * @param pythonExecutable - the venv's Python.
   */
  constructor(private readonly pythonExecutable: string) {}

  resolve(kind: ToolchainKind): string {
    return kind === ToolchainKind.python
      ? this.pythonExecutable
      : this.toolchainService.resolve(kind);
  }

  resolveModulesDirectory(): string | null {
    return this.toolchainService.resolveModulesDirectory();
  }
}

/**
 * Cuts a derived config's `targets` to `python` alone, as the M3 parity check cuts it to TypeScript.
 *
 * @param configText - the config.
 * @returns the config with only `targets.python`.
 */
function toPythonOnlyConfig(configText: string): string {
  const config = parseDocument(configText);
  const targets = config.get('targets');
  if (!isMap(targets)) {
    return configText;
  }
  targets.items = targets.items.filter(({ key }) => isScalar(key) && key.value === pythonTargetKey);
  return config.toString();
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
 * One Python fixture's parity run (M7 task 634): a build on its pinned config and spec, then the
 * task-631 parity runner on the new SDK against the fixture's baseline.
 *
 * @remarks
 * - The new SDK is built through `createPythonBuildService` with the test step skipped: the
 *   baseline's tests, not the generated ones, are what parity checks.
 * - A build that refuses writes no new SDK, so no check can run; the refusing codes are recorded in
 *   `build-refusal.json`, one fix row per code.
 * - The baseline is the pinned tree, committed with a fixed identity and date under `baselineRef`, so
 *   the runner resolves and archives it as it would a real SDK repository.
 * - The input's `baselineNote` is written into `build-refusal.json` or `parity-result.json`.
 */
export class PythonParityRun {
  /** The fixture's scratch directory. */
  private readonly scratchDirectory: string;

  /** The fixture's results directory. */
  private readonly resultsDirectory: string;

  /**
   * @param input - the fixture's inputs.
   */
  constructor(private readonly input: IPythonParityInput) {
    this.scratchDirectory = join(scratchRoot, input.fixtureId);
    this.resultsDirectory = join(pythonResultsDirectory, input.fixtureId);
  }

  /**
   * Builds the new SDK and, when it is written, runs the parity checks.
   *
   * @returns how the run ended; also written to the results directory.
   */
  async run(): Promise<IParityRunOutcome> {
    const specPath = requirePinnedSpec(this.input.referencePath, referenceCache, this.fetchHint);
    const configText = this.readConfig();
    rmSync(this.scratchDirectory, { recursive: true, force: true });
    rmSync(this.resultsDirectory, { recursive: true, force: true });
    mkdirSync(this.resultsDirectory, { recursive: true });
    this.writeProject(specPath, configText);
    const refusal = await this.build();
    if (refusal !== null) {
      writeResultFile(join(this.resultsDirectory, 'build-refusal.json'), refusal);
      return { refusal, result: null, parityCodes: [] };
    }
    pythonVenv ??= installSeededPython();
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const resultPath = join(this.resultsDirectory, 'parity-result.json');
    const result = await createParityRunner(new SeededPythonToolchain(await pythonVenv)).run({
      fixture: this.input.fixtureId,
      target: pythonTargetKey,
      repositoryPath: this.writeBaselineRepository(),
      baselineRef: this.input.baselineRef,
      headDirectory: join(this.projectDirectory, 'out'),
      specPath,
      idempotencyHeader: readIdempotencyHeader(configText),
      writerCheck: null,
      resultPath,
      collector,
    });
    noteParityResult(resultPath, result, this.input.baselineNote);
    return { refusal: null, result, parityCodes: collector.list().map(({ code }) => code) };
  }

  /** The build's project directory. */
  private get projectDirectory(): string {
    return join(this.scratchDirectory, 'project');
  }

  /** The command that fetches the fixture's pinned files. */
  private get fetchHint(): string {
    return `run pnpm reference:fetch ${this.input.fixtureId}`;
  }

  /**
   * Reads the config, hash-checked when it comes from a fetch cache, and cut to `python` alone when
   * it is derived.
   *
   * @returns the config the build reads.
   */
  private readConfig(): string {
    const path = join(repositoryRoot, this.input.configPath);
    const configText =
      this.input.configSha256 === null
        ? readFileSync(path, 'utf8')
        : readPinnedFile(path, this.input.configSha256, this.fetchHint);
    return this.input.isDerivedConfig ? toPythonOnlyConfig(configText) : configText;
  }

  /**
   * Writes the build's project: the config and a workspace file naming the pinned spec and the
   * Python output directory.
   *
   * @param specPath - the pinned spec.
   * @param configText - the config.
   */
  private writeProject(specPath: string, configText: string): void {
    const stainlessDirectory = join(this.projectDirectory, '.stainless');
    mkdirSync(stainlessDirectory, { recursive: true });
    writeFileSync(join(this.projectDirectory, 'stainless.yml'), configText);
    const workspaceFile = {
      openapi_spec: relative(stainlessDirectory, specPath).replaceAll('\\', '/'),
      stainless_config: '../stainless.yml',
      targets: { python: { output_path: '../out' } },
    };
    writeFileSync(join(stainlessDirectory, 'workspace.json'), `${JSON.stringify(workspaceFile)}\n`);
  }

  /**
   * Builds the new SDK with the test step skipped.
   *
   * @returns why the build wrote no SDK, or `null` when it wrote one.
   * @throws Error when a build that did not fail wrote no Python SDK, so a skip never reads as a pass.
   */
  private async build(): Promise<IBuildRefusal | null> {
    const outcome = await pythonBuildService.build({
      startDirectory: this.projectDirectory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
      failOn: FailOnThreshold.error,
      isTestStepSkipped: true,
      isIntegrating: false,
      isPushing: false,
      isResuming: false,
    });
    if (outcome.isFailing) {
      return {
        fixture: this.input.fixtureId,
        route: buildRoute,
        exitCode: null,
        baselineNote: this.input.baselineNote,
        refusingCodes: listRefusingCodes(outcome.diagnostics),
      };
    }
    if (!outcome.writtenTargets.some(({ target }) => target === pythonTargetKey)) {
      throw new Error(`the build of ${this.input.fixtureId} wrote no Python SDK`);
    }
    return null;
  }

  /**
   * Copies the pinned tree, leaving out byte-code caches, and commits it under the baseline ref.
   *
   * @returns the repository's path.
   */
  private writeBaselineRepository(): string {
    const repositoryPath = join(this.scratchDirectory, 'baseline-repository');
    cpSync(join(repositoryRoot, this.input.baselineDirectory), repositoryPath, {
      recursive: true,
      dereference: true,
      filter: (source) => basename(source) !== bytecodeDirectory,
    });
    commitBaselineRepository(repositoryPath, this.input.fixtureId, this.input.baselineRef);
    return repositoryPath;
  }
}
