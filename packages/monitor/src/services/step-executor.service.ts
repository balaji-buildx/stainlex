import { CallStepInvalidException } from '../exceptions/call-step-invalid.exception.js';
import { OperationUnknownException } from '../exceptions/operation-unknown.exception.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IBuiltRequest } from '../interfaces/i-built-request.js';
import type { ILoadedStep } from '../interfaces/i-loaded-step.js';
import type { IMonitorHttpRequest } from '../interfaces/i-monitor-http-request.js';
import type { IMonitorRequestConfig } from '../interfaces/i-monitor-request-config.js';
import type { IMonitorStepFailure } from '../interfaces/i-monitor-step-failure.js';
import type { IMonitorStepResult } from '../interfaces/i-monitor-step-result.js';
import type { IOperationReference } from '../interfaces/i-operation-reference.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import type { IStepExecution } from '../interfaces/i-step-execution.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';
import type { ITimer } from '../ports/timer.port.js';
import { DurationParserService } from './duration-parser.service.js';
import { OperationLookupService } from './operation-lookup.service.js';
import { OperationRequestService } from './operation-request.service.js';
import { OperationMatchService } from './operation-match.service.js';
import { RequestBuilderService } from './request-builder.service.js';
import { StepEvidenceService } from './step-evidence.service.js';

/**
 * Runs one step of a check (F48, design §5 step 5): the `before` script hook, then a request, a `call` or a
 * pause, then the `after` script hook.
 *
 * @remarks
 * A request step builds the request (an unresolved `{{x}}` fails it as `unresolvedVariable` before anything is
 * sent), sends it with the step's timeout, extracts, then evaluates every assertion. The step fails when the
 * exchange failed, an extraction found nothing, or any assertion failed.
 */
export class StepExecutorService {
  private readonly durations = new DurationParserService();

  private readonly lookup = new OperationLookupService();

  private readonly operations = new OperationRequestService(this.lookup);

  private readonly matcher = new OperationMatchService();

  constructor(
    private readonly http: IHttpRequester,
    private readonly timer: ITimer,
    private readonly builder: RequestBuilderService = new RequestBuilderService(),
    private readonly evidence: StepEvidenceService = new StepEvidenceService(),
  ) {}

  /**
   * Runs one step.
   *
   * @param step - the loaded step.
   * @param context - the attempt's variables, base URL, headers, timeout and redaction set.
   * @param signal - aborts the exchange or the pause.
   * @returns the step's result, the values it extracted and its exchange.
   * @throws JsonPathUnsupportedException when an assertion or extraction path is outside the subset.
   */
  async execute(
    step: ILoadedStep,
    context: IStepContext,
    signal: AbortSignal,
  ): Promise<IStepExecution> {
    await this.beforeScript(step, context);
    const execution = await this.run(step, context, signal);
    await this.afterScript(step, context, execution);
    return execution;
  }

  /** The `before` script hook. NOT YET BUILT: task 959 runs `scripts.before` here; until then it does nothing. */
  private beforeScript(step: ILoadedStep, context: IStepContext): Promise<void> {
    return Promise.resolve(void [step, context]);
  }

  /** The `after` script hook. NOT YET BUILT: task 959 runs `scripts.after` here; until then it does nothing. */
  private afterScript(
    step: ILoadedStep,
    context: IStepContext,
    execution: IStepExecution,
  ): Promise<void> {
    return Promise.resolve(void [step, context, execution]);
  }

  /** The step's own work: a request, a `call` or a pause. */
  private run(
    step: ILoadedStep,
    context: IStepContext,
    signal: AbortSignal,
  ): Promise<IStepExecution> {
    const { request, pause } = step.config;
    if (request !== undefined) {
      return this.runRequest(step, request, context, signal);
    }
    if (pause !== undefined) {
      return this.runPause(step, pause, signal);
    }
    return this.runCall(step, context, signal);
  }

  /** Builds, sends, extracts and asserts one request step. */
  private async runRequest(
    step: ILoadedStep,
    config: IMonitorRequestConfig,
    context: IStepContext,
    signal: AbortSignal,
  ): Promise<IStepExecution> {
    return this.sendBuilt(step, await this.builder.build(config, context), context, signal);
  }

