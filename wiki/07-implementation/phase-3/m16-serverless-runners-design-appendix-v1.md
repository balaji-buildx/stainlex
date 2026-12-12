---
title: M16 serverless runners design appendix (v1) — signatures, bundle, stored shapes, deploy files, UNCONFIRMED
version: 1
status: approved 2026-12-12 by the maintainer, with the dated changes noted on the page
milestone: M16
---

# M16 serverless runners design appendix

The canonical shapes of the [M16 design](m16-serverless-runners-design-v1.md). A task brief on the
[M16 plan](m16-serverless-runners-plan-v1.md) cites a section here and never restates it. Paths are under
`packages/monitor/src/` unless they name `packages/monitor-runners/src/` (`runners/` below) or another root. Every
interface is `I`-prefixed, one per file in `interfaces/`, with detailed JSDoc; every enum is in `enums/`.

> **Dated 2026-12-12 (the maintainer, approval).** Edited in place: §A.2 drops `isReportOnMessageOnly` (every run
> writes its report, newest 20 kept per runner); §A.3 adds `IRunnerEnvironment` and its two adapters; §A.4's entries
> read their environment through it.

> **Dated 2026-12-12 (the maintainer, rename).** Every monitor environment variable now carries the `STAINLEX_MONITOR_` prefix and the D1 tables are `_stainlex_<name>` in snake_case: `MONITOR_ENVIRONMENT` is `STAINLEX_MONITOR_ENVIRONMENT`, `MONITOR_DB` is `STAINLEX_MONITOR_DB`, the R2 binding `MONITOR_REPORTS` is `STAINLEX_MONITOR_REPORT_BUCKET`, `MONITOR_REPORTS_BUCKET` is `STAINLEX_MONITOR_REPORT_BUCKET_NAME`, `MONITOR_DEPLOY_*` is `STAINLEX_MONITOR_DEPLOY_*`, `STAINLEX_RUNNER_INTERVAL` is `STAINLEX_MONITOR_RUNNER_INTERVAL`, and the tables `monitorState` and `monitorLease` are `_stainlex_monitor_state` and `_stainlex_monitor_lease` (columns unchanged). Where this page names a variable or table, it names the new one.

## §A. Signatures

### A.1 Ports

| Port file | Members |
|---|---|
| `ports/monitor-file-source.port.ts` `IMonitorFileSource` | `listFiles(directory: string): readonly string[]` (every path under it, `/`-separated, sorted; throws `MonitorDirectoryUnreadableException` when the directory is missing, as `readdirSync` throws today); `readFile(path: string): Uint8Array` (throws when absent, as `readFileSync` does, so the reader's handling is unchanged); `exists(path: string): boolean` |
| `ports/monitor-state-store.port.ts` `IMonitorStateStore` (changed) | `read(path: string): Promise<IMonitorStateRead>`; `write(path: string, state: IMonitorState, revision: string \| null): Promise<IMonitorStateWriteOutcome>` |
| `ports/run-report-store.port.ts` `IRunReportStore` | `write(path: string, chunks: Iterable<string>): Promise<void>` (whole or nothing; throws with the cause); `prune(directory: string, kept: number): Promise<void>` (deletes all but the newest `kept` names under it) |
| `ports/schema-validator-source.port.ts` `ISchemaValidatorSource` | `checkFile(): IDocumentValidator<IMonitorCheckFile>`; `environmentsFile(): IDocumentValidator<IMonitorEnvironmentsFile>`; `state(): IDocumentValidator<IMonitorState>`; `responseSchema(resolved: IResolvedResponseSchema): IResponseValidatorLookup` |
| `ports/run-lease.port.ts` `IRunLease` | `take(holder: string, now: Date): Promise<boolean>`; `giveBack(holder: string): Promise<void>` |

- `IMonitorStateRead` gains `revision: string | null`: the store's opaque version of what it read (the Cloud
  Storage generation; `null` for the file, S3 and D1 stores and for a missing object).
- `IMonitorStateWriteOutcome` (new): `isWritten: boolean`, `problem: string | null`, `isConflict: boolean`.
  `MonitorRunService` turns `isConflict` into `Monitor/StateConflict` and any other problem into
  `Monitor/StateUnwritable` (§E).
