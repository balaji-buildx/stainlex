---
title: M13 monitor plan, tasks 2 (v1) — lane A (930–945) and lane C (970–973)
version: 1
status: draft 2026-12-10, awaiting the user's approval
milestone: M13–M15
---

# M13 monitor plan, tasks 2

This page continues the [M13 monitor plan](m13-monitor-plan-v1.md) for **stainlex** `monitor` (F48). Stainlex is the
open-source SDK generator with the full functionality of Stainless and native `stainless.yml` migration. The global
constraints and the review focus are on the main page and bind every task here. Shapes are cited from the
[design appendix](m13-monitor-design-appendix-v1.md) (§A–§I) and never restated. Every path below is under
`packages/monitor/src/` unless it says otherwise. Task 932 is spare.

## Lane A — the runner, Slack and scheduling (930–945)

### Task 930: templates, variable scope and redaction (M)
- **Files.** `services/template-resolver.service.ts` (`TemplateResolverService.resolve(text: string, scope:
  IVariableScope): IResolvedText`; `resolveJson(value: JsonValue, scope): IResolvedJson`);
  `services/secret-redaction.service.ts` (`buildRedactionSet(environment: Readonly<Record<string, string>>,
  names: readonly string[]): IRedactionSet`; `redact(text: string, set: IRedactionSet): string`;
  `renderHeaders(headers: Readonly<Record<string, string>>, set: IRedactionSet): Record<string, string>`);
  `constants/redaction.constant.ts` (`redactionMinLength` 4; the always-redacted header names `authorization`,
  `cookie`, `set-cookie`); `interfaces/i-variable-scope.ts` (`builtIns`, `environmentVariables`, `checkVariables`,
  `extracted`, `environment`), `i-resolved-text.ts` (`text: string`, `unresolvedNames: readonly string[]`),
  `i-resolved-json.ts` (`value: JsonValue`, `unresolvedNames: readonly string[]`), `i-redaction-set.ts` (`secrets:
  readonly IRedactedSecret[]`, longest value first), `i-redacted-secret.ts` (`name: string`, the env name; `value:
  string`, held in memory and never serialised); `services/secret-sentinel.spec-support.ts` (`SecretSentinelScanner`:
  the `sk_live_SENTINEL_<n>` values, `scanFiles`, `scanTexts`), which every later spec that writes or prints user
  data uses.
- **Behaviour.** Precedence: extracted > check `variables` > environment `variables` > built-ins; `{{env.NAME}}`
  reads `environment` only. Unresolved names are returned, never replaced by `""`. Redaction replaces each value of
  `redactionMinLength` or more characters by `{{env.NAME}}`, longest first; a shorter value never enters the set, so
  it is never redacted. `renderHeaders` shows `Authorization`, `Cookie` and `Set-Cookie` values (any name case) as
  `[redacted]` and redacts the rest.
- **Tests** (`template-resolver.service.spec.ts`, `secret-redaction.service.spec.ts`): `it('prefers an extracted
  value over a check variable')`; `it('reports {{ownerId}} as unresolved')`; `it('writes a literal {{ for \\{{')`;
  `it('redacts an env value echoed in the response excerpt')`; `it('redacts the longer of two overlapping secrets
  first')`; `it('leaves a three-character value unredacted')`; `it('renders Authorization and Cookie values as
  [redacted]')`.
- **Commit:** `feat(monitor): templates, variable scope and secret redaction (F48)`.
- **Depends on:** 907. **Consumes:** `TemplateParserService`. **Produces:** `TemplateResolverService`,
  `SecretRedactionService`, `IVariableScope`, `IRedactionSet`, `SecretSentinelScanner` for 931–944, 950–961, 987.
- **Dated 2026-12-11 (controller, pre-flight C5).** `SecretSentinelScanner` moves from
  `services/secret-sentinel.spec-support.ts` to `packages/monitor/src/test-support/secret-sentinel.spec-support.ts`
  (the `./test-support` export of 905), where 937, 941, 961, 987 and the e2e specs import it.

### Task 931: assertions and extraction (M)
- **Files.** `services/assertion-evaluator.service.ts` (`evaluate(assertion: IMonitorAssertionConfig, exchange:
  IMonitorHttpExchange, scope: IVariableScope): IMonitorAssertionResult`), `services/response-value.service.ts`
  (reads the actual for a source, appendix §A.4), `services/extraction.service.ts` (`extract(extraction, exchange):
  IExtractedValue | IMonitorStepFailure`); `interfaces/i-extracted-value.ts`.
