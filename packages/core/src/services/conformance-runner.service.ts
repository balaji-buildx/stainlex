import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';

import {
  type ContractRow,
  type ILoadedScenario,
  type IScenarioResult,
  runsDirectoryName,
} from '@stainlex/conformance';
import { DiagnosticSeverity, FailOnThreshold } from '@stainlex/diagnostics';
import type { ISdkModel } from '@stainlex/sdk-model';
import { typescriptTarget } from '@stainlex/target-typescript';
import type { IConformanceDriver } from '@stainlex/writer-kit';

import { childProcessStoppingRefusal } from '../constants/child-process-stopping-refusal.constant.js';
import { auditedContractRows } from '../constants/audited-contract-rows.constant.js';
import { resolveConformanceConcurrency } from '../constants/conformance-concurrency.constant.js';
import { ConformanceDriverMissingException } from '../exceptions/conformance-driver-missing.exception.js';
import { ConformanceFixtureBuildException } from '../exceptions/conformance-fixture-build.exception.js';
import { ConformanceRuntimeInvalidException } from '../exceptions/conformance-runtime-invalid.exception.js';
import { ConformanceStoppedException } from '../exceptions/conformance-stopped.exception.js';
import { ScenarioPatternUnmatchedException } from '../exceptions/scenario-pattern-unmatched.exception.js';
import type { IBuildOutcome } from '../interfaces/i-build-outcome.js';
import type { IChildProcessOutcome } from '../interfaces/i-child-process-outcome.js';
import type { IConformanceReport } from '../interfaces/i-conformance-report.js';
import type { IConformanceRequest } from '../interfaces/i-conformance-request.js';
import type { IConformanceRunnerParts } from '../interfaces/i-conformance-runner-parts.js';

/**
 * The folders under a built fixture root that a run recreates. `sdk/` is not among them: the build's
 * output writer owns it, and its ownership check holds only while the SDK sits there alone.
 */
const recreatedDirectoryNames: readonly string[] = ['conformance', 'build', runsDirectoryName];

/**
 * How much of a failed compile's output the exception quotes, from the start: tsc lists its errors
 * in order, so the first ones explain the failure.
 */
const compileOutputLimitChars = 2000;

/** What follows a quoted compile output that was cut. */
const cutOutputMarker = '\n…';

/** The type package the TypeScript driver's `node:` imports, `process` and `__dirname` need. */
const nodeTypesPackage = '@types/node';

/** The Windows script extensions that cannot be spawned without a shell, so are refused as a runtime. */
const shimExtensions: ReadonlySet<string> = new Set(['.cmd', '.bat']);

/** Every character a regular expression gives a meaning to, which a scenario pattern escapes. */
const regExpSyntaxCharacters = /[.*+?^${}()|[\]\\]/g;

/**
 * Runs the conformance scenarios against one target's driver (F20, D70, D78).
 *
 * @remarks
 * 1. The target's driver is found, or `ConformanceDriverMissingException` is thrown. A `--runtime`
 *    is checked here too: its file must exist and answer `--version`, or
 *    `ConformanceRuntimeInvalidException` is thrown; the report's `runtime` is its name and version.
 * 2. The scenarios are loaded and filtered by `scenarioPatterns` (MB-14): each pattern is matched
 *    against `<row>/<id>` and `<id>`, `*` matching any run of characters except `/`. A pattern that
 *    matches nothing throws `ScenarioPatternUnmatchedException` before anything is built; this
 *    supersedes the M2a `unknownScenarioIds` list (OD-15).
 * 3. Each fixture the selected scenarios name is prepared once, serially, in their path order: built
 *    through the pipeline (`--fail-on error`, test step skipped); its `conformance/`, `build/` and
 *    `runs/` removed; the driver's files written; the driver compiled with stainlex's own toolchain.
 *    A failing build, a missing model or a failed compile throws `ConformanceFixtureBuildException`;
 *    a compile refused because stainlex is stopping throws `ConformanceStoppedException`.
 * 4. The scenarios run on the `--runtime` executable, or on `process.execPath`, at most `resolveConformanceConcurrency(cpuCount)` at once.
 * 5. The results come back in the scenarios' path order, which the loader sorts by.
 * 6. An unfiltered run (`scenarioPatterns: null`) audits the rows: every row of
 *    `auditedContractRows` with no passing scenario is in `uncoveredRows`, and fails the run.
 */
