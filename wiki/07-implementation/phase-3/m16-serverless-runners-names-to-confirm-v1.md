---
title: M16 serverless runners names to confirm (v1)
version: 1
status: decided by the maintainer 2026-12-14: user-facing names kept (including the `monitor init --ci` alias); internal code names deferred until after 0.1.0 (environment variables and D1 tables were decided 2026-12-12)
milestone: M16
---

# Serverless runners names to confirm (v1)

**Ruling, 2026-12-14.** The maintainer kept every user-facing name on this page: the commands and flags, environment variables, template slots, diagnostic codes, and image and file names. The internal code names (interfaces, constants and functions, with their recommended renames) are **deferred until after 0.1.0**; no rename is applied.

Every new **stainlex** `monitor` name that M16 shipped (F48), with the current choice, alternatives and a
recommendation, for the maintainer to rule on ([design §19](m16-serverless-runners-design-v1.md), task 1060). Naming is
suggest-and-confirm: nothing here is final except where marked "decided by the maintainer 2026-12-12" (the environment variables and the D1 tables, which are renamed in the code). The names were collected from the code at
`mon-lane-2` (BASE 89128119) and from the "names for 1060" notes in the task reports, and each was grepped to confirm
it exists. The M13 names are on [their own page](m13-monitor-names-to-confirm-v1.md). The rules are in
[naming conventions](../conventions/naming-conventions-v1.md): a name says what it holds or does; a function starts
with a verb; `assertX` throws, `requireX` narrows and returns, `toX` is a pure mapping, `applyX` mutates, `mapToX`
builds; a name does not carry the rail it serves when the difference is behaviour; follow the family already there.

**Reading the table.** *Keep* means the current name already follows the rules and the recommendation is to leave it.
*Rename* means the name misleads or breaks a rule, with the proposed name first. Renaming a **user-facing** name
(section 1 and the diagnostic codes) breaks a user's deploy files, scripts or alert rules, so those are marked and
should be settled **before** the first release; the **code** names cost only a refactor.

## 1. User-facing names (priority)

### 1.1 Commands and flags

| Name | Where | Alternatives | Recommendation |
|---|---|---|---|
| `monitor bundle` | `monitor-bundle-command.service.ts` | `monitor package`; `monitor build` | Keep. `bundle` is what a Lambda or Workers deploy calls it, and `build` already means the SDK build |
| `monitor serve` | `monitor-serve-command.service.ts` | `monitor listen`; `monitor run --http` | Keep. It serves `POST /run` on Cloud Run; `daemon` (a loop) and `serve` (a port) read as different things, as the M13 page noted |
| `monitor init --target <target>` | `monitor-init-command.service.ts` | `--runner`; `--deploy` | Keep. It matches `monitor bundle --target` and now covers CI systems and serverless runners together |
| `monitor init --ci` (kept as an alias of `--target`) | `i-monitor-init-command-options.ts` | drop it; keep it hidden | Keep for now; the M13 spelling still works. Decide when to drop it (a breaking change once released) |
| `--target <target>` on `bundle` | same | `--runner` | Keep. `MonitorBundleTarget` offers `aws-lambda` and `cloudflare-workers` |
| `--report-prefix <dir\|gs://bucket/prefix>` | `serve` | `--reports`; `--report-dir` | Keep. It is a prefix in a bucket, not only a directory, unlike `run`'s `--report-file` |
| `--port <n>` | `serve` | `--listen` | Keep. Defaults to `PORT`, then 8080 |

### 1.2 Environment variables

