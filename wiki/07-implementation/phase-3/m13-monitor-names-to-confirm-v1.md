---
title: M13 monitor names to confirm (v1)
version: 1
status: decided by the maintainer 2026-12-14: user-facing names kept (including the `monitor init --ci` alias); internal code names deferred until after 0.1.0
milestone: M13
---

# Monitor names to confirm (v1)

**Ruling, 2026-12-14.** The maintainer kept every user-facing name on this page: the commands and flags, environment variables, template slots, diagnostic codes, and image and file names. The internal code names (interfaces, constants and functions, with their recommended renames) are **deferred until after 0.1.0**; no rename is applied.

Every new **stainlex** `monitor` (F48) name, with the current choice and one or two alternatives, for the maintainer to
pick ([design §19](m13-monitor-design-v1.md), task 990). Naming is suggest-and-confirm: nothing here is final.
The names cover the code and both guides: the [agent guide](../../../docs/agents/monitor.md) and the
[Runscope migration guide](../../04-migration/runscope-migration-guide.md). The **user-facing** names come first
and are the priority, because a user types them and renaming one later breaks a check file or a CI job. The **code**
names follow and cost only a refactor. The rules are in [naming conventions](../conventions/naming-conventions-v1.md).

## 1. User-facing names (priority)

### 1.1 CLI commands

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `stainlex monitor` | CLI group | `stainlex check`; `stainlex probe` | `monitor` matches F48 and the package; `check` collides with the check files |
| `monitor run [names...]` | `monitor-run-command.service.ts` | `monitor exec`; `monitor test` | `run` is the verb the report and the CI step already say |
| `monitor daemon` | `monitor-daemon-command.service.ts` | `monitor serve`; `monitor watch` | `daemon` says it never exits; `serve` suggests a port |
| `monitor explain <report>` | `monitor-explain-command.service.ts` | `monitor diagnose`; `monitor why` | reads a `run --format json` report |
| `monitor generate` | `monitor-generate-command.service.ts` | `monitor scaffold`; `monitor new` | writes starter checks from the SDK model |
| `monitor import runscope` | `monitor-import-command.service.ts` | `monitor migrate runscope`; `monitor runscope` | `import` leaves room for other sources |
| `monitor init --ci` | `monitor-init-command.service.ts` | `monitor setup`; `monitor install` | writes the scheduled CI workflow |
| `monitor schema` | `monitor-schema-command.service.ts` | `monitor describe`; `monitor print-schema` | prints the check-file schema or, with `--report`, the run report |

### 1.2 CLI flags

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `--dir <dir>` | run, daemon, init | `--checks-dir`; `--monitors` | same flag on three commands; default `monitors` |
| `--state <file>` | run, daemon | `--state-file`; `--cache` | default `.stainlex/monitor-state.json` |
| `--due` | run | `--scheduled`; `--only-due` | runs only checks whose schedule is due |
| `--environment <name>` | run, daemon | `--env`; `--target` | `--env` is shorter but reads like env vars; `--target` already means an output kind |
| `--label <text>` | run, daemon | `--title`; `--name` | the report and Slack header label; `--name` collides with check names |
| `--runner-interval <duration>` | run | `--tick`; `--cron-interval` | how often the CI runner fires; used for `Monitor/ScheduleBelowRunnerMinimum`; the CI templates pass it |
| `--format jsonl` | global flag, daemon | `--format ndjson`; `--lines` | one compact JSON report per run on stdout; `--format` is global, not a daemon flag |
| `--no-notify` | run | `--no-slack`; `--quiet` | provider-neutral, but Slack is the only notifier today |
| `--report-file <file>` / `--no-report-file` | run | `--html`; `--report-path` | default `.stainlex/monitor-report.html`; `--report` already means the schema on `schema` |
| `--out <dir>` | generate, import runscope | `--output-dir` | defaults: `monitors/generated` for generate, `monitors` for import; `init` uses `--output <file>` for a file |
| `--output <file>` | init | `--workflow-file`; `--out` | a file, not a directory, hence a different word from `--out` |
| `--dry-run` | generate, import runscope | `--plan`; `--preview` | list the files, write none |
| `--bucket <key>` | import runscope | `--runscope-bucket`; `--bucket-key` | pulls a bucket through the Runscope API |
| `--api-url <url>` | import runscope | `--runscope-url`; `--base-url` | `--base-url` already means the API under test |
| `--token-env <NAME>` | import runscope | `--token-var`; `--access-token-env` | names the variable holding the token, never the token |
| `--ci <github\|gitlab>` | init | `--provider`; `--platform` | `--provider` is also the Slack and SDK word |
| `--report` | schema | `--run-report`; `--kind report` | switches the schema printed |

