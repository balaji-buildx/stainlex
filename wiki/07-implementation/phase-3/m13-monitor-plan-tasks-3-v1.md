---
title: M13 monitor plan, tasks 3 (v1) — lane B (950–961), M15 (980–993) and the self-review
version: 1
status: draft 2026-12-10, awaiting the user's approval
milestone: M13–M15
---

# M13 monitor plan, tasks 3

This page continues the [M13 monitor plan](m13-monitor-plan-v1.md) for **stainlex** `monitor` (F48). Stainlex is the
open-source SDK generator with the full functionality of Stainless and native `stainless.yml` migration. The global
constraints and the review focus are on the main page. Shapes are cited from the
[design appendix](m13-monitor-design-appendix-v1.md); Runscope fields from [raw 10](../../99-method/raw/10-monitor-research.md)
§1.2 and §1.4 and the [mapping page](../../04-migration/runscope-mapping.md). Paths are under `packages/monitor/src/`
unless they say otherwise. **Every Runscope name not in raw 10 is UNCONFIRMED** and listed in
`test/fixtures/runscope/fixture-assumptions.json`.

## Lane B — the Runscope import (950–961)

### Task 950: Runscope export interfaces and the file reader (M)
- **Files.** `interfaces/i-runscope-test-export.ts` (`name`, `version`, `exported_at`, `description`, `trigger_url`,
  `steps`), `i-runscope-step.ts` (`step_type`, `method`, `url`, `note`, `body`, `form`, `multipart_form`, `args`,
  `auth`, `headers`, `fragment`, `skipped`, `variables`, `assertions`, `scripts`, `before_scripts`),
  `i-runscope-assertion.ts` (`source`, `comparison`, `property`, `value`), `i-runscope-variable.ts` (`source`,
  `property`, `name`), `i-runscope-script.ts` (`value`), `i-runscope-environment.ts` (raw 10 §1.2's fields),
  `i-runscope-import-source.ts` (tests, environments, unknown fields by JSON Pointer); the snake_case keys mirror the
  vendor (naming conventions: external vocabularies win). `schemas/runscope-test-export.schema.ts` (known fields
  typed, extra fields allowed); `services/runscope-export-reader.service.ts` (`read(paths: readonly string[]):
  IRunscopeImportSource`).
- **Behaviour.** Design §9 and appendix §F.1 step 1: a test export, an array of them, or an environment object;
  anything else `Monitor/ImportFileInvalid` with its path. Unknown fields are kept for the report, never dropped.
- **Tests.** `it('reads the gist-shaped test export')`; `it('reads an array of test exports as a bucket')`;
  `it('keeps an unknown step field for the report')`; `it('raises ImportFileInvalid for a Postman collection')`.
- **Commit:** `feat(monitor): read Runscope exports (F48)`. **Depends on:** 909. **Consumes:** raw 10 §1.4,
  the fixtures. **Produces:** `IRunscope*`, `IRunscopeImportSource`, `RunscopeExportReaderService` for 951–961.
- **Dated 2026-12-11 (controller, pre-flight C19).** The schemas also type the Runscope API payloads 951 reads (the
  bucket, its tests, a test's detail with its steps, the environments), each with a narrowing validate function
  (`ajv.compile<T>(schema)`), so 951 narrows the parsed body once.

### Task 951: the Runscope API client and the bucket pull (M)
- **Files.** `services/runscope-api-client.service.ts` (`RunscopeApiClient`, on `GithubApiClient`'s pattern but over
  `IHttpRequester`, so specs pass through `LoopbackOnlyHttpRequester`: `get<TPayload>(route: string):
  Promise<TPayload>`, `Authorization: Bearer`, `user-agent: stainlex`, base URL from the request), `services/runscope-bucket-pull.service.ts` (`pull(request): Promise<IRunscopeImportSource>`);
  `exceptions/runscope-request-failed.exception.ts`, `runscope-token-missing.exception.ts`;
  `constants/runscope-api.constant.ts` (the inferred base URL and the routes, each marked UNCONFIRMED in JSDoc).
- **Behaviour.** GET only. The token is read from the request's `environment` by `--token-env`; it is never logged,
  never written, never in an exception message. The payload wrapper shape is UNCONFIRMED; the client reads the body
  as raw 10's test detail and reports unknown wrappers.
- **Tests** (fake Runscope, `NodeScriptedServer`): `it('pulls a bucket's tests, steps and environments')`;
  `it('sends only GET requests')`; `it('raises RunscopeTokenMissing naming the variable')`; `it('never puts the token
  in an error message')`; `it('takes the base URL from --api-url')`.
- **Commit:** `feat(monitor): pull a Runscope bucket with the user's token (F48)`. **Depends on:** 950. **Consumes:**
  `IHttpRequester`, `IRunscopeImportSource`. **Produces:** `RunscopeApiClient`, `RunscopeBucketPullService` for 961.
- **Dated 2026-12-11 (controller, pre-flight C19).** `get` takes the validate function and returns the body it
  narrows: `get<TPayload>(route: string, validate: ValidateFunction<TPayload>): Promise<TPayload>`, `TPayload`
  inferred from the validator, never chosen by the caller; a body that fails it raises
  `RunscopeRequestFailedException`.
- **Dated 2026-12-11 (controller, pre-flight C5).** Specs build the requester through `LoopbackOnlyHttpRequester` from
  `@stainlex/monitor/test-support` (905).

### Task 952: mapping steps, requests, assertions and extraction (M)
- **Files.** `services/runscope-step-mapper.service.ts`, `runscope-assertion-mapper.service.ts`;
  `constants/runscope-assertion-names.constant.ts` (source and comparison names: the three confirmed of each, the rest
  marked UNCONFIRMED); `interfaces/i-import-item.ts` (`sourcePath`, `conversion`, `reason`, `action`),
  `enums/import-conversion.enum.ts` (`exact`, `withChanges`, `manual`).
- **Behaviour.** Mapping page §1–§4 row by row, under U-5: `property` `a.b[0]` becomes `$.a.b[0]` as `exact`;
  a `body` that parses as JSON becomes `json`, otherwise `text`, `withChanges` (the check file has no `body` key);
  `equal_number` becomes `equals` with a number `value`; an unrecognised name is `manual` with the name found;
  `condition`, `subtest`, loops, Ghost and the newer types are `manual` and not written.
- **Tests.** One `it` per mapping row, named after the row; `it('reports an unknown comparison name with the value
  found')`; `it('maps response_json deck_id to $.deck_id')`; `it('maps a JSON body to json and a non-JSON body to text')`.
- **Wiki.** If the user rules U-5(a), a dated note on the mapping page: `response_json` with a plain `property`
  converts unchanged.
- **Commit:** `feat(monitor): map Runscope steps and assertions (F48)`. **Depends on:** 950. **Consumes:**
  `IRunscope*`, appendix §A. **Produces:** `RunscopeStepMapperService`, `RunscopeAssertionMapperService`,
  `IImportItem`, `ImportConversion` for 953–960.
- **Dated 2026-12-11 (controller, pre-flight C18).** `IImportItem` gains `testName: string` and `stepIndex: number |
  null` ([appendix 2](m13-monitor-design-appendix-2-v1.md) §K.5), so 960's `countFidelity` groups per test.

### Task 953: mapping environments, schedules, notifications and auth (L)
- **Files.** `services/runscope-environment-mapper.service.ts`, `runscope-schedule-mapper.service.ts`,
  `runscope-notification-mapper.service.ts`, `runscope-auth-mapper.service.ts`.
- **Behaviour.** Mapping page §5, §7, §8, §9: a shared environment merged under a test one (test wins);
  `retry_on_failure: true` to `retries: 1`; 30 s to `every: 1m` (with changes); weekly and monthly to cron; a Slack
  integration to `slack: { webhook: "{{env.RUNSCOPE_SLACK_WEBHOOK}}" }`; email all runs and failures to `notify`;
  every other integration, region, agent and threshold to `manual`; Basic auth to an `Authorization` header built from
  two env references.
- **Tests.** One `it` per mapping row of §5, §7, §8, §9; `it('merges a shared environment under the test
  environment')`; `it('never writes a Basic password')`.
- **Commit:** `feat(monitor): map Runscope environments, schedules and integrations (F48)`. **Depends on:** 952, 955.
- **Consumes:** `IImportItem`, `ImportSecretService.toEnvironmentName`, `ScheduleService` (938, lane A's tip). **Produces:** the four mappers for 955, 960.

### Task 954: the check-file writer (S)
- **Files.** `services/check-file-writer.service.ts` (`toYaml(check: IMonitorCheckFile, header: string): string`;
  `writeAll(files: readonly IPlannedFile[], isDryRun: boolean): IMonitorWriteOutcome`); `interfaces/i-planned-file.ts`.
- **Behaviour.** Keys in appendix §A's order; block scalars for scripts; LF; a header comment naming the source (no
  timestamp); `wx` writes; `Monitor/ImportTargetExists`; every file validated against the schema before writing.
- **Tests.** `it('writes the same bytes on two runs')`; `it('keeps a script byte for byte in a block scalar')`;
  `it('refuses to overwrite and writes nothing else')`; `it('writes nothing under dry run')`.
- **Commit:** `feat(monitor): write check files deterministically (F48)`. **Depends on:** 906. **Consumes:**
  `monitorCheckFileSchema`, the `yaml` package. **Produces:** `CheckFileWriterService` for 961, 970.
- **Dated 2026-12-11 (controller, pre-flight C1).** Validates every file with the narrowing function of 906: Ajv
  `SchemaObject` plus a narrowing validate function (the `config` package's pattern), not `JSONSchemaType`.
- **Dated 2026-12-11 (controller, pre-flight C10).** `IPlannedFile` (`path`, `text`, `check`) has the exact fields of
  [appendix 2](m13-monitor-design-appendix-2-v1.md) §J.5; `writeAll` validates `check` when it is non-null. 961 and
  970 build the planned files.

### Task 955: secrets to environment references (M)
- **Files.** `services/import-secret.service.ts` (`classify(name: string, value: string): SecretVerdict`;
  `toEnvironmentName(name: string): string`; `moveSecrets(file: IMonitorCheckFile, environments:
  IMonitorEnvironmentsFile): ISecretMoveOutcome`); `enums/secret-verdict.enum.ts`;
  `constants/import-secret-rules.constant.ts` (the name pattern and the shape thresholds); `interfaces/i-moved-secret.ts`
  (`environmentName`, `sourcePath`; never a value), `i-secret-move-outcome.ts` (`file`, `environments`,
  `movedSecrets: readonly IMovedSecret[]`).
- **Behaviour.** Design §11 and U-6 as ruled by the controller on 2026-12-10. `moveSecrets` scans **every literal** of
  the mapped file: each string literal of a script, the request `json`, `form`, `multipart` and `text` values, query,
  header and `url` values (user info included), `variables`, and the environments' `variables` and `headers`. A
  literal is secret-shaped when its key, header or variable name matches
  `auth|token|secret|password|key|cookie|session|signature`, or its text is a `Bearer` or `Basic` credential, a JWT
  (three base64url segments, the first starting `eyJ`), a prefixed API token (`sk_live_…`), or a high-entropy string
  (20 or more characters at 4.0 or more bits each; both numbers are constants). Each match becomes `{{env.<NAME>}}` (in a script, the literal's text only:
  `'{{env.NAME}}'`; 959 resolves it); one value keeps one name, two values for a name suffix `_2`; a literal with no
  name takes its path (`RUNSCOPE_<TEST>_STEP_<i>_<KEY>`). `toEnvironmentName` upper-snakes into `RUNSCOPE_<NAME>`.
  Every match is listed in `movedSecrets` and in the report under "secrets moved to env", by name and place, never
  value. A secret value reaches no writer. A plain `variables` value stays and is listed for review.
- **Tests.** `it('moves a header named X-API-Key to an env reference')`; `it('moves a Bearer, a JWT and a
  high-entropy value out of a request body')`; `it('moves a secret string literal out of a script')`; `it('moves URL
  user info and a token query value')`; `it('moves a secret environment value')`; `it('keeps a base URL and lists it
  for review')`; `it('reuses one name for one value')`; `it('lists every moved secret without its value')`.
- **Commit:** `feat(monitor): imported secrets become env references (F48)`. **Depends on:** 906, 950.
  **Consumes:** `IMonitorCheckFile`, `IMonitorEnvironmentsFile`, `SecretSentinelScanner`. **Produces:**
  `ImportSecretService`, `SecretVerdict`, `IMovedSecret` for 953, 960, 961.
- **Dated 2026-12-11 (controller, pre-flight C14).** The real test names are `it('moves a Bearer, a JWT and a
  high-entropy value out of a request body')` and `it('moves a secret string literal out of a script')`; review focus
  1 cites a name that does not exist.
- **Dated 2026-12-11 (controller, pre-flight C17).** Depends on: 906, 950, **956** (and 907, C22). `moveSecrets` scans
  the mapped file, script text included, so scripts are mapped first; the order is map, scripts, secrets ([appendix
  2](m13-monitor-design-appendix-2-v1.md) §K.5).
- **Dated 2026-12-11 (controller, pre-flight C18).** `ISecretMoveOutcome` gains `keptValues: readonly IKeptValue[]`
  ([appendix 2](m13-monitor-design-appendix-2-v1.md) §J.4); `moveSecrets` fills it with the plain `variables` and base
  URL values it lists for review.
- **Dated 2026-12-11 (controller, pre-flight C22).** `constants/import-secret-rules.constant.ts` is dropped from
  Files: `classify` uses 907's `constants/secret-shape.constant.ts`. Depends on 907.

### Task 956: script conversion (S)
- **Files.** `services/runscope-script-mapper.service.ts`; `constants/runscope-shim-globals.constant.ts` (902's list
  or the UNCONFIRMED fallback, and the vendored library globals).
- **Behaviour.** Scripts copied verbatim (955 then replaces secret string literals) into `scripts.before`/`after` (`before_scripts` and pre-request scripts,
  `scripts` and post-response scripts; environment-level ordering UNCONFIRMED and stated in the report). A free global
  outside the list, or `script_library`, makes the step `manual`.
- **Tests.** `it('copies a post-response script verbatim')`; `it('marks a script using chai-fuzzy manual')`;
  `it('marks script_library manual')`.
- **Commit:** `feat(monitor): convert Runscope scripts (F48)`. **Depends on:** 952, 902. **Consumes:** 902's member
  list. **Produces:** `RunscopeScriptMapperService` for 960.
- **Dated 2026-12-11 (controller, pre-flight C17).** Runs before 955: its copied script text is what `moveSecrets`
  scans. 955 depends on it.

### Task 957: the Deno sandbox and the shim (M)
- **Files.** `packages/monitor/sandbox/runscope-shim.ts` (stdin JSON in, stdout JSON out; the globals of design §10;
  the script run with `new Function` inside the shim; Chai assertion errors caught one by one; `console.*` routed
  into the log collector so nothing but the result reaches stdout);
  `services/deno.script-sandbox.ts` (`DenoScriptSandbox implements IScriptSandbox`, over `IProcessRunner` and
  `IToolchain`); bound in `monitor.wiring.ts`.
- **Behaviour.** Design §10's command line, with 904's findings; `isEnvironmentIsolated: true`, only `DENO_DIR` and
  `NO_COLOR`; `timeoutMs` 5 000; `outputLimitChars` 65 536; a non-JSON stdout is a `script` failure with the first
  stderr line.
- **Tests** (Deno, `processSpecs`): `it('sets a variable the next step reads')`; `it('records a failed chai assert as
  a failed assertion')`; `it('exposes moment, _ and CryptoJS')`; `it('returns log lines')`; `it('treats console.log as a log
  line')`; `it('fails offline with pnpm seed:deno named when the cache is empty')`; `it('resolves deno only when a script runs')`
  (moved from 912).
- **Commit:** `feat(monitor): the Deno script sandbox with the Runscope shim (F48, D136)`. **Depends on:** 904, 911,
  912. **Consumes:** `IProcessRunner`, `IToolchain`, 904's flags. **Produces:** `DenoScriptSandbox`, the shim; the
  sandbox M8's F31 code tool reuses.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/core/src/monitor.wiring.ts` (binds
  `DenoScriptSandbox`) and delete `services/not-built.script-sandbox.ts`.
- **Dated 2026-12-11 (controller, pre-flight C7).** Reads the cache directory from `STAINLEX_DENO_DIR` (910) and
  passes it as `DENO_DIR`; no path is hard-coded in the sandbox.
- **Dated 2026-12-11 (controller, pre-flight C8).** Files gain `vitest.config.ts`: the `processSpecs` entries for this
  task's spec and for 958's `services/deno.script-sandbox.security.spec.ts`. 958 lists no config edit.
- **Dated 2026-12-11 (controller, pre-flight C23).** `timeoutMs` is `IScriptRunRequest.timeoutMs`, supplied by the
  caller (959); the fixed 5 000 ms is dropped. `outputLimitChars` stays.

### Task 958: sandbox security (S)
- **Files.** `services/deno.script-sandbox.security.spec.ts` (`processSpecs`).
- **Tests.** `it('refuses a write')`; `it('refuses a subprocess')`; `it('refuses an environment read')`;
  `it('refuses a host outside the check')`; `it('allows the check's own host')`; `it('kills an endless loop at the
  timeout')`; `it('stops a script past the memory limit')`; `it('sees no secret it was not given')`.
- **Commit:** `test(monitor): the sandbox refuses writes, processes, env reads and foreign hosts (F48)`.
- **Depends on:** 957. **Consumes:** `DenoScriptSandbox`. **Produces:** the security proof for 991.
- **Dated 2026-12-11 (controller, pre-flight C8).** No `vitest.config.ts` edit: 957 added the `processSpecs` entry for
  this spec.

### Task 959: scripts in the runner (S, on lane A's tip after 936)
- **Files.** `step-executor.service.ts` (the two hooks call `IScriptSandbox`); `check-preflight.service.ts` (the
  allowed hosts).
- **Behaviour.** `before` sees the built request and may set variables before the request is rebuilt; `after` sees the
  response; script assertions join the step's; log lines join the report, redacted. `{{env.NAME}}` in script source is
  resolved through `TemplateResolverService` before the sandbox runs it (955 writes secrets that way); `{{name}}` stays.
- **Tests.** `it('rebuilds the request after a before script sets a variable')`; `it('fails the step on a failed
  script assertion')`; `it('redacts a secret a script logs')`; `it('resolves {{env.NAME}} in script source before running')`.
- **Commit:** `feat(monitor): run step scripts in the sandbox (F48)`. **Depends on:** 957, 936. **Consumes:**
  `StepExecutorService`'s hooks, `IScriptSandbox`. **Produces:** scripted steps for 980, 984.

### Task 960: the import report and the fidelity count (M)
- **Files.** `services/runscope-import-report.service.ts` (`toMarkdown(items, fidelity, context:
  IImportReportContext): string`, the context carrying `movedSecrets`; `countFidelity(items):
  IRunscopeTestFidelity[]`; the type is 912's); `interfaces/i-import-report-context.ts`; the `expected/` trees of the four fixtures
  under `test/fixtures/runscope/`.
- **Behaviour.** Appendix §C.4 exactly; the date from `IClock`; items sorted by source path; fidelity per U-5.
- **Tests.** `it('lists every coverage-bucket item in the report')`; `it('writes the same bytes on two runs')`;
  `it('counts a step with one manual item as changed')`; `it('names env variables, never values')`.
- **Commit:** `feat(monitor): the Runscope import report (F48)`. **Depends on:** 953, 955, 956. **Consumes:**
  `IImportItem`, `IClock`. **Produces:** `RunscopeImportReportService`, the expected trees for 961, 980, 988.
- **Dated 2026-12-11 (controller, pre-flight C18).** `IImportReportContext` gains `keptValues: readonly IKeptValue[]`
  beside `movedSecrets` ([appendix 2](m13-monitor-design-appendix-2-v1.md) §J.4) and renders it as C.4's "Values kept
  as plain text — review"; `countFidelity` groups items by `IImportItem.testName` and `stepIndex`.

### Task 961: `monitor import runscope` (M)
- **Files.** `services/runscope-import.service.ts` (`importRunscope(request): Promise<IRunscopeImportOutcome>`);
  `monitor-import-command.service.ts` (914's) passes the environment and flags; 914's `reportWrite` prints it.
- **Tests** (`cli-program.monitor-import.spec.ts`): `it('imports the checkout bucket to the expected tree')`;
  `it('writes nothing with --dry-run and prints the report')`; `it('pulls with --bucket from the fake Runscope')`;
  `it('exits 1 naming an existing file')`; `it('writes no sentinel secret into any imported file')` (sentinel scan over
  every bucket's output).
- **Commit:** `feat(monitor): monitor import runscope (F48)`. **Depends on:** 951, 954, 960. **Consumes:** the reader,
  the pull, the mappers, the writer, the report. **Produces:** `IMonitorCore.importRunscope` for 903, 972, 980.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/monitor/src/monitor.module.ts` (the
  `importRunscope` binding).
- **Dated 2026-12-11 (controller, pre-flight C14).** The real test name is `it('writes no sentinel secret into any
  imported file')`; review focus 1 cites `writes no initial_variables secret into any imported file`. Specs use
  `@stainlex/monitor/test-support` (905).
- **Dated 2026-12-11 (controller, pre-flight C10).** Builds the `IPlannedFile[]` for 954's `writeAll` ([appendix
  2](m13-monitor-design-appendix-2-v1.md) §J.5).

## M15 — proof and launch (980–993)

Acceptance specs live in `test/e2e/f48-acceptance.e2e.spec.ts` (split by number if it passes 800 lines), every one
offline against `NodeScriptedServer`s, the fixtures and a fake clock where time matters. Each row consumes the outputs of the
tasks in its "Depends on" cell and produces the test or record in its fourth cell; the commit is exact.

| Task | Size | What | Test or record | Depends on | Commit |
|---|---|---|---|---|---|
| 980 | M | Acceptance 1 | `f48-acceptance-1`: each representative bucket ≥ 90 % unchanged; every coverage item reported (the split is proposed, pending the user: design U-4, F48's dated note) | 961 | `test(e2e): F48 acceptance 1, import fidelity` |
| 981 | M | Acceptance 2 | `f48-acceptance-2`: the guide's commands from export to a fake-Slack message, timed; plus one manual walk on a clean machine, stopwatch time recorded | 973 | `test(e2e): F48 acceptance 2, export to first Slack message` |
| 982 | S | Acceptance 3 (automated) | `f48-acceptance-3`: 1 440 daemon runs in a fake day, no missed run; a 5-minute runner gap of 17 minutes reported as missed | 944 | `test(e2e): F48 acceptance 3, the daemon day and missed runs` |
| 983 | M | The 24-hour soak (manual, recorded) | The Docker daemon, a 1-minute check against a local scripted server, a local fake Slack; the run count (1 440 expected), missed runs (0), memory at start and end; the user may watch | 945 | `docs(wiki): the monitor 24-hour soak record (F48)` |
| 984 | S | Acceptance 4 | `f48-acceptance-4`: three runs (pass, fail, pass) give three messages; the second names step, assertion, expected, actual, excerpt; the third says recovered | 941 | `test(e2e): F48 acceptance 4, Slack per run` |
| 985 | S | Acceptance 5 | `f48-acceptance-5`: the scripted server returns `owner.id` as a number where the spec says string; the run fails with the pointer | 935 | `test(e2e): F48 acceptance 5, schema drift` |
| 986 | M | Acceptance 6 (recorded) | A fresh agent given only `docs/agents/monitor.md` and a workspace creates, runs, debugs and schedules a check; transcript summary and commands on the proof page; 972's spec green | 972 | `docs(wiki): the monitor agent trial record (F48)` |
| 987 | S | Acceptance 7 | `f48-acceptance-7`: the sentinel scan over import, generate, state, every report format, every fake-Slack body | 941, 942, 944, 961, 970 | `test(e2e): F48 acceptance 7, no secret in any output` |
| 988 | S | Fidelity report, synthetic | `wiki/07-implementation/phase-3/m15-runscope-fidelity-v1.md`: per fixture, counts and every `manual` kind | 980 | `docs(wiki): Runscope import fidelity, synthetic fixtures` |
| 989 | M | Fidelity re-run on the user's real exports, **awaiting the user's exports** | Run outside the repository; only counts, item kinds and newly confirmed or refuted names go on the fidelity page and `fixture-assumptions.json`; no customer value is committed | the user | `docs(wiki): Runscope import fidelity, real exports` |
| 990 | S | Names page | `wiki/07-implementation/phase-3/m13-monitor-names-to-confirm-v1.md`: every new name with an alternative (design §19) | 961, 973 | `docs(wiki): monitor names to confirm` |
| 991 | M | Proof page | `wiki/07-implementation/phase-3/m15-monitor-proof-v1.md`: each acceptance line with its test, run, commit and date | 980–990 | `docs(wiki): the monitor proof (M15)` |
| 992 | S | Release preparation per U-1, **only on the user's say-so** | Publish settings prepared, never run; the image build documented | U-1 | `chore: prepare the stainlex release for the monitor (U-1)` |
| 993 | M | Close (controller) | `pnpm check` on Windows, `verify-wiki`, `check-phase-gate.py --self-test`, the determinism compare; F48 "built; sign-off pending"; the sign-off draft | 991 | `docs(wiki): M15 close` |

- **Dated 2026-12-11 (controller, pre-flight C20).** 985: Depends on 935 **and 941** (a run that fails needs `run`
  complete).
- **Dated 2026-12-11 (controller, pre-flight C5).** 980–987: the e2e specs import the fakes and
  `SecretSentinelScanner` from `@stainlex/monitor/test-support` (905).
- **Dated 2026-12-11 (controller, pre-flight C24).** 991: may start without 989 (the user's real exports); the proof
  page records 989 as pending.
- **Dated 2026-12-14 (release 0.1, task 1156).** 992: carried by the
  [release 0.1 plan](../release-0.1/release-0.1-plan-v1.md), which builds the release (the `@stainlex/cli` tarball,
  `stainlex monitor setup`, the GHCR monitor image and `release.yml`) and closes 992 at R8 with a D-entry once 0.1.0
  is published. Nothing is published before the maintainer's R8 launch.

---

## Self-review

| F48 line or design section | Tasks |
|---|---|
| Check files and the bundled JSON schema; `monitor schema` | 906, 907, 914 |
| Steps: `request` (JSON, form, multipart), `call` from `IMethodModel`, `pause` | 933, 934 |
| Environments, base URLs from spec or config, `{{var}}`, `{{env.NAME}}`, SDK credential env vars | 907, 930, 934, 936 |
| Extraction (JSONPath, header, status) | 907, 931 |
| Assertions: six sources, the operators; `ValueMatcherService` where it fits | 931 |
| `matchesSchema` | 935, 985 |
| Timeouts, retries | 913, 933, 936 |
| Schedules: cron and intervals | 938 |
| `run`: exit codes, `--format pretty\|json\|junit`, state | 914, 936, 937, 941, 942 |
| Slack: compact, expanded, recovered, missed runs, `notify`, webhook as a secret, rate limit | 939, 940, 984 |
| `init --ci github\|gitlab` | 943 |
| `daemon`: no overlap, graceful shutdown; Docker | 944, 945, 982, 983 |
| `import runscope`: files, API pull, mapping, secrets, scripts, report, `--dry-run` | 950–961 |
| The Deno sandbox and its security model (D136); the M8 reuse | 904, 910, 911, 957, 958 |
| `generate` (no LLM, D13); `explain` | 970, 971 |
| `--format json` everywhere; `Monitor/*` codes (F4) | 908, 914, 941 |
| Agent guide; migration guide | 972, 973 |
| P8: no stainlex host; the only network steps | 902, 903, 951, global constraints |
| Acceptance 1–7 | 980–987 (1 also 989) |
| Design §3 placement, ports, wiring | 905, 912, 913 |
| Design §17 code facts | 914 (1), 931 (2), 902 (3), 912 (4), 992 (5), 935 (6), 943 (7), 910–911 (8) |
| Design §18 decisions U-1 to U-9 | 992 (1), 902 (2), 901 and 938 (3), 909 and 980 (4), 952 and 960 (5), 955 (6), 941 (7), 971 (8), 952–953 (9) |
| Design §19 names | 990 |

**Consistency.** No "TBD". Every UNCONFIRMED Runscope name is in `fixture-assumptions.json` (909) and re-checked by
989. A user ruling against a §18 recommendation changes the named briefs before dispatch.