| Name | Where | Alternatives | Recommendation |
|---|---|---|---|
| `STAINLEX_MONITOR_ENVIRONMENT` (was `MONITOR_ENVIRONMENT`) | `runner-environment.constant.ts`; the templates | `STAINLEX_ENVIRONMENT` | Decided by the maintainer 2026-12-12: every monitor variable carries the `STAINLEX_MONITOR_` prefix, so none clashes with a user's own variable on a shared Lambda or Worker |
| `STAINLEX_MONITOR_REPORT_BUCKET_NAME` (was `MONITOR_REPORTS_BUCKET`) | same | `STAINLEX_MONITOR_REPORTS_BUCKET` | Decided by the maintainer 2026-12-12. The R2 binding is `STAINLEX_MONITOR_REPORT_BUCKET` (was `MONITOR_REPORTS`) and the D1 binding is `STAINLEX_MONITOR_DB` (was `MONITOR_DB`). Cloud Run's `STAINLEX_MONITOR_REPORTS` is a different variable (a report prefix) and is unchanged |
| `STAINLEX_MONITOR_DEPLOY_*` (was `MONITOR_DEPLOY_*`; `deployReservedNamePrefix`) | `monitor-workflow.constant.ts`; `gcp-deploy-cloud-run.sh` | `STAINLEX_DEPLOY_*` | Decided by the maintainer 2026-12-12. These are the deploy script's own variables, and `init` refuses an environment name that starts with the prefix (`Monitor/InitParameterIdCollision`) |
| `STAINLEX_MONITOR_RUNNER_INTERVAL` (was `STAINLEX_RUNNER_INTERVAL`) | `gitlab-monitor-ci.yml` | `STAINLEX_CI_INTERVAL` | Decided by the maintainer 2026-12-12: same prefix rule |
| `STAINLEX_TOOLCHAIN_DENO` | `env.toolchain.ts` | `STAINLEX_DENO_BIN` | Keep. It is the M13 name and follows the toolchain family; `EnvToolchain` reads it |
| `STAINLEX_DENO_DIR` | same | `STAINLEX_DENO_CACHE` | Keep. M13 name; `bundle` reads it as `denoDirectory` |

### 1.3 Template slots (written into the user's deploy files by `monitor init`)

| Name | Where | Alternatives | Recommendation |
|---|---|---|---|
| `__ENVIRONMENT_NAMES_BEGIN__` / `__ENVIRONMENT_NAMES_END__` | `deployEnvironmentRepeatBegin` and `End` | `__REPEAT_PER_ENVIRONMENT__`; `{{#environments}}` | Keep. It marks a block repeated once per environment name and survives in a template's own comment syntax |
| `__ENVIRONMENT_NAME__` | `deployEnvironmentNameSlot` | `__ENV_NAME__` | Keep |
| `__ENVIRONMENT_PARAMETER_ID__` | `deployEnvironmentParameterIdSlot` | `__ENVIRONMENT_RESOURCE_ID__`; `__ENVIRONMENT_SLUG__` | Keep. It is the name made safe for a CloudFormation parameter id; the collision error already says "parameter id" |
| `__STAINLEX_VERSION__` | `deployVersionSlot` | `__VERSION__` | Keep. The `STAINLEX` word avoids a clash with a user's own placeholder |

These tokens are replaced when the file is written, so a user never sees them in a filled file; renaming one changes
only the templates in `packages/monitor/templates`, which is why they are not marked breaking.

### 1.4 Diagnostic codes (user-visible and stable)

**Breaking concern.** A `Monitor/*` code is printed in reports, matched by users' alert rules and listed in the F4
catalogue and the F4 page. A rename after release breaks every consumer that matched the old code. Settle these
before the first release; afterwards a rename needs a deprecation period. None of them is recommended for rename.

| Name | Raised when | Alternatives | Recommendation |
|---|---|---|---|
| `Monitor/RunLeaseHeld` (Warning) | another run holds the run lease, so this one did nothing | `Monitor/RunAlreadyRunning`; `Monitor/RunLeaseBusy` | Keep. It names the lease the code and the `IRunLease` port share |
| `Monitor/StateConflict` (Warning) | the state changed under the run, so its write was refused | `Monitor/StateRevisionConflict`; `Monitor/StateChangedDuringRun` | Keep. Short and unambiguous next to `StateUnreadable` and `StateUnwritable` |
| `Monitor/StateUnwritable` (Error) | the state store refused the write | `Monitor/StateWriteFailed` | Keep. It pairs with `Monitor/StateUnreadable` |
| `Monitor/BundleScriptUnsupported` (Error) | a check uses scripts and the target cannot run them, or Deno would be needed | `Monitor/BundleScriptsRefused` | Keep |
| `Monitor/BundleTooLarge` (Error) | the bundle exceeds the target's size limit | `Monitor/BundleOverLimit` | Keep |
| `Monitor/BundleRuntimeMissing` (Error) | a file `bundle` must copy (the runtime, or Deno for the layer) is absent | `Monitor/BundleRuntimeNotFound` | Keep. The code says what is missing; the message carries the hint |
| `Monitor/InitParameterIdCollision` (Error) | two environment names would give one deploy parameter id | `Monitor/InitEnvironmentCollision` | Keep. It names the parameter id the user sees in the template |

## 2. Code names

### 2.1 Run path (`@stainlex/monitor`, `@stainlex/core`)

