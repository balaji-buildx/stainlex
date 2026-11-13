import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';

import {
  type ILoadedScenario,
  type IScenarioResult,
  ScenarioOutcomeKind,
} from '@stainlex/conformance';
import { type IConformanceDriver, ToolchainKind } from '@stainlex/writer-kit';

import { resolveConformanceConcurrency } from '../constants/conformance-concurrency.constant.js';
import { compileOutputLimitChars } from '../constants/conformance-output-limit.constant.js';
import { ConformanceDriverMissingException } from '../exceptions/conformance-driver-missing.exception.js';
import { ConformanceRuntimeInvalidException } from '../exceptions/conformance-runtime-invalid.exception.js';
import { UncompiledBinaryDriverException } from '../exceptions/uncompiled-binary-driver.exception.js';
import type { IConformanceReport } from '../interfaces/i-conformance-report.js';
import type { IConformanceRequest } from '../interfaces/i-conformance-request.js';
import type { IConformanceRunnerParts } from '../interfaces/i-conformance-runner-parts.js';
import type { IFixtureDirectories } from '../interfaces/i-fixture-directories.js';
import type { IPreparedFixtures } from '../interfaces/i-prepared-fixtures.js';
import { ConformanceFixtureService } from './conformance-fixture.service.js';
import { ScenarioSelectionService } from './scenario-selection.service.js';
import { TargetExceptionService } from './target-exception.service.js';

/** The start of an isolated run's own directory name under the built fixtures directory (OD-68(b)). */
const isolatedRunDirectoryPrefix = 'run-';

/**
 * Where an isolated run puts its fixture copies and builds them, inside its own directory. The two
 * names mirror the package's `fixtures/` and `.fixtures/`, so each fixture's unchanged
 * `.stainless/workspace.json` (`../../../.fixtures/<name>/sdk`) writes its SDK into the run's own
 * built directory, still inside the workspace where the fixtures' dependencies resolve (D78).
 */
const isolatedFixturesDirectoryName = 'fixtures';
const isolatedBuiltFixturesDirectoryName = '.fixtures';

/** The Windows script extensions that cannot be spawned without a shell, so are refused as a runtime. */
const shimExtensions: ReadonlySet<string> = new Set(['.cmd', '.bat']);

/**
 * Runs the conformance scenarios against one target's driver (F20, D70, D78).
 *
 * @remarks
 * 1. The target's driver is found, or `ConformanceDriverMissingException` is thrown. The executable
 *    its run command's toolchain runs on is resolved through `IToolchain`, before anything is built,
 *    so a missing Python or Go is a `ToolchainNotFoundException` (`Toolchain/NotFound`), never a
 *    spawn's `ENOENT`. A `builtBinary` run command (ON-11) needs no executable: its compile command's
 *    toolchain is resolved instead, and each scenario runs the binary its fixture's compile built.
 *    A `--runtime` replaces the executable for a `nodePackage` driver only, and is refused for any
 *    other; its file must exist and answer `--version`, or `ConformanceRuntimeInvalidException`
 *    is thrown; the report's `runtime` is its name and version.
 * 2. The scenarios are loaded and filtered by `scenarioPatterns` (MB-14): each pattern is matched
 *    against `<row>/<id>` and `<id>`, `*` matching any run of characters except `/`. A pattern that
 *    matches nothing throws `ScenarioPatternUnmatchedException` before anything is built; this
 *    supersedes the M2a `unknownScenarioIds` list (OD-15).
 * 3. Each fixture the selected scenarios name is prepared once, serially, in their path order, unless
 *    every selected scenario on it is `notApplicable` for the target (M5 task 401): built
 *    through the pipeline (`--fail-on error`, test step skipped); its `conformance/`, `build/` and
 *    `runs/` removed; the driver's files written; the driver compiled on its toolchain's executable.
 *    A failing build, a missing model or a failed compile throws `ConformanceFixtureBuildException`,
 *    except a build the writer refuses (`Unsupported/NotYetWritten`) on a fixture whose scenarios
 *    expect it (`notWritten`), whose scenarios are then reported `notWritten`;
 *    a compile refused because stainlex is stopping throws `ConformanceStoppedException`.
 *    An isolated run (`--isolated`, OD-68(b)) does this on copies of those fixtures in a fresh
 *    `run-<suffix>/` under the built fixtures directory, which is removed when the run ends, passing or
 *    not; any other run builds in the shared built fixtures directory and leaves the SDKs there (D78).
 * 4. The scenarios run on the executable of step 1, at most `resolveConformanceConcurrency(cpuCount)`
 *    at once; a `notApplicable` scenario, or one on a refused fixture, is not run. A `notWritten`
 *    scenario that runs and does not fail is failed with `Conformance/ExceptionNowPasses`
 *    ({@link TargetExceptionService}).
 * 5. The results come back in the scenarios' path order, which the loader sorts by.
 * 6. An unfiltered run (`scenarioPatterns: null`) audits the rows: every row of
 *    `auditedContractRows` with no `pass` or `divergence` scenario is in `uncoveredRows`, and fails
 *    the run, unless every scenario of it is excepted, when it is in `exceptedRows` instead.
 */