- **Behaviour.** Every operator per appendix §A.4. `header` with `equals` delegates to `ValueMatcherService` (design
  §5); every other case is evaluated here. `matchesSchema` is not handled here (935). Expected and actual texts are
  capped at 200 characters. An extraction that finds nothing fails the step as `assertion` with `extract <as>: no
  value at <path>`.
- **Tests.** One `it` per operator and value type row of §A.4, named `it('<operator> on <type>: <holds|fails>')`;
  `it('compares equals numerically when the value is a number')`; `it('treats a missing JSON value as empty')`;
  `it('extracts a header case-insensitively')`; `it('fails a step whose extraction finds nothing')`.
- **Commit:** `feat(monitor): assertions and extraction (F48)`. **Depends on:** 930. **Consumes:**
  `JsonPathService`, `ValueMatcherService`. **Produces:** `AssertionEvaluatorService`, `ExtractionService`.

### Task 933: request building and the step executor (M)
- **Files.** `services/request-builder.service.ts` (`build(step: IMonitorRequestConfig, context: IStepContext):
  IBuiltRequest`), `services/step-executor.service.ts` (`execute(step: ILoadedStep, context: IStepContext, signal:
  AbortSignal): Promise<IStepExecution>`); `interfaces/i-step-context.ts`, `i-built-request.ts` (the request or the
  unresolved names), `i-step-execution.ts` (the step result, the new extracted values, the exchange).
- **Behaviour.** `url` or `{{baseUrl}}` + `path`; `query` encoded with `URLSearchParams`; environment headers, then
  step headers; `json` sets `content-type: application/json` unless set; `form` urlencoded; `multipart` through
  `FormData`; `text` as given. `pause` waits on `ITimer`. Step order of design §5.5, with two script hooks
  (`beforeScript`, `afterScript`) that are no-ops until 959. All assertions run; the step fails if any fails.
- **Tests.** `it('joins path to baseUrl without a double slash')`; `it('sends multipart with a file name')`;
  `it('fails as unresolvedVariable before sending')`; `it('runs every assertion after the first failure')`;
  `it('pauses on the timer, not the wall clock')`.
- **Commit:** `feat(monitor): request steps and the step executor (F48)`. **Depends on:** 931, 913.
- **Consumes:** `TemplateResolverService`, `IHttpRequester`, `ITimer`, `ILoadedStep`. **Produces:**
  `RequestBuilderService`, `StepExecutorService` (with the two script hooks) for 934–936, 959.
- **Dated 2026-12-11 (controller, pre-flight C10).** `IStepContext` has the exact fields of [appendix
  2](m13-monitor-design-appendix-2-v1.md) §J.2; `ILoadedStep` is [appendix 2](m13-monitor-design-appendix-2-v1.md)
  §J.1.
