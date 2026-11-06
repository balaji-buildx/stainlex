import type { Ajv, ValidateFunction } from 'ajv';

import { fixtureHostSuffix, scenarioTimeoutMs } from '../constants/conformance-run.constant.js';
import { responseSettleTimeoutMs } from '../constants/gap-tolerance.constant.js';
import { ScenarioInvalidException } from '../exceptions/scenario-invalid.exception.js';
import type { IDriverReport } from '../interfaces/i-driver-report.js';
import type { IDriverRunOutcome } from '../interfaces/i-driver-run-outcome.js';
import type { IDriverRunRequest } from '../interfaces/i-driver-run-request.js';
import type { ILoadedScenario } from '../interfaces/i-loaded-scenario.js';
import type { IScenarioExpectation } from '../interfaces/i-scenario-expectation.js';
import type { IScenarioResult } from '../interfaces/i-scenario-result.js';
import type { IScenarioRunContext } from '../interfaces/i-scenario-run-context.js';
import type { IScriptedServerHandle } from '../interfaces/i-scripted-server-handle.js';
import type { IDriverRunner } from '../ports/driver-runner.port.js';
import type { IScriptedServer } from '../ports/scripted-server.port.js';
import { driverReportSchema } from '../schemas/driver-report.schema.js';
import type { RequestLogComparisonService } from './request-log-comparison.service.js';

/**
 * Runs one conformance scenario against one target's driver and decides whether it passed (F20, D70).
 *
 * @remarks
 * In order:
 * 1. A divergence that names the target being run is refused: selecting one by edition lands with
 *    the first target that has one, so in M2a it would be silently ignored (P1).
 * 2. The scripted server starts with the scenario's routes.
 * 3. The driver runs once, with the run key `<row>--<id>`. The client options and calls pass through
 *    unmapped, by neutral name (D77), and the environment is exactly `client.env`.
 * 4. The server stops in a `finally`, so a runner that throws never leaks a listening port. The throw
 *    propagates: it means the runner itself failed, which is a harness fault, not a scenario failure.
 * 5. A driver that timed out, exited non-zero, wrote no report or wrote one that fails
 *    `driverReportSchema` fails the scenario with one failure quoting its output excerpt; the request
 *    log is not compared, because there is no trustworthy report to compare it with.
 * 6. Otherwise, the failures are the {@link RequestLogComparisonService}'s.
 */
export class ScenarioRunService {
  private readonly isDriverReport: ValidateFunction<IDriverReport>;

  /**
   * @param scriptedServer - starts the server each scenario's calls run against.
   * @param driverRunner - runs the target's driver.
   * @param requestLogComparisonService - compares the server's log and the report with the
   *   expectation.
   * @param ajv - the package's Ajv instance; the report schema is compiled once, here.
   */
  constructor(
    private readonly scriptedServer: IScriptedServer,
    private readonly driverRunner: IDriverRunner,
    private readonly requestLogComparisonService: RequestLogComparisonService,
    ajv: Ajv,
  ) {
    this.isDriverReport = ajv.compile<IDriverReport>(driverReportSchema);
  }

  /**
   * Runs one scenario.
   *
   * @param loaded - the scenario, as the loader returned it.
   * @param context - the target, its built fixture and its driver's run command.
   * @returns whether the scenario passed, and one sentence per failure.
   * @throws ScenarioInvalidException when a divergence names `context.target`, before the server
   *   starts.
   */
  async run(loaded: ILoadedScenario, context: IScenarioRunContext): Promise<IScenarioResult> {
    this.assertNoDivergence(loaded, context.target);
    const { scenario } = loaded;
    const handle = await this.scriptedServer.start(scenario.routes);
    let failures: string[];
    try {
      const outcome = await this.driverRunner.run(this.toRunRequest(loaded, context, handle));
      const report = this.readReport(outcome);
      failures = await this.compareSettledLog(handle, scenario.expect, report);
    } finally {
      await handle.stop();
    }
    const { id, row } = loaded;
    return { id, fixture: scenario.fixture, row, isPassed: failures.length === 0, failures };
  }