- `IDocumentValidator<T>` (new): `validate(document: unknown): document is T` and `errors(): readonly ErrorObject[]`
  (Ajv's `ErrorObject`), the shape of Ajv's `ValidateFunction` both sources satisfy. `unknown` appears only as parsed
  input narrowed at once (M13 global constraints).
- **Dated 2026-12-12 (controller, review of 1004).** `IMonitorFileSource` raises no `MonitorDirectoryUnreadableException`:
  a missing directory or file surfaces as the file system's ENOENT-coded error from both adapters (the in-memory one
  mimics it). No new exception. `NodeMonitorFileSource.listFiles` lists regular files only, so a dangling symbolic
  link is skipped.
- `IResponseValidatorLookup` (new): `validator: IDocumentValidator<JsonValue> | null`, `reason: string | null`; a
  `null` validator makes `matchesSchema` skip with `reason`, never pass.
- **Dated 2026-12-12 (controller, pre-flight P5).** `IDocumentValidator<T>` is Ajv's `ValidateFunction` shape, not a
  method pair: callable `(document: unknown): document is T` with `readonly errors?: readonly ErrorObject[] | null`.
  Both sources return Ajv's function or the standalone export unwrapped.

### A.2 The run entry

| File | Signature |
|---|---|
| `monitor-run.wiring.ts` | `createMonitorRunner(parts: IMonitorRunnerParts): MonitorRunService`: the one construction of the run path; `createMonitorModule` and `runMonitorOnce` both call it |
| `run-monitor-once.function.ts` | `runMonitorOnce(request: IMonitorRunOnceRequest, parts: IMonitorRunnerParts, signal: AbortSignal): Promise<IMonitorRunReport>` |
| `interfaces/i-monitor-runner-parts.ts` | `IMonitorRunnerParts extends Pick<IMonitorModuleParts, 'clock' \| 'monotonicClock' \| 'httpRequester' \| 'slackNotifier' \| 'stateStore' \| 'scriptSandbox' \| 'timer' \| 'yamlSourceService' \| 'specPointerService' \| 'generatorVersion' \| 'loadApiModel'>` plus `fileSource`, `reportStore`, `validatorSource`, `runLease`, `random` (writer-kit's `IRandom`, for the lease holder) |
| `interfaces/i-monitor-run-once-request.ts` | `IMonitorRunOnceRequest`: `checkDirectory`, `statePath`, `reportDirectory: string \| null`, `environment`, `runnerLabel: string`, `label: string \| null`, `buildSource: IMonitorBuildSource` |

`IMonitorModuleParts` gains `fileSource`, `reportStore`, `validatorSource`, so `IMonitorRunnerParts` stays a `Pick`
plus the two runner-only parts and nothing is declared twice. `runMonitorOnce`:
1. takes the lease with a holder from `IRandom`; not granted → returns a report with no results and a
   `Monitor/RunLeaseHeld` Warning, having sent and written nothing;
2. names the report `<reportDirectory>/<UTC start time>.html` by the daemon's rule (moved to
   `services/run-report-name.function.ts`, shared by both);
3. calls `MonitorRunService.run` with `names: []`, `isDueOnly: true`, `runnerIntervalMs: 60_000`,
   `isNotifying: true`, `overlapSkippedByName: new Map()` and `runnerLabel`;
4. prunes the report directory to `daemonReportsKept` (20) after every run's report is written;
5. gives the lease back in a `finally`, so a thrown run frees it.

`IMonitorDaemonRequest` gains `runnerLabel: string | null` (§10 of the design). Every run writes its report, as the
CLI and the daemon already do (decision S-5 as changed, 2026-12-12), so `IMonitorRunRequest` gains no field.

**Dated 2026-12-12 (controller, pre-flight P4, P9, P12).** `IMonitorDaemonRequest` also gains `repositoryRoot: string`,
the root edit paths are relative to (the bundled runners pass the check directory). `IRunOnceSummary` and
`summariseRunOnce` live beside `runMonitorOnce` (1008). `IMonitorCore` gains `runOnce(request: IMonitorRunOnceRequest,
signal: AbortSignal): Promise<IMonitorRunReport>`, wired over the module's parts with `NoRunLease`; `monitor serve`
calls it. `IMonitorRunnerParts`' `clock`, `monotonicClock` and `random` are bound on the runners to `GlobalClock`,
`GlobalMonotonicClock` and `GlobalRandom` (1007, P3).