### 1.3 Files and directories

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `monitors/` | default check directory | `checks/`; `.stainlex/monitors/` | committed to the repo, so a visible name |
| `monitors/*.monitor.yml` | one check per file | `*.check.yml`; `*.monitor.yaml` | suffix marks the file type for tools and the schema |
| `monitors/environments.yml` | environments file | `monitors/env.yml`; `monitors/_environments.yml` | one file for all checks |
| `.stainlex/monitor-state.json` | run state | `.stainlex/state/monitor.json` | not committed |
| `.stainlex/monitor-report.html` | HTML run report of `run` | `.stainlex/report.html` | the prefix keeps it apart from other tools; `--no-report-file` skips it |
| `<state dir>/reports/<UTC time>.html` | HTML report of each daemon run | `<state dir>/runs/`; `<state dir>/html/` | the newest 20 are kept (`daemonReportsKept`) |
| `monitors/runscope-import-report.md` | import report | `import-report.md`; `runscope-migration.md` | written in the `--out` directory, flat with the checks |
| `monitors/generated/` | default `--out` of `generate` | `monitors/starter/` | keeps starter checks apart from hand-written ones |
| `stainlex-monitor-report` | CI artifact name of the HTML report | `monitor-report` | GitHub workflow artifact; kept 7 days |
| `docker/monitor/Dockerfile` | daemon image | `docker/monitor.Dockerfile` | built by hand, never in CI; amd64 only |
| `docker/monitor/compose.example.yml` | daemon compose example | `compose.yml` | `example` marks it as a template; the state volume is `/state` |
| `/state/state.json` | state file inside the image | `/state/monitor-state.json` | the image entrypoint passes it as `--state` |
| `.github/workflows/stainlex-monitor.yml` | GitHub workflow from `init` | `monitor.yml` | the `stainlex-` prefix avoids a clash |
| `stainlex-monitor.gitlab-ci.yml` | GitLab workflow from `init` | `.gitlab/monitor.yml` | default path at the repo root |

### 1.4 Environment variables

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `RUNSCOPE_ACCESS_TOKEN` | import runscope token | `STAINLEX_RUNSCOPE_TOKEN` | the Runscope name, so existing setups carry over |
| `RUNSCOPE_SLACK_WEBHOOK` | Slack route secret | `STAINLEX_SLACK_WEBHOOK`; `MONITOR_SLACK_WEBHOOK` | moved from the Runscope integration |
| `RUNSCOPE_<NAME>` | secrets moved from Runscope variables | `STAINLEX_<NAME>` | pattern from the migration guide; the importer report names each variable |
| `RUNSCOPE_<OWNER>_BASIC_AUTH` | moved Basic-auth secret | `STAINLEX_<OWNER>_BASIC_AUTH` | an example in the migration guide, not a code constant: the report gives the exact name |
| `STAINLEX_DENO_DIR` | Deno cache for the script sandbox | `STAINLEX_DENO_CACHE` | the `STAINLEX_` prefix is the project's; the image sets it to `/opt/deno-dir` |
| `STAINLEX_TOOLCHAIN_DENO` | path of the Deno binary | `STAINLEX_DENO_BIN` | follows the toolchain family in `external-toolchains.constant.ts` |
| `STAINLEX_MONITOR_RUNNER_INTERVAL` | GitLab template variable | `STAINLEX_CI_INTERVAL` | set to the pipeline schedule's interval and passed as `--runner-interval`; a CI variable, not read by the CLI |

