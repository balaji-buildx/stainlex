import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import {
  ChildProcessService,
  checkCommandTimeoutMs,
  childProcessKillGraceMs,
  EnvService,
  ToolchainService,
} from '@stainlex/core';
import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  FailOnThreshold,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { createMigrateModule, type ParityRunnerService } from '@stainlex/migrate';
import { createMockServerModule } from '@stainlex/mock-server';
import { GitBranchService, GitRepositoryService } from '@stainlex/repo';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { type IToolchain, NodeFileSystem, ToolchainKind } from '@stainlex/writer-kit';
import { isMap, isScalar, parseDocument } from 'yaml';

import type { IRefusingCode } from './interfaces/i-build-refusal.js';
import type { IPinnedSpecReference } from './interfaces/i-pinned-spec-reference.js';
import type { IPythonBuildRefusal } from './interfaces/i-python-build-refusal.js';
import type { IPythonParityInput } from './interfaces/i-python-parity-input.js';
import type { IPythonParityOutcome } from './interfaces/i-python-parity-outcome.js';
import { createPythonBuildService } from './python-build-pipeline.js';
import { installPython } from '../../packages/targets/python/test/python-process.js';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));

/** Where the Python results go (git-ignored): one directory per fixture. */
export const pythonResultsDirectory = join(repositoryRoot, 'test/parity/results/python');

/** The scratch directory the builds, the venv and the baseline repositories are made in (git-ignored). */
const scratchRoot = join(repositoryRoot, 'test/parity/.tmp/m7-python');

/** How much of a child's output the parity runner keeps. */
const childOutputLimitChars = 2_000_000;

/** What the refusal records as the build's route (see `createPythonBuildService`). */
const buildRoute =
  "core's one-writer build pipeline over the preview Python writer (ON-22's conformance route); `stainlex build` skips Python until task 520";

/** The python target's key in a config's `targets`. */
const pythonTargetKey = 'python';

/**
 * Fixed identity and dates for the baseline commit, so the same baseline tree always has the same
 * commit hash and `parity-result.json` is the same bytes on every run (P3).
 */
const baselineCommitEnvironment: Readonly<Record<string, string>> = {
  GIT_AUTHOR_NAME: 'stainlex-parity',
  GIT_AUTHOR_EMAIL: 'parity@example.invalid',
  GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
  GIT_COMMITTER_NAME: 'stainlex-parity',
  GIT_COMMITTER_EMAIL: 'parity@example.invalid',
  GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z',
};

/** A tree's byte-code caches, never part of a baseline. */
const bytecodeDirectory = '__pycache__';

const envService = new EnvService();
const childProcessService = new ChildProcessService(envService, childProcessKillGraceMs);
const gitRepositoryService = new GitRepositoryService(childProcessService, 'git');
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
 * Creates the parity runner on a toolchain, wired by the migrate module as the composition root
 * wires it.
 *
 * @param toolchain - the toolchain its checks and suites run on.
 * @returns the runner.
 */
function createParityRunner(toolchain: IToolchain): ParityRunnerService {
  return createMigrateModule(
    createConfigModule(createSourcePositionsModule().yamlSourceService),
    {
      fileSystem: new NodeFileSystem(),
      gitRepositoryService,
      gitBranchService: new GitBranchService(childProcessService, 'git'),
    },
    { now: () => new Date(0) },
    {
      processRunner: childProcessService,
      toolchain,
      mockServer: createMockServerModule(childProcessService).mockServer,
      limits: { timeoutMs: checkCommandTimeoutMs, outputLimitChars: childOutputLimitChars },
      inheritedPythonPath: null,
    },
  ).parityRunnerService;
}

/**
 * Says whether a parsed `reference.json` pins a spec.
 *
 * @param value - the parsed file.
 * @returns `true` when it has the spec's cache file name and SHA-256.
 */
function isPinnedSpecReference(value: unknown): value is IPinnedSpecReference {
  return (
    typeof value === 'object' &&
    value !== null &&
    'specCacheFile' in value &&
    typeof value.specCacheFile === 'string' &&
    'specSha256' in value &&
    typeof value.specSha256 === 'string'
  );
}

/**
 * Reads a file the fixture pins by hash, refusing a missing or changed one.
 *
 * @param path - the file's absolute path.
 * @param sha256 - the SHA-256 it must have.
 * @param fixtureId - the fixture, named in the fetch hint.
 * @returns the file's text.
 * @throws Error naming the fetch command when the file is missing or its SHA-256 differs.
 */
function readPinnedFile(path: string, sha256: string, fixtureId: string): string {
  const fetchHint = `run pnpm reference:fetch ${fixtureId}`;
  if (!existsSync(path)) {
    throw new Error(`${path} is missing; ${fetchHint}.`);
  }
  const bytes = readFileSync(path);
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
    throw new Error(`${path} is not the pinned file; ${fetchHint}.`);
  }
  return bytes.toString('utf8');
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
 * Lists the codes that refused a build, each with its count and distinct messages.
 *
 * @param diagnostics - the build's diagnostics.
 * @returns the refusing codes, sorted by code.
 */