### A.3 Runner client interfaces (`runners/interfaces/`)

Only the members the adapters call; the real clients are bound in the entries, the fakes in specs.

| Interface | Members | Bound to |
|---|---|---|
| `IS3ObjectClient` | `getObject(bucket, key): Promise<string \| null>` (`null` for missing); `putObject(bucket, key, body, contentType): Promise<void>`; `listKeys(bucket, prefix): Promise<string[]>`; `deleteObject(bucket, key): Promise<void>` | `AwsSdkS3ObjectClient` over `@aws-sdk/client-s3` (S-3) |
| `ID1Database` | `prepare(sql: string): ID1Statement`; `ID1Statement.bind(...values: D1Value[]): ID1Statement`, `first<T>(): Promise<T \| null>`, `run(): Promise<ID1RunResult>` with `changes: number` | the Worker's D1 binding (member names UNCONFIRMED, §G) |
| `IR2Bucket` | `put(key, body, contentType)`, `list(prefix): Promise<string[]>`, `delete(key)` | the Worker's R2 binding (member names UNCONFIRMED, §G) |
| `IRunnerEnvironment` (`runners/ports/runner-environment.port.ts`) | `read(): Readonly<Record<string, string>>`: the environment `runMonitorOnce` receives | `ProcessRunnerEnvironment` (`services/process.runner-environment.ts`, Lambda; the one file ESLint allows to read `process.env` beside `EnvService`); `WorkerBindingRunnerEnvironment` (`services/worker-binding.runner-environment.ts`, Workers; constructed from the `env` binding object, keeps string values only) |
| `IGcsObjectClient` | `read(bucket, name): Promise<IGcsObjectRead>` (`text`, `generation`, or missing); `write(bucket, name, body, ifGenerationMatch: string): Promise<IGcsWriteResult>` (`isPreconditionFailed`); `list(bucket, prefix)`; `delete(bucket, name)` | `JsonApiGcsObjectClient` over `IHttpRequester` with `GcpMetadataTokenProvider` (S-4; endpoints UNCONFIRMED, §G) |

- **Dated 2026-12-12 (controller, review of 1030).** `ID1RunResult` follows facts G8, not the shorthand above: the
  run's `changes` is `meta.changes` (`meta.rows_written` also exists but no adapter reads it), and `ID1Statement.first`
  takes a column name (`first<T>(column)`). The in-memory fakes of the runners' specs live in `services/` as
  `*.spec-support.ts` (the rule of `tools/check-file-placement.mjs`), not in a `test-support/` folder as the plan's task
  files say.

- **Dated 2026-12-12 (controller, task 1040 fix round 1).** `IGcsObjectClient.write` takes one `IGcsObjectWrite` (`bucket`,
`name`, `body`, `contentType`, `ifGenerationMatch: string | null`), because A.3's four positional arguments plus the
`contentType` a media upload needs make five, over the four-parameter cap; `null` omits the precondition, as the report
store does. `IGcsObjectRead` and `IGcsWriteResult` also carry a `problem: string | null` member. The client never
rejects from `read` or `write`: a token failure or an unreadable answer is a `problem`, which the state store reports
as `isAccessFailure` (read) or `isWritten: false` (write). Three calls go beyond G17 and are UNCONFIRMED until
cited: the read pinned to the generation (`objects.get` with `alt=media&ifGenerationMatch=<generation>`),
`objects.list` (`GET .../o?prefix=&pageToken=`, `items[].name`, `nextPageToken`) and `objects.delete`
(`DELETE .../o/<encoded name>`, 404 taken as gone). Raw 12 is not edited; task 1000's source check confirms them.

### A.4 Entries (`runners/`)

