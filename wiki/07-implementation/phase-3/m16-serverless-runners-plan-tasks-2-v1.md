---
title: M16 serverless runners plan, tasks 2 (v1) — the provider lanes (1020–1043), docs and close (1050–1062)
version: 1
status: approved 2026-12-12 by the maintainer, with the dated changes noted on the page
milestone: M16
---

# M16 serverless runners plan, tasks 2

The three provider lanes, the docs and the close of [M16](m16-serverless-runners-plan-v1.md). Stainlex is the
open-source SDK generator with the full functionality of Stainless and native `stainless.yml` migration. The global
constraints and the review focus are on the main page and bind every task here. Shapes are cited from the
[design appendix](m16-serverless-runners-design-appendix-v1.md) (§A–§G) and never restated. Paths are under
`packages/monitor-runners/src/` unless they say otherwise. The lanes start once 1011 and 1012 have merged.

> **Dated 2026-12-12 (the maintainer, approval).** Edited in place: reports are written on every run and rotated to
> the newest 20 per runner (1020, 1031, 1040); the entries read their environment through `IRunnerEnvironment`
> (1021, 1031), and the planned ESLint exception is removed.

> **Dated 2026-12-12 (the maintainer, task 1008 review).** Each runner deploy may pick one named environment for all
> its checks, as the CLI's `--env` does. An optional `STAINLEX_MONITOR_ENVIRONMENT`, read through `IRunnerEnvironment`, goes
> into `IMonitorRunOnceRequest.environmentName` (absent → `null`, so per-check environments apply as before). The
> entries 1021, 1031 and 1041 each gain `it('runs every check in the environment the deploy names')`. The deploy
> files 1022, 1032 and 1042 list the setting, commented out, and the guides 1050 and 1051 document it.

## Lane AWS — Lambda and EventBridge Scheduler (1020–1023)

### Task 1020: the S3 stores (M)
- **Files.** `interfaces/i-s3-object-client.ts` (appendix §A.3); `services/aws-sdk.s3-object-client.ts`
  (`AwsSdkS3ObjectClient`, over `@aws-sdk/client-s3`, S-3); `services/s3.monitor-state-store.ts`
  (`S3MonitorStateStore implements IMonitorStateStore`, the path `s3://<bucket>/<key>`, validated by the source's
  `state()` validator); `services/s3.run-report-store.ts` (`S3RunReportStore implements IRunReportStore`);
  `test-support/in-memory-s3.spec-support.ts`; `package.json`, `pnpm-lock.yaml` (the new pin).
- **Behaviour.** A missing object reads as empty state with no problem; any other failure is the problem, never
  the content; the state's bytes are the file store's (LF, two spaces, sorted). Pruning lists the prefix and deletes
  all but the newest 20.
- **Tests.** `it('reads a missing object as empty state with no problem')`; `it('writes the same bytes as the file
  store')`; `it('reports an access failure as the problem without the body')`; `it('keeps the newest 20 reports
  after 25 runs')`.
- **Commit:** `feat(monitor): S3 state and report stores (F48)`. **Depends on:** 1005, 1006; G3 from 1000 for the
  404 rule. **Consumes:** `IMonitorStateStore`, `IRunReportStore`. **Produces:** the S3 stores for 1021.