export class ConformanceRunnerService {
  /**
   * @param parts - the build, the scenario loader and runner, the child-process runner, the
   *   drivers, the directories and the limits.
   * @param scenarioSelectionService - filters the scenarios by pattern and audits the rows.
   * @param conformanceFixtureService - builds each fixture and writes and compiles its driver.
   * @param targetExceptionService - applies the scenarios' `targetExceptions` to the run.
   */
  constructor(
    private readonly parts: IConformanceRunnerParts,
    private readonly scenarioSelectionService: ScenarioSelectionService = new ScenarioSelectionService(),
    private readonly conformanceFixtureService: ConformanceFixtureService = new ConformanceFixtureService(
      parts,
    ),
    private readonly targetExceptionService: TargetExceptionService = new TargetExceptionService(),
  ) {}

  /**
   * Runs the requested scenarios against the requested target.
   *
   * @param request - the target, the scenario patterns or `null` for all, and the runtime or `null`.
   * @returns one result per scenario, the uncovered and the excepted rows of an unfiltered run, and
   *   whether any result failed or any row is uncovered.
   * @throws ConformanceDriverMissingException when the target has no driver (exit `2`).
   * @throws ToolchainNotFoundException when the driver's toolchain is not installed (exit `1`).
   * @throws ConformanceRuntimeInvalidException when `--runtime` is missing, has no version, or is
   *   given for a driver that does not run on Node (exit `2`).
   * @throws ScenarioPatternUnmatchedException when a pattern matches no scenario (exit `2`).
   * @throws ConformanceFixtureBuildException when a fixture or its driver does not build (exit `1`).
   * @throws ConformanceStoppedException when stainlex is stopped while a fixture is prepared.
   * @throws ScenarioInvalidException when a scenario file breaks a rule.
   */
  async run(request: IConformanceRequest): Promise<IConformanceReport> {
    const { target, scenarioPatterns } = request;
    const driver = this.requireDriver(target);
    // Resolved once: a relative command is looked up against the child's cwd, not stainlex's.
    const runtimePath = request.runtime === null ? null : resolve(request.runtime);
    const executable = this.resolveRunExecutable(driver, runtimePath);
    const runtime = runtimePath === null ? null : await this.describeRuntime(runtimePath);
    const scenarios = await this.parts.loadScenarios();
    const selectedScenarios =
      scenarioPatterns === null
        ? scenarios
        : this.scenarioSelectionService.selectScenarios(scenarios, scenarioPatterns);
    const results = request.isIsolated
      ? await this.runIsolated(driver, selectedScenarios, executable)
      : await this.prepareAndRun(driver, selectedScenarios, executable, this.parts);
    const isAudited = scenarioPatterns === null;
    const uncoveredRows = isAudited ? this.scenarioSelectionService.listUncoveredRows(results) : [];
    const exceptedRows = isAudited ? this.scenarioSelectionService.listExceptedRows(results) : [];
    const isFailing =
      results.some(({ outcome }) => outcome === ScenarioOutcomeKind.fail) ||
      uncoveredRows.length > 0;
    return { target, runtime, results, uncoveredRows, exceptedRows, isFailing };
  }