| File | Export | Behaviour |
|---|---|---|
| `aws-lambda.entry.ts` | `handler(event: IScheduledInvocation): Promise<IRunOnceSummary>` | builds the parts once per cold start (`ProcessRunnerEnvironment`, S3 stores, `PrecompiledValidatorSource`, `BundledApiModelLoader`, `InMemoryMonitorFileSource`, `NodeHttpRequester`, `WebhookSlackNotifier`, `NodeTimer`, `DenoScriptSandbox` when the bundle has scripts else `RefusingScriptSandbox`, `NoRunLease`); runs `runMonitorOnce`; returns the totals |
| `cloudflare-workers.entry.ts` | default export `{ scheduled(controller, env, context) }` | builds the parts per invocation (`WorkerBindingRunnerEnvironment` over `env`, D1 store and lease, R2 store, `GlobalTimer`, `RefusingScriptSandbox`, the precompiled validators), keeps the run alive with the context's wait-until (UNCONFIRMED member) |
| `apps/cli` `monitor-serve-command.service.ts` | `monitor serve` | §8 of the design: `node:http` listener, single flight, `runMonitorOnce` over core's parts with `NoRunLease` |

`IRunOnceSummary` (new): `checks`, `failed`, `messagesSent`, `isLeaseHeld`. The entries read their bucket names and
table names from environment variables named in §D (names to confirm).

**Dated 2026-12-12 (controller, review of 1021).** The Lambda `handler` takes no event parameter, so there is no `IScheduledInvocation`: a scheduled invocation carries nothing the run reads. The Lambda timer is `GlobalTimer` (1007, P3), not `NodeTimer`; the Lambda parts also use `GlobalClock`, `GlobalMonotonicClock` and `GlobalRandom`.

## §B. The bundle

### B.1 Layout

```
<out>/                      # default: dist/monitor-<target>
  function/                 # aws-lambda; for cloudflare-workers the same two files sit in <out>/
    index.mjs               # the prebuilt runtime for the target, copied byte for byte
    monitor-data.mjs        # this bundle's data module
  layer/                    # aws-lambda, only when a check has a script
    bin/deno                # Linux x64, the version and SHA-256 of tools/seeds/deno.json
    deno-dir/               # the seeded DENO_DIR
    sandbox/runscope-shim.ts
  bundle-summary.json       # §6 step 7 of the design
```

