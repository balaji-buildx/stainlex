import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import {
  ChildProcessService,
  checkCommandTimeoutMs,
  childProcessKillGraceMs,
  EnvService,
  ToolchainService,
} from '@stainlex/core';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createMigrateModule, type ParityRunnerService } from '@stainlex/migrate';
import { createMockServerModule } from '@stainlex/mock-server';
import { GitBranchService, GitRepositoryService } from '@stainlex/repo';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { NodeFileSystem } from '@stainlex/writer-kit';
import { parseDocument } from 'yaml';

import type { IBuildRefusal, IRefusingCode } from './interfaces/i-build-refusal.js';
import type { ICliBuildReport } from './interfaces/i-cli-build-report.js';
import type { IPinnedSpecReference } from './interfaces/i-pinned-spec-reference.js';
import type { ITypescriptParityInput } from './interfaces/i-typescript-parity-input.js';
import type { ITypescriptParityOutcome } from './interfaces/i-typescript-parity-outcome.js';
import {
  childOutputLimitChars,
  childTimeoutMs,
  parseBuildReport,
  toTypeScriptOnlyConfig,
} from './parity-workspace.js';
import { createTypescriptWriterCheck } from './typescript-writer-check.js';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));

/** The built CLI, which builds each new SDK exactly as a user's `stainlex build` would. */
const cliPath = join(repositoryRoot, 'apps/cli/dist/main.js');

/** Where the TS results go (git-ignored): one directory per fixture. */
export const typescriptResultsDirectory = join(repositoryRoot, 'test/parity/results/typescript');

/** The scratch directory the builds and baseline repositories are made in (git-ignored). */
const scratchRoot = join(repositoryRoot, 'test/parity/.tmp/m7-typescript');

/** The severities that refuse a build. */
const refusingSeverities: readonly string[] = ['error', 'fatal'];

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

const envService = new EnvService();
const childProcessService = new ChildProcessService(envService, childProcessKillGraceMs);
const gitRepositoryService = new GitRepositoryService(childProcessService, 'git');

/** The parity runner, wired by the migrate module as the composition root wires it. */
const parityRunnerService: ParityRunnerService = createMigrateModule(
  createConfigModule(createSourcePositionsModule().yamlSourceService),
  {
    fileSystem: new NodeFileSystem(),
    gitRepositoryService,
    gitBranchService: new GitBranchService(childProcessService, 'git'),
  },
  { now: () => new Date(0) },
  {
    processRunner: childProcessService,
    toolchain: new ToolchainService(envService),
    mockServer: createMockServerModule(childProcessService).mockServer,
    limits: { timeoutMs: checkCommandTimeoutMs, outputLimitChars: childOutputLimitChars },
    inheritedPythonPath: null,
  },
).parityRunnerService;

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
 * Reads a fixture's pinned spec path, refusing a missing or changed spec.
 *
 * @param input - the fixture's inputs.
 * @returns the spec's absolute path.
 * @throws Error naming the fetch command when the spec is missing or its SHA-256 differs.
 */
function requirePinnedSpec(input: ITypescriptParityInput): string {
  const reference: unknown = JSON.parse(
    readFileSync(join(repositoryRoot, input.referencePath), 'utf8'),
  );
  if (!isPinnedSpecReference(reference)) {
    throw new Error(`${input.referencePath} pins no spec.`);
  }
  const specPath = join(repositoryRoot, input.cacheDirectory, reference.specCacheFile);
  const fetchHint = `run pnpm reference:fetch ${input.fixtureId} (or pnpm parity:fetch for anthropic)`;
  let digest: string;
  try {
    digest = createHash('sha256').update(readFileSync(specPath)).digest('hex');
  } catch {
    throw new Error(`${specPath} is missing; ${fetchHint}.`);
  }
  if (digest !== reference.specSha256) {
    throw new Error(`${specPath} is not the pinned spec; ${fetchHint}.`);
  }
  return specPath;
}

/**
 * Lists the codes that refused a build, each with its count and distinct messages.
 *
 * @param report - the build's report.
 * @returns the refusing codes, sorted by code.
 */
