import { CallStepInvalidException } from '../exceptions/call-step-invalid.exception.js';
import { OperationUnknownException } from '../exceptions/operation-unknown.exception.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IBuiltRequest } from '../interfaces/i-built-request.js';
import type { ILoadedStep } from '../interfaces/i-loaded-step.js';
import type { IMonitorHttpRequest } from '../interfaces/i-monitor-http-request.js';
import type { IMonitorStepFailure } from '../interfaces/i-monitor-step-failure.js';
import type { IMonitorStepResult } from '../interfaces/i-monitor-step-result.js';
import type { IOperationReference } from '../interfaces/i-operation-reference.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import type { IStepExecution } from '../interfaces/i-step-execution.js';
import type { IStepScriptOutcome } from '../interfaces/i-step-script-outcome.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';
import type { IScriptSandbox } from '../ports/script-sandbox.port.js';
import type { ITimer } from '../ports/timer.port.js';
import { DurationParserService } from './duration-parser.service.js';
import { OperationLookupService } from './operation-lookup.service.js';
import { OperationRequestService } from './operation-request.service.js';
import type { SpecPointerService } from '@stainlex/openapi';
import { OperationMatchService } from './operation-match.service.js';
import { RequestBuilderService } from './request-builder.service.js';
import { StepEvidenceService } from './step-evidence.service.js';
import { StepScriptService } from './step-script.service.js';

/** What a step without a before or an after script contributes when the other one ran. */
const noScriptOutcome: IStepScriptOutcome = {
  setVariables: {},
  assertions: [],
  logLines: [],
  failure: null,
};

/**
 * Runs one step of a check (F48, design §5 step 5): the `before` script hook, then a request, a `call` or a
 * pause, then the `after` script hook.
 *
 * @remarks
 * A request step builds the request (an unresolved `{{x}}` fails it as `unresolvedVariable` before anything is
 * sent), sends it with the step's timeout, extracts, then evaluates every assertion. The step fails when the
 * exchange failed, an extraction found nothing, or any assertion failed.
 *
 * Scripts (task 959): the `before` script sees the request built from the current variables (a `{{name}}` it has
 * yet to set stays as written) and may set variables; the request is then rebuilt from them. Edits it makes to
 * `request` itself are not sent: only variables carry over. A `before` script that fails stops the step before
 * anything is sent. The `after` script runs when a response arrived, sees it with this step's extracted values, and
 * may set variables too. Script assertions join the step's (before's first, after's last), a failed one fails the
 * step, and log lines join the result; every script text is already redacted. Variables a script set reach later
 * steps like extracted values. A pause step sends nothing for a script to see, so a pause with `scripts` fails as
 * `configuration`.
 */
export class StepExecutorService {
  private readonly durations = new DurationParserService();

  private readonly lookup = new OperationLookupService();

  private readonly operations = new OperationRequestService(this.lookup);

  private readonly matcher: OperationMatchService;

  private readonly builder = new RequestBuilderService();

  private readonly evidence: StepEvidenceService;

  private readonly scripts: StepScriptService;

  /**
   * @param http - sends each request.
   * @param timer - waits out a pause.
   * @param sandbox - runs the step's before and after scripts.
   * @param pointers - the one shared pointer service the operation match and the schema check read the spec with.
   */
  constructor(
    private readonly http: IHttpRequester,
    private readonly timer: ITimer,
    sandbox: IScriptSandbox,
    pointers: SpecPointerService,
  ) {
    this.matcher = new OperationMatchService(pointers);
    this.evidence = new StepEvidenceService(pointers);
    this.scripts = new StepScriptService(sandbox);
  }

  /**
   * Runs one step.
   *
   * @param step - the loaded step.
   * @param context - the attempt's variables, base URL, headers, timeout, allowed hosts and redaction set.
   * @param signal - aborts the exchange or the pause.
   * @returns the step's result, the values it extracted or its scripts set, and its exchange.
   * @throws JsonPathUnsupportedException when an assertion or extraction path is outside the subset.
   */
  async execute(
    step: ILoadedStep,
    context: IStepContext,
    signal: AbortSignal,
  ): Promise<IStepExecution> {
    if (step.config.pause !== undefined && step.config.scripts !== undefined) {
      return this.failed(step, {
        kind: MonitorFailureKind.configuration,
        reason: 'a pause step sends no request, so it cannot run scripts',
      });
    }
    const before = await this.beforeScript(step, context);
    if (before !== null && before.failure !== null) {
      return this.joinScripts(this.failed(step, before.failure), before, null);
    }
    const scriptedContext = this.withVariables(context, before?.setVariables ?? {});
    const execution = await this.run(step, scriptedContext, signal);
    const after = await this.afterScript(
      step,
      this.withVariables(scriptedContext, execution.extracted),
      execution,
    );
    return this.joinScripts(execution, before, after);
  }

  /**
   * The `before` script hook: runs `scripts.before` over the request built from the current variables. `null` when
   * the step has no `before` script, or its request cannot be built at all (the step then fails as it would
   * without the script).
   */
  private async beforeScript(
    step: ILoadedStep,
    context: IStepContext,
  ): Promise<IStepScriptOutcome | null> {
    if (step.config.scripts?.before === undefined) {
      return null;
    }
    const request = await this.buildScriptRequest(step, context);
    return request === null ? null : this.scripts.runBefore(step, request, context);
  }

