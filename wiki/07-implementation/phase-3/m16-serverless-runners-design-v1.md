---
title: M16 serverless runners design (v1) — stainlex monitor (F48) on AWS Lambda, Cloudflare Workers and Cloud Run
version: 1
status: approved 2026-12-12 by the maintainer, with the dated changes noted on the page
milestone: M16
---

# M16 serverless runners design

This page describes what milestone M16 of **stainlex** must deliver. Stainlex is the open-source SDK generator with
the full functionality of Stainless and native `stainless.yml` migration. M16 extends
[F48](../../02-spec/f48-stainlex-monitor.md), `stainlex monitor`, with three serverless runners on cloud providers
other than the one that hosts production, so a company's monitoring does not die with that cloud account. The
proposed ruling is D139 in the [phase 3 decision log](../../06-decisions/decision-log-phase-3.md).

The signatures, the bundle layout, the stored shapes, the deploy-file outlines, the new diagnostic rows and the
UNCONFIRMED register are on the [design appendix](m16-serverless-runners-design-appendix-v1.md) (§A–§G), their single
canonical copy. The tasks are on the [M16 plan](m16-serverless-runners-plan-v1.md) and
[tasks 2](m16-serverless-runners-plan-tasks-2-v1.md).

> **Dated 2026-12-12 (the maintainer, approval).** Approved with the §17 recommendations, with two changes, edited
> in place below: (1) **S-5 changed:** the serverless runners write the HTML report on **every** run, rotating to
> keep the newest 20 per runner, so storage stays bounded; (2) **no lint exception for the entries:**
> `@stainlex/monitor-runners` gets one small port, `IRunnerEnvironment`; the Lambda entry reads Lambda's environment
> through one adapter file, the only file added to ESLint's allowed direct environment readers (beside
> `EnvService`), and the Workers entry passes its `env` binding object through a second adapter. D139 is approved.

> **Dated 2026-12-12 (the maintainer, rename).** Every monitor environment variable now carries the `STAINLEX_MONITOR_` prefix and the D1 tables are `_stainlex_<name>` in snake_case: `MONITOR_ENVIRONMENT` is `STAINLEX_MONITOR_ENVIRONMENT`, `MONITOR_DB` is `STAINLEX_MONITOR_DB`, the R2 binding `MONITOR_REPORTS` is `STAINLEX_MONITOR_REPORT_BUCKET`, `MONITOR_REPORTS_BUCKET` is `STAINLEX_MONITOR_REPORT_BUCKET_NAME`, `MONITOR_DEPLOY_*` is `STAINLEX_MONITOR_DEPLOY_*`, `STAINLEX_RUNNER_INTERVAL` is `STAINLEX_MONITOR_RUNNER_INTERVAL`, and the tables `monitorState` and `monitorLease` are `_stainlex_monitor_state` and `_stainlex_monitor_lease` (columns unchanged). Where this page names a variable or table, it names the new one.

The design argues from the code at `m13-monitor` `a3542b27`, read on 2026-12-12: `packages/monitor/src` (the five
ports, `createMonitorModule`, `check-file-loader.wiring.ts`, `MonitorRunService`, `MonitorDaemonService`,
`HtmlRunReportService`, `SlackRunContextService`, `JsonFileMonitorStateStore`, `CheckFileSchemaService`,
`ResponseSchemaService`, `MonitorInitService` and its two templates), `packages/core/src/monitor.wiring.ts`,
`docker/monitor/*`, `apps/action/tools/bundle-action.mjs` (esbuild `0.28.2`), `docs/agents/monitor.md`, the
[M13 design](m13-monitor-design-v1.md) with [appendix 2](m13-monitor-design-appendix-2-v1.md) §K, and the M13
controller notes (Slack card layout, "View full run", identifying headers).

---

## 1. Intent

Today a monitor runs in the customer's CI (`monitor init --ci`) or as `monitor daemon` in Docker. Both usually live
in the same cloud account, or the same CI, as the API they watch. When that account is suspended, mis-billed or
breached, the monitor goes silent with it, which is when it is needed most. M16 lets the same check files run, on a
one-minute schedule, inside a **different** provider's serverless platform, deployed by the user with their own
credentials. Nothing about the check format, Slack, state semantics or redaction changes.

