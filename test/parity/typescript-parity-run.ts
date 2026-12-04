import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { ToolchainService } from '@stainlex/core';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';

import type { IBuildRefusal } from './interfaces/i-build-refusal.js';
import type { IParityRunOutcome } from './interfaces/i-parity-run-outcome.js';
import type { ITypescriptParityInput } from './interfaces/i-typescript-parity-input.js';
import {
  childProcessService,
  commitBaselineRepository,
  createParityRunner,
  envService,
  listRefusingCodes,
  noteParityResult,
  readIdempotencyHeader,
  repositoryRoot,
  requirePinnedSpec,
  writeResultFile,
} from './parity-run-support.js';
import {
  childOutputLimitChars,
  childTimeoutMs,
  parseBuildReport,
  toTypeScriptOnlyConfig,
} from './parity-workspace.js';
import { createTypescriptWriterCheck } from './typescript-writer-check.js';

/** The built CLI, which builds each new SDK exactly as a user's `stainlex build` would. */
const cliPath = join(repositoryRoot, 'apps/cli/dist/main.js');

/** Where the TS results go (git-ignored): one directory per fixture. */
export const typescriptResultsDirectory = join(repositoryRoot, 'test/parity/results/typescript');

/** The scratch directory the builds and baseline repositories are made in (git-ignored). */
const scratchRoot = join(repositoryRoot, 'test/parity/.tmp/m7-typescript');

/** What the refusal records as the build's route. */
const buildRoute = 'stainlex build --format json --skip-tests, with the built CLI';

/** The parity runner, wired by the migrate module as the composition root wires it. */
const parityRunnerService = createParityRunner(
  new ToolchainService(envService),
  childProcessService,
);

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
 * - The input's `baselineNote` is written into `build-refusal.json` or `parity-result.json`.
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
  async run(): Promise<IParityRunOutcome> {
    const specPath = requirePinnedSpec(
      this.input.referencePath,
      this.input.cacheDirectory,
      `run pnpm reference:fetch ${this.input.fixtureId} (or pnpm parity:fetch for anthropic)`,
    );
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
    const resultPath = join(this.resultsDirectory, 'parity-result.json');
    const result = await parityRunnerService.run({
      fixture: this.input.fixtureId,
      target: 'typescript',
      repositoryPath: this.writeBaselineRepository(),
      baselineRef: this.input.baselineRef,
      headDirectory: join(this.projectDirectory, 'out'),
      specPath,
      idempotencyHeader: readIdempotencyHeader(readFileSync(configPath, 'utf8')),
      writerCheck: await createTypescriptWriterCheck(configPath, specPath),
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
      route: buildRoute,
      exitCode: run.exitCode,
      baselineNote: this.input.baselineNote,
      refusingCodes: listRefusingCodes(report.diagnostics),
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
    commitBaselineRepository(repositoryPath, this.input.fixtureId, this.input.baselineRef);
    return repositoryPath;
  }
}
