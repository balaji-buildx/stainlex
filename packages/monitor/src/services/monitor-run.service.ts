import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { Ajv } from 'ajv';

import { defaultStepTimeoutMs } from '../constants/monitor-defaults.constant.js';
import { MonitorCheckStatus } from '../enums/monitor-check-status.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { IMonitorCheckResult } from '../interfaces/i-monitor-check-result.js';
import type { IMonitorEnvironmentConfig } from '../interfaces/i-monitor-environment-config.js';
import type { IMonitorRunClocks } from '../interfaces/i-monitor-run-clocks.js';
import type { IMonitorRunReport } from '../interfaces/i-monitor-run-report.js';
import type { IMonitorRunRequest } from '../interfaces/i-monitor-run-request.js';
import type { IMonitorStepResult } from '../interfaces/i-monitor-step-result.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import type { IVariableScope } from '../interfaces/i-variable-scope.js';
import type { CheckFileLoaderService } from './check-file-loader.service.js';
import type { SecretRedactionService } from './secret-redaction.service.js';
import type { StepExecutorService } from './step-executor.service.js';

/** The report's label when `--label` is not given. */
const defaultRunLabel = 'monitor';

/**
 * Runs the selected checks once (F48, design §5): the walking skeleton, which task 936 completes.
 *
 * @remarks
 * Built now: load, select by name, the environment's base URL, variables and headers, the run's redaction set, one
 * attempt per check through `StepExecutorService`, and the report. Not built yet, each owned by a later task: the
 * SDK model, `--due`, retries and the 10-minute limit, state and transitions, and Slack.
 */
export class MonitorRunService {
  /**
   * @param loader - reads the check files.
   * @param executor - runs each step.
   * @param redaction - builds the run's redaction set.
   * @param clocks - stamp the report and time each check.
   */
  constructor(
    private readonly loader: CheckFileLoaderService,
    private readonly executor: StepExecutorService,
    private readonly redaction: SecretRedactionService,
    private readonly clocks: IMonitorRunClocks,
  ) {}

  /**
   * Runs the selected checks once.
   *
   * @param request - the checks, the directory, the environment and the label.
   * @returns the run's report; a failed check is a result in it, never a rejection.
   */
  async run(request: IMonitorRunRequest): Promise<IMonitorRunReport> {
    const startedAt = this.clocks.clock.now().toISOString();
    const load = this.loader.load(request.checkDirectory);
    const selected = load.checks.filter(
      (check) => request.names.length === 0 || request.names.includes(check.file.name),
    );
    const signal = new AbortController().signal;
    const checks: IMonitorCheckResult[] = [];
    for (const check of selected) {
      const environment = load.environments?.environments[this.pickEnvironmentName(check, request)];
      checks.push(await this.runCheck(check, request, environment, signal));
    }
    checks.sort((a, b) => a.name.localeCompare(b.name));
    return {
      schemaVersion: 1,
      label: request.label ?? defaultRunLabel,
      startedAt,
      finishedAt: this.clocks.clock.now().toISOString(),
      isFailing:
        checks.some((check) => check.status !== MonitorCheckStatus.passed) ||
        load.diagnostics.some((finding) => finding.severity === DiagnosticSeverity.error),
      checks,
      notifications: [],
      diagnostics: load.diagnostics,
    };
  }

  /** The environment: `--environment`, else the check's own, else none (design §5 step 3). */
  private pickEnvironmentName(check: ILoadedCheck, request: IMonitorRunRequest): string {
    return request.environmentName ?? check.file.environment ?? '';
  }

  /** Runs one check: one attempt, its steps in order, stopping at the first that fails. */
  private async runCheck(
    check: ILoadedCheck,
    request: IMonitorRunRequest,
    environment: IMonitorEnvironmentConfig | undefined,
    signal: AbortSignal,
  ): Promise<IMonitorCheckResult> {
    const startedMs = this.clocks.monotonicClock.nowMs();
    const context = this.buildStepContext(check, request, environment);
    const steps = await this.runSteps(check, context, signal);
    const isPassing = steps.every((step) => step.status === MonitorStepStatus.passed);
    return {
      name: check.file.name,
      file: check.path,
      status: isPassing ? MonitorCheckStatus.passed : MonitorCheckStatus.failed,
      attempts: 1,
      maxAttempts: 1,
      durationMs: this.clocks.monotonicClock.nowMs() - startedMs,
      steps,
      recovered: false,
      missedRuns: 0,
      overlapSkipped: 0,
    };
  }

  /** The variables, base URL, headers and redaction set every step of the check starts from. */
  private buildStepContext(
    check: ILoadedCheck,
    request: IMonitorRunRequest,
    environment: IMonitorEnvironmentConfig | undefined,
  ): IStepContext {
    const baseUrl = environment?.baseUrl ?? null;
    return {
      scope: this.buildScope(check, request, environment, baseUrl),
      baseUrl,
      environmentHeaders: environment?.headers ?? {},
      defaultTimeoutMs: check.file.timeoutMs ?? defaultStepTimeoutMs,
      redactionSet: this.redaction.buildRedactionSet(request.environment, check.environmentNames),
      apiModel: null,
      ajv: new Ajv(),
      schemaCache: new Map(),
    };
  }

  /** The variable sources of a check, lowest precedence first (design §5 step 5). */
  private buildScope(
    check: ILoadedCheck,
    request: IMonitorRunRequest,
    environment: IMonitorEnvironmentConfig | undefined,
    baseUrl: string | null,
  ): IVariableScope {
    return {
      builtIns: baseUrl === null ? {} : { baseUrl },
      environmentVariables: environment?.variables ?? {},
      checkVariables: check.file.variables ?? {},
      extracted: {},
      environment: request.environment,
    };
  }

  /** Runs the steps in order; the first failure leaves the rest `notRun`. */
  private async runSteps(
    check: ILoadedCheck,
    context: IStepContext,
    signal: AbortSignal,
  ): Promise<IMonitorStepResult[]> {
    const results: IMonitorStepResult[] = [];
    let extracted: Readonly<Record<string, string>> = {};
    for (const step of check.steps) {
      if (results.some((result) => result.status === MonitorStepStatus.failed)) {
        results.push(this.toNotRunResult(step.index, step.label));
        continue;
      }
      const execution = await this.executor.execute(
        step,
        { ...context, scope: { ...context.scope, extracted } },
        signal,
      );
      extracted = { ...extracted, ...execution.extracted };
      results.push(execution.result);
    }
    return results;
  }

  /** The result of a step the attempt never reached. */
  private toNotRunResult(index: number, label: string): IMonitorStepResult {
    return {
      index,
      label,
      status: MonitorStepStatus.notRun,
      failure: null,
      request: null,
      response: null,
      assertions: [],
      extracted: [],
    };
  }
}