## 2. Decisions already taken (the user, 2026-12-12, binding)

- **Three runners, now, in this PR, as M16:** AWS Lambda with EventBridge Scheduler; Cloudflare Workers with Cron
  Triggers on Workers Paid; Google Cloud Run with Cloud Scheduler.
- **AWS:** a SAM `template.yaml` (function, schedule, S3 state bucket, least-privilege role). Scripts run through a
  Deno Lambda layer (Linux x64), inside the 250 MB unzipped limit of package plus layers.
- **Cloudflare:** Workers forbid `eval`, `new Function` and subprocesses, so scripts are refused at bundle time with a
  diagnostic, and `matchesSchema` and the check-file schema use validators **pre-compiled at bundle time** (Ajv
  standalone code), never compiled at run time. State in D1, because KV's free tier allows 1,000 writes a day.
- **GCP:** the existing image (`docker/monitor`, task 945) as a Cloud Run service with at most one instance and a
  "run once" HTTP entry point, called every minute by Cloud Scheduler with an OIDC service-account token. State in a
  Cloud Storage object written with generation preconditions. Deploy files: `service.yaml` and a `gcloud` script.
  Scripts and `matchesSchema` fully supported.
- **P8:** the user deploys with their own credentials; stainlex never deploys, hosts or phones home. Secrets go
  through each provider's secret mechanism, never into a file.
- **Watch the watcher:** missed-run detection fires only when a run happens; the docs recommend two runners on
  different providers.

## 3. Sources

Every provider fact on these pages cites one key below, all retrieved 2026-12-12. Anything else is **UNCONFIRMED**
and listed in appendix §G with the task that confirms it.

| Key | Source | Facts used |
|---|---|---|
| W-LIM | https://developers.cloudflare.com/workers/platform/limits/ | Free: 10 ms CPU per cron run. Paid: 30 s CPU by default, up to 5 min; 15 min wall per cron run; 5 cron triggers (Free) or 1,000 (Paid); 128 MB memory |
| W-CRON | https://developers.cloudflare.com/workers/configuration/cron-triggers/ | Cron Triggers run in UTC; a change takes up to 15 min to propagate, and fires are missed until it has |
| W-STD | https://developers.cloudflare.com/workers/runtime-apis/web-standards/ | `eval` and `new Function` are forbidden |
| W-PRICE | https://developers.cloudflare.com/workers/platform/pricing/ | KV free: 1,000 writes a day. D1 free: 100,000 rows written and 5 million rows read a day. Workers Paid: $5 a month |
| L-QUO | https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html | 30 min timeout; 250 MB unzipped package plus layers; 5 layers; `/tmp` 512 MB to 10 GB |
| L-FREE | research note of 2026-12-12 (URL not recorded; task 1000 records it) | Lambda free tier: 1 million requests and 400,000 GB-seconds a month |
| EB-SCH | https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html | `rate(1 minute)`; 60 s precision; time zones |
| EB-PRICE | https://aws.amazon.com/eventbridge/pricing/ | Scheduler: 14 million free invocations a month |
| CS-PRICE | https://cloud.google.com/scheduler/pricing | 3 free jobs per billing account, then $0.10 per job per 31 days |
| CS-CRON | https://docs.cloud.google.com/scheduler/docs/configuring/cron-job-schedules | unix-cron; every minute is allowed; time zones; UTC by default |
| CR-PRICE | https://cloud.google.com/run/pricing | Free a month: 2 million requests, 180,000 vCPU-seconds, 360,000 GiB-seconds; prices quoted for us-central1 |

## 4. The three runners

