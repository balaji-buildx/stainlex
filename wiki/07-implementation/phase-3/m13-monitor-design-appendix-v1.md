---
title: M13 monitor design appendix (v1) — formats, texts, signatures, fixtures
version: 1
status: draft 2026-12-10, awaiting the user's approval
milestone: M13–M15
---

# M13 monitor design appendix

The overflow of the [M13 monitor design](m13-monitor-design-v1.md) for **stainlex** `monitor` (F48). Stainlex is the open-source SDK generator with the full functionality
of Stainless and native `stainless.yml` migration. This page is the **single canonical copy** of every shape below; the task plans cite a section and never restate a
body. Every interface lives one per file in `packages/monitor/src/interfaces/` (or `ports/`, `enums/`) with detailed JSDoc; JSDoc is left out here for room. **Dated
2026-12-11 (controller, pre-flight C10, C11).** §J, the run-time shapes, is on [appendix 2](m13-monitor-design-appendix-2-v1.md).

## §A. The check-file format

### A.1 Check file (`monitors/<name>.monitor.yml`)

```ts
interface IMonitorCheckFile {
  name: string;                         // unique, /^[a-z0-9][a-z0-9-]*$/
  description?: string;
  environment?: string;                 // a key of environments.yml or an SDK-model environment
  schedule?: IMonitorScheduleConfig;
  notify?: MonitorNotifyMode;           // default failures
  slack?: IMonitorSlackRouteConfig;
  retries?: number;                     // 0–3, default 0
  timeoutMs?: number;                   // per step default, 1–120000, default 30000
  variables?: Record<string, string>;
  steps: IMonitorStepConfig[];          // 1–100
}
interface IMonitorScheduleConfig { every?: string; cron?: string }   // exactly one; every: /^\d+[mhd]$/, 1m–1d
interface IMonitorSlackRouteConfig { webhook: string }               // must be exactly "{{env.NAME}}"
enum MonitorNotifyMode { everyRun = 'every-run', failures = 'failures' }
```

### A.2 Steps and requests

```ts
interface IMonitorStepConfig {          // exactly one of request, call, pause, use (use?: string, a check name; F48, 2026-12-12)
  name?: string;
  note?: string;
  request?: IMonitorRequestConfig;
  call?: string;                        // 'cards.retrieve', 'accounts.cards.list'
  with?: Record<string, JsonValue>;     // by the SDK's parameter names; string values are templates
  pause?: string;                       // /^\d+s$/, 1s–180s
  timeoutMs?: number;
  assert?: IMonitorAssertionConfig[];
  extract?: IMonitorExtractionConfig[];
  scripts?: IMonitorStepScriptsConfig;
}
interface IMonitorRequestConfig {
  method: string;                       // GET POST PUT PATCH DELETE HEAD OPTIONS
  url?: string;                         // absolute, templated; exactly one of url, path
  path?: string;                        // joined to {{baseUrl}}
  headers?: Record<string, string>;     // basicAuth?: { username; password } (templates) added 2026-12-12, F48
  query?: Record<string, string>;
  json?: JsonValue;                     // at most one of json, form, multipart, text
  form?: Record<string, string>;
  multipart?: IMonitorMultipartPartConfig[];
  text?: string;
}
interface IMonitorMultipartPartConfig { name: string; value: string; fileName?: string; contentType?: string }
interface IMonitorStepScriptsConfig { before?: string; after?: string }
```

`{{name}}` reads a variable; `{{env.NAME}}` reads the process environment (core passes it in); `{{baseUrl}}` is the
environment's base URL. `\{{` writes a literal `{{`. No other expressions.

### A.3 Assertions and extraction

```ts
interface IMonitorAssertionConfig {     // either matchesSchema, or source + is
  matchesSchema?: true;
  source?: AssertionSource;
  path?: string;                        // JSONPath subset, source json only
  name?: string;                        // header name, source header only
  is?: ComparisonOperator;
  value?: string | number | boolean | null;   // absent for empty, notEmpty, isNull, isNumber
}
enum AssertionSource { status = 'status', header = 'header', json = 'json', text = 'text',
  responseTime = 'responseTime', responseSize = 'responseSize' }
enum ComparisonOperator { empty = 'empty', notEmpty = 'notEmpty', equals = 'equals', notEquals = 'notEquals',
  contains = 'contains', notContains = 'notContains', hasKey = 'hasKey', hasValue = 'hasValue', isNull = 'isNull',
  isNumber = 'isNumber', lessThan = 'lessThan', lessThanOrEqual = 'lessThanOrEqual', greaterThan = 'greaterThan',
  greaterThanOrEqual = 'greaterThanOrEqual' }
interface IMonitorExtractionConfig { from: ExtractionSource; path?: string; name?: string; as: string }
enum ExtractionSource { json = 'json', header = 'header', status = 'status', text = 'text' } // text: whole body, 2026-12-12
```