### Task 1021: the Lambda entry (M)
- **Files.** `aws-lambda.entry.ts` (appendix §A.4); `ports/runner-environment.port.ts` (`IRunnerEnvironment`,
  appendix §A.3); `services/process.runner-environment.ts` (`ProcessRunnerEnvironment`, the only file of the
  package that reads `process.env`, allowed by 1009's ESLint entry); `interfaces/i-scheduled-invocation.ts`,
  `i-run-once-summary.ts`;
  `constants/runner-environment.constant.ts` (the bucket and Deno variable names of appendix §D, one copy for all
  three entries); `constants/runner-labels.constant.ts` (`AWS Lambda`, `Cloudflare Workers`, `Google Cloud Run`).
- **Behaviour.** Builds the parts once per cold start from `monitor-data.mjs`; the environment comes from
  `ProcessRunnerEnvironment.read()` (the runtime has no core, so no `EnvService`); Deno
  from `STAINLEX_TOOLCHAIN_DENO` when the bundle has scripts, with 1001's fallback if it applies.
- **Tests.** `it('runs the bundle's due checks once per call')`; `it('passes the adapter's environment to the
  run')` (a fake `IRunnerEnvironment`); `it('uses the refusing sandbox when the bundle has
  no scripts')`; `it('names the report s3://<bucket>/reports/<time>.html on the card')`.
- **Commit:** `feat(monitor): the AWS Lambda runner (F48)`. **Depends on:** 1020. **Consumes:** `runMonitorOnce`,
  the bundle. **Produces:** the Lambda runtime 1023 loads.
- **Dated 2026-12-12 (controller, pre-flight P8, P9).** `ports/runner-environment.port.ts` and
  `constants/runner-environment.constant.ts` are 1009's, `IRunOnceSummary` is 1008's, and the labels are the existing
  `runnerLabels` (1005): Files drop `constants/runner-labels.constant.ts` and `interfaces/i-run-once-summary.ts`.
- **Dated 2026-12-12 (controller, pre-flight P10).** Files gain `services/node-child.process-runner.ts`
  (`NodeChildProcessRunner implements IProcessRunner`; suffix to confirm, 1060), `services/env.toolchain.ts`
  (`EnvToolchain implements IToolchain`, Deno from `STAINLEX_TOOLCHAIN_DENO`) and
  `packages/monitor/src/services/deno.script-sandbox.ts` (a `shimPath` constructor parameter, default today's
  module-relative path; the entry passes the layer's `sandbox/runscope-shim.ts`). The sandbox's M13 security specs
  stay green. Test: `it('runs the shim from the given path')`.
- **Dated 2026-12-12 (controller, pre-flight P3).** The entry uses `GlobalClock`, `GlobalMonotonicClock` and
  `GlobalRandom` (1007).
- **Dated 2026-12-12 (controller, spike 1001).** Deno runs from the read-only layer with no write: the `/tmp` copy
  fallback is dropped.

### Task 1022: `template.yaml` (M)
- **Files.** `packages/monitor/templates/aws-lambda-template.yaml`; `services/monitor-init-template.spec.ts` cases.
- **Behaviour.** Appendix §D.1, each (U) field per raw 12 or commented UNCONFIRMED; one `NoEcho` parameter per env
  name; reserved concurrency 1; the layer only when the bundle has one (a comment tells the user to delete the layer
  block otherwise, since `init` does not read the bundle).
- **Tests.** `it('declares a NoEcho parameter per env name, sorted')`; `it('sets reserved concurrency 1 and a
  one-minute rate')`; `it('scopes the role to the one bucket')`; `it('writes the same bytes on two runs')`.
- **Commit:** `feat(monitor): the SAM template for the Lambda runner (F48)`. **Depends on:** 1000, 1012.
  **Produces:** the AWS deploy file.
- **Dated 2026-12-12 (controller, pre-flight P13).** Tests go in
  `packages/monitor/src/services/aws-lambda-template.spec.ts` (this task creates it).
- **Dated 2026-12-12 (controller, ledger ruling; raw 12 G1, G2).** Lambda re-queues a throttled async invocation for
  up to 6 hours by default, so `template.yaml` adds an `EventInvokeConfig` with `MaximumRetryAttempts: 0` and a
  `MaximumEventAgeInSeconds` no longer than the schedule interval (60). Reserved concurrency 1 stays; the ruling names
  the run lease as the overlap guard for a late duplicate fire (cost if wrong: a late duplicate fire, refused by the
  lease), so the Lambda entry's `NoRunLease` (appendix §A.4) is for the controller to confirm against it. Test:
  `it('drops a throttled fire instead of queueing it')`.

### Task 1023: AWS acceptance (M)
- **Files.** `aws-lambda.acceptance.spec.ts`; a check fixture under `test/fixtures/monitor-runners/`.
- **Tests.** `m16-aws-acceptance-1`, `-2` (in `processSpecs`), `-3` (appendix §F): the bundle from 1011 built in a
  temp directory, the handler imported from it, a `NodeScriptedServer` target and Slack, the in-memory S3.
- **Commit:** `test(monitor): AWS Lambda runner acceptance (F48)`. **Depends on:** 1021, 1022. **Produces:** the
  AWS proof lines for 1061.
- **Dated 2026-12-12 (controller, pre-flight P15).** The spec builds the runtimes in `beforeAll` by calling 1009's
  `buildMonitorRuntimes` into a temp directory, then runs `monitor bundle` against it; no prior `pnpm build`.

## Lane Cloudflare — Workers and Cron Triggers (1030–1033)

### Task 1030: the D1 store and lease (M)
- **Files.** `interfaces/i-d1-database.ts`, `i-d1-statement.ts`, `i-d1-run-result.ts` (appendix §A.3, members per
  G8); `services/d1.monitor-state-store.ts`; `services/d1.run-lease.ts`; `constants/d1-statements.constant.ts`
  (appendix §C.1–§C.2, the one copy the SQL file of 1032 is checked against); `test-support/in-memory-d1.spec-
  support.ts` (answers exactly those statements).
- **Behaviour.** Appendix §C.2; the lease holder is from `IRandom`; the state row's document is validated by the
  precompiled `state()` validator.
- **Tests.** `it('grants the lease once and refuses a second holder')`; `it('grants an expired lease')`; `it('gives
  back only its own lease')`; `it('reads a missing object as empty state with no problem')`; `it('writes 3 rows per
  run whatever the check count')`.
- **Commit:** `feat(monitor): D1 state and run lease (F48)`. **Depends on:** 1000, 1005, 1008. **Produces:** the D1
  adapters for 1031.

### Task 1031: R2 and the Worker entry (M)
- **Files.** `interfaces/i-r2-bucket.ts`; `services/r2.run-report-store.ts`;
  `services/worker-binding.runner-environment.ts` (`WorkerBindingRunnerEnvironment implements IRunnerEnvironment`,
  constructed from the `env` binding object); `cloudflare-workers.entry.ts`
  (appendix §A.4); `test-support/in-memory-r2.spec-support.ts`.
- **Behaviour.** Builds the parts per invocation; the environment is `WorkerBindingRunnerEnvironment.read()`, the
  `env` object's string values only; every run writes its report to R2 and keeps the newest 20; the
  run is kept alive through the context's wait-until (G10).
- **Tests.** `it('keeps only string bindings in the environment')`; `it('keeps the newest 20 reports after 25
  runs')`; `it('names the report r2://<bucket>/reports/
  <time>.html on the card')`; `it('runs with the precompiled validators only')`.
- **Commit:** `feat(monitor): the Cloudflare Workers runner (F48)`. **Depends on:** 1000, 1030. **Produces:** the
  Workers runtime 1033 loads.
- **Dated 2026-12-12 (controller, pre-flight P8, P9, P3).** The port, the variable names and `IRunOnceSummary` come
  from 1009 and 1008; the label is `runnerLabels.cloudflareWorkers`; the clock, monotonic clock and random are 1007's
  `Global*` adapters.
- **Dated 2026-12-12 (controller, ledger ruling; raw 12 G12).** Nothing inside the Worker times work with
  `performance.now` beyond the requester's I/O-bound latency: no CPU or duration measurement in the entry or its
  tests.

### Task 1032: `wrangler.toml` and the D1 schema (S)
- **Files.** `packages/monitor/templates/cloudflare-wrangler.toml`, `cloudflare-monitor-d1-schema.sql`;
  init-template spec cases.
- **Behaviour.** Appendix §D.2; the schema's statements equal 1030's constants.
- **Tests.** `it('fires every minute')`; `it('lists one secret put per env name')`; `it('matches the D1 statements
  the store runs')`; `it('writes the same bytes on two runs')`.
- **Commit:** `feat(monitor): wrangler config and D1 schema for the Workers runner (F48)`. **Depends on:** 1000,
  1012, 1030.
- **Dated 2026-12-12 (controller, pre-flight P13).** Tests go in
  `packages/monitor/src/services/cloudflare-template.spec.ts` (created here). `it('matches the D1 statements the store
  runs')` moves to `packages/monitor-runners/src/services/ d1-statements.spec.ts`, reading the SQL template by path,
  so no `packages/monitor` spec imports the runners package (no cycle).

### Task 1033: Cloudflare acceptance (M)
- **Files.** `cloudflare-workers.acceptance.spec.ts`.
- **Tests.** `m16-workers-acceptance-1` to `-4` (appendix §F): the bundle built in a temp directory, its
  `index.mjs` imported in Node, `scheduled()` called with a fake `env` (in-memory D1 and R2, the target and Slack
  hosts loopback); plus `it('measures the run's CPU time in Node for 100 fixture checks')`, which records the figure
  in the ledger for `[limits]` (design §13 item 2) and asserts nothing about Workers.
- **Commit:** `test(monitor): Cloudflare Workers runner acceptance (F48)`. **Depends on:** 1031, 1032.
- **Dated 2026-12-12 (controller, pre-flight P15).** The spec builds the runtimes in `beforeAll` with 1009's
  `buildMonitorRuntimes` into a temp directory. The CPU figure is measured in Node only, never with `performance.now`
  inside the Worker (ledger ruling).

## Lane GCP — Cloud Run and Cloud Scheduler (1040–1043)

### Task 1040: the Cloud Storage stores (M)
- **Files.** `interfaces/i-gcs-object-client.ts`, `i-gcs-object-read.ts`, `i-gcs-write-result.ts`;
  `services/json-api.gcs-object-client.ts` (over `IHttpRequester`, endpoints per G17);
  `services/gcp-metadata-token-provider.service.ts` (G18; caches the token until its expiry from `IClock`);
  `services/gcs.monitor-state-store.ts` (`revision` = the generation; writes with `ifGenerationMatch`, `0` when the
  read found none); `services/gcs.run-report-store.ts`; `test-support/fake-gcs-server.spec-support.ts` (a
  `NodeScriptedServer` that enforces the precondition with a 412).
- **Tests.** `it('keeps the newer state and raises StateConflict')`; `it('creates the object only if absent')`;
  `it('reads a missing object as empty state with no problem')`; `it('fetches one token per expiry')`;
  `it('keeps the newest 20 reports after 25 runs')`.
- **Commit:** `feat(monitor): Cloud Storage state and report stores (F48)`. **Depends on:** 1000, 1005.
  **Produces:** the stores for 1041.
- **Dated 2026-12-12 (controller, pre-flight P12).** Files gain `services/routing.monitor-state-store.ts`
  (`RoutingMonitorStateStore`) and `services/routing.run-report-store.ts` (`RoutingRunReportStore`), in
  `@stainlex/monitor-runners`: each sends a `gs://` path to the Cloud Storage store and any other path to the file
  store, because core builds its parts once and the path arrives later in the request. Core binds them (1041). Tests:
  `it('routes a gs:// path to Cloud Storage and a file path to disk')`.

### Task 1041: `monitor serve` (M)
- **Files.** `apps/cli/src/services/monitor-serve-command.service.ts`, `interfaces/i-monitor-serve-command-options.ts`;
  `packages/core/src/monitor.wiring.ts` (the `gs://` choice of design §8); `IMonitorCore.serve` or the CLI calling
  `runMonitorOnce` through core's parts (whichever keeps the command a router; the implementer records which);
  `EnvService` (`PORT`, G16).
- **Behaviour.** Design §8: `POST /run`, single flight `429`, `404` otherwise, SIGTERM as the daemon's.
- **Tests.** `it('runs once per POST /run and answers the totals')`; `it('answers 429 while a run is in flight')`;
  `it('answers 404 to any other path')`; `it('abandons the run on SIGTERM and writes nothing')`.
- **Commit:** `feat(monitor): monitor serve for Cloud Run (F48)`. **Depends on:** 1040. **Produces:** the entry
  1042 and 1043 use.
- **Dated 2026-12-12 (controller, pre-flight P12).** `monitor serve` calls `IMonitorCore.runOnce` (1008); no
  `IMonitorCore.serve`. Files gain `packages/core/package.json` and its tsconfig references
  (`@stainlex/monitor-runners`), core's `monitor.wiring.ts` binding the two routing stores (1040),
  `EnvService.resolvePort()` (the `PORT` variable, default 8080, raw 12 G16), and `pnpm-lock.yaml`.

### Task 1042: the Cloud Run deploy files (S)
- **Files.** `packages/monitor/templates/gcp-service.yaml`, `gcp-deploy-cloud-run.sh`, `gcp-Dockerfile.cloud-run`;
  init-template spec cases; `tools/monitor-docker.spec.ts` (the derived image starts `monitor serve`).
- **Behaviour.** Appendix §D.3; `set -eu`; no value inline.
- **Tests.** `it('sets max instances 1 and concurrency 1')`; `it('maps each env name from Secret Manager')`;
  `it('makes the service private and grants only the scheduler invoker')`; `it('writes the same bytes on two
  runs')`.
- **Commit:** `feat(monitor): Cloud Run deploy files (F48)`. **Depends on:** 1000, 1012, 1041.
- **Dated 2026-12-12 (controller, pre-flight P13).** Tests go in `packages/monitor/src/services/gcp-template.spec.ts`
  (created here).
- **Dated 2026-12-12 (controller, pre-flight P16).** The base image's `ENTRYPOINT` is exec form, which does not expand
  variables, so `Dockerfile.cloud-run` replaces it whole in shell form: `ENTRYPOINT ["sh", "-c", "exec node
  /app/apps/cli/dist/main.js monitor serve --state \"$STAINLEX_MONITOR_STATE\" --report-prefix
  \"$STAINLEX_MONITOR_REPORTS\""]`. `tools/monitor-docker.spec.ts` asserts it: `it('starts monitor serve with the
  variables expanded')`.

### Task 1043: GCP acceptance (M)
- **Files.** `apps/cli/src/services/cli-program.monitor-serve.spec.ts` (in `processSpecs`).
- **Tests.** `m16-cloud-run-acceptance-1` to `-3` (appendix §F): `monitor serve` in process on a loopback port, the
  fake Cloud Storage, a target and Slack; the scripted check on the seeded Deno.
- **Commit:** `test(monitor): Cloud Run runner acceptance (F48)`. **Depends on:** 1041, 1042.

## Docs (1050–1051)

### Task 1050: the agent guide and the migration guide (M)
- **Files.** `docs/agents/monitor.md` §7 "Schedule it": a subsection "On a serverless runner" (`monitor bundle`,
  `monitor init --target`, `monitor serve`, what each runner supports, the secret commands, the one-minute floor);
  `wiki/04-migration/runscope-migration-guide.md` §6: "Or run it off your production cloud", a link to 1051's page.
- **Behaviour.** Every provider figure cites design §3 or raw 12, else says UNCONFIRMED.
- **Tests.** `python tools/verify-wiki.py`; the agent-guide spec of M13 (972), extended with `it('names every
  --target value')`.
- **Commit:** `docs(monitor): serverless runners in the agent and migration guides (F48)`. **Depends on:** 1023,
  1033, 1043.

### Task 1051: "Run your monitor off your production cloud" (M)
- **Files.** `docs/agents/monitor-off-production-cloud.md` (create), its row in `docs/agents/index.md`.
- **Behaviour.** Why (the account that hosts production takes the monitor with it); choosing a runner (the design §4
  table and costs, cited); a walk-through per runner (bundle or image, init, the user's own deploy commands, secrets);
  **watch the watcher** (design §12: two runners on different providers, a daily heartbeat check per runner, why
  missed-run detection needs a run, the Workers redeploy note); P8 (stainlex never deploys, hosts or phones home).
- **Tests.** `python tools/verify-wiki.py`; `it('cites a source or UNCONFIRMED for every provider figure')` (a
  docs spec over the page's numbers).
- **Commit:** `docs(monitor): run your monitor off your production cloud (F48)`. **Depends on:** 1050.
- **Dated 2026-12-12 (controller, ledger note; raw 12 G20).** The cost section states that Cloud Run's request-based
  billing counts the cold start toward vCPU-seconds.

## Close (1060–1062)

### Task 1060: names to confirm (S)
- **Files.** `wiki/07-implementation/phase-3/m16-serverless-runners-names-to-confirm-v1.md` (create): design §19's
  names, each with alternatives, as the M13 names page does. **Commit:** `docs(wiki): M16 names to confirm (F48)`.

### Task 1061: proof (S)
- **Files.** `wiki/07-implementation/phase-3/m16-serverless-runners-proof-v1.md` (create): each appendix §F row with
  its test, run, commit and date; the open items awaiting the user (S-decisions, the UNCONFIRMED items still open).
  **Commit:** `docs(wiki): M16 proof (F48)`. **Depends on:** 1023, 1033, 1043, 1051.

### Task 1062: the M16 gate (S)
- **Do.** The full gate (`pnpm check`, the unit and process projects at `--maxWorkers=2`, `pnpm typecheck`, lint),
  the determinism compare, `python tools/verify-wiki.py`, `python tools/generate-exports.py`; a dated note on F48
  that M16 is built, pending the user's rulings.
- **Commit:** `chore(monitor): the M16 gate (F48)`. **Depends on:** every task.

---

## Self-review

| Decision or design section | Tasks |
|---|---|
| Three runners now, as M16 | 1020–1023, 1030–1033, 1040–1043 |
| AWS: SAM template (function, schedule, S3 bucket, least-privilege role) | 1022 |
| AWS: scripts through a Deno layer, Linux x64, 250 MB limit | 1001, 1011 (`BundleTooLarge`), 1021, 1023 (`-2`) |
| Workers Paid; the free plan's 10 ms is too little | 1032 (`[limits]`), 1033 (CPU measure), 1051 |
| Workers: scripts refused at bundle time with a diagnostic | 1003, 1011, 1033 (`-4`) |
| Workers: `matchesSchema` and the check-file schema pre-compiled, never at run time | 1002, 1006, 1009 (scan), 1011, 1033 (`-3`) |
| Workers: state in D1, not KV | 1030, 1032 |
| GCP: the existing image, max 1 instance, "run once" HTTP entry, Scheduler with OIDC | 1041, 1042 |
| GCP: state in Cloud Storage with generation preconditions | 1040, 1043 (`-2`) |
| GCP: `service.yaml` and a `gcloud` script; scripts and `matchesSchema` supported | 1042, 1043 (`-3`) |
| The user deploys; stainlex never deploys, hosts or phones home (P8, D139) | global constraints, 1051 |
| Secrets through each provider's mechanism, never in files | 1012, 1022, 1032, 1042, 1023 (`-3`) |
| Watch the watcher; two runners on different providers | 1051 |
| A runtime-neutral run entry with in-memory files and injected ports | 1004–1008 |
| `IMonitorFileSource`; S3, D1, GCS state; the precompiled-validator path | 1004, 1020, 1030, 1040, 1006 |
| `monitor bundle`; `monitor init --target` | 1011, 1012 |
| No overlap: reserved concurrency 1, the D1 lease, max instances 1 and the precondition | 1022, 1030, 1042, 1040 |
| The HTML report and "View full run" per provider, no public link | 1005, 1020, 1031, 1040 |
| 2026-12-12: a report on every run, newest 20 per runner (S-5 changed) | 1005, 1008, 1020, 1031, 1040 |
| 2026-12-12: no lint exception; `IRunnerEnvironment`, one allowed reader file | 1009, 1021, 1031 |
| Identifying headers unchanged | 1021, 1031 (`cliVersion` from the bundle), 1041 |
| Failure modes at target load (design §13) | 1030 (3 rows a run), 1033 (CPU), 1011 (request count), 1005 |
| UNCONFIRMED register | 1000, 1001, 1002; every (U) field in 1022, 1032, 1042 |
| Design §17 decisions S-1 to S-11 | 1009 (1), 1012 (2), 1020 (3), 1040 (4), 1005 (5), 1031 (6), 1041 (7), 1010 (8), 1051 (9), 1000 (10), 1009 and 1032 (11) |
| D139 (approved 2026-12-12) | the decision log; 1062's note |
| Design §19 names | 1060 |

**Consistency.** No "TBD". Every provider figure on these pages cites a design §3 key or is in appendix §G with the
task that confirms it. A user ruling against an S-decision changes the named briefs before dispatch.