  /**
   * Waits for the server's chunked responses to log their end, then compares the log.
   *
   * @remarks
   * The wait comes first so a response closing a moment after the driver exited is never read as
   * `null` (D68 band). A response still open at the band is a failure of its own, never a pass.
   *
   * @param handle - the running server.
   * @param expectation - what the scenario expects.
   * @param report - the validated driver report, or the one failure that says why there is none.
   * @returns one sentence per failure.
   */
  private async compareSettledLog(
    handle: IScriptedServerHandle,
    expectation: IScenarioExpectation,
    report: IDriverReport | string,
  ): Promise<string[]> {
    const isSettled = await handle.settle(responseSettleTimeoutMs);
    if (typeof report === 'string') {
      return [report];
    }
    const failures = this.requestLogComparisonService.compare(
      expectation,
      handle.listRecordedRequests(),
      report,
    );
    if (!isSettled) {
      failures.push(
        `a response did not settle within ${responseSettleTimeoutMs} ms of the driver exiting`,
      );
    }
    return failures;
  }

  /** Refuses a divergence for the target being run; M2a selects none (F20 policy rule 2). */
  private assertNoDivergence(loaded: ILoadedScenario, target: string): void {
    const divergenceIndex = loaded.scenario.divergences.findIndex(
      (divergence) => divergence.target === target,
    );
    if (divergenceIndex !== -1) {
      throw new ScenarioInvalidException(
        { file: loaded.path, line: 1, column: 1 },
        `divergence ${divergenceIndex} names the target '${target}', and no divergence is run yet`,
      );
    }
  }

  /** The driver run for one scenario: its input, unmapped, and its exact environment. */
  private toRunRequest(
    loaded: ILoadedScenario,
    context: IScenarioRunContext,
    handle: IScriptedServerHandle,
  ): IDriverRunRequest {
    const { client, calls } = loaded.scenario;
    return {
      directory: context.fixtureDirectory,
      runKey: `${loaded.row}--${loaded.id}`,
      command: context.runCommand,
      executable: context.executable,
      input: {
        serverOrigin: handle.origin,
        fixtureHostSuffix,
        clientOptions: client.options ?? {},
        calls,
      },
      environment: client.env ?? {},
      timeoutMs: scenarioTimeoutMs,
    };
  }

  /**
   * The validated report, or the one failure that says why there is none, quoting the excerpt.
   *
   * @remarks
   * The time limit is checked first: a killed driver also has no exit code and usually no report. A
   * `null` exit code otherwise means a signal killed the driver or it never started.
   */
  private readReport(outcome: IDriverRunOutcome): IDriverReport | string {
    const { reportText, exitCode } = outcome;
    let reason: string;
    if (outcome.isTimedOut) {
      reason = `driver timed out after ${scenarioTimeoutMs} ms`;
    } else if (exitCode === null) {
      reason = 'driver did not exit normally';
    } else if (exitCode !== 0) {
      reason = `driver exited with code ${exitCode}`;
    } else if (reportText === null) {
      reason = 'driver wrote no report';
    } else {
      const report = this.parseReport(reportText);
      if (typeof report !== 'string') {
        return report;
      }
      reason = `invalid driver report: ${report}`;
    }
    return `${reason}; driver output: ${outcome.outputExcerpt}`;
  }

  /** The report text, parsed and checked against `driverReportSchema`, or what is wrong with it. */
  private parseReport(reportText: string): IDriverReport | string {
    let parsed: unknown;
    try {
      parsed = JSON.parse(reportText);
    } catch {
      return 'not JSON';
    }
    if (this.isDriverReport(parsed)) {
      return parsed;
    }
    const [firstError] = this.isDriverReport.errors ?? [];
    if (firstError === undefined) {
      return '/ is not a driver report';
    }
    const path = firstError.instancePath === '' ? '/' : firstError.instancePath;
    return `${path} ${firstError.message ?? 'is not valid'}`;
  }
}