### A.4 Operator semantics (stainlex's; Runscope's are UNCONFIRMED beyond their names, raw 10 §1.2)

The **actual** is: `status` a number; `header` the string, or missing; `json` the JSONPath result, or missing;
`text` the body string; `responseTime` milliseconds; `responseSize` body bytes. The `value` is templated first.

| Operator | Holds when |
|---|---|
| `empty` / `notEmpty` | actual is `""`, `[]`, `{}`, `null` or missing / is not |
| `equals` / `notEquals` | a number `value`: both read as finite numbers and equal (Runscope's `equal_number`); a number actual and a string `value`: the string read as a number (2026-12-12, F48); otherwise strict JSON equality, a string actual compared to the string form / the negation |
| `contains` / `notContains` | string actual: substring; array: an element equal by `equals`; anything else fails / the negation, missing passes |
| `hasKey` | object actual with own key `value` |
| `hasValue` | object or array actual with a member equal by `equals` |
| `isNull` | actual is JSON `null` (missing fails) |
| `isNumber` | a JSON number, or a string that is a finite decimal |
| `lessThan` … `greaterThanOrEqual` | both read as finite numbers, compared; otherwise fails with "not a number" |

A failure records `expected` (`<operator> <value>`) and `actual` (JSON text, at most 200 characters, redacted).
**JSONPath subset:** `$`, `.name`, `['name']`, `[n]`, `[-n]`; anything else is `Monitor/JsonPathUnsupported`.

### A.5 Environments (`monitors/environments.yml`)

```ts
interface IMonitorEnvironmentsFile { environments: Record<string, IMonitorEnvironmentConfig> }
interface IMonitorEnvironmentConfig {
  baseUrl?: string;                     // absent: the SDK-model environment of that name, else the spec's first server
  variables?: Record<string, string>;
  headers?: Record<string, string>;     // added to every request step of checks in this environment
}
```

### A.6 `matchesSchema` rules

- A `call` step knows its operation. A `request` step matches its method and its resolved path, base URL stripped,
  against the spec's path templates; no match raises `Monitor/OperationNotFound` (Warning) and the assertion fails.
- The schema is the operation's response for the received status (exact code, then `2XX`, then `default`), media type
  `application/json`, read from the raw `ISpecDocument` at `IMethodModel.specPointer`.
- Ajv compiles it with `components` attached for `$ref`s; OpenAPI 3.0 `nullable` is translated first. Ajv's handling
  of `nullable` and `discriminator` is UNCONFIRMED until spike 901. Compiled schemas are cached per run by pointer.
- A failure names the first three Ajv errors: `at /owner/id: expected string, got 42`.
- No schema for that status: `Monitor/ResponseSchemaMissing` (Warning); the assertion is `skipped`, never `passed`.

## §B. Slack texts, exactly as rendered

One webhook body per run: `{"text":"<message>"}`, LF line breaks, the redaction set applied last. `<label>` and the
counts per design §6; `<p95>` an integer; times as `YYYY-MM-DD HH:MM UTC` from `IClock`, never the host locale.

**B.1 Header line.**
- All passed: `✅ <label> · <passed>/<total> passed · p95 <p95> ms`
- With retried passes: `✅ <label> · <passed>/<total> passed (<r> after retry) · p95 <p95> ms`
- Any failure or skip: `❌ <label> · <passed>/<total> passed · <failed> failed · p95 <p95> ms`
- No response timed (every step failed before a response): `· p95 n/a`.

**B.2 Expanded block, per failed check** (in name order, at most 5; then `…and <n> more failed checks`):

````text

*<check>* failed at step <i> of <n>: <step label> (attempt <a> of <A>)
• `<assertion>`: expected `<expected>`, got `<actual>`
• Response: <status> in <ms> ms
```
<excerpt, at most 500 characters, then … when cut>
```
````

- `<step label>` is `name`, else `<METHOD> <path template>` for a request, else the `call` name.
- One `•` line per failed assertion (at most 5); a step that failed before assertions has one line:
  `• <failure kind>: <reason>` (`timeout: no response in 30000 ms`, `network: connection refused`,
  `unresolvedVariable: {{ownerId}}`, `script: <first error line>`, `skipped: <code>`).
- A `matchesSchema` failure reads `• `matchesSchema`: at /owner/id: expected string, got 42`.

**B.3 Recovered line:** `🟢 Recovered: *<check>* passes again after <k> failed runs (failing since <time>)`
**B.4 Missed-runs line:** `⚠️ Missed runs: *<check>* last ran <time>, <m> min ago; about <c> runs missed (every <d>)`
**B.5 Invalid check files:** `⚠️ <k> check file(s) not run: <path> (<code>)` per file, at most 5.

Order in the message: B.1, then B.3 lines, B.4 lines, B.5 lines, then B.2 blocks. A run where every check
`notify: failures` passed and nothing recovered or was missed sends nothing. *Dated 2026-12-11 (controller, user decision).* The Slack body is now legacy attachments: a top line, then one card per check (colour, title, eight short fields, and the B.2 detail as a failed card's `text`); B.1 and B.3 become the card's Status field, B.4 and B.5 stay as text lines in the top section. Every string that comes from a user, a server or the environment is redacted, then escaped (`&` to `&amp;`, `<` to `&lt;`, `>` to `&gt;`) as it is built, so a response body such as `<!channel>` cannot ping; the renderer's own `<url|label>` links are not escaped.

## §C. Files the monitor writes or prints

### C.1 State file (`--state`, default `.stainlex/monitor-state.json`)

```json
{
  "schemaVersion": 1,
  "checks": [
    { "name": "cards-smoke", "lastRunAt": "2026-12-10T09:15:00.000Z", "lastStatus": "failed",
      "consecutiveFailures": 3, "failingSince": "2026-12-10T09:05:00.000Z", "scheduleIntervalMs": 300000 }
  ]
}
```
`IMonitorState { schemaVersion: 1; checks: IMonitorCheckState[] }`; `IMonitorCheckState` as above, `lastStatus`
`passed | failed | skipped`, `failingSince` `null` when passing. Ajv-validated on read.

### C.2 Run report (`--format json`)

```ts
interface IMonitorRunReport { schemaVersion: 1; label: string; startedAt: string; finishedAt: string;
  isFailing: boolean; checks: IMonitorCheckResult[]; notifications: IMonitorNotificationResult[];
  diagnostics: IDiagnostic[] }
interface IMonitorCheckResult { name: string; file: string; status: MonitorCheckStatus; attempts: number;
  durationMs: number; steps: IMonitorStepResult[]; recovered: boolean; missedRuns: number; overlapSkipped: number }
interface IMonitorStepResult { index: number; label: string; status: MonitorStepStatus;
  failure: IMonitorStepFailure | null; request: IMonitorRequestSummary | null;
  response: IMonitorResponseSummary | null; assertions: IMonitorAssertionResult[]; extracted: string[] }
interface IMonitorStepFailure { kind: MonitorFailureKind; reason: string }
interface IMonitorRequestSummary { method: string; url: string }               // redacted; no headers, no body
interface IMonitorResponseSummary { status: number; timeMs: number; sizeBytes: number; excerpt: string }
interface IMonitorAssertionResult { description: string; status: MonitorStepStatus; expected: string; actual: string }
interface IMonitorNotificationResult { webhook: string; status: MonitorNotificationStatus; reason: string | null }
```
`webhook` is the `{{env.NAME}}` reference, never the URL. Keys in this order; checks by name. Enums:
`MonitorCheckStatus` `passed | failed | skipped`; `MonitorStepStatus` `passed | failed | skipped | notRun`;
`MonitorFailureKind` `assertion | timeout | network | unresolvedVariable | script | checkTimeout | configuration`;
`MonitorNotificationStatus` `sent | failed | notSent`; `ScriptPhase` `before | after`.
`monitor schema --report` prints the report's JSON Schema. **Dated 2026-12-11 (task 959).** `IMonitorStepResult` gains `logLines`, `scriptsRun` and `scriptsPassed` after `extracted` ([appendix 2](m13-monitor-design-appendix-2-v1.md) §K item 7).

### C.3 JUnit (`--format junit`)

`<testsuites name="<label>" tests time failures>`, one `<testsuite name="<check>">` per check, one `<testcase
name="<i>. <step label>" classname="<check>" time>` per step; a failed step holds `<failure message="<first failed
assertion or failure line>" type="<kind>">` with the B.2 lines as text; a skipped step `<skipped/>`. XML-escaped,
redacted, UTF-8, LF.

### C.4 `runscope-import-report.md`

```text
# Runscope import report
Imported <date> by stainlex <version> from <source: file names or bucket key>.
| Test | Steps | Converted | With changes | Needs attention | Unchanged % |
## Converted
## Converted with changes      (each: `<file>` step <i>: <what changed> — <mapping row>)
## Needs attention             (each: `<source path>`: <what>, <what to do>)
## Secrets moved to env           (env name and where; never a value)
## Values kept as plain text — review       (variable name and where; never a value if secret-shaped)
## Engine note                 (Deno, not Runscope's V8 3.28; scripts may behave differently)
```

Note (2026-12-11): the table's last-but-one column is `Manual` (steps whose worst item is manual); `## Needs attention` lists every item with an action, whatever its grade (U-5(a)), so the counts differ by design.

## §D. Ports and module signatures

### D.1 Ports (`packages/monitor/src/ports/`)

```ts
interface IHttpRequester { send(request: IMonitorHttpRequest, signal: AbortSignal): Promise<IMonitorHttpExchange> }
interface IMonitorHttpRequest { method: string; url: string; headers: Record<string, string>;
  body: Uint8Array | null; timeoutMs: number }
interface IMonitorHttpExchange { status: number; headers: Record<string, string>; body: Uint8Array;
  timeMs: number; failure: IMonitorStepFailure | null }          // network and timeout are values, not throws
interface ISlackNotifier { post(delivery: ISlackDelivery, signal: AbortSignal): Promise<ISlackDeliveryOutcome> }   // one POST
interface ISlackDelivery { webhookUrl: string; text: string }
interface ISlackDeliveryOutcome { isDelivered: boolean; attempts: number; status: number | null;
  retryAfterMs: number | null; reason: string | null }   // status null: no response; retryAfterMs from a 429's Retry-After
interface IMonitorStateStore { read(path: string): IMonitorStateRead; write(path: string, state: IMonitorState): void }
interface IMonitorStateRead { state: IMonitorState; problem: string | null }   // problem → Monitor/StateUnreadable
interface IScriptSandbox { runScript(request: IScriptRunRequest): Promise<IScriptRunOutcome> }
interface IScriptRunRequest { source: string; phase: ScriptPhase; allowedHosts: string[];
  context: IScriptContext; timeoutMs: number }
interface IScriptContext { request: IScriptRequestView; response: IScriptResponseView | null;
  variables: Record<string, string> }
interface IScriptRunOutcome { variables: Record<string, string>; assertions: IMonitorAssertionResult[];
  logLines: string[]; failure: IMonitorStepFailure | null }
interface ITimer { wait(durationMs: number, signal: AbortSignal): Promise<void> }   // resolves early on abort
```
`IScriptRequestView` and `IScriptResponseView` carry the members the shim exposes; their names are UNCONFIRMED
until spike 902. Writer-kit's `IClock` and `IProcessRunner`, conformance's `IMonotonicClock` and writer-kit's
`IToolchain` are reused unchanged. **Dated 2026-12-11 (task 941).** `ISlackDelivery` is `{ webhookUrl: string; body: ISlackWebhookBody }`: the card layout's legacy-attachments body replaces `text` (§B's dated note).

### D.2 The module and the core field

```ts
function createMonitorModule(parts: IMonitorModuleParts): IMonitorCore;      // src/monitor.module.ts
interface IMonitorModuleParts { clock: IClock; monotonicClock: IMonotonicClock; httpRequester: IHttpRequester;
  slackNotifier: ISlackNotifier; stateStore: IMonitorStateStore; scriptSandbox: IScriptSandbox; timer: ITimer;
  yamlSourceService: YamlSourceService; diagnosticsModule: IDiagnosticsModule; generatorVersion: string;
  loadApiModel: IApiModelLoader }
interface IApiModelLoader { load(request: IMonitorApiModelRequest): Promise<IMonitorApiModel | null> }
interface IMonitorApiModel { model: ISdkModel; spec: ISpecDocument }
interface IMonitorCore {
  run(request: IMonitorRunRequest): Promise<IMonitorRunReport>;
  daemon(request: IMonitorDaemonRequest, onRun: IMonitorRunListener, signal: AbortSignal): Promise<void>;
  init(request: IMonitorInitRequest): IMonitorWriteOutcome;
  importRunscope(request: IRunscopeImportRequest): Promise<IRunscopeImportOutcome>;
  generate(request: IMonitorGenerateRequest): Promise<IMonitorWriteOutcome>;
  explain(report: IMonitorRunReport): IMonitorExplanation;
  readonly checkFileSchema: SchemaObject;
  readonly runReportSchema: SchemaObject;
}
interface IMonitorRunRequest { startDirectory: string; checkDirectory: string; statePath: string;
  names: string[]; isDueOnly: boolean; environmentName: string | null; label: string | null;
  runnerIntervalMs: number | null; isNotifying: boolean; environment: Readonly<Record<string, string>>;
  buildSource: IMonitorBuildSource }
interface IMonitorBuildSource { startDirectory: string; configOverride: string | null; specOverrides: string[];
  isVerbose: boolean; allowRemoteRefs: boolean }    // `--config`, `--spec`; monitor cannot import core's IBuildRequest
interface IMonitorWriteOutcome { writtenPaths: string[]; plannedPaths: string[]; diagnostics: IDiagnostic[];
  isFailing: boolean }
interface IMonitorRunListener { onRun(report: IMonitorRunReport): void }
interface IMonitorInitRequest { ci: MonitorCiProvider; checkDirectory: string; outputPath: string | null }
interface IRunscopeImportRequest { filePaths: string[]; bucketKey: string | null; tokenVariable: string;
  apiBaseUrl: string; outputDirectory: string; isDryRun: boolean; environment: Readonly<Record<string, string>> }
interface IRunscopeImportOutcome extends IMonitorWriteOutcome { reportText: string; fidelity: IRunscopeTestFidelity[] }
interface IRunscopeTestFidelity { test: string; steps: number; unchanged: number; withChanges: number; manual: number }
interface IMonitorGenerateRequest { buildSource: IMonitorBuildSource; outputDirectory: string; isDryRun: boolean }
interface IMonitorExplanation { checks: ICheckExplanation[] }
interface ICheckExplanation { check: string; failureClass: FailureClass; summary: string; evidence: string[];
  nextCommand: string }
```
`IMonitorDaemonRequest` is `IMonitorRunRequest` less `names` and `isDueOnly`. Core's `ICoreOptions` gains `monitorPartOverrides?: Partial<IMonitorModuleParts>`, so specs inject fakes. `MonitorCiProvider` is `github |
gitlab`; `FailureClass` is design §12's eight classes. **Task 912 creates every type this section and §C.1–C.2
name**, so the ports and `IMonitorCore` typecheck from M13; later tasks add behaviour only.
 ## §E. New diagnostic rows (F4, owner
F48)
| Code | Severity | Raised when |
|---|---|---|
| `Monitor/CheckFileInvalid` | Error | A check or environments file fails its schema or is not YAML; names the path and the rule |
| `Monitor/CheckNameDuplicate` | Error | A second file declares a name already used |
| `Monitor/JsonPathUnsupported` | Error | An assertion or extraction path is outside the subset |
| `Monitor/ScheduleInvalid` | Error | A duration or cron expression does not parse or is out of range |
| `Monitor/OperationUnknown` | Error | `call` names no method of the SDK model; names the nearest |
| `Monitor/OperationNotFound` | Warning | A `request` step with `matchesSchema` matches no spec path |
| `Monitor/ApiModelUnavailable` | Error | `call` or `matchesSchema` with no loadable spec and config |
| `Monitor/ResponseSchemaMissing` | Warning | The operation has no JSON schema for the received status |
| `Monitor/EnvironmentVariableMissing` | Error | A `{{env.NAME}}` the check uses is unset; the check is skipped |
| `Monitor/LiteralSecret` | Warning, Error | A literal value where a secret belongs (design §4); Error when `monitor bundle` refuses it (M16, dated 2026-12-12) |
| `Monitor/SlackWebhookMissing` | Error | `slack.webhook` is not an `{{env.NAME}}` reference |
| `Monitor/StateUnreadable` | Warning | The state file exists but does not parse or validate; treated as empty |
| `Monitor/ScheduleBelowRunnerMinimum` | Warning | `init --ci` with a check scheduled below the runner's 5 minutes |
| `Monitor/InitTargetExists` | Error | `init` would overwrite a file |
| `Monitor/ImportFileInvalid` | Error | An import file is not JSON or not a recognised Runscope shape |
| `Monitor/ImportTargetExists` | Error | The importer would overwrite a file; also generate, and a non-empty `monitor bundle --out` (M16, dated 2026-12-12) |

## §F. The import pipeline and the fixtures

### F.1 Pipeline

1. **Read.** Files: a test export (`name`, `version`, `exported_at`, `description`, `trigger_url`, `steps[]`, raw 10
   §1.4), a bucket export or an environment export. The last two are UNCONFIRMED: the reader accepts an array of test
   exports and an object with `initial_variables`, and reports anything else by JSON Pointer. **Pull** (`--bucket`):
   `RunscopeApiClient` GETs the bucket, its tests, each test's detail and steps, and its environments, with the token
   from `--token-env` (default `RUNSCOPE_ACCESS_TOKEN`). The base URL (`https://api.runscope.com`, inferred) and the
   `Authorization: Bearer <token>` form are UNCONFIRMED (raw 10 §1.4): both are settings; spike 903 tries them only
   with the user's token. Every record keeps its unknown fields, which the report lists.
2. **Map** per the [mapping page](../../04-migration/runscope-mapping.md), row by row; each item is `exact`,
   `withChanges` (with the reason) or `manual` (with what to do). A step whose type is not `request` or `pause` is
   `manual` and is not written.
3. **Secrets** (design §11, decision U-6, ruling 2026-12-10): every literal of the mapped file (script source, request
   body, query, header, URL and environment values) is scanned for secret-shaped values (key names; token, JWT,
   high-entropy and `Bearer` shapes); each match becomes `{{env.RUNSCOPE_<UPPER_SNAKE_NAME>}}` and is listed in the report.
4. **Scripts** are copied verbatim (but for step 3's replacements) into `scripts.before`/`after`; a script naming a global outside the shim and the
   vendored libraries, or `script_library`, is `manual`.
5. **Emit** `--out/<bucket-slug>/<test-slug>.monitor.yml`, `--out/<bucket-slug>/environments.yml` and
   `--out/runscope-import-report.md` (§C.4): fixed key order, date from `IClock`, LF; never over a file.
6. **Fidelity** per test: `unchanged steps / steps`, a step unchanged when each of its items is `exact` under U-5.

### F.2 Fixtures (`test/fixtures/runscope/`)

| Fixture | Holds | Bar |
|---|---|---|
| `coverage-bucket/` | every `step_type` (request, pause, condition, subtest, ghost, and one each of the newer MCP, WebSocket, cURL, incoming types as UNCONFIRMED-shaped records); every assertion source (incl. XML); every comparison; every extraction source; Basic, OAuth 1.0, OAuth 2.0 and client-certificate auth; every integration of mapping §9; schedules (30 s, 1 m, hourly, weekly, cron); `stop_on_failure`, `verify_ssl`, `preserve_cookies`, `fragment`, `skipped`; `script_library` | every item appears in the report under the right list |
| `checkout-bucket/` | 4 tests, 30 request steps: JSON assertions, extraction chains, environments with secrets | ≥ 90 % unchanged |
| `auth-chain-bucket/` | 3 tests: a token request, extraction, Basic auth, header secrets | ≥ 90 % unchanged |
| `scripted-bucket/` | 3 tests: before and after scripts using `variables`, `assert`, `_`, `moment`, `CryptoJS`, `log` | ≥ 90 % unchanged |

Each fixture has an `expected/` tree (check files and report), a `scripted-server.json` (an array of `IScriptedRoute`)
that serves the requests its tests make, and sentinel secrets (`sk_live_SENTINEL_<n>`). `fixture-assumptions.json` lists every UNCONFIRMED name the
fixtures use (enum values, the bucket and environment shapes, the shim members) with the raw 10 section that leaves
it open.

## §G. Workflow templates (`packages/monitor/templates/`)

**GitHub** (`.github/workflows/stainlex-monitor.yml`): the header comment as `sync-workflow.yml`'s, naming every
UNCONFIRMED item (the `schedule` and cron keys, `actions/cache@v4` and its key semantics, `permissions`), then:
`on: { schedule: [cron: '3-59/5 * * * *'], workflow_dispatch: {} }`; `permissions: { contents: read }`;
`concurrency: { group: stainlex-monitor, cancel-in-progress: false }`; one job on `ubuntu-latest`: checkout,
`actions/cache/restore` with `key: stainlex-monitor-state-${{ github.run_id }}` and `restore-keys:
stainlex-monitor-state-`, the run step `<install per U-1> monitor run --due --runner-interval 5m --state
.stainlex/monitor-state.json` with every `{{env.NAME}}` the checks use mapped from `secrets.<NAME>`, then
`actions/cache/save` with `if: always()`. The secret names are derived from the check files, sorted.

**GitLab** (a `stainlex-monitor` job to paste into `.gitlab-ci.yml`): `rules: [if: '$CI_PIPELINE_SOURCE ==
"schedule"']`, `cache: { key: stainlex-monitor-state, paths: [.stainlex/] }`, the same run line with
`--runner-interval` set from a comment the user edits. The header says the schedule is created in the project's CI/CD
schedules settings (UNCONFIRMED, like every fact in `gitlab-ci.constant.ts`).

## §H. Code facts that differ from the plan or raw 10

| # | The plan or raw 10 says | The code says | Resolution |
|---|---|---|---|
| 1 | `run --format text\|json\|junit` | `OutputFormat` is `pretty\|json\|jsonl`; a hook refuses `jsonl` off the watch commands | `pretty`, not `text`; `junit` added, refused off `monitor run` |
| 2 | Matching reuses `IValueMatcher` | It matches string lists only (`equals`, `pattern`, `present`, `absent`, `sameAs`) | A new evaluator; header `equals` delegates |
| 3 | Shim: `request`, `response`, `variables`, `log` | Raw 10 §1.2 cites the engine and libraries only | UNCONFIRMED; spike 902 |
| 4 | Credentials from the SDK's env vars | `process.env` is readable only in `EnvService` | Core passes the environment in |
| 5 | The Docker image "published on F39's pattern" | F39 publishes customers' SDKs; `@stainlex/cli` is `private: true` | Decision U-1 |
| 6 | `matchesSchema` from the SDK model | `IMethodModel.responseType` is not a JSON Schema | The raw spec at `specPointer` |
| 7 | The workflow on the sync pattern | `sync-workflow.yml` runs at `0 * * * *` through a `uses:` action | Odd-minute cron; the CLI per U-1 |
| 8 | The M8 tasks own Deno (716, 717) and stack v6 (712) | Nothing is built yet; the monitor comes first | M13 builds them (910, 911, 901); M8 needs a dated note |

## §I. Testing strategy, in detail

- **No real network.** The HTTP target, Slack and the Runscope API are each a `NodeScriptedServer` on localhost (it
  records every request and scripts `429`, delays, hangs, resets and refusals). `LoopbackOnlyHttpRequester` refuses
  other hosts before any resolve and answers `*.monitor.invalid` names from a stub table: no spec resolves a name.
- **Time.** `FakeClock` and `FakeTimer` (`packages/monitor/src/services/fake-time.spec-support.ts`) advance together,
  so 24 daemon hours run in milliseconds; latency comes from a fake `IMonotonicClock` where text is pinned.
- **Deno.** Sandbox specs run the seeded Deno offline in `processSpecs` (`vitest.config.ts`); a miss names `pnpm seed:deno`.
- **Determinism.** Every written file is equal across two runs and to a committed expected tree.
- **Secrets.** Sentinels in fixtures and the passed environment; `SecretSentinelScanner` greps every produced file,
  report format and recorded fake-Slack body.
- **Generator untouched.** `tools/hash-build-output.mjs` before and after, then `tools/compare-determinism.mjs` exits 0.
