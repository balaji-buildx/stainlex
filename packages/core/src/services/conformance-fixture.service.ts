import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { runsDirectoryName } from '@stainlex/conformance';
import { DiagnosticSeverity, FailOnThreshold, type IDiagnostic } from '@stainlex/diagnostics';
import type { ISdkModel } from '@stainlex/sdk-model';
import { type IConformanceDriver, ToolchainKind } from '@stainlex/writer-kit';

import { childProcessStoppingRefusal } from '../constants/child-process-stopping-refusal.constant.js';
import { compileOutputLimitChars } from '../constants/conformance-output-limit.constant.js';
import { ConformanceFixtureBuildException } from '../exceptions/conformance-fixture-build.exception.js';
import { ConformanceStoppedException } from '../exceptions/conformance-stopped.exception.js';
import type { IBuildOutcome } from '../interfaces/i-build-outcome.js';
import type { IConformanceRunnerParts } from '../interfaces/i-conformance-runner-parts.js';
import type { IFixtureDirectories } from '../interfaces/i-fixture-directories.js';

/**
 * The folders under a built fixture root that a run recreates. `sdk/` is not among them: the build's
 * output writer owns it, and its ownership check holds only while the SDK sits there alone.
 */
const recreatedDirectoryNames: readonly string[] = ['conformance', 'build', runsDirectoryName];

/**
 * Prepares one conformance fixture for a target's driver: builds its SDK, writes the driver and
 * compiles it (F20, D70, D78).
 *
 * @remarks
 * Moved out of `ConformanceRunnerService` (M5 task 401), so the runner keeps to its size budget as
 * it gains per-target exceptions, and so the fixture overlay of task 402 has one home. A build the
 * target's writer refuses is reported, not thrown, when a scenario expects it (`notWritten`).
 */
export class ConformanceFixtureService {
  /**
   * @param parts - the build, the child-process runner, the toolchain and the compile limit.
   */
  constructor(private readonly parts: IConformanceRunnerParts) {}

  /**
   * Builds one fixture's SDK, recreates its driver's folders, writes the driver and compiles it.
   *
   * @param driver - the target's driver.
   * @param fixture - the fixture's name.
   * @param directories - where the fixture is built from and into.
   * @param isRefusalExpected - whether a scenario on the fixture holds a `notWritten` exception for
   *   the target, so a build its writer refuses is an outcome, not a fault (M5 task 401).
   * @returns `true` when the build was refused as expected: nothing more is written or compiled.
   * @throws ConformanceFixtureBuildException when the build fails, unless refused as expected, gives
   *   no model, or the compile fails.
   * @throws ConformanceStoppedException when the compile is refused because stainlex is stopping.
   */
  async prepareFixture(
    driver: IConformanceDriver,
    fixture: string,
    directories: IFixtureDirectories,
    isRefusalExpected: boolean,
  ): Promise<boolean> {
    const { outcome, model } = await this.parts.buildWithModel({
      startDirectory: join(directories.fixturesDirectory, fixture),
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
    if (isRefusalExpected && this.isRefused(outcome, driver.target)) {
      return true;
    }
    if (outcome.isFailing || model === null) {
      throw new ConformanceFixtureBuildException(fixture, this.describeBuildFailure(outcome));
    }
    const fixtureRoot = join(directories.builtFixturesDirectory, fixture);
    await this.writeDriver(driver, model, fixtureRoot);
    await this.compileDriver(driver, fixture, fixtureRoot);
    return false;
  }

  /**
   * Whether the build failed only because the target's writer refused a shape: it has an Error or
   * Fatal, every one is `Unsupported/NotYetWritten` for the target, and no deliberate failure ended
   * it. Any other fault still throws, so a refusal never masks it.
   */
  private isRefused(outcome: IBuildOutcome, target: string): boolean {
    const errors = this.listErrors(outcome);
    return (
      outcome.error === null &&
      errors.length > 0 &&
      errors.every(
        (diagnostic) =>
          diagnostic.code === 'Unsupported/NotYetWritten' && diagnostic.target === target,
      )
    );
  }

  /** The build's Error and Fatal diagnostics, in its order. */
  private listErrors(outcome: IBuildOutcome): IDiagnostic[] {
    return outcome.diagnostics.filter(
      ({ severity }) =>
        severity === DiagnosticSeverity.error || severity === DiagnosticSeverity.fatal,
    );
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
   * Runs the driver's compile command in the fixture root, on the executable its toolchain resolves
   * to through `IToolchain`, under the check timeout.
   *
   * @throws ToolchainNotFoundException when the compile's toolchain is not installed.
   * @throws ConformanceStoppedException when the compile is refused because stainlex is stopping.
   * @throws ConformanceFixtureBuildException with the compile's output excerpt when it fails.
   * @remarks
   * The compile inherits stainlex's environment on purpose, as a check command does: the compiler
   * is a toolchain, and only the driver run is isolated (D70 layer 4).
   */
  private async compileDriver(
    driver: IConformanceDriver,
    fixture: string,
    fixtureRoot: string,
  ): Promise<void> {
    const resolveInstalled = (specifier: string): string =>
      this.parts.resolveInstalledPath(driver.target, specifier);
    const compileCommand = driver.compileCommand(resolveInstalled);
    if (compileCommand === null) {
      return;
    }
    const { command, toolchain, args } = compileCommand;
    // A Node package's bin is resolved from stainlex's own installation; any other toolchain's
    // executable takes the arguments alone, as a check command's does.
    const binArgs = toolchain === ToolchainKind.nodePackage ? [resolveInstalled(command)] : [];
    const outcome = await this.parts.runChildProcess({
      command: this.parts.toolchain.resolve(toolchain),
      args: [...binArgs, ...args],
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
      throw ConformanceFixtureBuildException.fromCompileOutcome(fixture, outcome);
    }
  }

  /**
   * Why a fixture's build failed: its first Error or Fatal, else the deliberate failure the run
   * ended on, else that it stopped before the SDK model.
   */
  private describeBuildFailure(outcome: IBuildOutcome): string {
    const [firstError] = this.listErrors(outcome);
    if (firstError !== undefined) {
      return `${firstError.code}: ${firstError.message}`;
    }
    return outcome.error?.message ?? 'the build stopped before the SDK model was built';
  }
}