| | AWS Lambda | Cloudflare Workers | GCP Cloud Run |
|---|---|---|---|
| Scheduler | EventBridge Scheduler, `rate(1 minute)` (EB-SCH) | Cron Trigger `* * * * *`, UTC (W-CRON; the one-minute floor is UNCONFIRMED) | Cloud Scheduler, every minute (CS-CRON) |
| Schedule floor | 1 min, 60 s precision (EB-SCH) | 1 min, UNCONFIRMED | 1 min (CS-CRON) |
| What runs | `monitor bundle --target aws-lambda`: the bundled runtime on the Node runtime | `monitor bundle --target cloudflare-workers`: the bundled runtime | the `docker/monitor` image, entry `monitor serve` (§8) |
| `request`, `call`, `pause` steps | yes | yes; `call` reads the bundled SDK-model snapshot (§6) | yes |
| Scripts | yes, through the Deno layer | **no**: refused at bundle time (`Monitor/BundleScriptUnsupported`) | yes, Deno in the image |
| `matchesSchema` | yes, pre-compiled validators | yes, pre-compiled validators only | yes, compiled at run time as today |
| Check-file schema at run time | pre-compiled | pre-compiled | compiled as today |
| State | one S3 object | one D1 row, plus a D1 lease row | one Cloud Storage object, generation preconditions |
| No overlap | reserved concurrency 1 (UNCONFIRMED semantics) | the D1 lease (§9) | max instances 1, one request at a time, generation precondition |
| Report for "View full run" | S3 object | R2 object (R2 limits and pricing UNCONFIRMED) | Cloud Storage object |
| Secrets | Lambda environment variables, optionally from a Secrets Manager reference | `wrangler secret put` | Cloud Run secrets from Secret Manager |
| Deploy files (`monitor init --target`) | `template.yaml` | `wrangler.toml`, `monitor-d1-schema.sql` | `service.yaml`, `deploy-cloud-run.sh`, `Dockerfile.cloud-run` |
| Cost at one run a minute | inside the free tiers while the average run uses under about 9 GB-s (§13) | $5 a month (W-PRICE) | inside the free tier while the average run uses under about 4 vCPU-s (§13) |

- **One run a minute** is 1,440 runs a day and at most 44,640 in a 31-day month; every runner calls the check
  directory's due checks once per fire (`--due`, design M13 §8.1), so a check's own `every` or `cron` still rules.
- **Workers Free** is not supported: 10 ms of CPU per cron run (W-LIM) cannot parse and run a check file.

## 5. Shared architecture

### 5.1 One run entry for every runtime

Today `MonitorRunService.run` reads the check directory with `node:fs`, reads and writes the state synchronously
with `node:fs`, writes the HTML report with `node:fs` streams, and compiles Ajv validators at run time. M16 moves
each of those behind a port, so one entry runs everywhere:

`runMonitorOnce(request: IMonitorRunOnceRequest, parts: IMonitorRunnerParts, signal): Promise<IMonitorRunReport>`
(appendix §A.2) builds the run path once through a new `createMonitorRunner(parts)` (`monitor-run.wiring.ts`) and
runs the due checks as `monitor run --due --runner-interval 1m` does. `createMonitorModule` builds its run path
through the same `createMonitorRunner`, so the CLI, the daemon and the three runners share one construction.

- **Runtime-neutral** means the run path imports no `node:` module and calls no `eval` or `new Function`. A static
  scan of the Workers runtime bundle proves it (task 1009).
- The run path's three `node:` imports are replaced in place: `isDeepStrictEqual` (`node:util`) by a JSON-value
  equality (check values are `JsonValue`), `STATUS_CODES` (`node:http`) by a constant table, and `node:path` in
  `SlackRunContextService` by `/`-separated path handling (task 1007).

### 5.2 New ports and adapters

| Port (new or changed) | Adapters | Used by |
|---|---|---|
| `IMonitorFileSource` (new): list and read the check directory's files | `NodeMonitorFileSource` (`node.monitor-file-source.ts`, today's `fs` reads); `InMemoryMonitorFileSource` (`in-memory.monitor-file-source.ts`, the bundle's files) | `CheckFileLoaderService`, `CheckFileReaderService` |
| `IMonitorStateStore` (changed): **async**, and a read carries an opaque `revision` a write may require | `JsonFileMonitorStateStore` (today's file); `S3MonitorStateStore`; `D1MonitorStateStore`; `GcsMonitorStateStore` | `MonitorRunService` |
| `IRunReportStore` (new): write one report, keep the newest N | `FileRunReportStore` (today's tmp-and-rename, the daemon's prune); `S3RunReportStore`; `R2RunReportStore`; `GcsRunReportStore` | `MonitorRunService`, `MonitorDaemonService` |
| `ISchemaValidatorSource` (new): the validator for the check file, the environments file, the state, and a response schema by pointer | `AjvCompilingValidatorSource` (today's behaviour); `PrecompiledValidatorSource` (the bundle's standalone validators) | `CheckFileSchemaService`, the state stores, `ResponseSchemaService` |
| `IRunnerEnvironment` (new, in `@stainlex/monitor-runners`; dated 2026-12-12): the runner's environment as a string record | `ProcessRunnerEnvironment` (`process.runner-environment.ts`, Lambda: the one file that reads `process.env`); `WorkerBindingRunnerEnvironment` (`worker-binding.runner-environment.ts`, Workers: the `env` binding object's string values) | the Lambda and Workers entries |
| `IRunLease` (new): take and give back the one-run lease | `D1RunLease`; `NoRunLease` (always granted, for runtimes whose platform prevents overlap) | `runMonitorOnce` |
| `ITimer` (unchanged) | `NodeTimer`; `GlobalTimer` (`global.timer.ts`, `setTimeout`, for Workers) | as today |
| `IScriptSandbox` (unchanged) | `DenoScriptSandbox`; `RefusingScriptSandbox` (moved from test support to `services/`, production for Workers) | as today |
| `IApiModelLoader` (unchanged) | core's `BuildService` wrapper; `BundledApiModelLoader` (the bundle's snapshot) | as today |

