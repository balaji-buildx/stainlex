import { DomainException, type IDiagnostic, type IDiagnosticsModule } from '@stainlex/diagnostics';

import { ActionExitCode } from '../enums/action-exit-code.enum.js';
import type { ActionMode } from '../enums/action-mode.enum.js';
import { ActionModeNotYetAvailableException } from '../exceptions/action-mode-not-yet-available.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import type { ActionInputService } from './action-input.service.js';
import type { ActionReporterService } from './action-reporter.service.js';

/**
 * Runs the action once: picks the mode, reads the inputs, runs the mode and decides the exit code
 * from `fail_on` (F40; M6 design §3.2.9).
 */
export class ActionProgramService {
  /**
   * @param actionInputService - reads the mode and the inputs.
   * @param diagnosticsModule - the collector and the `--fail-on` policy.
   * @param reporter - the action's only writer to stdout and stderr.
   * @param modeRunners - the runner of each mode that has landed; a mode with none is refused.
   */
  constructor(
    private readonly actionInputService: ActionInputService,
    private readonly diagnosticsModule: IDiagnosticsModule,
    private readonly reporter: ActionReporterService,
    private readonly modeRunners: ReadonlyMap<ActionMode, IActionModeRunner>,
  ) {}

  /**
   * Runs the action.
   *
   * @param entryPath - the script Node was started with; its directory names the mode.
   * @param environment - the process environment, which carries the `INPUT_*` variables.
   * @returns `1` when a diagnostic is at or above `fail_on` (the CLI's `--fail-on` policy), else
   *   `0`; a deliberate failure's own exit code; `3` for anything else.
   */
  async run(entryPath: string, environment: NodeJS.ProcessEnv): Promise<ActionExitCode> {
    try {
      const mode = this.actionInputService.resolveMode(entryPath);
      const inputs = this.actionInputService.readInputs(environment);
      const runner = this.modeRunners.get(mode);
      if (runner === undefined) {
        throw new ActionModeNotYetAvailableException(mode);
      }
      const outcome = await runner.run(inputs, environment);
      const ordered = this.reportDiagnostics(inputs, mode, outcome);
      if (outcome.error !== null) {
        throw outcome.error;
      }
      return this.diagnosticsModule.failOnPolicyService.isFailing(ordered, inputs.failOn)
        ? ActionExitCode.failed
        : ActionExitCode.success;
    } catch (error) {
      this.reporter.reportError(error);
      return this.resolveErrorExitCode(error);
    }
  }

  /**
   * Orders and prints the run's diagnostics, the input Notes among them, so they are shown even
   * when the run then failed.
   */
  private reportDiagnostics(
    inputs: IActionInputs,
    mode: ActionMode,
    outcome: IActionModeOutcome,
  ): readonly IDiagnostic[] {
    const collector = this.diagnosticsModule.createCollector();
    [...this.actionInputService.toInputNotes(inputs, mode), ...outcome.diagnostics].forEach(
      (diagnostic) => collector.add(diagnostic),
    );
    const ordered = collector.list();
    this.reporter.reportDiagnostics(ordered);
    return ordered;
  }

  private resolveErrorExitCode(error: unknown): ActionExitCode {
    if (error instanceof DomainException) {
      return error.exitCode === 1 ? ActionExitCode.failed : ActionExitCode.usage;
    }
    return ActionExitCode.internal;
  }
}