The `RUNSCOPE_` prefix is kept on moved secrets so a Runscope user recognises them. The alternative is one
`STAINLEX_MONITOR_` family; that is cleaner but is a rename the user must do by hand after import.

### 1.5 Request headers

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `user-agent: stainlex-monitor/<version>` | `monitor-request-identity.constant.ts` | `stainlex/<version> (monitor)` | the version is the CLI version |
| `x-stainlex-monitor-check` | same | `x-monitor-check` | carries the check name |
| `x-stainlex-monitor-step` | same | `x-monitor-step` | carries the 1-based step index |
| `x-stainlex-monitor-attempt` | same | `x-monitor-retry` | 1 for the first attempt |

### 1.6 Run-report fields

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `logLines` | `IMonitorStepResult` | `scriptLog`; `consoleLines` | script `console` output |
| `scriptsRun` | `IMonitorStepResult` | `scriptCount` | follows the `assertions` and `extracted` family |
| `scriptsPassed` | `IMonitorStepResult` | `passedScriptCount` | asked for by the Slack card (task 939) |
| `overlapSkipped` | `IMonitorCheckResult` | `skippedOverlaps` | fires skipped because the check was still running; not counted in `missedRuns` |
| `missedRuns` | `IMonitorCheckResult` | `missedFires` | fires the scheduler never started |
| `recovered` | `IMonitorCheckResult` | `isRecovered` | true when a failing check passes again |
| `maxAttempts` | `IMonitorCheckResult` | `attemptLimit` | retries 0 to 3 allow 1 to 4 attempts |

### 1.7 Diagnostic codes

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `Monitor/ApiModelUnavailable` | diagnostics constants | `Monitor/SdkModelUnavailable` | the SDK model is the project's word |
| `Monitor/CheckFileInvalid` | same | `Monitor/CheckInvalid` | also reused for a bad call step |
| `Monitor/CheckNameDuplicate` | same | `Monitor/DuplicateCheckName` | |
| `Monitor/EnvironmentUnknown` | same | `Monitor/EnvironmentNotFound` | final review (A-I4); a named environment that resolves nowhere skips the check |
| `Monitor/EnvironmentVariableMissing` | same | `Monitor/EnvVarMissing` | |
| `Monitor/GenerateMethodSkipped` | same, `generate` | `Monitor/MethodOmitted` | provisional (task 970); a method left out of `generate` |
| `Monitor/ImportFileInvalid` | same | `Monitor/RunscopeFileInvalid` | |
| `Monitor/ImportTargetExists` | same | `Monitor/ImportOverwriteRefused` | never overwrites a file |
| `Monitor/InitTargetExists` | same | `Monitor/WorkflowExists` | |
| `Monitor/JsonPathUnsupported` | same | `Monitor/JsonPathInvalid` | |
| `Monitor/LiteralSecret` | same | `Monitor/SecretInCheckFile` | |
| `Monitor/OperationNotFound` | same | `Monitor/OperationMissing` | |
| `Monitor/OperationUnknown` | same | `Monitor/OperationUnresolved` | close to `OperationNotFound`; consider merging |
| `Monitor/ReportFileUnwritable` | same | `Monitor/HtmlReportUnwritable` | task 941; an Error, exit 1, results and state kept |
| `Monitor/ResponseSchemaMissing` | same | `Monitor/SchemaNotFound` | |
| `Monitor/RunscopeRequestFailed` | same, task 951 | `Monitor/RunscopeApiFailed` | |
| `Monitor/RunscopeTokenMissing` | same, task 951 | `Monitor/RunscopeTokenUnset` | |
| `Monitor/ScheduleBelowRunnerMinimum` | same | `Monitor/ScheduleTooFrequent` | |
| `Monitor/ScheduleInvalid` | same | `Monitor/ScheduleUnparsable` | |
| `Monitor/SlackWebhookMissing` | same | `Monitor/SlackNotConfigured` | |
| `Monitor/StateUnreadable` | same | `Monitor/StateFileCorrupt` | |

## 2. Code names

