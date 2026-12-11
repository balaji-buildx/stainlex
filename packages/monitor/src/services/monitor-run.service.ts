import { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

import { maxConcurrentChecks } from '../constants/monitor-defaults.constant.js';
import { notSentReasons } from '../constants/monitor-run-links.constant.js';
import { MonitorNotificationStatus } from '../enums/monitor-notification-status.enum.js';
import { MonitorCheckUnknownException } from '../exceptions/monitor-check-unknown.exception.js';
import type { ICheckExecution } from '../interfaces/i-check-execution.js';
import type { ICheckFileLoad } from '../interfaces/i-check-file-load.js';
import type { ICheckRunContext } from '../interfaces/i-check-run-context.js';
import type { ICheckTransition } from '../interfaces/i-check-transition.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { IMonitorCheckResult } from '../interfaces/i-monitor-check-result.js';
import type { IMonitorModuleParts } from '../interfaces/i-monitor-module-parts.js';
import type { IMonitorNotificationResult } from '../interfaces/i-monitor-notification-result.js';
import type { IMonitorRunReport } from '../interfaces/i-monitor-run-report.js';
import type { IMonitorRunRequest } from '../interfaces/i-monitor-run-request.js';
import type { IMonitorState } from '../interfaces/i-monitor-state.js';
import type { IMonitorStateRead } from '../interfaces/i-monitor-state-read.js';
import type { IPreflightScope } from '../interfaces/i-preflight-scope.js';
import type { IRunCompletionScope } from '../interfaces/i-run-completion-scope.js';
import type { IRunReportInput } from '../interfaces/i-run-report-input.js';
import type { IScheduleInterval } from '../interfaces/i-schedule-interval.js';
import type { CheckFileLoaderService } from './check-file-loader.service.js';
import { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import { CheckPreflightService } from './check-preflight.service.js';
import type { CheckRunService } from './check-run.service.js';
import { CheckTransitionService } from './check-transition.service.js';
import { HtmlRunReportService } from './html-run-report.service.js';
import type { NotificationService } from './notification.service.js';
import { ResponseSchemaService } from './response-schema.service.js';
import { RunReportService } from './run-report.service.js';
import { ScheduleService } from './schedule.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';
import { SlackMessageService } from './slack-message.service.js';
import { SlackRunContextService } from './slack-run-context.service.js';

/** The report's label when `--label` is not given. */
const defaultRunLabel = 'monitor';

/** The OpenAPI version whose Ajv build a run without an SDK model uses; no response schema is compiled then. */
const fallbackOpenapiVersion = '3.0';

/**
 * Runs the selected checks once (F48, design §5): load, read the state, select by `names…` and `--due`, the SDK
 * model once and only if needed, pre-flight, at most four checks at once, transitions, Slack, the state write, the
 * redacted report and the HTML report file.
 *
 * @remarks
 * An interrupted run (its signal aborted) sends nothing and writes neither the state nor the report file
 * (design §8.3). The state is written after delivery whatever its result (decision U-7).
 */
export class MonitorRunService {
  private readonly diagnostics = new CheckFileDiagnosticService(new KeyPathService());

  private readonly preflights = new CheckPreflightService(this.diagnostics);

  private readonly transitions = new CheckTransitionService();

  private readonly schedules = new ScheduleService();

  private readonly slackMessages = new SlackMessageService();

  private readonly slackContext = new SlackRunContextService();

  private readonly htmlReports = new HtmlRunReportService();

  private readonly reports = new RunReportService();

  private readonly redaction = new SecretRedactionService();

  private readonly schemas = new ResponseSchemaService();

  /**
   * @param loader - reads the check files.
   * @param checkRunner - runs each check.
   * @param notifications - delivers the run's Slack messages.
   * @param parts - the clock that stamps the report and the state, the state store, and the SDK model loader.
   */
  constructor(
    private readonly loader: CheckFileLoaderService,
    private readonly checkRunner: CheckRunService,
    private readonly notifications: NotificationService,
    private readonly parts: Pick<IMonitorModuleParts, 'clock' | 'stateStore' | 'loadApiModel'>,
  ) {}

  /**
   * Runs the selected checks once.
   *
   * @param request - the checks, the directory, the state and report files, the environment, the label and the SDK
   *   model's source.
   * @param signal - interrupts the run: the checks in flight end, and nothing is sent or written.
   * @returns the run's report, every string redacted; a failed check is a result in it, never a rejection.
   * @throws MonitorCheckUnknownException when a named check is not loaded; nothing runs then.
   */
  async run(request: IMonitorRunRequest, signal: AbortSignal): Promise<IMonitorRunReport> {
    const startedAt = this.parts.clock.now();
    const load = this.loader.load(request.checkDirectory);
    const named = this.selectNamed(load.checks, request.names);
    const stateRead = this.parts.stateStore.read(request.statePath);
    const selected = request.isDueOnly
      ? this.selectDue(named, stateRead.state, request.names, startedAt)
      : named;
    const scope = await this.buildPreflightScope(selected, load, request);
    const contexts = this.buildCheckRunContexts(selected, scope);
    const redactionSet = this.redaction.buildRedactionSet(
      request.environment,
      [...contexts.values()].flatMap(({ preflight }) =>
        preflight.redactionSet.secrets.map(({ name }) => name),
      ),
    );
    const executions = await this.runChecks(contexts, signal);
    const input = this.reports.redact(
      {
        label: request.label ?? defaultRunLabel,
        startedAt,
        finishedAt: this.parts.clock.now(),
        results: executions.map(({ result }) => result),
        notifications: [],
        diagnostics: [
          ...load.diagnostics,
          ...this.buildStateDiagnostics(stateRead, request.statePath),
          ...executions.flatMap(({ diagnostics }) => diagnostics),
        ],
      },
      redactionSet,
    );
    if (signal.aborted) {
      return this.reports.buildReport(input);
    }
    return this.completeRun(
      input,
      {
        request,
        selected,
        previous: stateRead.state,
        links: this.slackContext.resolveLinks(request, selected, redactionSet),
      },
      signal,
    );
  }

  /**
   * Design §5 steps 6–8 and the report file: transitions, notify, the state write, then the HTML report.
   *
   * @returns the final report, with `recovered`, `missedRuns` and the notifications set.
   */
  private async completeRun(
    input: IRunReportInput,
    scope: IRunCompletionScope,
    signal: AbortSignal,
  ): Promise<IMonitorRunReport> {
    const now = input.startedAt;
    const intervals = this.resolveIntervals(scope.selected, scope.previous, now);
    const transitions = this.transitions.computeTransitions({
      previous: scope.previous,
      results: input.results,
      now,
      runnerIntervalMs: scope.request.runnerIntervalMs,
      intervals,
    });
    const transitioned = { ...input, results: this.applyTransitions(input.results, transitions) };
    const notifications = await this.notify(
      this.reports.buildReport(transitioned),
      transitions,
      scope,
      signal,
    );
    const report = this.reports.buildReport({ ...transitioned, notifications });
    if (signal.aborted) {
      return report;
    }
    this.parts.stateStore.write(
      scope.request.statePath,
      this.transitions.toNextState(scope.previous, report.checks, now, intervals),
    );
    if (scope.request.reportPath !== null) {
      await this.htmlReports.write(scope.request.reportPath, report, transitions, scope.links);
    }
    return report;
  }

  /**
   * Design §5 step 7: renders the run's messages and delivers them, unless `--no-notify`.
   *
   * @returns one result per route: `sent` or `failed` for a delivered message, `notSent` with the reason otherwise.
   */
  private async notify(
    draft: IMonitorRunReport,
    transitions: readonly ICheckTransition[],
    scope: IRunCompletionScope,
    signal: AbortSignal,
  ): Promise<IMonitorNotificationResult[]> {
    const routes = this.slackContext.buildRoutes(scope.selected);
    if (!scope.request.isNotifying) {
      return routes.map(({ webhookReference }) =>
        this.toNotSent(webhookReference, notSentReasons.notNotifying),
      );
    }
    const messages = this.slackMessages.render(draft, transitions, routes, scope.links);
    const delivered = await this.notifications.deliver(
      messages,
      scope.request.environment,
      scope.links.redactionSet,
      signal,
    );
    return routes.map(
      ({ webhookReference }) =>
        delivered.find(({ webhook }) => webhook === webhookReference) ??
        this.toNotSent(webhookReference, notSentReasons.nothingToReport),
    );
  }

  /** A route's `notSent` result. */
  private toNotSent(webhook: string, reason: string): IMonitorNotificationResult {
    return { webhook, status: MonitorNotificationStatus.notSent, reason };
  }

  /**
   * Design §5 step 1: keeps the named checks, or every check when none is named.
   *
   * @throws MonitorCheckUnknownException naming each unknown name and the loaded ones.
   */
  private selectNamed(checks: readonly ILoadedCheck[], names: readonly string[]): ILoadedCheck[] {
    const known = new Set(checks.map((check) => check.file.name));
    const unknown = [...new Set(names)].filter((name) => !known.has(name));
    if (unknown.length > 0) {
      throw new MonitorCheckUnknownException(unknown, [...known].sort());
    }
    return checks.filter((check) => names.length === 0 || names.includes(check.file.name));
  }

  /**
   * Design §8.1: under `--due`, keeps a check whose schedule is due against its `lastRunAt` (no state entry is due);
   * a check with no schedule is kept only when named.
   */
  private selectDue(
    checks: readonly ILoadedCheck[],
    state: IMonitorState,
    names: readonly string[],
    now: Date,
  ): ILoadedCheck[] {
    const lastRunByName = new Map(state.checks.map((entry) => [entry.name, entry.lastRunAt]));
    return checks.filter((check) => {
      if (check.schedule === null) {
        return names.includes(check.file.name);
      }
      const lastRunAt = lastRunByName.get(check.file.name);
      return this.schedules.isDue(
        check.schedule,
        lastRunAt === undefined ? null : new Date(lastRunAt),
        now,
      );
    });
  }

  /** Each scheduled check's interval, measured from its `lastRunAt`, else from now (design §8.2). */
  private resolveIntervals(
    checks: readonly ILoadedCheck[],
    previous: IMonitorState,
    now: Date,
  ): IScheduleInterval[] {
    const lastRunByName = new Map(previous.checks.map((entry) => [entry.name, entry.lastRunAt]));
    return checks.flatMap((check) => {
      if (check.schedule === null) {
        return [];
      }
      const lastRunAt = lastRunByName.get(check.file.name);
      const after = lastRunAt === undefined ? now : new Date(lastRunAt);
      return [
        {
          checkName: check.file.name,
          intervalMs: this.schedules.intervalMs(check.schedule, after),
        },
      ];
    });
  }

  /** Sets each result's `recovered` and `missedRuns` from its transition, their one owner (appendix 2 §K.4). */
  private applyTransitions(
    results: readonly IMonitorCheckResult[],
    transitions: readonly ICheckTransition[],
  ): IMonitorCheckResult[] {
    return results.map((result) => {
      const transition = transitions.find(({ checkName }) => checkName === result.name);
      return {
        ...result,
        recovered: transition?.isRecovered ?? false,
        missedRuns: transition?.missedRuns ?? 0,
      };
    });
  }

  /** Design §5 step 4: an unreadable state file is a `Monitor/StateUnreadable` Warning, and reads as empty. */
  private buildStateDiagnostics(stateRead: IMonitorStateRead, statePath: string): IDiagnostic[] {
    if (stateRead.problem === null) {
      return [];
    }
    return [
      this.diagnostics.build(
        'Monitor/StateUnreadable',
        DiagnosticSeverity.warning,
        `The state file cannot be read, so it is treated as empty: ${stateRead.problem}.`,
        { file: statePath, line: 1, column: 1, keyPath: '' },
      ),
    ];
  }

  /** The pre-flight's inputs, with the SDK model loaded once when a selected check needs it (design §5 step 2). */
  private async buildPreflightScope(
    selected: readonly ILoadedCheck[],
    load: ICheckFileLoad,
    request: IMonitorRunRequest,
  ): Promise<IPreflightScope> {
    const scope: IPreflightScope = {
      environment: request.environment,
      environmentName: request.environmentName,
      environmentsFile: load.environments,
      apiModel: null,
    };
    if (!selected.some((check) => this.preflights.requiresApiModel(check, scope))) {
      return scope;
    }
    return { ...scope, apiModel: await this.parts.loadApiModel.load(request.buildSource) };
  }

  /**
   * Pre-flights each check and builds its run context; every check shares the run's one Ajv and schema cache.
   *
   * @returns each check's context, in the order given.
   */
  private buildCheckRunContexts(
    selected: readonly ILoadedCheck[],
    scope: IPreflightScope,
  ): Map<ILoadedCheck, ICheckRunContext> {
    const ajv = this.schemas.createAjv(
      scope.apiModel?.spec.openapiVersion ?? fallbackOpenapiVersion,
    );
    const schemaCache: ICheckRunContext['schemaCache'] = new Map();
    return new Map(
      selected.map((check) => [
        check,
        {
          preflight: this.preflights.preflight(check, scope),
          environment: scope.environment,
          environmentConfig: this.preflights.resolveEnvironmentConfig(check, scope),
          apiModel: scope.apiModel,
          ajv,
          schemaCache,
        },
      ]),
    );
  }

  /**
   * Runs the checks, at most {@link maxConcurrentChecks} at once; an aborted signal ends the steps in flight.
   *
   * @returns one execution per check, in the order given.
   */
  private async runChecks(
    contexts: ReadonlyMap<ILoadedCheck, ICheckRunContext>,
    signal: AbortSignal,
  ): Promise<ICheckExecution[]> {
    const executions: ICheckExecution[] = [];
    const queue = [...contexts].entries();
    const runQueued = async (): Promise<void> => {
      for (const [index, [check, context]] of queue) {
        executions[index] = await this.checkRunner.runCheck(check, context, signal);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(maxConcurrentChecks, contexts.size) }, runQueued),
    );
    return executions;
  }
}