  /**
   * The executable the driver's scenarios run on: its run command's toolchain resolved through
   * `IToolchain`, or, for a `nodePackage` driver, the `--runtime` when one is given.
   *
   * @param driver - the target's driver.
   * @param runtimeExecutable - the absolute `--runtime` path, or `null` when none was given.
   * @returns the absolute path of the executable, or `null` for a `builtBinary` driver, whose
   *   compile command's toolchain is resolved here instead, so a missing Go still fails before any
   *   fixture is built.
   * @throws ToolchainNotFoundException when the toolchain is not installed.
   * @throws UncompiledBinaryDriverException when a built-binary driver has no compile command.
   * @throws ConformanceRuntimeInvalidException when `--runtime` is given for a driver that does not
   *   run on Node: the matrix of JS runtimes means nothing to it, and is never silently ignored (P1).
   * @remarks
   * The toolchain is read from the run command of the built fixtures directory: a driver's run
   * command names one toolchain whichever fixture it runs.
   */
  private resolveRunExecutable(
    driver: IConformanceDriver,
    runtimeExecutable: string | null,
  ): string | null {
    const { toolchain } = driver.runCommand(this.parts.builtFixturesDirectory);
    if (runtimeExecutable !== null && toolchain !== ToolchainKind.nodePackage) {
      throw new ConformanceRuntimeInvalidException(
        runtimeExecutable,
        `--runtime applies only to a driver that runs on Node, and the ${driver.target} driver runs on ${toolchain}`,
      );
    }
    if (toolchain === ToolchainKind.builtBinary) {
      const compileCommand = driver.compileCommand((specifier) =>
        this.parts.resolveInstalledPath(driver.target, specifier),
      );
      if (compileCommand === null) {
        throw new UncompiledBinaryDriverException(driver.target);
      }
      this.parts.toolchain.resolve(compileCommand.toolchain);
      return null;
    }
    return runtimeExecutable ?? this.parts.toolchain.resolve(toolchain);
  }

  /**
   * Prepares each fixture the scenarios name, once and serially, then runs the scenarios against them.
   * A fixture whose every scenario is `notApplicable` is not prepared.
   *
   * @param driver - the target's driver.
   * @param selectedScenarios - the scenarios to run, in path order.
   * @param executable - the runtime that runs the drivers, or `null` for a built binary.
   * @param directories - where the fixtures are built from and into.
   * @returns the results in the scenarios' order.
   */
  private async prepareAndRun(
    driver: IConformanceDriver,
    selectedScenarios: readonly ILoadedScenario[],
    executable: string | null,
    directories: IFixtureDirectories,
  ): Promise<IScenarioResult[]> {
    const refusedFixtures = new Set<string>();
    for (const fixture of this.listFixtures(selectedScenarios)) {
      const scenariosOnFixture = selectedScenarios.filter(
        (loaded) => loaded.scenario.fixture === fixture,
      );
      const { target } = driver;
      if (this.targetExceptionService.isFixtureSkipped(scenariosOnFixture, target)) {
        continue;
      }
      const isRefused = await this.conformanceFixtureService.prepareFixture(
        driver,
        fixture,
        directories,
        this.targetExceptionService.isRefusalExpected(scenariosOnFixture, target),
      );
      if (isRefused) {
        refusedFixtures.add(fixture);
      }
    }
    const { builtFixturesDirectory } = directories;
    return this.runScenarios(driver, selectedScenarios, executable, {
      builtFixturesDirectory,
      refusedFixtures,
    });
  }

