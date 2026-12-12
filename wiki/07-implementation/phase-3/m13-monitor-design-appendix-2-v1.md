---
title: M13 monitor design appendix 2 (v1) — run-time shapes and amendments to appendix 1
version: 1
status: draft 2026-12-11, controller pre-flight rulings C1-C24 adopted
milestone: M13–M15
---

# M13 monitor design appendix 2

Continues the [design appendix](m13-monitor-design-appendix-v1.md) (§A–§I, at its 400-line page limit) for
**stainlex** `monitor` (F48). Dated 2026-12-11 (controller, pre-flight C10, C11, C12, C13, C17, C18, C21, C23). This
page is the **single canonical copy** of the shapes below; the task plans cite a section and never restate a body.
Every interface lives one per file in `packages/monitor/src/interfaces/` with detailed JSDoc, left out here for
room. Every field is derived from the design, appendix 1 and the briefs that use the shape; the comment on a field
names its source.

## §J. The run-time shapes

### J.1 The loader's output (task 907)

```ts
interface ICheckFileLoad {
  checks: ILoadedCheck[];                  // files without an Error, sorted by path (design §5 step 1)
  environments: IMonitorEnvironmentsFile | null;   // monitors/environments.yml, null when absent or invalid
  diagnostics: IDiagnostic[];              // every Monitor/* row raised while loading, invalid files included
}
interface ILoadedCheck {
  file: IMonitorCheckFile;                 // the schema-validated document (§A.1)
  path: string;                            // the check file's path; becomes IMonitorCheckResult.file
  positions: IParsedYaml;                  // source positions, for located diagnostics (907 test 1)
  environmentNames: readonly string[];     // every {{env.NAME}} the check uses, scripts included, sorted
  schedule: ILoadedSchedule | null;        // null when the file has no schedule
  steps: ILoadedStep[];                    // one per file.steps entry, in order
}
interface ILoadedStep {
  config: IMonitorStepConfig;              // the step as written (§A.2)
  index: number;                           // 1-based: the <i> of B.2 and C.3, IMonitorStepResult.index
  label: string;                           // B.2's step label: name, else METHOD + path template, else the call name
  timeoutMs: number;                       // the step's timeoutMs, else the check's, else 30000
}
interface ILoadedSchedule {
  everyMs: number | null;                  // from schedule.every; exactly one of everyMs, cron is non-null
  cron: string | null;                     // the five-field expression, UTC
}
```

### J.2 The run contexts (tasks 933, 935, 936)

```ts
interface IStepContext {                   // one per attempt; built by CheckRunService from ICheckRunContext
  scope: IVariableScope;                   // 930: built-ins, check and environment variables, extracted values, environment
  baseUrl: string | null;                  // ICheckPreflight.baseUrl, the value of {{baseUrl}}
  environmentHeaders: Readonly<Record<string, string>>;   // IMonitorEnvironmentConfig.headers, applied before the step's
  defaultTimeoutMs: number;                // the check's timeoutMs, default 30000
  redactionSet: IRedactionSet;             // ICheckPreflight.redactionSet
  apiModel: IMonitorApiModel | null;       // C11: null when no selected check needs it (design §5 step 2)
  ajv: Ajv;                                // the run's one Ajv instance (935)
  schemaCache: Map<string, ValidateFunction>;   // C11: compiled response schemas by spec pointer, owned by the run
}
interface ICheckRunContext {               // one per check run; shared by that check's attempts
  preflight: ICheckPreflight;              // 936: baseUrl, missingEnvironmentNames, redactionSet, diagnostics
  environment: Readonly<Record<string, string>>;   // the process environment core passes in (§H row 4)
  environmentConfig: IMonitorEnvironmentConfig | null;   // the selected environment's variables and headers (§A.5)
  apiModel: IMonitorApiModel | null;       // loaded once per run, only when a check needs it
  ajv: Ajv;
  schemaCache: Map<string, ValidateFunction>;   // the same Map for every check of the run
}
interface IOperationReference {            // 934 produces it from the found IMethodModel; 935 consumes it
  specPointer: string;                     // IMethodModel.specPointer: the JSON Pointer of the operation in the raw spec
}
```

A `request` step gets its `IOperationReference` from `OperationMatchService.match` (935); a `call` step from the
`IMethodModel` that `OperationLookupService.requireMethod` found (934). The executor keeps it for the step and passes
it to `ResponseSchemaService.resolve`; `AssertionEvaluatorService.evaluate` never sees it.

### J.3 Transitions and schedule intervals (tasks 937, 939, 941, 944)