- **Dated 2026-12-11 (controller, pre-flight C11).** `IStepContext` declares `apiModel` and `schemaCache` (with the
  run's `ajv`), and the executor declares its `call` branch; the branch builds the request through 934's
  `OperationRequestService` once 934 lands.

### Task 934: `call` steps (M)
- **Files.** `services/operation-request.service.ts` (`build(call: string, args: Record<string, JsonValue>, apiModel:
  IMonitorApiModel, context: IStepContext): IBuiltRequest`), `services/operation-lookup.service.ts`
  (`requireMethod(model: ISdkModel, call: string): IMethodModel`, raising `Monitor/OperationUnknown` with the nearest
  names); `interfaces/i-operation-reference.ts`.
- **Behaviour.** The path is the resource names joined by `.` then the method name (nested `subresources`). Each
  `with` key is an `IParameterModel.name`; its `location` places it in the path (encoded), the query, a header or the
  JSON body (`bodyParameterName`, `isBodySpread`). Credentials: for each `securityAlternatives` entry, the client
  option whose `securitySchemeName` matches gives `{{env.<environmentVariable>}}`, applied by `ISecuritySchemeModel`
  (`apiKeyLocation`, bearer, basic) as F11 defines; the first alternative whose variables are all set wins.
- **Tests** (on a monitor fixture spec and config with `cards` and `accounts.cards`; `packages/conformance/fixtures/basic` has `accounts` only):
  `it('builds GET /cards/{card_id} from cards.retrieve')`; `it('puts a query parameter in the query')`;
  `it('applies a bearer token from the SDK env var')`; `it('raises OperationUnknown naming cards.retrieve for
  card.retrieve')`; `it('reads nested accounts.cards.list')`.
- **Commit:** `feat(monitor): call steps from the SDK model (F48)`. **Depends on:** 933, 912. **Consumes:**
  `IMonitorApiModel`, `IMethodModel`, `IClientOptionModel`, `ISecuritySchemeModel`. **Produces:** `OperationRequestService`, `OperationLookupService` for 935, 970.
- **Dated 2026-12-11 (controller, pre-flight C11).** Files gain `services/step-executor.service.ts` (the `call` branch
  calls `OperationRequestService.build`) and `interfaces/i-operation-reference.ts` holds `IOperationReference {
  specPointer }` ([appendix 2](m13-monitor-design-appendix-2-v1.md) §J.2), built from the `IMethodModel` that
  `requireMethod` found; the executor keeps it for 935.

### Task 935: `matchesSchema` (M)
- **Files.** `services/response-schema.service.ts` (`resolve(apiModel, operation: IOperationReference, status:
  number): IResolvedResponseSchema | null`; `validate(schema, body: JsonValue): readonly string[]`),
  `services/operation-match.service.ts` (`match(spec: ISpecDocument, method: string, path: string):
  IOperationReference | null`); `interfaces/i-resolved-response-schema.ts`.
- **Behaviour.** Appendix §A.6 exactly, with 901's Ajv finding. One Ajv instance per run; compiled schemas cached by
  pointer in a per-run `Map` owned by the run context, not the service (the stateless rule).
- **Tests.** `it('fails when a field drifts from string to number')`; `it('passes a nullable field holding null')`;
  `it('picks 2XX when no exact status is declared')`; `it('skips, never passes, when the status has no schema')`;
  `it('matches /cards/abc to /cards/{card_id}')`; `it('raises OperationNotFound for an unknown path')`.
- **Commit:** `feat(monitor): matchesSchema against the spec's response schema (F48)`. **Depends on:** 934, 901.
- **Consumes:** `ISpecDocument`, `IOperationReference`, Ajv. **Produces:** `ResponseSchemaService`,
  `OperationMatchService` for 936, 970, 985.
- **Dated 2026-12-11 (controller, pre-flight C11).** Files gain `services/step-executor.service.ts` and
  `interfaces/i-step-context.ts` (933's): the executor runs `matchesSchema` itself, with the `IOperationReference` of
  its `call` step (934) or `OperationMatchService.match` for a `request` step, `apiModel` and `schemaCache` from
  `IStepContext`. `AssertionEvaluatorService.evaluate` stays as 931 has it and never sees the operation. New test:
  `it('runs matchesSchema on a call step against its own operation')`.

### Task 936: the check runner and the run report (L)
- **Files.** `services/check-run.service.ts` (`runCheck(check: ILoadedCheck, context: ICheckRunContext, signal):
  Promise<IMonitorCheckResult>`), `services/monitor-run.service.ts` (915's, completed: design §5 steps 1 (load every file; selection is 941's), 2,
  3, 5 and 9), `services/run-report.service.ts` (`buildReport(input: IRunReportInput): IMonitorRunReport`;
  `p95Ms(results: readonly IMonitorCheckResult[]): number | null`, nearest-rank), `services/check-preflight.service.ts`
  (`preflight(check: ILoadedCheck, scope: IPreflightScope): ICheckPreflight`); `interfaces/i-check-run-context.ts`,
  `i-run-report-input.ts` (`label: string`, `startedAt: Date`, `finishedAt: Date`, `results: readonly
  IMonitorCheckResult[]`, `notifications: readonly IMonitorNotificationResult[]`, `diagnostics: readonly
  IDiagnostic[]`), `i-preflight-scope.ts` (`environment: Readonly<Record<string, string>>`, `environmentName: string |
  null`, `environmentsFile: IMonitorEnvironmentsFile | null`, `apiModel: IMonitorApiModel | null`),
  `i-check-preflight.ts` (`baseUrl: string | null`, `missingEnvironmentNames: readonly string[]`, `redactionSet:
  IRedactionSet`, `diagnostics: readonly IDiagnostic[]`). The §C.2 types and `runReportSchema` exist since 912.
- **Behaviour.** Attempts and retries (1 000 ms apart on `ITimer`); the 10-minute check limit; at most 4 checks at
  once, results sorted by name; a pre-flight miss makes the check `skipped` with `Monitor/EnvironmentVariableMissing`;
  `loadApiModel` once, only when needed; every string redacted before it enters the report. `buildReport` writes ISO strings from its dates and checks by
  name, and sets `isFailing` when a check is `failed` or `skipped`, a diagnostic is an Error or a notification `failed`.
- **Tests.** `it('passes on the second attempt and records attempts: 2')`; `it('starts each attempt with fresh
  variables')`; `it('skips a check whose env var is unset and fails the run')`; `it('loads the API model once for
  three call checks')`; `it('never loads the API model for request-only checks')`; `it('runs at most four checks at
  once')`; `it('computes p95 by nearest rank')`; `it('validates every report against the run report schema')`; `it('sets isFailing for a failed delivery')`.
- **Commit:** `feat(monitor): the check runner and the run report (F48)`. **Depends on:** 935. **Consumes:**
  `StepExecutorService`, `OperationRequestService`, `ResponseSchemaService`, `IApiModelLoader`. **Produces:** `MonitorRunService.run` (without notify and state) for 941, 944, 959.
- **Dated 2026-12-11 (controller, pre-flight C10).** `ILoadedCheck` and `ICheckRunContext` have the exact fields of
  [appendix 2](m13-monitor-design-appendix-2-v1.md) §J.1 and §J.2.
- **Dated 2026-12-11 (controller, pre-flight C13).** Sets `IMonitorCheckResult.maxAttempts` (`retries + 1`); test
  `it('records maxAttempts: 2 for retries: 1')`.
- **Dated 2026-12-11 (controller, pre-flight C23).** Leaves `recovered` `false` and `missedRuns` `0`; 941 sets them
  from `ICheckTransition`.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/monitor/src/monitor.module.ts`: it builds the
  services this task completes behind the `run` binding 915 added.

### Task 937: the state and its transitions (M)
- **Files.** `services/json-file.monitor-state-store.ts` (adapter), `schemas/monitor-state.schema.ts`,
  `services/check-transition.service.ts` (`computeTransitions(previous: IMonitorState, results, now: Date,
  runnerIntervalMs: number | null, intervals: IScheduleIntervals): ICheckTransition[]`; `toNextState(previous,
  results, now): IMonitorState`); `interfaces/i-check-transition.ts`, `i-schedule-intervals.ts` (§C.1's are 912's).
- **Behaviour.** Design §7 and §8.2: write to `<file>.tmp`, then rename; an absent file is an empty state; an
  unreadable one returns its problem. Recovered, missed-run count, consecutive failures, `failingSince`.
- **Tests.** `it('reports missed runs when the gap exceeds twice the interval')`; `it('reports none at 1.9 times')`;
  `it('uses the runner interval when it is larger than the check interval')`; `it('marks recovered after a failure')`;
  `it('returns StateUnreadable for a truncated file and an empty state')`; `it('never writes a response body or a
  secret')` (sentinel scan); `it('sorts checks by name')`.
- **Commit:** `feat(monitor): run state and transitions (F48)`. **Depends on:** 912, 938. **Consumes:**
  `IMonitorStateStore`, `IMonitorState`, `ScheduleService`. **Produces:** `JsonFileMonitorStateStore`,
  `CheckTransitionService`, `ICheckTransition` for 939, 941, 944.
- **Dated 2026-12-11 (controller, pre-flight C12).** `computeTransitions(input: ITransitionInput): ICheckTransition[]`
  (one parameter, under the `max-params` cap of 4); `interfaces/i-schedule-intervals.ts` becomes
  `i-schedule-interval.ts` (`IScheduleInterval`, one per check) and `i-transition-input.ts` is added. Fields:
  [appendix 2](m13-monitor-design-appendix-2-v1.md) §J.3.
- **Dated 2026-12-11 (controller, pre-flight C10).** `ICheckTransition` has the exact fields of [appendix
  2](m13-monitor-design-appendix-2-v1.md) §J.3.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/core/src/monitor.wiring.ts` (binds
  `JsonFileMonitorStateStore`) and delete `services/not-built.monitor-state-store.ts`.
- **Dated 2026-12-11 (controller, pre-flight C5).** Sentinel scan and fakes come from `@stainlex/monitor/test-support`
  (905).

### Task 938: schedules (S)
- **Files.** `services/schedule.service.ts` (`nextFireAfter(schedule: ILoadedSchedule, after: Date): Date`;
  `intervalMs(schedule, after): number`; `isDue(schedule, lastRunAt: Date | null, now: Date): boolean`); a cron
  evaluator from 901's library, or `services/cron-expression.service.ts` if U-3 says in-house.
- **Behaviour.** Design §8.1: UTC; 30 s slack for `isDue`; `every` from 1 minute to 1 day.
- **Tests.** `it('fires 3-59/5 at minute 3 and 8')`; `it('is due at 4 min 50 s for a 5-minute check')`;
  `it('derives the cron interval from the next two fires')`; `it('refuses 0 0 31 2 *, which never fires')`.
- **Commit:** `feat(monitor): schedules and due checks (F48)`. **Depends on:** 907, 901. **Consumes:**
  `ILoadedSchedule`, stack v6's cron pin. **Produces:** `ScheduleService` for 937, 941, 943, 944, 953.
- **Dated 2026-12-11 (controller, pre-flight C9).** Files gain `services/check-file-loader.service.ts`: the one edit
  that swaps 907's five-field cron check for this task's parser, still raising `Monitor/ScheduleInvalid`. Test added
  in 907's loader spec: `it('raises ScheduleInvalid for a cron that never fires')`.
- **Dated 2026-12-11 (controller, pre-flight C10).** `ILoadedSchedule` is [appendix
  2](m13-monitor-design-appendix-2-v1.md) §J.1.

### Task 939: the Slack message renderer (M)
- **Files.** `services/slack-message.service.ts` (`render(report: IMonitorRunReport, transitions:
  readonly ICheckTransition[], routes: readonly ISlackRoute[]): ISlackMessage[]`); `interfaces/i-slack-message.ts`
  (`webhookReference`, `text`), `i-slack-route.ts`; `constants/slack-message.constant.ts` (the icons, the limits).
- **Behaviour.** Appendix §B, character for character, including order, caps and `n/a`. One message per webhook with
  a contributing check; none otherwise. Times through a UTC formatter, never `toLocaleString`.
- **Tests.** One `it` per §B line form, asserting the exact string: `it('renders the all-passed header')`,
  `it('renders the retried header')`, `it('renders the failed header with p95 n/a')`, `it('renders an expanded
  block')`, `it('caps expanded blocks at five')`, `it('renders a matchesSchema failure')`, `it('renders recovered')`,
  `it('renders missed runs')`, `it('renders invalid files')`; `it('sends nothing when every notify: failures check
  passed')`; `it('posts on failure under notify: failures')`.
- **Commit:** `feat(monitor): Slack messages (F48)`. **Depends on:** 936, 937. **Consumes:** `IMonitorRunReport`,
  `ICheckTransition`. **Produces:** `SlackMessageService`, `ISlackMessage` for 940, 941.
- **Dated 2026-12-11 (controller, pre-flight C13).** Renders `(attempt <a> of <A>)` from
  `IMonitorCheckResult.attempts` and `maxAttempts` ([appendix 2](m13-monitor-design-appendix-2-v1.md) §K.1), character
  for character.
- **Dated 2026-12-11 (controller, pre-flight C14).** Keeps `it('posts on failure under notify: failures')`; the
  review-focus line that lists it under 940 refers to this task.
- **Dated 2026-12-11 (controller, pre-flight C10).** `ISlackRoute` (`webhookReference`, `checkNames`, `notifyModes`)
  has the exact fields of [appendix 2](m13-monitor-design-appendix-2-v1.md) §J.5; `i-slack-route.ts` holds it.

### Task 940: Slack delivery (M)
- **Files.** `services/webhook.slack-notifier.ts` (adapter over `IHttpRequester`), `services/notification.service.ts`
  (`deliver(messages, environment, redaction, signal): Promise<IMonitorNotificationResult[]>`).
- **Behaviour.** Design §6 delivery. The adapter makes one POST per call and reports `isDelivered`, `status` and
  `retryAfterMs` (`Retry-After` seconds as milliseconds, else `null`; appendix §D.1). `NotificationService` runs the
  loop: 1 100 ms between posts to one webhook on `ITimer`; on status `429` it waits `retryAfterMs` (`null`: 30 s)
  and retries at most twice; a failure is a result, never a throw; the URL is never in a result.
- **Tests** (fake Slack, `NodeScriptedServer`): `it('posts exactly one message per webhook per run')`; `it('spaces two
  webhooks' posts independently')`; `it('waits Retry-After then retries a 429 at most twice')`; `it('waits 30 s when a 429 has no Retry-After')`; `it('reports a failed
  delivery and exits 1 without throwing')`; `it('never prints the webhook URL')`.
- **Commit:** `feat(monitor): Slack webhook delivery (F48)`. **Depends on:** 939, 913. **Consumes:** `IHttpRequester`,
  `ITimer`, `ISlackMessage`. **Produces:** `WebhookSlackNotifier`, `NotificationService` for 941.
- **Dated 2026-12-11 (controller, pre-flight C14).** `it('posts on failure under notify: failures')` is 939's test,
  not this task's; review focus 3 lists it here by mistake.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/core/src/monitor.wiring.ts` (binds
  `WebhookSlackNotifier`) and delete `services/not-built.slack-notifier.ts`.
- **Dated 2026-12-11 (controller, pre-flight C23).** The adapter reports no attempt count:
  `ISlackDeliveryOutcome.attempts` is removed ([appendix 2](m13-monitor-design-appendix-2-v1.md) §K.2).

### Task 941: `monitor run`, complete (M)
- **Files.** `monitor-run.service.ts` (936's, completed: step 4's state read, then step 1's selection (`names…`,
  then `--due` through `ScheduleService.isDue` against each check's `lastRunAt`; no state entry means due), then steps
  6–8: transitions, notify, state; an interrupted run sends nothing and writes no state);
  `exceptions/monitor-check-unknown.exception.ts` (`MonitorCheckUnknownException`, a `DomainException`, code
  `stainlex.unknownCheck`, exit 2, naming each unknown name and the known ones); `apps/cli/src/services/monitor-run-command.service.ts` (914's, wired to the report)
  and `monitor-run-reporter.service.ts` (create: `pretty`, one line per check, the B.2 lines for failures, a summary;
  `json`, the report); `apps/cli/src/services/exit-code.service.ts` (`resolveMonitorExitCode(report)`).
- **Tests** (`cli-program.monitor-run.spec.ts`, against `NodeScriptedServer`s): `it('runs the valid checks and
  reports the invalid file')`; `it('runs only the named checks')`; `it('exits 2 with stainlex.unknownCheck naming the unknown check')`; `it('treats a check with no state entry as due')`;
  `it('runs only due checks with --due')`; `it('sends nothing with --no-notify')`; `it('writes the state after a
  failed delivery')`; `it('exits 1 when a delivery failed')`; `it('sends nothing and keeps the state when the run
  is interrupted')`.
- **Commit:** `feat(monitor): monitor run, with state and Slack (F48)`. **Depends on:** 936, 937, 938, 940.
- **Consumes:** `MonitorRunService`, `CheckTransitionService`, `NotificationService`, `ScheduleService`. **Produces:** the complete
  `IMonitorCore.run` and `monitor-run-reporter.service.ts` for 942, 944, 971, 984.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/monitor/src/monitor.module.ts` (the `run`
  binding takes the state, transition and notification services).
- **Dated 2026-12-11 (controller, pre-flight C4).** Extends 915's `monitor-run-command.service.ts`,
  `monitor-run-reporter.service.ts` and `exit-code.service.ts`; it creates none (they exist since 915). Adds the
  `pretty` branch and its tests.
- **Dated 2026-12-11 (controller, pre-flight C15).** `monitor-run-reporter.service.ts` has `reportRun` and
  `reportRunLine` (914 names both); 944's command prints through `reportRunLine`, since only `*reporter*.ts` may touch
  stdout.
- **Dated 2026-12-11 (controller, pre-flight C16).** `MonitorCheckUnknownException` has the bare camelCase code
  `unknownCheck` (the `DomainException` standard: `initConfigExists`, `specFileNotFound`), exit 2; the test is
  `it('exits 2 with unknownCheck naming the unknown check')`.
- **Dated 2026-12-11 (controller, pre-flight C23).** Sets `IMonitorCheckResult.recovered` and `missedRuns` from
  `ICheckTransition` ([appendix 2](m13-monitor-design-appendix-2-v1.md) §J.3, §K.4); it is their one owner.
- **Dated 2026-12-11 (controller, pre-flight C5).** Specs import the fakes and the scanner from
  `@stainlex/monitor/test-support` (905).
- **Dated 2026-12-11 (controller, pre-flight C10).** Builds the `ISlackRoute[]` for 939's `render` from the loaded
  checks' `slack.webhook` and `notify` ([appendix 2](m13-monitor-design-appendix-2-v1.md) §J.5).

### Task 942: JUnit output (S)
- **Files.** `services/junit-report.service.ts` (`toJunit(report: IMonitorRunReport): string`);
  `monitor-run-reporter.service.ts`'s `junit` branch.
- **Tests.** `it('writes one testsuite per check and one testcase per step')`; `it('escapes & < > " in messages')`;
  `it('marks a skipped step <skipped/>')`; `it('redacts secrets in failure text')`.
- **Commit:** `feat(monitor): JUnit output for monitor run (F48)`. **Depends on:** 941. **Consumes:**
  `IMonitorRunReport`. **Produces:** `JunitReportService`.
- **Dated 2026-12-11 (controller, pre-flight C6).** `JunitReportService` is built by the CLI, a pure formatter
  exported by `@stainlex/monitor` (the `apps/cli` dependency is 905's); `monitor-run-reporter.service.ts`'s `junit`
  branch calls it. `IMonitorCore` is unchanged.

### Task 943: `monitor init --ci github|gitlab` (M)
- **Files.** `packages/monitor/templates/github-monitor-workflow.yml`, `gitlab-monitor-ci.yml` (appendix §G, with the
  UNCONFIRMED header); `services/monitor-init.service.ts` (`init(request: IMonitorInitRequest): IMonitorWriteOutcome`);
  the template spec `services/monitor-workflow-template.spec.ts` (not `sync-workflow-template.spec.ts`, which exists in
  `apps/action`; `MonitorCiProvider` is 912's).
- **Behaviour.** Fills the template's slots (the install line per U-1, the env names from the checks, sorted);
  writes with `wx`; `Monitor/InitTargetExists`; `Monitor/ScheduleBelowRunnerMinimum` per check under 5 minutes.
- **Tests.** `it('writes an odd-minute cron off the hour')`; `it('maps every env name the checks use from secrets,
  sorted')`; `it('restores and saves the state cache with a run-unique key')`; `it('never overwrites an existing
  workflow')`; `it('warns on a 1-minute check')`; `it('writes the same bytes on two runs')`.
- **Commit:** `feat(monitor): monitor init for GitHub and GitLab (F48)`. **Depends on:** 938. **Consumes:**
  `CheckFileLoaderService`, `ScheduleService`, U-1's install line. **Produces:** `MonitorInitService`, the templates.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/monitor/src/monitor.module.ts` (the `init`
  binding).

### Task 944: `monitor daemon` (M)
- **Files.** `services/monitor-daemon.service.ts` (`run(request, onRun: IMonitorRunListener, signal):
  Promise<void>`); `monitor-daemon-command.service.ts` (914's) prints one `jsonl` line or one pretty summary per run.
- **Behaviour.** Design §8.3: next fire from `IClock`, `ITimer.wait`, run every due check as one run through
  `MonitorRunService`; no overlap (`overlapSkipped`). On abort (the CLI's first signal, which also `stop`s every
  child): no new run; the run in flight is abandoned, sends nothing and writes no state; the promise resolves.
- **Tests** (fake clock and timer): `it('runs a 1-minute check 1 440 times in 24 hours with no missed run')`;
  `it('never starts a check that is still running')`; `it('keeps the last completed run's state on SIGTERM')`;
  `it('sends no message for a run interrupted by shutdown')`; `it('reports overlapSkipped in the next run')`.
- **Commit:** `feat(monitor): the monitor daemon (F48)`. **Depends on:** 941. **Consumes:** `MonitorRunService`,
  `ScheduleService`, `ITimer`, `FakeClock`. **Produces:** `MonitorDaemonService` for 945, 982, 983.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/monitor/src/monitor.module.ts` (the `daemon`
  binding).
- **Dated 2026-12-11 (controller, pre-flight C15).** The command prints through `monitor-run-reporter.service.ts`'s
  `reportRunLine` (941), never itself; Files gain that reporter. Fakes from `@stainlex/monitor/test-support` (905).
- **Dated 2026-12-11 (controller, pre-flight C14).** State is written once per completed run. `it('keeps the last
  completed run's state on SIGTERM')` asserts that the last completed run's state survives and that the abandoned run
  leaves none; review focus 6 cites this test, not `writes the state before exiting on SIGTERM`.

### Task 945: Docker image files (S)
- **Files.** `docker/monitor/Dockerfile`, `docker/monitor/compose.example.yml`, `.dockerignore` (create or extend);
  `tools/monitor-docker.spec.ts`.
- **Behaviour.** Design §8.3. Deno's version from `tools/seeds/deno.json`; the seeded `DENO_DIR` copied in; a
  non-root user; `VOLUME /state`. Building is a manual step recorded by 983, never in tests or CI.
- **Tests.** `it('runs the daemon with the state on /state')`; `it('takes the Deno version from the seed file')`;
  `it('runs as a non-root user')`.
- **Commit:** `feat(monitor): Docker image files for the daemon (F48)`. **Depends on:** 944, 911. **Consumes:**
  `tools/seeds/deno.json`, the seeded `DENO_DIR`. **Produces:** the image files 983 builds.
- **Dated 2026-12-11 (controller, pre-flight C7).** The seeded cache copied into the image is the directory
  `STAINLEX_DENO_DIR` names (default `.cache/deno-dir`, 910), set as `DENO_DIR` in the image.

## Lane C — generate, explain and the guides (970–973)

### Task 970: `monitor generate` (M)
- **Files.** `services/monitor-generate.service.ts` (`generate(request: IMonitorGenerateRequest):
  Promise<IMonitorWriteOutcome>`); `IMonitorGenerateRequest` and the CLI file are 912's and 914's.
- **Behaviour.** Design §12: per resource in model order, `list` then `retrieve` steps; a retrieve takes its path
  parameter from `IParameterModel.example` (`IMethodExampleModel` holds per-language snippets from
  `x-stainless-examples`, not parameter values, and is not read), else a chained extraction from the pagination items
  path; `status` 2xx as `greaterThanOrEqual 200` and `lessThan 300`, and `matchesSchema`; no `environment` (the run's
  `--environment` or the pre-flight default picks it); credentials only as env references; files written by 954's `CheckFileWriterService` under
  `--out`, never over a file; a method left out is named in the outcome.
- **Tests** (fixture `packages/conformance/fixtures/basic`: `accounts` list paginated, retrieve by `account_id`; a
  temp copy adds an `example` to `account_id`, or drops `paginated`): `it('writes the same bytes on two runs')`;
  `it('uses the path parameter example for retrieve')`; `it('chains retrieve from list when no example exists')`;
  `it('leaves out a retrieve with neither and names it')`; `it('writes no secret value')`; `it('validates every
  generated file against the check-file schema')`.
- **Commit:** `feat(monitor): generate smoke checks from the spec (F48)`. **Depends on:** 935, 954. **Consumes:**
  `IApiModelLoader`, `OperationLookupService`, `CheckFileWriterService`. **Produces:** `IMonitorCore.generate`.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/monitor/src/monitor.module.ts` (the
  `generate` binding).
- **Dated 2026-12-11 (controller, pre-flight C21).** The no-overwrite error is 954's `Monitor/ImportTargetExists`,
  whose row text now reads "the importer or generate" (908).
- **Dated 2026-12-11 (controller, pre-flight C10).** Builds the `IPlannedFile[]` for 954's `writeAll` ([appendix
  2](m13-monitor-design-appendix-2-v1.md) §J.5).

### Task 971: `monitor explain` (S)
- **Files.** `services/monitor-explain.service.ts` (`explain(report): IMonitorExplanation`; the types are 912's);
  `monitor-explain-command.service.ts` (914's) reads the file and validates it against `runReportSchema`, exit 2
  `stainlex.monitorReportInvalid` if not.
- **Behaviour.** Design §12: fixed rules from `MonitorFailureKind` and the assertion source to a class, the evidence,
  and the next command (`stainlex monitor run <check> --format json`, `stainlex lint`, …).
- **Tests.** `it('classes a matchesSchema failure as schemaDrift')`; `it('classes a refused connection as
  network')`; `it('suggests setting the missing env var')`; `it('explains a passing report as nothing to do')`.
- **Commit:** `feat(monitor): explain a run report (F48)`. **Depends on:** 941. **Consumes:** `IMonitorRunReport`,
  `FailureClass`. **Produces:** `IMonitorCore.explain` for 972, 986.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/monitor/src/monitor.module.ts` (the `explain`
  binding).
- **Dated 2026-12-11 (controller, pre-flight C16).** The exit-2 code is `monitorReportInvalid`, bare camelCase;
  `stainlex.junitFormat` (914) stays a commander error.

### Task 972: the agent guide (M)
- **Files.** `docs/agents/monitor.md`; `test/e2e/monitor-agent-guide.e2e.spec.ts`.
- **Behaviour.** For a cold agent, in order: install (per U-1), `monitor schema`, write a check, `run --format json`,
  read the report, `explain`, fix, `init --ci`, `daemon`, `import runscope`, `generate`; the exit codes; every
  `Monitor/*` code with its fix; the missed-run blind spot; secrets rules.
- **Tests.** `it('parses every stainlex command line in the guide against the real program')`; `it('names every
  Monitor diagnostic code')`; `it('runs the guide's first check against the scripted server')`.
- **Commit:** `docs: the monitor agent guide (F48)`. **Depends on:** 943, 944, 961, 970, 971. **Consumes:** every subcommand, appendix
  §E. **Produces:** `docs/agents/monitor.md` for 973, 986.

### Task 973: the migration guide (S)
- **Files.** `wiki/04-migration/runscope-migration-guide.md` ("Migrate from Runscope in 10 minutes": export, import,
  read the report, set the env vars, run, `init --ci`, the first Slack message); a `README.md` section; index rows
  (controller).
- **Tests.** `python tools/verify-wiki.py`; 981 walks it.
- **Commit:** `docs: migrate from Runscope in 10 minutes (F48)`. **Depends on:** 972. **Consumes:** the agent guide,
  961's report. **Produces:** the guide 981 walks.