  /**
   * Runs the scenarios on copies of their fixtures in a fresh run directory under the built fixtures
   * directory, and removes that directory when the run ends, however it ends (OD-68(b)).
   *
   * @param driver - the target's driver.
   * @param selectedScenarios - the scenarios to run, in path order.
   * @param executable - the runtime that runs the drivers, or `null` for a built binary.
   * @returns the results in the scenarios' order.
   * @remarks
   * The directory is under the built fixtures directory, never the system temp directory, so the
   * built SDKs stay inside the workspace and resolve the fixtures' dependencies offline (D78). Its
   * name is random, which no output sees: it is never written into an SDK or a driver.
   */
  private async runIsolated(
    driver: IConformanceDriver,
    selectedScenarios: readonly ILoadedScenario[],
    executable: string | null,
  ): Promise<IScenarioResult[]> {
    const { fixturesDirectory, builtFixturesDirectory } = this.parts;
    await mkdir(builtFixturesDirectory, { recursive: true });
    const runDirectory = await mkdtemp(join(builtFixturesDirectory, isolatedRunDirectoryPrefix));
    const directories: IFixtureDirectories = {
      fixturesDirectory: join(runDirectory, isolatedFixturesDirectoryName),
      builtFixturesDirectory: join(runDirectory, isolatedBuiltFixturesDirectoryName),
    };
    try {
      await Promise.all(
        this.listFixtures(selectedScenarios).map((fixture) =>
          cp(join(fixturesDirectory, fixture), join(directories.fixturesDirectory, fixture), {
            recursive: true,
          }),
        ),
      );
      return await this.prepareAndRun(driver, selectedScenarios, executable, directories);
    } finally {
      // Retried: on Windows an indexer or antivirus can briefly hold a file (EBUSY/EPERM), and a throw
      // here would replace the run's own result.
      await rm(runDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }

  /**
   * The fixtures the scenarios name, each once, in the scenarios' order.
   */
  private listFixtures(selectedScenarios: readonly ILoadedScenario[]): string[] {
    return [...new Set(selectedScenarios.map((loaded) => loaded.scenario.fixture))];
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
   * Runs the scenarios, at most `resolveConformanceConcurrency(cpuCount)` at once, each against its
   * built fixture; an excepted scenario that is not run gets its result without a worker's run.
   *
   * @param executable - the runtime that runs the drivers, or `null` for a built binary, which each
   *   scenario runs from its own fixture.
   * @param preparedFixtures - where the scenarios' fixtures were built, and which were refused.
   * @returns the results in the scenarios' order.
   */
  private async runScenarios(
    driver: IConformanceDriver,
    selectedScenarios: readonly ILoadedScenario[],
    executable: string | null,
    preparedFixtures: IPreparedFixtures,
  ): Promise<IScenarioResult[]> {
    const { target } = driver;
    const results: IScenarioResult[] = [];
    const queue = selectedScenarios.entries();
    const runFromQueue = async (): Promise<void> => {
      for (const [index, loaded] of queue) {
        const { fixture } = loaded.scenario;
        const exceptedResult = this.targetExceptionService.toExceptedResult(
          loaded,
          target,
          preparedFixtures.refusedFixtures.has(fixture),
        );
        results[index] =
          exceptedResult ??
          this.targetExceptionService.failStaleException(
            await this.runScenarioOnFixture(
              driver,
              loaded,
              executable,
              preparedFixtures.builtFixturesDirectory,
            ),
            loaded,
            target,
          );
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
   * Runs one scenario against its built fixture.
   *
   * @param executable - the runtime that runs the drivers, or `null` for a built binary.
   * @param builtFixturesDirectory - where the scenario's fixture was built.
   * @returns what the scenario run returned.
   */
  private runScenarioOnFixture(
    driver: IConformanceDriver,
    loaded: ILoadedScenario,
    executable: string | null,
    builtFixturesDirectory: string,
  ): Promise<IScenarioResult> {
    const fixtureDirectory = join(builtFixturesDirectory, loaded.scenario.fixture);
    const runCommand = driver.runCommand(fixtureDirectory);
    // A built binary is its own executable: the program its fixture's compile wrote (ON-11).
    return this.parts.runScenario(loaded, {
      target: driver.target,
      fixtureDirectory,
      executable: executable ?? runCommand.command,
      runCommand,
    });
  }
}