```ts
interface ITransitionInput {               // C12: the one parameter of computeTransitions (max-params is 4)
  previous: IMonitorState;
  results: readonly IMonitorCheckResult[];
  now: Date;
  runnerIntervalMs: number | null;
  intervals: readonly IScheduleInterval[];
}
interface IScheduleInterval {              // the interval 938 derives for one check; §C.1's scheduleIntervalMs
  checkName: string;
  intervalMs: number;
}
interface ICheckTransition {               // one per check that changed state or missed runs; feeds B.3, B.4, C.2
  checkName: string;
  isRecovered: boolean;                    // passed now, failed in the previous run (B.3)
  failedRuns: number;                      // k of B.3: consecutive failures before this run; 0 when not recovered
  failingSince: Date | null;               // B.3's <time>; IMonitorCheckState.failingSince
  missedRuns: number;                      // c of B.4, the count that sets IMonitorCheckResult.missedRuns
  lastRunAt: Date | null;                  // B.4's <time>; IMonitorCheckState.lastRunAt
  gapMs: number | null;                    // now minus lastRunAt: B.4's <m> minutes
  intervalMs: number | null;               // d of B.4: the larger of the check's and the runner's interval
}
```

`CheckTransitionService.computeTransitions(input: ITransitionInput): ICheckTransition[]`; `toNextState(previous,
results, now)` keeps its three parameters. Task 941 sets `IMonitorCheckResult.recovered` and `missedRuns` from the
transitions (one owner, appendix K.4).

### J.4 Import shapes (tasks 952, 955, 960)

```ts
interface IKeptValue {                     // C18: a plain-text value the importer kept, listed for review (§C.4)
  name: string;                            // the variable or key name
  sourcePath: string;                      // where it is, as IMovedSecret.sourcePath; never the value
}
```

`ISecretMoveOutcome.keptValues` and `IImportReportContext.keptValues` are `readonly IKeptValue[]`; `IImportItem`
gains `testName` and `stepIndex` (appendix K.5).
### J.5 The writer's and the notifier's inputs (tasks 954, 939)

```ts
interface IPlannedFile {                   // C10: one file the writer is asked to create (import, generate)
  path: string;                            // where it goes; IMonitorWriteOutcome.plannedPaths / writtenPaths hold it
  text: string;                            // the full file text, LF, already rendered (toYaml or the report text)
  check: IMonitorCheckFile | null;         // the document to validate against the schema before writing; null for
                                           // environments.yml and runscope-import-report.md
}
interface ISlackRoute {                    // C10: one webhook and the checks that post to it (design §6, §B)
  webhookReference: string;                // the "{{env.NAME}}" of IMonitorSlackRouteConfig.webhook, never the URL
  checkNames: readonly string[];           // checks routed to it, sorted by name
  notifyModes: readonly MonitorNotifyMode[];   // parallel to checkNames: each check's notify (default failures)
}
```

`IPlannedFile.check` exists because 954 validates "every file against the schema before writing" and only a check
file has one. `ISlackMessage` (939) is `{ webhookReference, text }`: one per route that has a contributing check.

## §K. Amendments to appendix 1

Dated 2026-12-11 (controller, pre-flight). Appendix 1 is not rewritten; where it differs, this section wins.

1. **C.2 `IMonitorCheckResult` (C13).** Add `maxAttempts: number` after `attempts`: the allowed attempts, `retries +
   1`. B.2's `(attempt <a> of <A>)` is `attempts` and `maxAttempts`; 912 adds it to the type and to `runReportSchema`,
   936 sets it, 939 renders it.
2. **D.1 `ISlackDeliveryOutcome` (C23).** Remove `attempts`: the adapter makes one POST per call, so it is always 1.
3. **D.2 `IMonitorRunRequest` (C23).** Remove `startDirectory`; the one copy is `buildSource.startDirectory`.
   `IMonitorDaemonRequest` follows.
4. **C.2 `recovered`, `missedRuns` (C23).** Set by task 941 from `ICheckTransition` and by no other task; 936 leaves
   `false` and `0`. `overlapSkipped` is set by 944.
5. **F.1 and C.4 (C17, C18).** Step order is now: read, map, **scripts**, **secrets**, emit, fidelity. Step 3
   (secrets) scans the mapped file including script text, so scripts are copied first; 955 depends on 956.
   `ISecretMoveOutcome` gains `keptValues: readonly IKeptValue[]` (J.4) beside `movedSecrets`, and so does
   `IImportReportContext`, which feeds C.4's "Values kept as plain text" section. `IImportItem` (952) gains
   `testName: string` and `stepIndex: number | null` (`null` for an item outside a step, such as an environment),
   so `countFidelity` groups items per test.
6. **§E `Monitor/ImportTargetExists` (C21).** The row's text is "The importer or generate would overwrite a file";
   no row is added (the family stays at sixteen).
7. **C.2 `IMonitorStepResult` (task 959, dated 2026-12-11).** Add three fields after `extracted`, in this order;
   `runReportSchema` requires them. `logLines: string[]` is what the step's before and after scripts logged, in
   order, redacted (`[]` with no script). `scriptsRun: number` is how many of those scripts ran. `scriptsPassed:
   number` is how many of them passed, meaning each ended without a script failure and with no failed assertion. A
   step with no script carries `0` and `0`.