function listRefusingCodes(diagnostics: readonly IDiagnostic[]): IRefusingCode[] {
  const byCode = new Map<string, string[]>();
  for (const { code, severity, message } of diagnostics) {
    if (severity === DiagnosticSeverity.error || severity === DiagnosticSeverity.fatal) {
      byCode.set(code, [...(byCode.get(code) ?? []), message]);
    }
  }
  return [...byCode.entries()]
    .sort(([left], [right]) => (left < right ? -1 : 1))
    .map(([code, messages]) => ({
      code,
      count: messages.length,
      messages: [...new Set(messages)].sort(),
    }));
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
  async run(): Promise<IPythonParityOutcome> {
    const specPath = this.requirePinnedSpec();
    const configText = this.readConfig();
    rmSync(this.scratchDirectory, { recursive: true, force: true });
    rmSync(this.resultsDirectory, { recursive: true, force: true });
    mkdirSync(this.resultsDirectory, { recursive: true });
    this.writeProject(specPath, configText);
    const refusal = await this.build();
    if (refusal !== null) {
      writeFileSync(
        join(this.resultsDirectory, 'build-refusal.json'),
        `${JSON.stringify(refusal, null, 2)}\n`,
      );
      return { refusal, result: null, parityCodes: [] };
    }
    pythonVenv ??= this.installSeededPython();
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const result = await createParityRunner(new SeededPythonToolchain(await pythonVenv)).run({
      fixture: this.input.fixtureId,
      target: pythonTargetKey,
      repositoryPath: this.writeBaselineRepository(),
      baselineRef: this.input.baselineRef,
      headDirectory: join(this.projectDirectory, 'out'),
      specPath,
      idempotencyHeader: this.readIdempotencyHeader(configText),
      writerCheck: null,
      resultPath: join(this.resultsDirectory, 'parity-result.json'),
      collector,
    });
    return { refusal: null, result, parityCodes: collector.list().map(({ code }) => code) };
  }

  /**
   * Creates the seeded Pydantic v2 venv every fixture shares, offline from the wheelhouse.
   *
   * @returns the venv's Python.
   */
  private installSeededPython(): Promise<string> {
    const venvRoot = join(scratchRoot, 'python');
    rmSync(venvRoot, { recursive: true, force: true });
    mkdirSync(venvRoot, { recursive: true });
    return installPython(venvRoot, 2);
  }

  /** The build's project directory. */
  private get projectDirectory(): string {
    return join(this.scratchDirectory, 'project');
  }

  /**
   * Reads the fixture's pinned spec path, refusing a missing or changed spec.
   *
   * @returns the spec's absolute path.
   * @throws Error naming the fetch command when the spec is missing or its SHA-256 differs.
   */
  private requirePinnedSpec(): string {
    const reference: unknown = JSON.parse(
      readFileSync(join(repositoryRoot, this.input.referencePath), 'utf8'),
    );
    if (!isPinnedSpecReference(reference)) {
      throw new Error(`${this.input.referencePath} pins no spec.`);
    }
    const specPath = join(repositoryRoot, 'test/reference/.cache', reference.specCacheFile);
    readPinnedFile(specPath, reference.specSha256, this.input.fixtureId);
    return specPath;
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
        : readPinnedFile(path, this.input.configSha256, this.input.fixtureId);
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
  private async build(): Promise<IPythonBuildRefusal | null> {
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
        refusingCodes: listRefusingCodes(outcome.diagnostics),
      };
    }
    if (!outcome.writtenTargets.some(({ target }) => target === pythonTargetKey)) {
      throw new Error(`the build of ${this.input.fixtureId} wrote no Python SDK`);
    }
    return null;
  }

  /**
   * Commits the pinned tree in a fresh repository under the baseline ref, leaving out byte-code
   * caches.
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
    const git = (...args: string[]): void => {
      execFileSync('git', ['-c', 'core.autocrlf=false', ...args], {
        cwd: repositoryPath,
        stdio: 'ignore',
        env: { ...envService.resolveProcessEnvironment(), ...baselineCommitEnvironment },
      });
    };
    git('init', '--quiet', '--initial-branch=baseline');
    git('add', '--all');
    git('commit', '--quiet', '-m', `${this.input.fixtureId} baseline`);
    git('update-ref', this.input.baselineRef, 'HEAD');
    return repositoryPath;
  }

  /**
   * Reads the config's idempotency header (`client_settings.idempotency.header`), lower case.
   *
   * @param configText - the config.
   * @returns the header, or `null` when the config names none.
   */
  private readIdempotencyHeader(configText: string): string | null {
    const header: unknown = parseDocument(configText).getIn([
      'client_settings',
      'idempotency',
      'header',
    ]);
    return typeof header === 'string' ? header.toLowerCase() : null;
  }
}