### 2.1 Package, ports and the core

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `@stainlex/monitor` | package | `@stainlex/checks`; `@stainlex/probe` | matches the CLI group |
| `IMonitorCore` | `interfaces/i-monitor-core.ts` | `IMonitorEngine` | the facade the CLI calls |
| `IHttpRequester` | `ports/http-requester.port.ts` | `IHttpClient` | adapter `node.http-requester.ts` |
| `ISlackNotifier` | `ports/slack-notifier.port.ts` | `INotifier` | one notifier today |
| `IMonitorStateStore` | `ports/monitor-state-store.port.ts` | `IMonitorStateRepository` | adapter `json-file.monitor-state-store.ts` |
| `IScriptSandbox` | `ports/script-sandbox.port.ts` | `IScriptRunner` | adapter `deno.script-sandbox.ts` |
| `ITimer` | `ports/timer.port.ts` | `IClock` | adapter `node.timer.ts` |
| adapter file suffixes (`node.`, `deno.`, `json-file.`) | `services/` | one `adapters/` folder | the five adapter suffixes of design §19 |
| `monitorRunReportSchema` | `schemas/monitor-run-report.schema.ts` | `runReportSchema` | exported for `monitor schema --report` |

### 2.2 Services (new since the design)

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `StepEvidenceService` | `services/step-evidence.service.ts` | `StepResultBuilderService` | split from the executor (task 933) |
| `StepScriptService` | `services/step-script.service.ts` | `ScriptPhaseService` | runs before and after scripts (task 959) |
| `SlackRunContextService` | `services/slack-run-context.service.ts` | `SlackRunLinkService` | task 941 |
| `HtmlRunReportService` | `services/html-run-report.service.ts` | `RunReportHtmlService` | task 941 |
| `JunitReportService` | `services/junit-report.service.ts` | `JunitRunReportService` | renders `--format junit` (task 942) |
| `MonitorExplainService` | `services/monitor-explain.service.ts` | `RunExplainerService` | fixed rules behind `monitor explain` (task 971) |
| `MonitorDaemonService` | `services/monitor-daemon.service.ts` | `MonitorSchedulerService` | the long-running loop (task 944) |
| `ScheduleService` | `services/schedule.service.ts` | | now also holds `selectDue` and `resolveIntervals` (task 941) |
| `MonitorRunReporterService` | `apps/cli/src/services/monitor-run-reporter.service.ts` | `MonitorRunPrinterService` | prints a run; `reportRunLine` is the daemon's one line per run |
| `RunscopeBucketMapperService` | `services/runscope-bucket-mapper.service.ts` | `RunscopeBucketService` | task 961 |
| `RunscopeCheckAssemblerService` | `services/runscope-check-assembler.service.ts` | `RunscopeCheckBuilderService` | task 961 |
| `RunscopeImportPlannerService` | `services/runscope-import-planner.service.ts` | `RunscopeImportPlanService` | task 961 |
| `RefusingScriptSandbox` | `test-support/refusing-script-sandbox.spec-support.ts` | `StubScriptSandbox` | spec only; refuses every script, replacing the deleted `NotBuiltScriptSandbox` |
| `IsolatedProcessRunner` | `isolated-process-runner.spec-support.ts` | `SpecProcessRunner` | spec only; cannot reuse core's runner |
| `createScriptedServer` | task 961 spec support | `startScriptedServer` | verb must match: it starts a server |