export class ConformanceRunnerService {
  /**
   * @param parts - the build, the scenario loader and runner, the child-process runner, the
   *   drivers, the directories and the limits.
   */
  constructor(private readonly parts: IConformanceRunnerParts) {}

  /**
   * Runs the requested scenarios against the requested target.
   *
   * @param request - the target, the scenario patterns or `null` for all, and the runtime or `null`.
   * @returns one result per scenario, the uncovered rows of an unfiltered run, and whether any
   *   result failed or any row is uncovered.
   * @throws ConformanceDriverMissingException when the target has no driver (exit `2`).
   * @throws ConformanceRuntimeInvalidException when `--runtime` is missing or has no version (exit `2`).
   * @throws ScenarioPatternUnmatchedException when a pattern matches no scenario (exit `2`).
   * @throws ConformanceFixtureBuildException when a fixture or its driver does not build (exit `1`).
   * @throws ConformanceStoppedException when stainlex is stopped while a fixture is prepared.
   * @throws ScenarioInvalidException when a scenario file breaks a rule.
   */
  async run(request: IConformanceRequest): Promise<IConformanceReport> {
    const { target, scenarioPatterns } = request;
    const driver = this.requireDriver(target);
    // Resolved once: a relative command is looked up against the child's cwd, not stainlex's.
    const executable = request.runtime === null ? null : resolve(request.runtime);
    const runtime = executable === null ? null : await this.describeRuntime(executable);
    const scenarios = await this.parts.loadScenarios();
    const selectedScenarios =
      scenarioPatterns === null ? scenarios : this.selectScenarios(scenarios, scenarioPatterns);
    const fixtures = new Set(selectedScenarios.map((loaded) => loaded.scenario.fixture));
    for (const fixture of fixtures) {
      await this.prepareFixture(driver, fixture);
    }
    const results = await this.runScenarios(
      driver,
      selectedScenarios,
      executable ?? process.execPath,
    );
    const uncoveredRows = scenarioPatterns === null ? this.listUncoveredRows(results) : [];
    const isFailing = results.some((result) => !result.isPassed) || uncoveredRows.length > 0;
    return { target, runtime, results, uncoveredRows, isFailing };
  }

  /**
   * The runtime's name and version, from its `--version` (M2b task 84).
   *
   * @param executable - the absolute path `--runtime` resolved to.
   * @returns `<file stem> <--version output>`, such as `bun 1.2.19`; the name is the file's name
   *   without its extension, so `node22.exe` gives `node22`.
   * @throws ConformanceRuntimeInvalidException when the file is a `.cmd` or `.bat` shim, is missing,
   *   does not start, or prints no version.
   */
  private async describeRuntime(executable: string): Promise<string> {
    if (shimExtensions.has(extname(executable).toLowerCase())) {
      throw new ConformanceRuntimeInvalidException(
        executable,
        'a .cmd or .bat shim cannot be run without a shell; give the real executable',
      );
    }
    if (!existsSync(executable)) {
      throw new ConformanceRuntimeInvalidException(executable, 'no such file');
    }
    const outcome = await this.parts.runChildProcess({
      command: executable,
      args: ['--version'],
      cwd: dirname(executable),
      environment: {},
      timeoutMs: this.parts.compileTimeoutMs,
      outputLimitChars: compileOutputLimitChars,
      isEnvironmentIsolated: false,
    });
    const version = outcome.stdout.trim();
    if (outcome.spawnError !== null || outcome.exitCode !== 0 || version === '') {
      throw new ConformanceRuntimeInvalidException(
        executable,
        outcome.spawnError ?? `--version gave exit code ${outcome.exitCode} and '${version}'`,
      );
    }
    return `${basename(executable, extname(executable))} ${version}`;
  }