  /** The `after` script hook: runs `scripts.after` when a response arrived; `null` otherwise. */
  private afterScript(
    step: ILoadedStep,
    context: IStepContext,
    execution: IStepExecution,
  ): Promise<IStepScriptOutcome | null> {
    const { exchange, sentRequest } = execution;
    if (
      step.config.scripts?.after === undefined ||
      exchange === null ||
      sentRequest === undefined
    ) {
      return Promise.resolve(null);
    }
    return this.scripts.runAfter(step, sentRequest, exchange, context);
  }

  /**
   * The request a `before` script sees: built from the current variables, or, when some `{{name}}` has no value
   * yet, built again with each such name standing for itself, so the script sees it as written and may set it.
   */
  private async buildScriptRequest(
    step: ILoadedStep,
    context: IStepContext,
  ): Promise<IMonitorHttpRequest | null> {
    const built = await this.build(step, context);
    if ('kind' in built || built.request !== null) {
      return 'kind' in built ? null : built.request;
    }
    const placeholders = Object.fromEntries(
      built.unresolvedNames.map((name) => [name, `{{${name}}}`]),
    );
    const rebuilt = await this.build(step, this.withVariables(context, placeholders));
    return 'kind' in rebuilt ? null : rebuilt.request;
  }

  /**
   * The step's result with its scripts' assertions, log lines, failure, counts and set variables joined in; a script
   * passed when it ended without a failure and with no failed assertion.
   */
  private joinScripts(
    execution: IStepExecution,
    before: IStepScriptOutcome | null,
    after: IStepScriptOutcome | null,
  ): IStepExecution {
    const ran = [before, after].filter((outcome) => outcome !== null);
    if (ran.length === 0) {
      return execution;
    }
    const first = before ?? noScriptOutcome;
    const last = after ?? noScriptOutcome;
    const { result } = execution;
    const assertions = [...first.assertions, ...result.assertions, ...last.assertions];
    const failure = result.failure ?? last.failure;
    const hasFailedAssertion = assertions.some(({ status }) => status === MonitorStepStatus.failed);
    const isFailed = failure !== null || hasFailedAssertion;
    return {
      ...execution,
      result: {
        ...result,
        status: isFailed ? MonitorStepStatus.failed : result.status,
        failure,
        assertions,
        logLines: ran.flatMap(({ logLines }) => logLines),
        scriptsRun: ran.length,
        scriptsPassed: ran.filter((outcome) => this.isScriptPassed(outcome)).length,
      },
      extracted: { ...first.setVariables, ...execution.extracted, ...last.setVariables },
    };
  }

  /** Whether a script outcome ended without a failure and with no failed assertion. */
  private isScriptPassed(outcome: IStepScriptOutcome): boolean {
    return (
      outcome.failure === null &&
      outcome.assertions.every(({ status }) => status !== MonitorStepStatus.failed)
    );
  }

  /** The context with the given values added to its extracted variables, the highest precedence. */
  private withVariables(
    context: IStepContext,
    variables: Readonly<Record<string, string>>,
  ): IStepContext {
    return {
      ...context,
      scope: { ...context.scope, extracted: { ...context.scope.extracted, ...variables } },
    };
  }

  /** The step's own work: a request, a `call` or a pause. */
  private async run(
    step: ILoadedStep,
    context: IStepContext,
    signal: AbortSignal,
  ): Promise<IStepExecution> {
    const { pause } = step.config;
    if (pause !== undefined) {
      return this.runPause(step, pause, signal);
    }
    const built = await this.build(step, context);
    if ('kind' in built) {
      return this.failed(step, built);
    }
    const execution = await this.sendBuilt(step, built, context, signal);
    return built.operation === undefined ? execution : { ...execution, operation: built.operation };
  }

  /**
   * Builds a request step's request, or a `call` step's from the SDK model; a `call` step keeps the method's
   * {@link IOperationReference} for the response-schema check. A `call` that cannot be built is a `configuration`
   * failure.
   */
  private async build(
    step: ILoadedStep,
    context: IStepContext,
  ): Promise<IBuiltRequest | IMonitorStepFailure> {
    const { request, call, with: args } = step.config;
    if (request !== undefined) {
      return this.builder.build(request, context);
    }
    if (call === undefined || context.apiModel === null) {
      return {
        kind: MonitorFailureKind.configuration,
        reason: 'a call step needs the SDK model, which could not be loaded',
      };
    }
    try {
      const operation = {
        specPointer: this.lookup.requireMethod(context.apiModel.model, call).specPointer,
      };
      return { ...this.operations.build(call, args ?? {}, context.apiModel, context), operation };
    } catch (error) {
      if (error instanceof OperationUnknownException || error instanceof CallStepInvalidException) {
        return { kind: MonitorFailureKind.configuration, reason: error.message };
      }
      throw error;
    }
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
      sentRequest: request,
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
   * The spec operation a request step belongs to, from its method and its path with the base URL removed; `null`
   * when there is no SDK model, the request URL does not parse, or no path template matches. A base URL that does
   * not parse removes no prefix.
   */
  private matchOperation(
    request: IMonitorHttpRequest,
    context: IStepContext,
  ): IOperationReference | null {
    if (context.apiModel === null || !URL.canParse(request.url)) {
      return null;
    }
    const { baseUrl } = context;
    const prefix =
      baseUrl !== null && URL.canParse(baseUrl)
        ? new URL(baseUrl).pathname.replace(/\/+$/u, '')
        : '';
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
      logLines: [],
      scriptsRun: 0,
      scriptsPassed: 0,
      ...fields,
    };
  }
}
