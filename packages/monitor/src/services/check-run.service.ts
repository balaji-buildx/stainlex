import type { IMonotonicClock } from '@stainlex/conformance';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import {
  checkTimeLimitMs,
  defaultStepTimeoutMs,
  retryDelayMs,
} from '../constants/monitor-defaults.constant.js';
import { MonitorCheckStatus } from '../enums/monitor-check-status.enum.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { ICheckAttempt } from '../interfaces/i-check-attempt.js';
import type { ICheckExecution } from '../interfaces/i-check-execution.js';
import type { ICheckRunContext } from '../interfaces/i-check-run-context.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { ILoadedStep } from '../interfaces/i-loaded-step.js';
import type { IMonitorCheckResult } from '../interfaces/i-monitor-check-result.js';
import type { IMonitorStepResult } from '../interfaces/i-monitor-step-result.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import type { ITimer } from '../ports/timer.port.js';
import type { StepExecutorService } from './step-executor.service.js';

/** The reason a step that starts after the check's limit fails with. */
const checkTimeoutReason = 'the check ran past its 10-minute limit';

/**
 * Runs one check (F48, design §5 step 5): its attempts and retries, each attempt's steps in order, within the
 * check's 10-minute limit.
 */
export class CheckRunService {
  /**
   * @param executor - runs each step.
   * @param timer - waits between two attempts.
   * @param monotonicClock - measures the check against its limit.
   */
  constructor(
    private readonly executor: StepExecutorService,
    private readonly timer: ITimer,
    private readonly monotonicClock: IMonotonicClock,
  ) {}

  /**
   * Runs one check.
   *
   * @remarks
   * A check whose pre-flight raised an Error is `skipped` with no attempt. Otherwise a failed attempt is retried
   * from step 1 with fresh variables, up to `retries` times, 1 000 ms apart on the timer; the check passes when any
   * attempt passes. No attempt starts within 1 000 ms of the limit, a step that would start past it fails as
   * `checkTimeout`, and each step's timeout is cut to the time left. `recovered` and `missedRuns` stay `false` and
   * `0`: the run's transitions set them (appendix 2 §K.4).
   *
   * @param check - the loaded check.
   * @param context - the check's pre-flight, environment, SDK model and the run's Ajv and schema cache.
   * @param signal - aborts the step in flight and stops further attempts.
   * @returns the result, with the last attempt's steps, and the pre-flight's and last attempt's diagnostics.
   */
  async runCheck(
    check: ILoadedCheck,
    context: ICheckRunContext,
    signal: AbortSignal,
  ): Promise<ICheckExecution> {
    const startedMs = this.monotonicClock.nowMs();
    const maxAttempts = (check.file.retries ?? 0) + 1;
    const { diagnostics } = context.preflight;
    if (diagnostics.some(({ severity }) => severity === DiagnosticSeverity.error)) {
      const steps = check.steps.map((step) => this.toStepResult(step, MonitorStepStatus.skipped));
      return {
        result: this.toCheckResult(check, {
          status: MonitorCheckStatus.skipped,
          attempts: 0,
          maxAttempts,
          durationMs: this.monotonicClock.nowMs() - startedMs,
          steps,
        }),
        diagnostics,
      };
    }
    let attempt = await this.runAttempt(check, context, startedMs, signal);
    let attempts = 1;
    while (this.shouldRetry(attempt, attempts, maxAttempts, startedMs) && !signal.aborted) {
      await this.timer.wait(retryDelayMs, signal);
      attempt = await this.runAttempt(check, context, startedMs, signal);
      attempts += 1;
    }
    return {
      result: this.toCheckResult(check, {
        status: this.isPassing(attempt) ? MonitorCheckStatus.passed : MonitorCheckStatus.failed,
        attempts,
        maxAttempts,
        durationMs: this.monotonicClock.nowMs() - startedMs,
        steps: attempt.steps,
      }),
      diagnostics: [...diagnostics, ...attempt.diagnostics],
    };
  }

