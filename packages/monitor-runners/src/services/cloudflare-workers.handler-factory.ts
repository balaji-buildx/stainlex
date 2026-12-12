import {
  BundledApiModelLoader,
  GlobalClock,
  GlobalMonotonicClock,
  GlobalRandom,
  GlobalTimer,
  InMemoryMonitorFileSource,
  PrecompiledValidatorSource,
  RefusingScriptSandbox,
  WebhookSlackNotifier,
  bundledCheckDirectory,
  runMonitorOnce,
  runnerLabels,
  summariseRunOnce,
  type IApiModelLoader,
  type IHttpRequester,
  type IMonitorDataModule,
  type IMonitorRunnerParts,
  type IRunOnceSummary,
} from '@stainlex/monitor';
import { SpecPointerService } from '@stainlex/openapi';
import { YamlSourceService } from '@stainlex/source-positions';

import { ajvRuntimeHelpers } from '../constants/ajv-runtime-helpers.constant.js';
import { bundledBuildSource, bundledReportsPrefix } from '../constants/bundled-runner.constant.js';
import { runnerEnvironmentVariables } from '../constants/runner-environment.constant.js';
import { workersStatePath } from '../constants/workers-runner.constant.js';
import type { ID1Database } from '../interfaces/i-d1-database.js';
import type { IMonitorWorkerEnv } from '../interfaces/i-monitor-worker-env.js';
import type { IR2Bucket } from '../interfaces/i-r2-bucket.js';
import type { IWorkersScheduledModule } from '../interfaces/i-workers-scheduled-module.js';
import { D1MonitorStateStore } from './d1.monitor-state-store.js';
import { D1RunLease } from './d1.run-lease.js';
import { R2RunReportStore } from './r2.run-report-store.js';
import { WorkerBindingRunnerEnvironment } from './worker-binding.runner-environment.js';

/**
 * Reads one binding `wrangler.toml` must declare.
 *
 * @param binding - the binding, or `undefined` when the deploy left it out.
 * @param name - the binding's name.
 * @returns the binding.
 * @throws Error naming the binding when it is missing.
 */
function requireBinding<T>(binding: T | undefined, name: string): T {
  if (binding === undefined) {
    throw new Error(`${name} is not bound: declare it in wrangler.toml as the template does`);
  }
  return binding;
}

/**
 * Builds the run path's parts over the bundle and one invocation's bindings (F48, M16 appendix §A.4).
 *
 * @param data - the bundle's data module.
 * @param database - the D1 binding, for the state and the run lease.
 * @param bucket - the R2 binding, for the reports.
 * @param httpRequester - makes every check step's request and the Slack posts.
 * @returns the parts: the D1 state store and lease, the R2 report store, the pre-compiled validators only, and the
 *   refusing script sandbox, as a Workers bundle never holds a script.
 */
function createWorkersRunnerParts(
  data: IMonitorDataModule,
  database: ID1Database,
  bucket: IR2Bucket,
  httpRequester: IHttpRequester,
): IMonitorRunnerParts {
  const clock = new GlobalClock();
  const validatorSource = new PrecompiledValidatorSource(
    data.createPrecompiledValidators(ajvRuntimeHelpers),
  );
  const noApiModelLoader: IApiModelLoader = { load: () => Promise.resolve(null) };
  return {
    clock,
    monotonicClock: new GlobalMonotonicClock(),
    httpRequester,
    slackNotifier: new WebhookSlackNotifier(httpRequester),
    stateStore: new D1MonitorStateStore(database, validatorSource, clock),
    reportStore: new R2RunReportStore(bucket),
    scriptSandbox: new RefusingScriptSandbox(),
    fileSource: new InMemoryMonitorFileSource(data.files),
    timer: new GlobalTimer(),
    yamlSourceService: new YamlSourceService(),
    specPointerService: new SpecPointerService(),
    generatorVersion: data.cliVersion,
    loadApiModel:
      data.apiModel === null ? noApiModelLoader : new BundledApiModelLoader(data.apiModel),
    validatorSource,
    runLease: new D1RunLease(database),
    random: new GlobalRandom(),
  };
}

/**
 * Runs the bundle's due checks once over one invocation's `env`.
 *
 * @param data - the bundle's data module.
 * @param env - the Worker's bindings and variables.
 * @param httpRequester - makes every request.
 * @returns the run's totals. The report path, which the Slack card shows, names the bucket by
 *   `MONITOR_REPORTS_BUCKET`, or by the binding when the deploy leaves that unset.
 * @throws Error naming the binding, never a value, when the D1 or R2 binding is missing.
 */
async function runScheduled(
  data: IMonitorDataModule,
  env: IMonitorWorkerEnv,
  httpRequester: IHttpRequester,
): Promise<IRunOnceSummary> {
  const { stateDatabase, reportBucket, reportBucketName, environment } = runnerEnvironmentVariables;
  const database = requireBinding(env[stateDatabase], stateDatabase);
  const bucket = requireBinding(env[reportBucket], reportBucket);
  const variables = new WorkerBindingRunnerEnvironment(env).read();
  const environmentName = variables[environment] ?? '';
  const bucketName = variables[reportBucketName] ?? '';
  const report = await runMonitorOnce(
    {
      checkDirectory: bundledCheckDirectory,
      statePath: workersStatePath,
      reportDirectory: `r2://${bucketName === '' ? reportBucket : bucketName}/${bundledReportsPrefix}`,
      environment: variables,
      environmentName: environmentName === '' ? null : environmentName,
      runnerLabel: runnerLabels.cloudflareWorkers,
      label: null,
      buildSource: bundledBuildSource,
    },
    createWorkersRunnerParts(data, database, bucket, httpRequester),
    new AbortController().signal,
  );
  return summariseRunOnce(report);
}

/**
 * Builds the Cloudflare Workers module (F48, M16 appendix §A.4): the default export of the Workers runtime.
 *
 * @remarks
 * The bindings arrive with each invocation, so the parts are built per invocation. The run is handed to
 * `context.waitUntil` (facts G10), so the invocation lives until it settles and a rejection is its recorded status.
 * The D1 lease keeps two overlapping triggers from both running: a run that does not get it runs nothing, posts
 * nothing and raises `Monitor/RunLeaseHeld`. Nothing here times work: Workers' clocks advance only on I/O (facts G12).
 *
 * @param data - the bundle's `monitor-data.mjs`.
 * @param httpRequester - makes every check step's request and the Slack posts.
 * @returns the module: each cron trigger runs the bundle's due checks once, posts to Slack, writes the state to D1 and
 *   the report to R2, keeping the newest 20 reports.
 */
export function createWorkersModule(
  data: IMonitorDataModule,
  httpRequester: IHttpRequester,
): IWorkersScheduledModule {
  return {
    scheduled(_controller, env, context): void {
      context.waitUntil(runScheduled(data, env, httpRequester));
    },
  };
}