The object-store adapters for S3, D1, R2 and Cloud Storage sit on narrow client interfaces (`IS3ObjectClient`,
`ID1Database`, `IR2Bucket`, `IGcsObjectClient`, appendix §A.3), so specs drive them with in-memory fakes or a
`NodeScriptedServer`, and no spec reaches a cloud.

### 5.3 Packages and placement

| Where | What | Why there |
|---|---|---|
| `packages/monitor` | the new ports, `NodeMonitorFileSource`, `InMemoryMonitorFileSource`, `FileRunReportStore`, `GlobalTimer`, both validator sources, `NoRunLease`, `createMonitorRunner`, `runMonitorOnce`, `ApiModelSnapshotService`, `BundledApiModelLoader`, `MonitorBundleService`, the five new templates | runtime-neutral code and its local adapters, next to what they wrap |
| **`packages/monitor-runners`** (`@stainlex/monitor-runners`, name to confirm, decision S-1) | the three entries; `IRunnerEnvironment` and its two adapters; the S3, D1, R2 and Cloud Storage adapters and their client interfaces; the build of the two prebuilt runtimes | cloud code and the AWS SDK stay out of the CLI's monitor package; the runtimes build with esbuild as `apps/action` does |
| `apps/cli/src/services/monitor-*` | `monitor bundle`, `monitor serve`, `monitor init --target` | the command group, its reporters the only stdout writers |
| `packages/core/src/monitor.wiring.ts` | binds the new ports for the CLI; picks the Cloud Storage stores for a `gs://` state or report path | the one composition root |

Adapter suffixes added to `folderBySuffix` (a conventions amendment, task 1009): `.monitor-file-source.ts`,
`.run-report-store.ts`, `.validator-source.ts`, `.run-lease.ts`, `.runner-environment.ts`, each in `services/`.
ESLint's allowed direct environment readers (the block that lists `env.schema.ts` and `env.service.ts`) gain one file,
`packages/monitor-runners/src/services/process.runner-environment.ts`; no other exception (dated 2026-12-12).

## 6. `stainlex monitor bundle`

`monitor bundle --target aws-lambda|cloudflare-workers [--dir monitors] [--out <dir>]` writes a deployable directory,
never over a file, the same bytes on two runs. Cloud Run needs no bundle: its image already holds the CLI (§8).

1. **Load and validate** the check directory with the full loader, as `monitor run` does; any `Monitor/*` Error
   stops the bundle, so a deploy never ships a file the runner would drop.
2. **Refuse what the target cannot run.** For `cloudflare-workers`, a step with a `before` or `after` script raises
   `Monitor/BundleScriptUnsupported` (Error) naming the file, the step and the reason, and nothing is written.
3. **Snapshot the SDK model** when any check has a `call` step or `matchesSchema`: core's loader builds it once and
   `ApiModelSnapshotService` writes the model and the spec (appendix §B.2) as JSON, Maps as entry arrays.
4. **Pre-compile validators** with Ajv standalone code, as an ES module: the check-file, environments-file and state
   schemas, and one validator per response schema a `matchesSchema` step can reach (the pointer is the key). A
   response schema Ajv cannot compile is left out; at run time its assertion **skips** with the reason, never passes
   (M13 review focus 8).
