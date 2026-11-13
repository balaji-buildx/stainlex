import {
  findTargetException,
  type ILoadedScenario,
  type IScenarioResult,
  ScenarioOutcomeKind,
  TargetExceptionKind,
} from '@stainlex/conformance';

/**
 * Applies a scenario's `targetExceptions` to one target's conformance run (F20, M5 task 401).
 *
 * @remarks
 * - Every decision reads the exception that holds for the run's target under the build variant the
 *   fixture is built under (`findTargetException`), one of the driver's `buildVariants` (task 402).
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
   * @param buildVariant - the build variant the fixture would be built under.
   */
  isFixtureSkipped(
    scenariosOnFixture: readonly ILoadedScenario[],
    target: string,
    buildVariant: string,
  ): boolean {
    return scenariosOnFixture.every(
      (loaded) =>
        findTargetException(loaded.scenario, target, buildVariant)?.kind ===
        TargetExceptionKind.notApplicable,
    );
  }

  /**
   * Whether a refused build of a fixture is expected: a selected scenario on it is `notWritten`.
   *
   * @param scenariosOnFixture - the selected scenarios that name the fixture.
   * @param target - the target being run.
   * @param buildVariant - the build variant the fixture is built under.
   */
  isRefusalExpected(
    scenariosOnFixture: readonly ILoadedScenario[],
    target: string,
    buildVariant: string,
  ): boolean {
    return scenariosOnFixture.some(
      (loaded) =>
        findTargetException(loaded.scenario, target, buildVariant)?.kind ===
        TargetExceptionKind.notWritten,
    );
  }

  /**
   * The result of a scenario that is not run, or `null` when it runs.
   *
   * @param loaded - the scenario.
   * @param target - the target being run.
   * @param buildVariant - the build variant its fixture was built under.
   * @param isFixtureRefused - whether its fixture's build was refused.
   * @returns `notApplicable` for a `notApplicable` scenario; `notWritten` for any other on a refused
   *   fixture, which the loader's isolation audit guarantees holds an exception; else `null`.
   */
  toExceptedResult(
    loaded: ILoadedScenario,
    target: string,
    buildVariant: string,
    isFixtureRefused: boolean,
  ): IScenarioResult | null {
    const isNotApplicable =
      findTargetException(loaded.scenario, target, buildVariant)?.kind ===
      TargetExceptionKind.notApplicable;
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
   * @param buildVariant - the build variant its fixture was built under.
   * @returns `result` unchanged, or the failed result naming the stale exception.
   */
  failStaleException(
    result: IScenarioResult,
    loaded: ILoadedScenario,
    target: string,
    buildVariant: string,
  ): IScenarioResult {
    const exception = findTargetException(loaded.scenario, target, buildVariant);
    if (exception?.kind !== TargetExceptionKind.notWritten) {
      return result;
    }
    if (result.outcome === ScenarioOutcomeKind.fail) {
      return result;
    }
    const failure = `Conformance/ExceptionNowPasses: the scenario's fixture builds and the scenario passes for '${target}', so its notWritten exception (owner ${exception.owner}, '${exception.reason}') is stale; remove it`;
    return this.toResult(loaded, ScenarioOutcomeKind.fail, [failure]);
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