  /**
   * The scenarios any pattern matches, in their path order (MB-14).
   *
   * @param scenarios - every loaded scenario.
   * @param scenarioPatterns - the `--scenario` patterns.
   * @returns the matched scenarios, each once.
   * @throws ScenarioPatternUnmatchedException naming every pattern that matched nothing, each once,
   *   in the order given.
   */
  private selectScenarios(
    scenarios: readonly ILoadedScenario[],
    scenarioPatterns: readonly string[],
  ): ILoadedScenario[] {
    // Keyed by pattern in the order given, so a repeated pattern is matched and reported once.
    const expressionsByPattern = new Map(
      scenarioPatterns.map((pattern): [string, RegExp] => [
        pattern,
        this.toPatternExpression(pattern),
      ]),
    );
    const isMatched = (expression: RegExp, loaded: ILoadedScenario): boolean =>
      expression.test(`${loaded.row}/${loaded.id}`) || expression.test(loaded.id);
    const unmatchedPatterns = [...expressionsByPattern]
      .filter(([, expression]) => !scenarios.some((loaded) => isMatched(expression, loaded)))
      .map(([pattern]) => pattern);
    if (unmatchedPatterns.length > 0) {
      throw new ScenarioPatternUnmatchedException(unmatchedPatterns);
    }
    const expressions = [...expressionsByPattern.values()];
    return scenarios.filter((loaded) =>
      expressions.some((expression) => isMatched(expression, loaded)),
    );
  }

  /**
   * The whole-string expression of one pattern: every character literal except `*`, which matches
   * any run of characters except `/`.
   */
  private toPatternExpression(pattern: string): RegExp {
    const literalParts = pattern
      .split('*')
      .map((part) => part.replace(regExpSyntaxCharacters, '\\$&'));
    return new RegExp(`^${literalParts.join('[^/]*')}$`);
  }

  /**
   * The audited rows with no passing result, in `ContractRow` order (MB-14).
   */
  private listUncoveredRows(results: readonly IScenarioResult[]): ContractRow[] {
    const coveredRows = new Set(results.filter(({ isPassed }) => isPassed).map(({ row }) => row));
    return auditedContractRows.filter((row) => !coveredRows.has(row));
  }

  /**
   * The target's driver.
   *
   * @throws ConformanceDriverMissingException when no driver answers to the target.
   */
  private requireDriver(target: string): IConformanceDriver {
    const { drivers } = this.parts;
    const driver = drivers.find((candidate) => candidate.target === target);
    if (driver === undefined) {
      throw new ConformanceDriverMissingException(
        target,
        drivers.map((candidate) => candidate.target),
      );
    }
    return driver;
  }

  /**
   * Builds one fixture's SDK, recreates its driver's folders, writes the driver and compiles it.
   *
   * @param driver - the target's driver.
   * @param fixture - the fixture's name.
   * @throws ConformanceFixtureBuildException when the build fails, gives no model, or the compile
   *   fails.
   */
  private async prepareFixture(driver: IConformanceDriver, fixture: string): Promise<void> {
    const { outcome, model } = await this.parts.buildWithModel({
      startDirectory: join(this.parts.fixturesDirectory, fixture),
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
      failOn: FailOnThreshold.error,
      isTestStepSkipped: true,
    });
    if (outcome.isFailing || model === null) {
      throw new ConformanceFixtureBuildException(fixture, this.describeBuildFailure(outcome));
    }
    const fixtureRoot = join(this.parts.builtFixturesDirectory, fixture);
    await this.writeDriver(driver, model, fixtureRoot);
    await this.compileDriver(driver, fixture, fixtureRoot);
  }