5. **Copy the prebuilt runtime** for the target (built with the CLI, §5.3) and write `monitor-data.mjs` beside it:
   the check files' text, the snapshot, the validators, the CLI version (for the `user-agent`) and the target.
6. **AWS only, when a check has a script:** write `layer/` with the pinned Deno for Linux x64 from
   `tools/seeds/deno.json`, the seeded `DENO_DIR` and the Runscope shim. The bundle sums the unzipped size of
   `function/` and `layer/` and refuses over 250 MB (L-QUO) with `Monitor/BundleTooLarge`.
7. **Print a summary:** files, checks, steps, scripts, validators, the unzipped size, and the worst-case number of
   outbound requests one run can make (steps × attempts, plus one per Slack webhook), which Workers users compare
   with their plan's subrequest limit (UNCONFIRMED, §16).

The bundle reads the network only where `monitor run` would: building the SDK model with remote `$ref`s allowed.

## 7. `stainlex monitor init --target`

`monitor init --target aws-lambda|cloudflare-workers|gcp-cloud-run [--dir monitors] [--output <dir>]` writes the
target's deploy files from `packages/monitor/templates/`, never over a file (`Monitor/InitTargetExists`), the same
bytes on two runs, exactly as `--ci github|gitlab` writes a workflow (decision S-2 on the flag). The files fill two
slots from the checks: the sorted environment names (`{{env.NAME}}` and the Slack webhooks), and the stainlex version.

- **No value is ever written.** Each name becomes a SAM `NoEcho` parameter mapped to a Lambda environment variable,
  a `wrangler secret put NAME` line in a comment, or a Cloud Run `--set-secrets` mapping in the deploy script.
- **Each file says** at its top which `stainlex` command produced it, that the user deploys it with their own
  credentials, and that stainlex never deploys or hosts it.
- **Below one minute:** a check scheduled under one minute is already refused by the loader; a check under the
  runner's one-minute fire is not possible, so `Monitor/ScheduleBelowRunnerMinimum` stays a CI-only warning.
- The outlines and every UNCONFIRMED provider field are appendix §D; task 1000 pins the field names from the
  providers' documentation before the template tasks write them.

## 8. `stainlex monitor serve` (Cloud Run)

`monitor serve [--port <n>] --state <file|gs://bucket/object> [--report-prefix <dir|gs://bucket/prefix>]`, name to
confirm (decision S-7), listens for the "run once" call:

- `POST /run` runs the due checks once (`runMonitorOnce` through core's full module, so scripts and run-time
  `matchesSchema` work as in the daemon) and answers `200` with the redacted JSON report's totals, after the state
  and report are written. A request while a run is in flight answers `429` and runs nothing (single flight).
- Any other method or path answers `404`. The port defaults to the `PORT` variable through `EnvService`
  (that Cloud Run sets `PORT` is UNCONFIRMED); the listener binds all interfaces only because Cloud Run requires it
  (UNCONFIRMED), and the deploy script makes the service private, so only the Cloud Scheduler service account's
  OIDC token reaches it. Cloud Run's IAM checks the token; `monitor serve` does not.
- On the first SIGTERM the server stops accepting, the run in flight is abandoned exactly as the daemon's is (sends
  nothing, writes nothing), and the process exits.
- Core's wiring picks `GcsMonitorStateStore` and `GcsRunReportStore` for a `gs://` path, the file adapters otherwise.

`Dockerfile.cloud-run` (from `init`) starts `FROM` the user's build of `docker/monitor` and copies `monitors/` (and
the spec and `stainless.yml` when `call` or `matchesSchema` needs them) in; its entry point runs `monitor serve`.

## 9. No overlapping runs

Two runs of the same checks at once would both alert and the last state write would win. Each runner prevents it.

- **AWS Lambda:** reserved concurrency 1 on the function, so a second invocation while one runs is throttled
  (UNCONFIRMED), and the schedule's retry policy is set to no retries, so a throttled fire is dropped rather than
  queued (UNCONFIRMED property). A dropped fire is caught later by missed-run detection like any other.
