import {
  defaultBuildVariant,
  findTargetException,
  type ILoadedScenario,
  type IScenarioResult,
  type ITargetException,
  ScenarioOutcomeKind,
  TargetExceptionKind,
} from '@stainlex/conformance';

/**
 * Applies a scenario's `targetExceptions` to one target's conformance run (F20, M5 task 401).
 *
 * @remarks
 * - Every decision reads the exception that holds for the run's target under its build variant
 *   (`findTargetException`). Until the driver port v2 (task 402) lists build variants, every run
 *   builds under `defaultBuildVariant`.
 * - `notApplicable`: the scenario is not run, and its fixture is not built when every selected
 *   scenario on it is `notApplicable`.
 * - `notWritten`: the fixture is built. A build refused with `Unsupported/NotYetWritten` reports
 *   `notWritten`; a built fixture runs, and a scenario that then passes fails with
 *   `Conformance/ExceptionNowPasses`, so a stale exception cannot linger.
 */
export class TargetExceptionService {
  /**
   * Whether a fixture is left unbuilt: every selected scenario on it is `notApplicable`.
   *
   * @param scenariosOnFixture - the selected scenarios that name the fixture.
   * @param target - the target being run.
   */
  isFixtureSkipped(scenariosOnFixture: readonly ILoadedScenario[], target: string): boolean {
    return scenariosOnFixture.every(
      (loaded) => this.findException(loaded, target)?.kind === TargetExceptionKind.notApplicable,
    );
  }

  /**
   * Whether a refused build of a fixture is expected: a selected scenario on it is `notWritten`.
   *
   * @param scenariosOnFixture - the selected scenarios that name the fixture.
   * @param target - the target being run.
   */
  isRefusalExpected(scenariosOnFixture: readonly ILoadedScenario[], target: string): boolean {
    return scenariosOnFixture.some(
      (loaded) => this.findException(loaded, target)?.kind === TargetExceptionKind.notWritten,
    );
  }

  /**
   * The result of a scenario that is not run, or `null` when it runs.
   *
   * @param loaded - the scenario.
   * @param target - the target being run.
   * @param isFixtureRefused - whether its fixture's build was refused.
   * @returns `notApplicable` for a `notApplicable` scenario; `notWritten` for any other on a refused
   *   fixture, which the loader's isolation audit guarantees holds an exception; else `null`.
   */
  toExceptedResult(
    loaded: ILoadedScenario,
    target: string,
    isFixtureRefused: boolean,
  ): IScenarioResult | null {
    const isNotApplicable =
      this.findException(loaded, target)?.kind === TargetExceptionKind.notApplicable;
    if (isNotApplicable) {
      return this.toResult(loaded, ScenarioOutcomeKind.notApplicable, []);
    }
    return isFixtureRefused ? this.toResult(loaded, ScenarioOutcomeKind.notWritten, []) : null;
  }

  /**
   * A run scenario's result, failed with `Conformance/ExceptionNowPasses` when it holds a
   * `notWritten` exception for the target and still did not fail.
   *
   * @param result - what the scenario run returned.
   * @param loaded - the scenario.
   * @param target - the target being run.
   * @returns `result` unchanged, or the failed result naming the stale exception.
   */
  checkStaleException(
    result: IScenarioResult,
    loaded: ILoadedScenario,
    target: string,
  ): IScenarioResult {
    const exception = this.findException(loaded, target);
    if (exception?.kind !== TargetExceptionKind.notWritten) {
      return result;
    }
    if (result.outcome === ScenarioOutcomeKind.fail) {
      return result;
    }
    const failure = `Conformance/ExceptionNowPasses: the scenario's fixture builds and the scenario passes for '${target}', so its notWritten exception (owner ${exception.owner}, '${exception.reason}') is stale; remove it`;
    return this.toResult(loaded, ScenarioOutcomeKind.fail, [failure]);
  }

  /** The exception that holds for the target under the run's build variant. */
  private findException(loaded: ILoadedScenario, target: string): ITargetException | undefined {
    return findTargetException(loaded.scenario, target, defaultBuildVariant);
  }

  /** A result with the outcome and failures given. */
  private toResult(
    loaded: ILoadedScenario,
    outcome: ScenarioOutcomeKind,
    failures: string[],
  ): IScenarioResult {
    return { id: loaded.id, fixture: loaded.scenario.fixture, row: loaded.row, outcome, failures };
  }
}