| Name | Where | Alternatives | Recommendation |
|---|---|---|---|
| `runMonitorOnce` | `run-monitor-once.function.ts` | `runDueChecksOnce`; `executeMonitorRun` | Keep. Verb first; `once` separates it from the daemon's loop |
| `createMonitorRunner` | `monitor-run.wiring.ts` | `wireMonitorRunner`; `buildMonitorRunner` | Keep. Matches the `create*` wiring family in the package |
| `IMonitorRunnerParts` | `interfaces/` | `IMonitorRunnerAdapters` | Keep. It follows `IMonitorModuleParts` |
| `IMonitorRunOnceRequest` | `interfaces/` | `IRunOnceRequest` | Keep. The `IMonitor*Request` family |
| `IRunOnceSummary` | `interfaces/` | `IMonitorRunOnceSummary` | Rename to `IMonitorRunOnceSummary`, to sit beside `IMonitorRunOnceRequest` |
| `summariseRunOnce` | `run-once-summary.function.ts` | `toRunOnceSummary`; `buildRunOnceSummary` | Rename to `toRunOnceSummary`. It is a pure mapping from a report, which the convention names `toX` |
| `IRunLease` | `ports/run-lease.port.ts` | `IRunLock`; `IRunMutex` | Keep. A lease expires on its own, a lock does not, and `D1RunLease` is built that way |
| `NoRunLease` | `no.run-lease.ts` | `AlwaysGrantedRunLease`; `NullRunLease`; `UnguardedRunLease` | Rename to `AlwaysGrantedRunLease`. `No` reads as an absent lease; this one always grants it |
| `RunPersistenceService` | `run-persistence.service.ts` | `RunOutputWriterService`; `RunRecordService` | Rename to `RunOutputWriterService`. It writes the state and the report and raises their diagnostics; it persists nothing else, and `CheckFileWriterService` is the family |
| `runLeaseHeldCode` | `monitor-defaults.constant.ts` | `runLeaseHeldDiagnosticCode` | Keep |
| `serverlessRunnerIntervalMs` | same | `serverlessScheduleIntervalMs` | Keep. It is the interval a serverless schedule fires at, as `--runner-interval` is for CI |
| `defaultRunLabel` | same | `defaultReportLabel` | Keep |
| `IMonitorCore.runOnce` | core interface | `IMonitorCore.run` | Keep. `run` already means the CLI run |
| `GlobalClock`, `GlobalMonotonicClock` | `monitor-runners` / `monitor` adapters | `PlatformClock`; `RuntimeClock` | Keep. They read `globalThis`, which is exactly what makes them runtime-neutral; the name says how, not which rail |
| `GlobalRandom`, `GlobalTimer` | same (`GlobalTimer` was `NodeTimer`) | `PlatformRandom`; `RuntimeTimer` | Keep, with the two clocks |
| `isJsonValueEqual` | monitor functions | `areJsonValuesEqual` | Keep. A boolean predicate starting with `is` is the file's family |
| `httpStatusText` | `constants/http-status-text.constant.ts` | `httpReasonPhrases`; `statusTexts` | Rename to `httpReasonPhrases`. It is a map of reason phrases (the same 63 entries as `node:http`), not one text |
| `repositoryRoot` | `IMonitorDaemonRequest` field | `projectRoot`; `workspaceRoot` | Keep. It is the git repository root the Slack card makes check paths relative to |
| `IMonitorCommandInputs.resolveRepositoryRoot` | CLI | `findRepositoryRoot` | Keep. Verb first and it resolves from the start directory |
| `RefusingScriptSandbox` | `refusing.script-sandbox.ts` | `UnsupportedScriptSandbox`; `NoScriptSandbox` | Rename to `UnsupportedScriptSandbox`. It does not refuse by throwing; it resolves a script outcome saying scripts are not supported on this runner |
| `ApiModelSnapshotService` | `api-model-snapshot.service.ts` | `ApiModelBundlerService`; `ApiModelSnapshotWriterService` | Keep. It builds the `IApiModelSnapshot` that `bundle` stores |
| `BundledApiModelLoader` | `bundled-api-model-loader.service.ts` | `SnapshotApiModelLoader` | Keep. It loads the model from what `bundle` shipped, as the family `*ApiModelLoader` implies |
| `emptyMonitorState` | `monitor-state-text.function.ts` | `createEmptyMonitorState` | Rename to `createEmptyMonitorState`. It is a function, and a noun reads as a value |
| `toMonitorStateText`, `parseMonitorStateText` | same | `serialiseMonitorState`; `readMonitorStateText` | Keep. `toX` is a pure mapping and `parse` is the matching reader |
| `serverless-runners.exports.ts` | `packages/monitor/src` | `serverless-runners.barrel.ts`; keep the exports in `index.ts` | Keep. It exists only to hold `index.ts` under the file-size cap. Add the one-line conventions note for `*.exports.ts` that review parked |

