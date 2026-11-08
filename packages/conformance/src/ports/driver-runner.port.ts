import type { IDriverRunOutcome } from '../interfaces/i-driver-run-outcome.js';
import type { IDriverRunRequest } from '../interfaces/i-driver-run-request.js';

/**
 * Runs a target's conformance driver for one scenario (F20, D70) (unconfirmed name).
 *
 * @remarks
 * A port so the scenario runner depends on what a driver run does, not on how a process is started.
 * Core's adapter, `ChildProcessDriverRunner`, binds it to `ChildProcessService.run()`, so the
 * conformance run adds no third spawn path. The runner writes `request.input` to an input file named
 * after `request.runKey`, appends that file and a report file to `request.command`'s arguments, as
 * `IConformanceDriver.runCommand` states, and reads the report back after the driver exits.
 */
export interface IDriverRunner {
  /**
   * Runs the driver once, to completion or its time limit.
   *
   * @param request - the command, its input, its exact environment and its time limit.
   * @returns how the run ended and the report text, unvalidated. A driver that fails (a time-out, a
   *   non-zero exit, a spawn failure, a missing report) is an outcome, never a rejection.
   * @throws only when the runner itself fails, such as an input file it cannot write. That is a
   *   harness fault, not a scenario failure, so the scenario run propagates it.
   */
  run(request: IDriverRunRequest): Promise<IDriverRunOutcome>;
}