- **Cloudflare Workers:** each run first takes a lease row in D1 with one conditional `UPDATE` (appendix §C.2); a run
  that does not get it raises `Monitor/RunLeaseHeld` (Warning), runs nothing, posts nothing and writes nothing. The
  lease expires after 15 minutes, the cron wall-time limit (W-LIM), so a crashed run frees it. A completed or failed
  run gives it back.
- **GCP Cloud Run:** max instances 1 and one request per instance (the concurrency field is UNCONFIRMED), the
  single-flight `429` of §8, and the state write's generation precondition: a state object changed since the run
  read it is not overwritten, the run raises `Monitor/StateConflict` (Warning), and its report and Slack are kept.

## 10. State, the report and "View full run"

- **State** keeps M13's format (appendix C.1 of M13) byte for byte; only the store changes. S3 key and Cloud
  Storage object `monitor-state.json`; D1 one row (appendix §C.1). Lost state is never an error, as before.
- **The HTML report** keeps its bytes. `HtmlRunReportService` keeps the rendering and gives its chunks to an
  `IRunReportStore`; the file adapter keeps today's tmp-and-rename. Objects are named
  `reports/<UTC start time>.html`, the daemon's rule, and each store keeps the newest 20 (`daemonReportsKept`).
- **Serverless runners write a report on every run** (decision S-5 as changed by the maintainer, 2026-12-12), and
  each store rotates its prefix to the newest 20 after the write, per runner, so storage stays bounded. The CLI's
  `monitor run` and the daemon are unchanged.
- **"View full run"** is not a public link by default. The bundled and Cloud Run runners have no CI run URL, so, as
  in the daemon, the card's top line names where the report was saved: `s3://<bucket>/reports/<time>.html`,
  `r2://<bucket>/reports/<time>.html` or `gs://<bucket>/reports/<time>.html`. The user opens it with their own console
  access. No Slack or renderer code changes: `ISlackRunLinks.reportPath` carries the URI.
- **Runner label.** `IMonitorDaemonRequest` gains `runnerLabel: string | null`; the entries pass `AWS Lambda`,
  `Cloudflare Workers` or `Google Cloud Run`; `null` keeps today's CI and host detection.