  /** Sends a built request, then extracts and asserts; an unresolved name fails the step before anything is sent. */
  private async sendBuilt(
    step: ILoadedStep,
    built: IBuiltRequest,
    context: IStepContext,
    signal: AbortSignal,
  ): Promise<IStepExecution> {
    if (built.request === null) {
      return this.failed(step, {
        kind: MonitorFailureKind.unresolvedVariable,
        reason: `no value for ${built.unresolvedNames.join(', ')}`,
      });
    }
    const request = { ...built.request, timeoutMs: step.timeoutMs };
    const exchange = await this.http.send(request, signal);
    const requestSummary = this.evidence.summarizeRequest(request, context.redactionSet);
    if (exchange.failure !== null) {
      return this.failed(step, exchange.failure, requestSummary);
    }
    const operation = built.operation ?? this.matchOperation(request, context);
    const assessment = this.evidence.assess(step.config, exchange, context, operation);
    const hasFailedAssertion = assessment.assertions.some(
      (assertion) => assertion.status === MonitorStepStatus.failed,
    );
    return {
      result: this.result(step, {
        status:
          assessment.failure === null && !hasFailedAssertion
            ? MonitorStepStatus.passed
            : MonitorStepStatus.failed,
        failure: assessment.failure,
        request: requestSummary,
        response: this.evidence.summarizeResponse(exchange, context.redactionSet),
        assertions: assessment.assertions,
        extracted: Object.keys(assessment.extracted),
      }),
      extracted: assessment.extracted,
      diagnostics: assessment.diagnostics,
      exchange,
    };
  }

  /** Waits on the timer for `pause`; the check-file schema bounds it to `1s`..`180s`. */
  private async runPause(
    step: ILoadedStep,
    pause: string,
    signal: AbortSignal,
  ): Promise<IStepExecution> {
    await this.timer.wait(this.durations.parse(pause) ?? 0, signal);
    return {
      result: this.result(step, { status: MonitorStepStatus.passed }),
      extracted: {},
      diagnostics: [],
      exchange: null,
    };
  }

  /**
   * The `call` branch: finds the SDK method, builds its request from the model and sends it like a request step.
   * The step keeps the method's {@link IOperationReference} for the response-schema check.
   */
  private async runCall(
    step: ILoadedStep,
    context: IStepContext,
    signal: AbortSignal,
  ): Promise<IStepExecution> {
    const { call, with: args } = step.config;
    if (call === undefined || context.apiModel === null) {
      return this.failed(step, {
        kind: MonitorFailureKind.configuration,
        reason: 'a call step needs the SDK model, which could not be loaded',
      });
    }
    try {
      const operation = {
        specPointer: this.lookup.requireMethod(context.apiModel.model, call).specPointer,
      };
      const built = {
        ...this.operations.build(call, args ?? {}, context.apiModel, context),
        operation,
      };
      return { ...(await this.sendBuilt(step, built, context, signal)), operation };
    } catch (error) {
      if (error instanceof OperationUnknownException || error instanceof CallStepInvalidException) {
        return this.failed(step, { kind: MonitorFailureKind.configuration, reason: error.message });
      }
      throw error;
    }
  }

  /**
   * The spec operation a request step belongs to, from its method and its path with the base URL removed; `null`
   * when there is no SDK model or no path template matches.
   */
  private matchOperation(
    request: IMonitorHttpRequest,
    context: IStepContext,
  ): IOperationReference | null {
    if (context.apiModel === null) {
      return null;
    }
    const prefix =
      context.baseUrl === null ? '' : new URL(context.baseUrl).pathname.replace(/\/+$/u, '');
    const { pathname } = new URL(request.url);
    const path = pathname.startsWith(`${prefix}/`) ? pathname.slice(prefix.length) : pathname;
    return this.matcher.match(context.apiModel.spec, request.method, path);
  }

  /** A failed step that got no response. */
  private failed(
    step: ILoadedStep,
    failure: IMonitorStepFailure,
    request: IMonitorStepResult['request'] = null,
  ): IStepExecution {
    return {
      result: this.result(step, { status: MonitorStepStatus.failed, failure, request }),
      extracted: {},
      diagnostics: [],
      exchange: null,
    };
  }

  /** A step result with the fields a pause or a failure leaves empty filled in. */
  private result(step: ILoadedStep, fields: Partial<IMonitorStepResult>): IMonitorStepResult {
    return {
      index: step.index,
      label: step.label,
      status: MonitorStepStatus.passed,
      failure: null,
      request: null,
      response: null,
      assertions: [],
      extracted: [],
      ...fields,
    };
  }
}
