import { KeyPathService } from '@stainlex/config';
import type { IClock } from '@stainlex/writer-kit';

import { maxConcurrentChecks } from '../constants/monitor-defaults.constant.js';
import type { IApiModelLoader } from '../interfaces/i-api-model-loader.js';
import type { ICheckExecution } from '../interfaces/i-check-execution.js';
import type { ICheckFileLoad } from '../interfaces/i-check-file-load.js';
import type { ICheckRunContext } from '../interfaces/i-check-run-context.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { IMonitorRunReport } from '../interfaces/i-monitor-run-report.js';
import type { IMonitorRunRequest } from '../interfaces/i-monitor-run-request.js';
import type { IPreflightScope } from '../interfaces/i-preflight-scope.js';
import type { CheckFileLoaderService } from './check-file-loader.service.js';
import { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import { CheckPreflightService } from './check-preflight.service.js';
import type { CheckRunService } from './check-run.service.js';
import { ResponseSchemaService } from './response-schema.service.js';
import { RunReportService } from './run-report.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';

/** The report's label when `--label` is not given. */
const defaultRunLabel = 'monitor';

/** The OpenAPI version whose Ajv build a run without an SDK model uses; no response schema is compiled then. */
const fallbackOpenapiVersion = '3.0';

/**
 * Runs the selected checks once (F48, design §5 steps 1, 2, 3, 5 and 9): load, the SDK model once and only if
 * needed, pre-flight, at most four checks at once, and the redacted report.
 *
 * @remarks
 * Selection by `--due`, state and transitions (steps 4, 6 and 8) and Slack (step 7) are task 941's.
 */
export class MonitorRunService {
  private readonly preflights = new CheckPreflightService(
    new CheckFileDiagnosticService(new KeyPathService()),
  );

  private readonly reports = new RunReportService();

  private readonly redaction = new SecretRedactionService();

  private readonly schemas = new ResponseSchemaService();

  /**
   * @param loader - reads the check files.
   * @param checkRunner - runs each check.
   * @param apiModelLoader - builds the SDK model and spec, at most once per run.
   * @param clock - stamps the report.
   */
  constructor(
    private readonly loader: CheckFileLoaderService,
    private readonly checkRunner: CheckRunService,
    private readonly apiModelLoader: IApiModelLoader,
    private readonly clock: IClock,
  ) {}

  /**
   * Runs the selected checks once.
   *
   * @param request - the checks, the directory, the environment, the label and the SDK model's source.
   * @returns the run's report, every string redacted; a failed check is a result in it, never a rejection.
   */
  async run(request: IMonitorRunRequest): Promise<IMonitorRunReport> {
    const startedAt = this.clock.now();
    const load = this.loader.load(request.checkDirectory);
    const selected = load.checks.filter(
      (check) => request.names.length === 0 || request.names.includes(check.file.name),
    );
    const scope = await this.buildPreflightScope(selected, load, request);
    const contexts = this.buildCheckRunContexts(selected, scope);
    const executions = await this.runChecks(contexts);
    const input = {
      label: request.label ?? defaultRunLabel,
      startedAt,
      finishedAt: this.clock.now(),
      results: executions.map(({ result }) => result),
      notifications: [],
      diagnostics: [...load.diagnostics, ...executions.flatMap(({ diagnostics }) => diagnostics)],
    };
    const redactionSet = this.redaction.buildRedactionSet(
      request.environment,
      [...contexts.values()].flatMap(({ preflight }) =>
        preflight.redactionSet.secrets.map(({ name }) => name),
      ),
    );
    return this.reports.buildReport(this.reports.redact(input, redactionSet));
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
    return { ...scope, apiModel: await this.apiModelLoader.load(request.buildSource) };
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
   * Runs the checks, at most {@link maxConcurrentChecks} at once.
   *
   * @returns one execution per check, in the order given.
   */
  private async runChecks(
    contexts: ReadonlyMap<ILoadedCheck, ICheckRunContext>,
  ): Promise<ICheckExecution[]> {
    const signal = new AbortController().signal;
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