- **Identifying headers** are unchanged: `user-agent: stainlex-monitor/<version>` (the version is the bundle's or the
  image's CLI), `x-stainlex-monitor-check`, `x-stainlex-monitor-step`, `x-stainlex-monitor-attempt`.

## 11. Secrets and P8

- **P8 holds** (D139, approved 2026-12-12): every request goes to a host the user's check names, to the user's Slack
  webhook, or to the user's own state and report store in the user's own account. Stainlex ships files; it never
  deploys, holds credentials, hosts a runner or sends telemetry. Deploy commands appear in docs and file comments only.
- **Secrets never sit in a file**: not in a bundle, a deploy file, the D1 schema, a report or the state. The bundle
  copies check files, which hold only `{{env.NAME}}`; the sentinel scanner (M13 appendix §I) runs over every
  bundle and deploy-file spec.
- **How each runner gets its environment:** through `IRunnerEnvironment` (dated 2026-12-12): Lambda's environment
  variables through `ProcessRunnerEnvironment`; the Worker's `env` bindings through `WorkerBindingRunnerEnvironment`, of
  which only string values become `environment` (D1 and R2 bindings are objects and are skipped); Cloud Run's
  environment, with secrets mapped from Secret Manager. Redaction works as today, because each entry passes the same
  `environment` record core passes.
- **Least privilege.** The SAM role may read and write objects in its one bucket and list that bucket (so a missing
  state reads as "missing", UNCONFIRMED), nothing else; the Cloud Run service account may use objects in its one
  bucket; the Scheduler service account may only invoke the service. Exact actions and roles: appendix §D.

## 12. Scheduling, missed runs and watching the watcher

- Each entry runs with `--due` semantics and `runnerIntervalMs` 60,000, so M13's missed-run rule
  (`now − lastRunAt > 2 × max(interval, runner interval)`) holds unchanged.
- **Workers redeploys:** a Cron Trigger change takes up to 15 minutes to propagate and fires are missed meanwhile
  (W-CRON), so the first run after a redeploy may report missed runs once. The guide says so (decision S-9).
- **The blind spot stays:** a runner that stops (an expired card, a deleted schedule, a suspended account) sends
  nothing. Missed-run detection only fires when a run happens.
- **Watch the watcher.** The guide recommends two runners on different providers, for example Cloudflare Workers
  and GitHub Actions, each with its own state and its `--label`. If one dies, the other still alerts on the API.
  Neither reports that the other died, so the guide also recommends one heartbeat check per runner,
  `every: 1d` with `notify: every-run`, against a cheap endpoint: its daily message is the runner saying it is alive,
  and a missing one is the alarm. Duplicate failure messages from the two runners are expected; the label tells
  them apart.

## 13. Failure modes at target load

**Target load:** 100 checks, 1,000 steps in all, every check on a one-minute schedule, at most four checks at once
(`maxConcurrentChecks`), one Slack webhook, 1,440 runs a day per runner.

1. **A run outlasts its minute** (1,000 steps of 200 ms, four at a time, is 50 s; retries and timeouts make more).
   No overlap (§9); the skipped fire is a missed run when the gap passes two intervals. The guide says to split
   checks across runners or lengthen schedules; the bundle summary shows the step count.
2. **Workers CPU.** Paid allows 30 s by default, up to 5 min (W-LIM); waiting on the network is not CPU time
   (UNCONFIRMED). Parsing 100 YAML files and validating them every minute costs CPU, measured by task 1033 in Node
   as a proxy; `wrangler.toml` raises the limit when the measure says so.
3. **Workers subrequests.** A per-invocation cap on outbound requests exists (number UNCONFIRMED); the bundle prints
   the worst case so the user can see it before deploying.
4. **D1 budget.** Per run: one lease take, one state write, one lease give-back, at most 3 rows written whatever the
   check count, about 4,320 a day against 100,000 free (W-PRICE). The state is one row, not one per check.
5. **Lambda budget.** 44,640 requests a month against 1 million free; 400,000 GB-s / 44,640 runs is about 9 GB-s a
   run, so about 17.9 s at 512 MB (L-FREE). S3 request prices are UNCONFIRMED.
6. **Cloud Run budget.** 44,640 requests against 2 million; 180,000 vCPU-s / 44,640 is about 4.0 s of one vCPU a
   run, the binding limit; 360,000 GiB-s is about 16 s at 512 MiB (CR-PRICE). Whether only request time is billed,
   and the cold start's share, are UNCONFIRMED. Cloud Scheduler: one job, free if the billing account has fewer than
   three others, else $0.10 per 31 days (CS-PRICE).
7. **Cold starts.** Lambda's first run after idle loads the bundle and, with scripts, Deno (startup 96–251 ms a
   script, Windows, spike 904); Cloud Run may start the whole CLI. Both count toward the run, not toward correctness.
8. **Report growth.** Written on every run (§10, 2026-12-12), 1,440 objects a day per runner, newest 20 kept: one
   write, one list and at most one delete per run, so at most 20 objects stay. Object request prices are
   UNCONFIRMED (appendix §G, G9 and G22).