function listRefusingCodes(report: ICliBuildReport): IRefusingCode[] {
  const byCode = new Map<string, string[]>();
  for (const { code, severity, message } of report.diagnostics) {
    if (refusingSeverities.includes(severity)) {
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
 * Writes a JSON result: two-space indented, LF, a final newline, no timestamp.
 *
 * @param path - the file.
 * @param value - what to write.
 */
function writeResultFile(path: string, value: IBuildRefusal): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

/**
 * One TypeScript fixture's parity run (M7 task 633): `stainlex build` on its pinned config and spec,
 * then the task-631 parity runner on the new SDK against the fixture's baseline.
 *
 * @remarks
 * - The new SDK is built with `--skip-tests` (its type-check still runs): the baseline's tests, not
 *   the generated ones, are what parity checks.
 * - A build that refuses writes no new SDK, so no check can run; the refusing codes are recorded in
 *   `build-refusal.json`, one fix row per code.
 * - The baseline is assembled from `baselineSources`, committed with a fixed identity and date, and
 *   given `baselineRef`, so the runner resolves and archives it as it would a real SDK repository.
 */
export class TypescriptParityRun {
  /** The fixture's scratch directory. */
  private readonly scratchDirectory: string;

  /** The fixture's results directory. */
  private readonly resultsDirectory: string;

  /**
   * @param input - the fixture's inputs.
   */
  constructor(private readonly input: ITypescriptParityInput) {
    this.scratchDirectory = join(scratchRoot, input.fixtureId);
    this.resultsDirectory = join(typescriptResultsDirectory, input.fixtureId);
  }

  /**
   * Builds the new SDK and, when it is written, runs the three parity checks.
   *
   * @returns how the run ended; also written to the results directory.
   */
  async run(): Promise<ITypescriptParityOutcome> {
    const specPath = requirePinnedSpec(this.input);
    rmSync(this.scratchDirectory, { recursive: true, force: true });
    rmSync(this.resultsDirectory, { recursive: true, force: true });
    mkdirSync(this.resultsDirectory, { recursive: true });
    const configPath = this.writeProject(specPath);
    const refusal = await this.build();
    if (refusal !== null) {
      writeResultFile(join(this.resultsDirectory, 'build-refusal.json'), refusal);
      return { refusal, result: null, parityCodes: [] };
    }
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const result = await parityRunnerService.run({
      fixture: this.input.fixtureId,
      target: 'typescript',
      repositoryPath: this.writeBaselineRepository(),
      baselineRef: this.input.baselineRef,
      headDirectory: join(this.projectDirectory, 'out'),
      specPath,
      idempotencyHeader: this.readIdempotencyHeader(configPath),
      writerCheck: await createTypescriptWriterCheck(configPath, specPath),
      resultPath: join(this.resultsDirectory, 'parity-result.json'),
      collector,
    });
    return { refusal: null, result, parityCodes: collector.list().map(({ code }) => code) };
  }

  /** The build's project directory. */
  private get projectDirectory(): string {
    return join(this.scratchDirectory, 'project');
  }

  /**
   * Writes the build's project: the config (cut to `typescript` only when derived) and a workspace
   * file naming the pinned spec and the output directory.
   *
   * @param specPath - the pinned spec.
   * @returns the project's config path.
   */
  private writeProject(specPath: string): string {
    const stainlessDirectory = join(this.projectDirectory, '.stainless');
    mkdirSync(stainlessDirectory, { recursive: true });
    const configText = readFileSync(join(repositoryRoot, this.input.configPath), 'utf8');
    const configPath = join(this.projectDirectory, 'stainless.yml');
    writeFileSync(
      configPath,
      this.input.isDerivedConfig ? toTypeScriptOnlyConfig(configText) : configText,
    );
    const workspaceFile = {
      openapi_spec: relative(stainlessDirectory, specPath).replaceAll('\\', '/'),
      stainless_config: '../stainless.yml',
      targets: { typescript: { output_path: '../out' } },
    };
    writeFileSync(join(stainlessDirectory, 'workspace.json'), `${JSON.stringify(workspaceFile)}\n`);
    return configPath;
  }

  /**
   * Runs `stainlex build --format json --skip-tests` in the project.
   *
   * @returns why the build wrote no SDK, or `null` when it wrote one.
   * @throws Error when the CLI printed no report, so a crash is never read as a refusal.
   */
  private async build(): Promise<IBuildRefusal | null> {
    const run = await childProcessService.run({
      command: process.execPath,
      args: [cliPath, 'build', '--format', 'json', '--skip-tests'],
      cwd: this.projectDirectory,
      environment: {},
      timeoutMs: childTimeoutMs,
      outputLimitChars: childOutputLimitChars,
      isEnvironmentIsolated: false,
    });
    writeFileSync(join(this.scratchDirectory, 'build-report.json'), run.stdout);
    const report = parseBuildReport(run.stdout);
    if (report === null) {
      throw new Error(
        `stainlex build printed no report for ${this.input.fixtureId}: ${run.output}`,
      );
    }
    if (run.exitCode === 0) {
      return null;
    }
    return {
      fixture: this.input.fixtureId,
      exitCode: run.exitCode,
      refusingCodes: listRefusingCodes(report),
    };
  }

  /**
   * Assembles the baseline from its sources in a fresh repository and commits it under the
   * baseline ref.
   *
   * @returns the repository's path.
   */
  private writeBaselineRepository(): string {
    const repositoryPath = join(this.scratchDirectory, 'baseline-repository');
    mkdirSync(repositoryPath, { recursive: true });
    for (const { directory, entries } of this.input.baselineSources) {
      const sourceDirectory = join(repositoryRoot, directory);
      const names = entries.length > 0 ? entries : readdirSync(sourceDirectory).sort();
      for (const name of names) {
        cpSync(join(sourceDirectory, name), join(repositoryPath, name), {
          recursive: true,
          dereference: true,
        });
      }
    }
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
   * @param configPath - the project's config.
   * @returns the header, or `null` when the config names none.
   */
  private readIdempotencyHeader(configPath: string): string | null {
    const header: unknown = parseDocument(readFileSync(configPath, 'utf8')).getIn([
      'client_settings',
      'idempotency',
      'header',
    ]);
    return typeof header === 'string' ? header.toLowerCase() : null;
  }
}