8. **§5 request building (dated 2026-12-11, user request).** Every `request` and `call` request carries default headers
   `user-agent: stainlex-monitor/<CLI version>`, `x-stainlex-monitor-check: <check name>`, `x-stainlex-monitor-step:
   <1-based index>` and `x-stainlex-monitor-attempt: <attempt number>`. Precedence, lowest first: these defaults, the
   environment's `headers`, the step's; a header of the same name, any case, replaces the default (`user-agent` too).
   Not sent to Slack, the Runscope API or script-sandbox fetches. `IStepContext` gains `defaultHeaders`, set per step by
   `CheckRunService`, which takes the CLI version as its fourth constructor argument.
9. **D.2 `monitor run` (task 941, dated 2026-12-11).** `IMonitorCore.run(request, signal: AbortSignal)`: the CLI's
   first SIGINT or SIGTERM aborts it, and an interrupted run sends nothing and writes neither the state nor the report
   file (design §8.3). `IMonitorRunRequest` gains `reportPath: string | null` (`--report-file`, default
   `.stainlex/monitor-report.html`; `null` under `--no-report-file`): the self-contained HTML run report the Slack
   card's "View full run" reaches through the CI artifact. A named check that is not loaded throws
   `MonitorCheckUnknownException` (code `unknownCheck`, exit 2). Each Slack route gets one notification result; a
   route with no message is `notSent` with its reason. A `429` whose `Retry-After` exceeds 60 s is not waited for:
   that delivery fails with the reason. The report file is written to `<file>.tmp` and renamed; a failed write keeps
   the run (state written, report printed) and adds `Monitor/ReportFileUnwritable` (Error, exit 1). Under
   `--no-report-file` the card has no "View full run". `ISlackRunLinks` gains `editCheckPaths`: each check file's path
   from the repository root (`GITHUB_WORKSPACE`, else `CI_PROJECT_DIR`, else the start directory), `/`-separated; a
   check outside the root gets no Edit check link.
10. **§10 script time limit (F1, dated 2026-12-11).** The 5 s `scriptTimeoutMs` bounds the script alone, not Deno's
    start-up (a cold start measured 5 to 9 s, enough to fail a good script). The process timeout is
    `scriptTimeoutMs + denoStartupAllowanceMs` (15 s), cut to the time left of the check's deadline (task 936), which
    stays the outer bound. `IScriptRunRequest` gains `deadlineMs`. The shim gets `timeoutMs` on stdin and ends an
    awaiting script at it with `the script ran past N ms`; an endless synchronous loop cannot be cut inside the shim,
    so the process timeout kills it, with the same reason.
11. **§5, §11 the run (final review, dated 2026-12-11).** The run report keeps each check's `name` and `file` as
    written: they are the keys Slack routing, the state file and the schedules join on, so only free text is
    redacted (A-C1); Slack shows the name escaped, not redacted. `timeMs` is whole milliseconds, rounded once in
    `NodeHttpRequester` (A-I2). A spec server URL that is not absolute (`/v1`) leaves the base URL unresolved, and the
    operation match never throws on one (A-I1). A named environment (`--environment` or the check's) that is neither
    in `environments.yml` nor among the SDK model's environments raises `Monitor/EnvironmentUnknown` (Error, the
    check is skipped) instead of falling back to the spec's first server; naming one the file lacks makes the run load
    the model to look it up (A-I4, name provisional).
12. **§10, §11 redirects (final review C-I1, dated 2026-12-11).** `IMonitorHttpRequest` gains `allowedHosts`: the
    check's pre-flight hosts for `request` and `call` steps, `[]` for Slack and the Runscope API. `NodeHttpRequester`
    sends with `redirect: 'manual'` and follows a 301, 302, 303, 307 or 308 only to the request's own host or an
    allowed one, at most `maxRedirects` (5) times; a 303, or a 301 or 302 of a `POST`, is re-sent as `GET` with no
    body or body headers. Any other target fails the step as `network`, naming the refused host, so the step's
    headers never reach it. The spec requester keeps only loopback hosts in `allowedHosts`.
13. **F.1 the import (final review B-C1, B-I1 to B-I5, dated 2026-12-11).** A form-encoded `text` body
    (`name=value&…`, or sent as `application/x-www-form-urlencoded`) is rewritten pair by pair, each value named by
    its key. Secrets are named over the whole bucket first (a naming pass) and every file is then rewritten with the
    complete registry. A later environment of a taken name is written as `<name>-2`, `-3` (a `withChanges` item), and
    a schedule names it as renamed. Check names are distinct in test order (`-2`, `-3`; `test-<n>` for an empty
    slug; `generate` uses `resource-<n>`), each rename an item. The Runscope API client unwraps the `{ data, error,
    meta }` envelope (`api.wrapper:data`). The loader's `Monitor/LiteralSecret` scan walks the same places as the
    importer, through `MonitorFileRewriterService`; the separate collector is gone. The values of `content-type`,
    `accept`, `accept-encoding`, `content-encoding`, `content-language`, `cache-control`, `user-agent` and `host` are
    never a secret by entropy alone, only by a credential shape (`entropyExemptHeaderNames`, controller ruling).