9. **A store outage.** An unreadable state reads as empty with `Monitor/StateUnreadable` (today's rule); a failed
   state write is `Monitor/StateUnwritable` (Error, new) and the run's report and Slack stand; a failed report write is
   `Monitor/ReportFileUnwritable`, as today.
10. **Slack rate limits** are handled as today (at most two retries, `Retry-After` up to 60 s).

## 14. Testing strategy

- **No cloud, no deploy, no credentials, no network** in any spec. Targets and Slack are `NodeScriptedServer`; S3,
  D1 and R2 are in-memory fakes of the narrow client interfaces; Cloud Storage is a `NodeScriptedServer` that
  enforces generation preconditions; every requester is `LoopbackOnlyHttpRequester`.
- **No Workers runtime:** none is a dependency, so the Workers bundle's handler is imported in Node and called as a
  function with a fake `env`, plus a static scan that the runtime holds no `node:` import, `eval` or `new Function`.
- **The Lambda handler** is imported and called with a fake schedule event; the layer is checked for layout and
  size, and the read-only Deno path is proven in a local Linux container by spike 1001, never in a spec.
- **Cloud Run** runs `monitor serve` in process on a loopback port.
- The acceptance tests per runner are appendix §F; each is named in its task.

## 15. UNCONFIRMED

Appendix §G lists every provider behaviour this design relies on that the sources of §3 do not state, each with the
task that confirms it (task 1000 for documentation facts, 1001 and 1002 for local spikes). A template task writes
an UNCONFIRMED field only after 1000 records its source, or writes it with an `UNCONFIRMED` comment in the file.

## 16. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Ajv standalone output imports Ajv runtime helpers | the Workers data module does not load | spike 1002; the prebuilt runtime bundles those helpers and the data module imports them from it |
| `wrangler deploy` does not resolve `./monitor-data.mjs` | the Worker fails to deploy | UNCONFIRMED; fallback: `monitor bundle` concatenates the two modules into one `worker.mjs` (decision S-11) |
| The SDK model does not survive JSON | `call` steps cannot run on the bundled runners | spike 1002 round-trips the fixtures; a field that does not round-trip is encoded explicitly (appendix §B.2) |
| Deno needs to write its cache directory | scripts fail on Lambda's read-only layer | spike 1001 in a read-only container; fallback: copy `DENO_DIR` to `/tmp` at cold start (L-QUO's `/tmp` is at least 512 MB) |
| Deno and its cache exceed 250 MB with the function | the layer cannot deploy | `Monitor/BundleTooLarge`, measured at bundle time |
| `performance.now` is coarse on Workers (UNCONFIRMED) | latencies read as 0 ms | documented as a Workers limit; correctness unaffected |
| The Workers subrequest cap (UNCONFIRMED) | the tail of a large run fails as `network` | the bundle's worst-case count; split across runners |
| A provider changes a limit or a price | the cost table goes stale | each figure cites its source and date |

## 17. Decisions for the user

Recommendations in bold; the plan assumes them until ruled.

- **S-1** Cloud code lives in a new `packages/monitor-runners`, **yes**, so the CLI's monitor package gains no AWS
  SDK. Alternative: inside `packages/monitor`.
- **S-2** `monitor init` takes `--target` for all five values and keeps `--ci github|gitlab` as an alias, **yes**:
  one enum (`MonitorCiProvider`, extended and renamed `MonitorRunnerTarget`), no breaking change.
- **S-3** S3 through `@aws-sdk/client-s3`, pinned under the supply-chain rules, **yes**; never hand-written request
  signing.
- **S-4** Cloud Storage through its JSON API over the existing `IHttpRequester`, with the token from the metadata
  server, **yes**, so no Google client library; the endpoints are confirmed by task 1000.
- **S-5** ~~Serverless runners write the HTML report only when the run posts a message.~~ **Changed by the
  maintainer, 2026-12-12:** every run writes it; the newest 20 per runner are kept.
- **S-6** Workers keep reports in R2, **yes**; alternative: no report on Workers, the card naming none.
- **S-7** The Cloud Run entry is `monitor serve`, **yes**; alternatives `monitor listen`, `monitor http`.
- **S-8** `call` steps on the bundled runners read an SDK-model snapshot, **yes**; alternative: refuse `call` steps
  at bundle time on Workers, as scripts are.
- **S-9** A Workers redeploy may report missed runs once, documented, **yes**; alternative: suppress missed runs for
  15 minutes after a new bundle version is first seen.
- **S-10** Task 1000 makes read-only fetches of provider documentation pages, each recorded with its date, **yes**;
  without approval, every UNCONFIRMED field stays commented in the templates.
- **S-11** If `wrangler` cannot resolve the data module, one concatenated file, **yes**.

## 18. Decisions to record

- **D139 (approved by the maintainer, 2026-12-12):** serverless runners in the user's own cloud account are
  P8-compliant: stainlex ships bundles and deploy files, the user deploys with their own credentials, state and reports
  stay in the user's account, and stainlex never deploys, hosts or phones home. Text: the decision log.

## 19. Names to confirm

`monitor bundle`, `monitor serve`, `--target`, `MonitorRunnerTarget`, `@stainlex/monitor-runners`,
`IMonitorFileSource`, `IRunReportStore`, `ISchemaValidatorSource`, `IRunLease`, `runMonitorOnce`,
`createMonitorRunner`, `IRunnerEnvironment`, `ProcessRunnerEnvironment`, `WorkerBindingRunnerEnvironment`,
`monitor-data.mjs`, the D1 tables `_stainlex_monitor_state` and `_stainlex_monitor_lease`, the five new
`Monitor/*` codes, and the runner labels. Task 1060 adds them to a names page with alternatives.