  /** Whether another attempt may start: the last one failed, attempts remain and the limit is not near. */
  private shouldRetry(
    attempt: ICheckAttempt,
    attempts: number,
    maxAttempts: number,
    startedMs: number,
  ): boolean {
    return (
      !this.isPassing(attempt) &&
      attempts < maxAttempts &&
      this.remainingMs(startedMs) > retryDelayMs
    );
  }

  /** Runs every step of one attempt from fresh variables; the first failure leaves the rest `notRun`. */
  private async runAttempt(
    check: ILoadedCheck,
    context: ICheckRunContext,
    startedMs: number,
    signal: AbortSignal,
  ): Promise<ICheckAttempt> {
    const stepContext = this.buildStepContext(check, context);
    const attempt: ICheckAttempt = { steps: [], diagnostics: [] };
    let extracted: Readonly<Record<string, string>> = {};
    for (const step of check.steps) {
      const remainingMs = this.remainingMs(startedMs);
      if (!this.isPassing(attempt)) {
        attempt.steps.push(this.toStepResult(step, MonitorStepStatus.notRun));
      } else if (remainingMs <= 0) {
        attempt.steps.push(this.toCheckTimeoutResult(step));
      } else {
        const execution = await this.executor.execute(
          { ...step, timeoutMs: Math.min(step.timeoutMs, remainingMs) },
          { ...stepContext, scope: { ...stepContext.scope, extracted } },
          signal,
        );
        extracted = { ...extracted, ...execution.extracted };
        attempt.steps.push(execution.result);
        attempt.diagnostics.push(...execution.diagnostics);
      }
    }
    return attempt;
  }

  /** Whether no step of the attempt so far has failed. */
  private isPassing(attempt: ICheckAttempt): boolean {
    return attempt.steps.every(({ status }) => status !== MonitorStepStatus.failed);
  }

  /** The milliseconds left of the check's limit. */
  private remainingMs(startedMs: number): number {
    return checkTimeLimitMs - (this.monotonicClock.nowMs() - startedMs);
  }

  /**
   * What every step of one attempt starts from: built-ins, then the environment's variables, then the check's
   * (design §5 step 5), with no extracted value yet.
   */
  private buildStepContext(check: ILoadedCheck, context: ICheckRunContext): IStepContext {
    const { baseUrl, redactionSet } = context.preflight;
    return {
      scope: {
        builtIns: baseUrl === null ? {} : { baseUrl },
        environmentVariables: context.environmentConfig?.variables ?? {},
        checkVariables: check.file.variables ?? {},
        extracted: {},
        environment: context.environment,
      },
      baseUrl,
      environmentHeaders: context.environmentConfig?.headers ?? {},
      defaultTimeoutMs: check.file.timeoutMs ?? defaultStepTimeoutMs,
      redactionSet,
      apiModel: context.apiModel,
      ajv: context.ajv,
      schemaCache: context.schemaCache,
    };
  }

  /** A step that would start past the check's limit. */
  private toCheckTimeoutResult(step: ILoadedStep): IMonitorStepResult {
    return {
      ...this.toStepResult(step, MonitorStepStatus.failed),
      failure: { kind: MonitorFailureKind.checkTimeout, reason: checkTimeoutReason },
    };
  }

  /** A step result with no evidence: one never run, or skipped with its check. */
  private toStepResult(step: ILoadedStep, status: MonitorStepStatus): IMonitorStepResult {
    return {
      index: step.index,
      label: step.label,
      status,
      failure: null,
      request: null,
      response: null,
      assertions: [],
      extracted: [],
    };
  }

  /** The check's result; the transition fields keep their defaults. */
  private toCheckResult(
    check: ILoadedCheck,
    fields: Pick<
      IMonitorCheckResult,
      'status' | 'attempts' | 'maxAttempts' | 'durationMs' | 'steps'
    >,
  ): IMonitorCheckResult {
    return {
      name: check.file.name,
      file: check.path,
      ...fields,
      recovered: false,
      missedRuns: 0,
      overlapSkipped: 0,
    };
  }
}