### 2.3 Interfaces and enums

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `IMonitorWriteOutcome` | `interfaces/i-monitor-write-outcome.ts` | `IMonitorWriteResult` | `Outcome` is the family for a decided result |
| `IStepAssessment` | `interfaces/i-step-assessment.ts` | `IStepVerdict` | task 933 |
| `IEncodedBody` | `interfaces/i-encoded-body.ts` | `IRequestBody` | task 933 |
| `IStepScriptOutcome` | `interfaces/i-step-script-outcome.ts` | | task 959 |
| `IStepExecution.sentRequest` | `interfaces/i-step-execution.ts` | `requestSent` | avoids `result.request` |
| `allowedHosts` | `ICheckPreflight`, `IStepContext` | `reachableHosts` | reuses the `IScriptRunRequest` name |
| `IScriptShimResult` | `interfaces/i-script-shim-result.ts` | `IScriptOutcome` | with `validateScriptShimResult` |
| `IRunCompletionScope` | `interfaces/i-run-completion-scope.ts` | `IRunEndContext` | `Scope` is the family for resolved inputs |
| `IImportSite` | `interfaces/i-import-site.ts` | `IImportLocation` | task 952 |
| `IMappedValue` | `interfaces/i-mapped-value.ts` | `IConvertedValue` | task 952 |
| `IMappedBucket*` | `interfaces/i-mapped-bucket*.ts` | `IBucketMapping*` | task 961 |
| `IRunscopeImportSchedule` | `interfaces/i-runscope-import-schedule.ts` | | task 961 |
| `IRunscopeImportScope` | `interfaces/i-runscope-import-scope.ts` | `IRunscopeImportContext` | task 961 |
| `ISlackRunLinks` | `interfaces/i-slack-run-links.ts` | `ISlackLinks` | the View full run and Edit check links; `editCheckPaths` is repo-relative (task 941) |
| `IMonitorRunRequest.reportPath` | `interfaces/i-monitor-run-request.ts` | `htmlReportPath` | where `run` writes the HTML report |
| `IDaemonPassMemory` | `interfaces/i-daemon-pass-memory.ts` | `IDaemonCarryOver` | what one daemon pass hands the next, incl. `overlapSkippedByName` (task 944) |
| `onPassFailed` | `IMonitorRunListener` | `onPassError` | the daemon reports a failed pass and goes on (task 944) |
| `IFixtureAssumption` | `interfaces/i-fixture-assumption.ts` | `IAssumedFixtureFact` | row type of the test file `test/fixtures/runscope/fixture-assumptions.json` |
| `AssertionDetail`, `RequestBody` | local aliases in the assertion and payload mappers | move to `interfaces/` | review of 952 |

### 2.4 Constants

| Name | Where | Alternatives | Note |
|---|---|---|---|
| `slackMaxRetryAfterMs` | `constants/slack-delivery.constant.ts` | `slackRetryAfterCapMs` | caps the wait after a `429` |
| `notSentReasons` | `constants/monitor-run-links.constant.ts` | `notificationSkipReasons` | task 941; why a Slack post was not sent |
| `scriptTimeoutMs` | script constants | `scriptLimitMs` | |
| `scriptOutputLimitChars` | `constants/script-sandbox.constant.ts` | `scriptOutputMaxChars` | |
| `scriptHeapLimitMb` | same | `scriptMemoryLimitMb` | |
| `denoHeapLimitExitCodes`, `denoHeapLimitMarker` | same | | how a heap abort is recognised |
| `denoSeedCommand` | same | `denoInstallCommand` | `pnpm seed:deno` |
| `allowedHostPattern` | same | `hostAllowPattern` | |
| `denoStartupAllowanceMs` | same | `denoColdStartMs` | 15 000 ms on top of `scriptTimeoutMs`, so a cold Deno start is not counted (task F1) |
| `daemonRescanIntervalMs` | `constants/monitor-defaults.constant.ts` | `daemonPollMs` | 60 000 ms; also the wait after a failed pass |
| `daemonReportsKept`, `daemonReportDirectoryName` | same | | 20 reports in `reports/` |
| `maxConcurrentChecks`, `checkTimeLimitMs` | same | `checkConcurrency`; `checkDeadlineMs` | 4 at once; 10 minutes per check |
| `monitorDefaultReportPath`, `monitorDefaultStatePath` | `apps/cli/.../monitor-command-defaults.constant.ts` | | the default paths of the flags above |
| `monitorCheckHeader`, `monitorStepHeader`, `monitorAttemptHeader` | `constants/monitor-request-identity.constant.ts` | | the three `x-stainlex-monitor-*` header names, declared once |

## 3. Provisional rules to confirm

| Rule | Owner | Note |
|---|---|---|
| `generatedItemIdField = 'id'` | task 970 | assumption with no model or spec source |
| first Runscope schedule applies to every check | task 961 | provisional |
| environment chosen by schedule, else the root environment | task 961 | provisional |
| `generatorVersion` equals the CLI version | task 943 | confirm at task 992 |