### 2.2 Stores and runner adapters (`@stainlex/monitor-runners`)

The family is `<Backend>MonitorStateStore`, `<Backend>RunReportStore` and `<Backend>RunLease`. The backend names
the **storage**, which is what differs in behaviour, so the rail-name rule is met.

| Name | Where | Alternatives | Recommendation |
|---|---|---|---|
| `S3MonitorStateStore`, `S3RunReportStore` | `s3.*.ts` | `AwsS3...` | Keep. `S3` is the product; `AwsSdkS3ObjectClient` already carries the vendor |
| `GcsMonitorStateStore`, `GcsRunReportStore` | `gcs.*.ts` | `CloudStorage...` | Keep |
| `D1MonitorStateStore`, `D1RunLease` | `d1.*.ts` | `CloudflareD1...` | Keep. There is **no R2 state store**: state is on D1 so the write can be conditional |
| `R2RunReportStore` | `r2.run-report-store.ts` | `CloudflareR2RunReportStore` | Keep. Reports go to R2, state to D1 |
| `RoutingMonitorStateStore`, `RoutingRunReportStore` | `routing.*.ts` | `SchemeRoutingMonitorStateStore`; `DelegatingMonitorStateStore` | Keep. They route by the path scheme (`s3://`, `gs://`, local); `Routing` says what they do |
| `JsonApiGcsObjectClient` | `json-api.gcs-object-client.ts` | `RestGcsObjectClient` | Keep. It speaks the JSON API of GCS, not a client library |
| `GcpMetadataTokenProvider` | `gcp-metadata-token-provider.service.ts` | `MetadataServerTokenProvider` | Keep. Matches the `IGcpTokenProvider` port; the metadata server is the GCP-only part |
| `IRunnerEnvironment` | `ports/runner-environment.port.ts` | `IRunnerVariables` | Keep. It is where a run reads its variables; the repeated word is the domain's |
| `ProcessRunnerEnvironment` | `process.runner-environment.ts` | `ProcessEnvRunnerEnvironment` | Keep. Reads `process.env` (Lambda and Cloud Run) |
| `WorkerBindingRunnerEnvironment` | `worker-binding.runner-environment.ts` | `BindingsRunnerEnvironment` | Keep. Reads a Worker's bindings; the difference is behaviour, not only the rail |
| `NodeChildProcessRunner` | `node-child.process-runner.ts` | `ChildProcessRunner` | Keep. It uses `node:child_process`, so `Node` is the honest limit |
| `EnvToolchain` | `env.toolchain.ts` | `EnvironmentToolchain`; `EnvVarToolchain` | Keep. It resolves tools from the environment variables above, as `ToolchainService` does for the CLI |
| `readEnvironmentName` | `environment-name.function.ts` | `resolveEnvironmentName` | Keep. It reads one variable; nothing is resolved |
| `bundledBuildSource` | `bundled-runner.constant.ts` | `bundledSdkBuildSource` | Keep |
| `bundledReportsPrefix` | same | `bundledReportsDirectory` | Keep. It is a key prefix in a bucket, not a directory |
| `monitorRuntimeDirectory` | `monitor-runtime-directory.constant.ts` | `bundledRuntimesDirectory` | Keep. It is where `bundle` finds the built runtimes |
| D1 tables `_stainlex_monitor_state`, `_stainlex_monitor_lease` (were `monitorState`, `monitorLease`) | `d1-statements.constant.ts`; `cloudflare-monitor-d1-schema.sql` | `runState`, `runLease` | Decided by the maintainer 2026-12-12: snake_case, `_stainlex_` prefix. Columns keep their names. Singular rows (`id = 'state'`, `'run'`) |
| `monitor-data.mjs` | the bundle's data module | `monitor-bundle.mjs` | Keep. It holds data only; the runtime is a separate file |
| `@stainlex/monitor-runners` | package | `@stainlex/monitor-serverless` | Keep. It holds the three runners and the adapters they share |

### 2.3 Bundle, init and templates (`@stainlex/monitor`)