  /**
   * Removes `conformance/`, `build/` and `runs/` under the fixture root, then writes the driver's
   * files.
   */
  private async writeDriver(
    driver: IConformanceDriver,
    model: ISdkModel,
    fixtureRoot: string,
  ): Promise<void> {
    await Promise.all(
      recreatedDirectoryNames.map((name) =>
        rm(join(fixtureRoot, name), { recursive: true, force: true }),
      ),
    );
    for (const file of driver.files(model)) {
      const path = join(fixtureRoot, file.path);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, file.content, 'utf8');
    }
  }

  /**
   * Runs the driver's compile command in the fixture root, resolved from stainlex's own
   * installation and run with `process.execPath`, under the check timeout.
   *
   * @throws ConformanceStoppedException when the compile is refused because stainlex is stopping.
   * @throws ConformanceFixtureBuildException with the compile's output excerpt when it fails.
   * @remarks
   * The compile inherits stainlex's environment on purpose, as a check command does: tsc is
   * stainlex's own toolchain, and only the driver run is isolated (D70 layer 4).
   */
  private async compileDriver(
    driver: IConformanceDriver,
    fixture: string,
    fixtureRoot: string,
  ): Promise<void> {
    const { compileCommand, target } = driver;
    if (compileCommand === null) {
      return;
    }
    const outcome = await this.parts.runChildProcess({
      command: process.execPath,
      args: [
        this.parts.resolveInstalledPath(target, compileCommand.command),
        ...compileCommand.args,
        ...this.listTypeRootArgs(target),
      ],
      cwd: fixtureRoot,
      environment: {},
      timeoutMs: this.parts.compileTimeoutMs,
      outputLimitChars: compileOutputLimitChars,
      isEnvironmentIsolated: false,
    });
    if (outcome.spawnError === childProcessStoppingRefusal) {
      throw new ConformanceStoppedException(fixture);
    }
    if (outcome.timedOut || outcome.exitCode !== 0) {
      throw new ConformanceFixtureBuildException(fixture, this.describeCompileFailure(outcome));
    }
  }

  /**
   * The compiler arguments that make `@types/node` resolve from stainlex's own installation, so a
   * fixture root anywhere, with no `node_modules` above it, still compiles.
   *
   * @remarks
   * TypeScript only, as the check-only configs are (`TargetBuildService.buildCheckConfigFiles`): the
   * written driver tsconfig cannot hold an absolute path (P3), so the type root is given to `tsc` on
   * its command line instead, with `types` narrowed to `node`.
   */
  private listTypeRootArgs(target: string): string[] {
    if (target !== typescriptTarget) {
      return [];
    }
    const typeRoot = dirname(this.parts.resolveInstalledPath(target, nodeTypesPackage));
    return ['--typeRoots', typeRoot, '--types', 'node'];
  }

  /**
   * Runs the scenarios, at most `resolveConformanceConcurrency(cpuCount)` at once, each against its
   * built fixture.
   *
   * @returns the results in the scenarios' order.
   */
  private async runScenarios(
    driver: IConformanceDriver,
    selectedScenarios: readonly ILoadedScenario[],
    executable: string,
  ): Promise<IScenarioResult[]> {
    const results: IScenarioResult[] = [];
    const queue = selectedScenarios.entries();
    const runFromQueue = async (): Promise<void> => {
      for (const [index, loaded] of queue) {
        const fixtureDirectory = join(this.parts.builtFixturesDirectory, loaded.scenario.fixture);
        results[index] = await this.parts.runScenario(loaded, {
          target: driver.target,
          fixtureDirectory,
          executable,
          runCommand: driver.runCommand(fixtureDirectory),
        });
      }
    };
    const workerCount = Math.min(
      resolveConformanceConcurrency(this.parts.cpuCount),
      selectedScenarios.length,
    );
    await Promise.all(Array.from({ length: workerCount }, runFromQueue));
    return results;
  }

  /**
   * Why a fixture's build failed: its first Error or Fatal, else the deliberate failure the run
   * ended on, else that it stopped before the SDK model.
   */
  private describeBuildFailure(outcome: IBuildOutcome): string {
    const firstError = outcome.diagnostics.find(
      ({ severity }) =>
        severity === DiagnosticSeverity.error || severity === DiagnosticSeverity.fatal,
    );
    if (firstError !== undefined) {
      return `${firstError.code}: ${firstError.message}`;
    }
    return outcome.error?.message ?? 'the build stopped before the SDK model was built';
  }

  /**
   * How the driver's compile ended, with the start of what it printed (marked `…` when cut), or why
   * it did not start.
   */
  private describeCompileFailure(outcome: IChildProcessOutcome): string {
    if (outcome.spawnError !== null) {
      return `the driver compile did not start: ${outcome.spawnError}`;
    }
    let ending: string;
    if (outcome.timedOut) {
      ending = 'timed out';
    } else if (outcome.exitCode === null) {
      ending = `was killed by ${outcome.signal ?? 'a signal'}`;
    } else {
      ending = `exited with code ${outcome.exitCode}`;
    }
    const marker = outcome.isOutputCut ? cutOutputMarker : '';
    return `the driver compile ${ending}: ${outcome.outputHead.trim()}${marker}`;
  }
}