`monitor-data.mjs` exports, in this order, with keys sorted: `target`, `cliVersion`, `files` (each check file's and
`environments.yml`'s path from the check directory and its text), `apiModel` (B.2, or `null`), `validators`
(B.3), `hasScripts`. Two bundles of the same inputs are byte-identical (P3).

**Dated 2026-12-12 (controller rulings 1 and 4, task 1011).** `monitor-data.mjs` exports `createPrecompiledValidators(helpers)`
in place of a `validators` value: a factory the runtime entry calls with the Ajv helpers it bundles, so the data module
imports nothing and never imports the runtime back. `files` is sorted by path and `bundle-summary.json` has sorted
keys; the `apiModel` snapshot keeps the SDK-model builder's own (deterministic) key order, because key order under
`paths` is the tie-break between equally specific templates in operation matching. Every bundled file sits under
`monitors/` (`bundledCheckDirectory`), which a runner passes as its check directory. The layer's Deno must be a Linux
x86-64 ELF (System V or Linux ABI, an executable or shared object), matching the template's `x86_64` architecture.

### B.2 The SDK-model snapshot

`ApiModelSnapshotService.toSnapshot(model: IMonitorApiModel): IApiModelSnapshot` and
`fromSnapshot(snapshot): IMonitorApiModel`. The whole `ISdkModel` and `ISpecDocument`, with every `Map` or `Set`
field written as a sorted entry array and named in `apiModelMapFields` (a constant, the one list both directions
read). Spike 1002 lists those fields from the code; a field added later without an entry fails
`it('round-trips the SDK model of the basic fixture')`.

**Dated 2026-12-12 (controller, spike 1002).** No `Map` or `Set` field needs encoding (`apiModelMapFields` is empty
and is dropped): the snapshot is plain JSON of the model and, of the spec, only `bundledDocument` and
`openapiVersion`; `sourceFiles` and `positions` are not JSON and the run does not read them. The standalone
validators' `ajv/dist/runtime/ucs2length` and `equal` requires become ES-module imports bundled into the runtime
(1009).

**Dated 2026-12-12 (controller ruling, task 1010 review):** the snapshot also keeps `document` trimmed to `{ openapi, info, servers }`, because check-preflight reads `document.servers` for the first-server fallback.

### B.3 Pre-compiled validators

`PrecompiledValidatorBuilder.build(sources): string` emits one ES module through Ajv's standalone code with these
exports: `checkFile`, `environmentsFile`, `state`, and `responses`, a frozen object from schema pointer to
validator. The response schemas are those `ResponseSchemaService` would compile for every `matchesSchema` step the
checks hold, after `OpenapiSchemaTranslatorService`, with the same Ajv options (`Ajv2020` for OpenAPI 3.1). A
pointer missing from `responses` makes `PrecompiledValidatorSource.responseSchema` return
`reason: 'the response schema was not pre-compiled at bundle time'`.

**Dated 2026-12-12 (task 1011).** `PrecompiledValidatorBuilder` is `PrecompiledValidatorBuilderService.build(responseSchemas):
IPrecompiledValidatorBuild` (`factorySource`, the `export function createPrecompiledValidators(helpers)` text, and
`validatorCount`). Each response schema compiles on its own Ajv instance into its own scope, so one that Ajv cannot
compile, or that needs a helper other than `ucs2length` and `equal`, is left out alone. Every response schema of every
operation is pre-compiled, because a `request` step's operation is matched only at run time.

## §C. Stored shapes

### C.1 State

The M13 state format, unchanged. S3: `s3://<bucket>/monitor-state.json`. Cloud Storage:
`gs://<bucket>/monitor-state.json`. D1, `monitor-d1-schema.sql`:

```
CREATE TABLE IF NOT EXISTS _stainlex_monitor_state (
  id TEXT PRIMARY KEY,            -- always 'state'
  document TEXT NOT NULL,         -- the state JSON, as the file store writes it
  updatedAt INTEGER NOT NULL      -- epoch milliseconds, from IClock
);
CREATE TABLE IF NOT EXISTS _stainlex_monitor_lease (
  id TEXT PRIMARY KEY,            -- always 'run'
  holder TEXT NOT NULL,
  expiresAt INTEGER NOT NULL
);
INSERT OR IGNORE INTO _stainlex_monitor_lease (id, holder, expiresAt) VALUES ('run', '', 0);
```

SQLite has no JSON column type, so `document` is the JSON text the file store writes, validated on read by the
pre-compiled `state` validator. Column names are camelCase.

### C.2 The D1 lease

- **Take:** `UPDATE _stainlex_monitor_lease SET holder = ?1, expiresAt = ?2 WHERE id = 'run' AND expiresAt <= ?3` with the
  holder, `now + 900_000` (15 min, W-LIM's wall limit) and `now`; granted when the result's `changes` is 1.
- **Give back:** `UPDATE _stainlex_monitor_lease SET expiresAt = 0 WHERE id = 'run' AND holder = ?1`.
- **State write:** `INSERT INTO _stainlex_monitor_state (id, document, updatedAt) VALUES ('state', ?1, ?2) ON CONFLICT(id) DO
  UPDATE SET document = excluded.document, updatedAt = excluded.updatedAt` (upsert support in D1 UNCONFIRMED, §G).

### C.3 Reports

`<prefix>/reports/<UTC start time with : as ->.html`, the daemon's name, in the state's bucket (S3, Cloud Storage) or
the R2 bucket. Written on every run; newest 20 kept per runner (2026-12-12).

## §D. Deploy-file outlines

Each template opens with the comment block of design §7. A field marked (U) is UNCONFIRMED and is written only
after task 1000 records its source, else with an `UNCONFIRMED` comment.

### D.1 `template.yaml` (AWS SAM)

- `Parameters`: one `NoEcho` string per environment name, sorted; `ScheduleState` (enabled by default).
- `MonitorFunction`: Node runtime (version (U)), `CodeUri: function/`, handler `index.handler`, architecture x86_64,
  memory 512 MB, timeout 300 s (within L-QUO's 30 min), reserved concurrency 1 (U), `Environment.Variables`: each
  parameter, `STAINLEX_MONITOR_BUCKET`, `STAINLEX_TOOLCHAIN_DENO` pointing into the layer (mount path (U));
  `Layers`: `DenoLayer` only when the bundle has `layer/`.
- `MonitorSchedule`: EventBridge Scheduler, `rate(1 minute)` (EB-SCH), flexible window off (U), retry policy with no
  retries (U), target the function.
- `MonitorBucket`: S3, all public access blocked (U), server-side encryption (U).
- `MonitorRole`: `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` on `bucket/*`; `s3:ListBucket` on `bucket`
  (both resources, both needed, U); the basic execution policy for logs (U). The scheduler's role may only invoke
  this function (U).
- Secrets Manager: the docs show the optional dynamic reference for a parameter's value (syntax (U)).

### D.2 `wrangler.toml` and `monitor-d1-schema.sql`

- `main = "index.mjs"`, a compatibility date (U), `[triggers] crons = ["* * * * *"]` (W-CRON), the D1 binding
  `STAINLEX_MONITOR_DB` and the R2 binding `STAINLEX_MONITOR_REPORT_BUCKET` (keys (U)), `[limits] cpu_ms` (U, W-LIM's 30 s default unless
  task 1033's measure says more).
- A comment lists `wrangler d1 create`, `wrangler d1 execute --file monitor-d1-schema.sql` and one
  `wrangler secret put NAME` per environment name (commands (U)).

### D.3 `service.yaml`, `deploy-cloud-run.sh`, `Dockerfile.cloud-run`

- `service.yaml` (Knative shape (U)): the image, max instances 1, container concurrency 1, the service account, the
  `STAINLEX_MONITOR_STATE` and `STAINLEX_MONITOR_REPORTS` variables, each secret mapped from Secret Manager.
- `deploy-cloud-run.sh` (`set -eu`, every value from a variable the user sets at its top): build and push the image,
  `gcloud run services replace service.yaml`, make the service private, grant the scheduler's service account the
  invoker role, create the bucket and grant object use, create the Cloud Scheduler job every minute in UTC
  (CS-CRON) with an OIDC token for the service URL and no retries (every flag (U)).
- `Dockerfile.cloud-run`: `FROM` the user's `stainlex-monitor` image; `COPY monitors /work/monitors`; the entry point
  `monitor serve --state "$STAINLEX_MONITOR_STATE" --report-prefix "$STAINLEX_MONITOR_REPORTS"`.

## §E. New diagnostic rows (F4, "Stainlex-only codes", owner F48)

| Code | Severity | Raised when |
|---|---|---|
| `Monitor/BundleScriptUnsupported` | Error | `monitor bundle --target cloudflare-workers` finds a `before` or `after` script |
| `Monitor/BundleTooLarge` | Error | the AWS bundle's function and layer exceed 250 MB unzipped (L-QUO) |
| `Monitor/RunLeaseHeld` | Warning | a run could not take the run lease; it ran nothing |
| `Monitor/StateConflict` | Warning | the state changed since the run read it; this run's state was not written |
| `Monitor/StateUnwritable` | Error | the state store failed to write; the run's report and Slack stand |

**Dated 2026-12-12 (task 1011 and its review fix round 1).** `Monitor/BundleTooLarge` is also raised for a Workers
bundle over the 64 MiB uncompressed script cap (G11). `Monitor/BundleScriptUnsupported` is also raised when a scripted
`aws-lambda` bundle finds no Deno, no seeded `DENO_DIR`, or a Deno that is not a Linux x86-64 executable. A new row,
`Monitor/BundleRuntimeMissing` (Error; name to confirm, 1060): the prebuilt runtime for the target is missing from
`@stainlex/monitor-runners`' `dist/runtime`. `Monitor/LiteralSecret` is widened to Warning, Error: Error when
`monitor bundle` refuses it. `Monitor/ImportTargetExists` also covers a non-empty `monitor bundle --out`. F4 carries all
of these.

## §F. Acceptance tests per runner

| Runner | Test (task) | Proves |
|---|---|---|
| shared | `it('runs a request check from an in-memory file source without touching the disk')` (1008) | the neutral entry |
| shared | `it('skips matchesSchema, never passes, when the schema was not pre-compiled')` (1006) | review focus 8 holds |
| AWS | `m16-aws-acceptance-1`: two handler calls a minute apart, failing then passing target: one failure card, one recovered card, the state in the fake S3, two report objects named by time (1023) | the whole run |
| AWS | `m16-aws-acceptance-2`: a scripted check runs through `DenoScriptSandbox` pointed at the bundle's `layer/` layout on the host's seeded Deno (1023, a `processSpecs` spec) | scripts on Lambda's layout |
| AWS | `m16-aws-acceptance-3`: no sentinel secret in `function/`, `layer/`, `template.yaml`, the state or the report (1023) | secrets |
| Workers | `m16-workers-acceptance-1`: `scheduled()` twice with a fake D1 and R2: failure then recovered, one state row, lease given back (1033) | the whole run |
| Workers | `m16-workers-acceptance-2`: a held lease runs nothing, posts nothing, writes nothing (1033) | no overlap |
| Workers | `m16-workers-acceptance-3`: the runtime and the data module hold no `node:` import, `eval(` or `new Function` (1033) | the Workers rules |
| Workers | `m16-workers-acceptance-4`: a scripted check refuses the bundle with `Monitor/BundleScriptUnsupported` and writes nothing (1033) | scripts refused |
| Cloud Run | `m16-cloud-run-acceptance-1`: `POST /run` twice against the fake Cloud Storage: failure then recovered, the generation advanced (1043) | the whole run |
| Cloud Run | `m16-cloud-run-acceptance-2`: a second `POST /run` during a run answers `429`; a changed generation gives `Monitor/StateConflict` and no overwrite (1043) | no overlap |
| Cloud Run | `m16-cloud-run-acceptance-3`: a scripted check and a `matchesSchema` check pass through `monitor serve` (1043) | full support |
| all | `it('writes the same bytes on two runs')` for `bundle` and each `init --target` (1011, 1012, 1022, 1032, 1042) | P3 |

## §G. UNCONFIRMED register

Each item is UNCONFIRMED against the §3 sources of the design. Task 1000 (documentation, into a new raw 12) or the
named spike (into the ledger and a dated note on F48) confirms it with its source and date, and the dependent task
adjusts. A spike that disproves an item stops its dependent task until the user rules.

| # | Item | Confirmed by | Used by |
|---|---|---|---|
| G1 | Lambda reserved concurrency 1 throttles a second invocation | 1000 | 1022 |
| G2 | EventBridge Scheduler: retry-policy and flexible-window property names; async-invoke retry behaviour | 1000 | 1022 |
| G3 | S3 `GetObject` on a missing key returns 404 only with `s3:ListBucket`; the public-access-block and encryption properties | 1000 | 1020, 1022 |
| G4 | The Lambda Node runtime version string; the layer mount path; subprocesses allowed in Lambda | 1000 | 1021, 1022 |
| G5 | Deno runs from a read-only directory with `--cached-only`; the unzipped size of Deno and the cache | 1001 | 1011, 1021 |
| G6 | SAM `NoEcho` parameters and the Secrets Manager dynamic-reference syntax | 1000 | 1022, 1050 |
| G7 | Cron Triggers accept `* * * * *` (the one-minute floor) | 1000 | 1032 |
| G8 | The D1 binding's `prepare`, `bind`, `first`, `run` and `changes` member names; upsert syntax | 1000 | 1030 |
| G9 | R2 binding members; R2 limits and pricing | 1000 | 1031 |
| G10 | The scheduled handler's signature and its wait-until member; network wait not counted as CPU | 1000 | 1031 |
| G11 | The Workers subrequest cap per invocation; the script-size limit | 1000 | 1011, 1050 |
| G12 | `performance.now` granularity on Workers | 1000 | 1050 |
| G13 | `wrangler.toml` keys (`main`, triggers, D1, R2, limits); `wrangler` resolving a relative module import | 1000 | 1032 |
| G14 | Ajv standalone ES-module output and its runtime-helper imports | 1002 | 1006, 1011 |
| G15 | The SDK model and spec round-trip through JSON with the listed Map fields | 1002 | 1010 |
| G16 | Cloud Run sets `PORT`; listening on all interfaces; container-concurrency and max-instances fields | 1000 | 1041, 1042 |
| G17 | Cloud Storage JSON API endpoints and `ifGenerationMatch` semantics (0 means "must not exist") | 1000 | 1040 |
| G18 | The metadata-server token endpoint and its header | 1000 | 1040 |
| G19 | `gcloud` flags: private service, invoker role, Scheduler OIDC token, no retries, `--set-secrets` | 1000 | 1042 |
| G20 | Cloud Run bills CPU only while a request is handled; the cold start's share | 1000 | 1050 |
| G21 | Lambda free tier source URL (L-FREE) | 1000 | 1050 |
| G22 | S3 and Cloud Storage request prices | 1000 | 1050 |