| Name | Where | Alternatives | Recommendation |
|---|---|---|---|
| `MonitorRunnerTarget` | `enums/monitor-runner-target.enum.ts` | `MonitorDeployTarget`; `MonitorInitTarget` | Keep. Five members: two CI systems and three serverless runners; "runner" is the word `runnerLabels` already uses |
| `MonitorBundleTarget` | `enums/monitor-bundle-target.enum.ts` | none: fold into `MonitorRunnerTarget` | Keep. It is a subset (`aws-lambda`, `cloudflare-workers`) built from `MonitorRunnerTarget`, so the two cannot drift. Cloud Run is a container, not a bundle |
| `IMonitorInitRequest.ci` | `interfaces/i-monitor-init-request.ts` | `target`; `runnerTarget` | **Rename to `target`.** The CLI says `--target`, the type already holds serverless runners, and `ci` is the M13 name kept only as a flag alias |
| `IMonitorWorkflowFile` | `interfaces/` | `IMonitorDeployFile` | Keep. It follows `monitorWorkflowTargets` |
| `MonitorDeployTemplateService` | `services/` | `DeployTemplateFillerService`; `MonitorTemplateService` | Keep. It fills the slots above |
| `deployVersionSlot`, `deployEnvironmentNameSlot`, `deployEnvironmentParameterIdSlot`, `deployEnvironmentRepeatBegin`, `deployEnvironmentRepeatEnd` | `monitor-workflow.constant.ts` | `templateSlot...` | Keep. The `deploy*` family is one declaration of the tokens in section 1.3 |
| `isServerless` | `monitor-workflow.constant.ts` | `isServerlessTarget` | Rename to `isServerlessTarget` if it is exported as a function of the target, so it does not read as a flag on any value. Otherwise keep |
| `monitorWorkflowTargets` | same | `monitorDeployTargets` | Keep. It maps each `MonitorRunnerTarget` to its files |
| `MonitorBundleService`, `MonitorBundlePlanService`, `BundleSizeService` | `services/` | `MonitorBundleWriterService`; `BundleMeasureService` | Keep. The three have different jobs: write, plan, measure |
| `MonitorBundleRefusalService` | `monitor-bundle-refusal.service.ts` | `MonitorBundlePreflightService`; `MonitorBundleGuardService` | Rename to `MonitorBundlePreflightService`. It checks every copy source and each check before any write, and refusal is what it may conclude, not what it does |
| `BundleApiModelNeed` | `enums/bundle-api-model-need.enum.ts` | `BundleApiModelRequirement` | Rename to `BundleApiModelRequirement`; its members are `none`, `optional`, `required`, which is a requirement. Keep if a noun `Need` is acceptable |
| `IElfHeaderRule` | `interfaces/i-elf-header-rule.ts` | `IElfHeaderExpectation` | Keep. It is the rule the Lambda layer's Deno must satisfy |
| `PrecompiledValidatorBuilderService` | `services/` | `ValidatorBundleBuilderService` | Keep. It builds `IPrecompiledValidators` |
| `renderMonitorDataModule` | `monitor-data.mjs` writer | `writeMonitorDataModule` | Keep. It returns text; writing is the caller's job |
| `bundleDataModuleFileName`, `bundleRuntimeFileName`, `bundleSummaryFileName`, `bundledCheckDirectory` | `constants/` | | Keep. One declaration each of what `bundle` writes |
| `lambdaLayerPaths`, `bundleTargetLayouts` | same | | Keep |
| `createMonitorBundleService` | wiring | `wireMonitorBundleService` | Keep. Same `create*` family as `createMonitorRunner` |

## 3. Counts and what to rule on first

**Counts.** 7 diagnostic codes, 5 environment variables, 4 template slots (5 constants), 7 commands and flags, and about
95 code names, grouped above. The five **user-facing** rulings that matter most before release are these.

| Ruling | Why it must come early |
|---|---|
| the `STAINLEX_MONITOR_` prefix on the environment variables (decided 2026-12-12) | already in the shipped templates; users copy them |
| the seven `Monitor/*` codes (keep all) | stable, user-visible, matched by alert rules |
| the D1 table names `_stainlex_monitor_state` and `_stainlex_monitor_lease` (decided 2026-12-12) | created in the user's database by the schema file |
| dropping the `--ci` alias | breaking once released |
| the slot tokens (keep all) | only the templates change, so this one is cheap whenever it is made |

**Parked from review (not names, listed so they are not lost).** A duplicated `pnpm seed:deno` hint; a check naming
an environment that neither `environments.yml` nor the model has is still bundled (`run` skips it with
`Monitor/EnvironmentUnknown`); `buildStateDiagnostics` still says "treated as empty"; a throwing answer handler in
`serve` is destroyed without a log line, and a non-`Error` rejection prints `undefined`; and `Monitor/ImportTargetExists`
appears in `init`'s writer path (race only), where its wording says "import".
