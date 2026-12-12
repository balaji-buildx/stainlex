---
title: M13 monitor design (v1) — stainlex monitor (F48), milestones M13–M15
version: 1
status: draft 2026-12-10, awaiting the user's approval
milestone: M13–M15
---

# M13 monitor design

This page describes what milestones M13–M15 of **stainlex** must deliver. Stainlex is the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration. M13–M15 build
[F48](../../02-spec/f48-stainlex-monitor.md), `stainlex monitor`: scheduled, multi-step API checks kept as files in
Git, run in the customer's CI or by a self-hosted daemon, reporting to Slack, with a Runscope importer. The ruling is
[D132–D138](../../06-decisions/decision-log-phase-3.md); the evidence is
[raw 10](../../99-method/raw/10-monitor-research.md); the field mapping is
[Runscope mapping](../../04-migration/runscope-mapping.md).

The full check-file interfaces, the Slack texts as rendered, the state, report and JUnit formats, the port and
module signatures, the new diagnostic rows and the fixture matrix are on the
[design appendix](m13-monitor-design-appendix-v1.md) (§A–§G), their single canonical copy. The tasks are on the
[M13 monitor plan](m13-monitor-plan-v1.md), [tasks 2](m13-monitor-plan-tasks-2-v1.md) and
[tasks 3](m13-monitor-plan-tasks-3-v1.md).

The design argues from the code at `origin/docs/p3-plans` `545f05e6`, read on 2026-12-10: `apps/cli`
(`ICommandRun`, `CommandRegistrationService`, `OutputFormat`), `apps/action` (`ActionMode`, `SyncModeService`,
`templates/sync-workflow.yml`), `GithubApiClient`, `@stainlex/conformance` (`IValueMatcher`, `ValueMatcherService`,
`NodeScriptedServer`, `IMonotonicClock`), `@stainlex/sdk-model`, `@stainlex/openapi`, `@stainlex/writer-kit`
(`IClock`, `IRandom`, `IProcessRunner`, `ToolchainKind`), `@stainlex/diagnostics` with F4's table,
`tools/check-file-placement.mjs` and `packages/core/src/core.module.ts`. §17 lists where that code contradicts the
plan or raw 10.

---

## 1. Decisions already taken

- **D132:** F48 is built **before M8**, as M13–M15, tasks 900–999; P8 holds (customer infrastructure); no hosted runner.
- **D133 (proposed):** importing Runscope test definitions is an exception to the non-goal on other vendors' configs.
- **D134:** one compact Slack message per run, expanded on failure, recovered and missed-run lines, per-check
  `notify: every-run | failures`, an incoming webhook. **D135:** a CI workflow (GitHub, GitLab) and `monitor daemon`.
- **D136 (proposed):** a Deno sandbox with a Runscope shim, built here; M8 tasks 716 and 717 reuse it.
  **D137 (proposed):** state in a local file. **D138 (proposed):** no MCP tools in phase 1.
- **D13:** no LLM inside stainlex. **Process:** at most 8 agents, `--maxWorkers=2`, no push, PR or paid CI run.

## 2. Goals and anti-goals

**Goals.**
1. Check files (`monitors/*.monitor.yml`) with a bundled JSON schema: `request`, `call` and `pause` steps,
   environments, variables and secrets, extraction, Runscope's operators and `matchesSchema`, timeouts, retries, a
   schedule and Slack routing.
2. `monitor run` with exit codes, `--format pretty|json|junit` and a state file; Slack exactly as appendix §B.
3. `monitor init --ci github|gitlab`, `monitor daemon` with missed-run detection, and the Docker image files.
4. `monitor import runscope` (files or a read-only pull), scripts in the Deno sandbox, a report, `--dry-run`.
5. `generate`, `explain`, `docs/agents/monitor.md`, the migration guide; F48 acceptance 1–7 by named tests, a recorded
   24-hour soak and the fidelity report.

**Anti-goals.** F48's "out of scope for phase 1" list. No XML source, `condition`, `subtest` or loop steps, cookies
across steps, client certificates, OAuth helpers or TLS switches (the importer reports each, decision U-9). No change
to generator output: every SDK fixture stays byte-identical.

---

## 3. Architecture

### 3.1 Packages and placement

| Where | What | Why there |
|---|---|---|
| **`packages/monitor`** (`@stainlex/monitor`, name to confirm) | Check-file loading and schema, the runner, assertions, extraction, `matchesSchema`, Slack rendering and delivery rules, state, schedules, the Runscope importer, `generate`, `explain`, the ports and their non-process adapters, `createMonitorModule` | One feature, one package; like `@stainlex/release` it is not a target, so `targetAllowedPackages` does not apply and it may import `sdk-model`, `openapi`, `config`, `diagnostics`, `source-positions`, `writer-kit` and `conformance` (`IMonotonicClock`, `ValueMatcherService`) |
| `packages/monitor/sandbox/` | The Deno shim (`runscope-shim.ts`) and its import map | A shipped tree like `targets/*/runtime/`: Deno runs it, so it imports no `@stainlex/*` code. Placement exempts it; ESLint gets a block for it (task 905) |
| `packages/monitor/templates/` | `github-monitor-workflow.yml`, `gitlab-monitor-ci.yml` | Data beside the package, like `apps/action/templates/` |
| `packages/core/src/monitor.wiring.ts` | `createMonitorMethods(…)`: binds the ports, the model loader and the environment | The one composition root (conventions §1). `core.module.ts` is at about 300 counted lines, so it gains one spread line only, as `release.wiring.ts` did |
| `apps/cli/src/services/monitor-*.service.ts` | The `monitor` command group; the `monitor-*reporter*.service.ts` files, the only stdout writers for it | Conventions §3: stdout only from `*reporter*` files |
| `docker/monitor/` | `Dockerfile`, `compose.example.yml` | The daemon's image files (§8.3) |
| `docs/agents/monitor.md` | The agent guide | F48 |

**Package name alternatives:** `@stainlex/api-monitor`; `@stainlex/checks`. The package passes the placement rule
as it stands (`packages/<pkg>/src`). Five new adapter suffixes are added to `folderBySuffix` with a conventions
amendment (task 905): `.http-requester.ts`, `.slack-notifier.ts`, `.monitor-state-store.ts`, `.script-sandbox.ts`
and `.timer.ts`, each in `services/`.

### 3.2 Ports

All live in `packages/monitor/src/ports/`. Signatures are appendix §D.

| Port | Adapter (file) | Bound in | Test double |
|---|---|---|---|
| `IHttpRequester`: one HTTP exchange, timed | `NodeHttpRequester` (`node.http-requester.ts`): Node `fetch`, `AbortSignal` timeout, latency from `IMonotonicClock` | core | `NodeScriptedServer` as the target, real adapter |
| `ISlackNotifier`: post one message to one webhook | `WebhookSlackNotifier` (`webhook.slack-notifier.ts`) over `IHttpRequester` | core | `NodeScriptedServer` as fake Slack |
| `IMonitorStateStore`: read and write the state | `JsonFileMonitorStateStore` (`json-file.monitor-state-store.ts`): atomic write-then-rename | core | a temp directory |
| `IScriptSandbox`: run one script with the shim | `DenoScriptSandbox` (`deno.script-sandbox.ts`) over writer-kit's `IProcessRunner` | core, to the one `ChildProcessService` | the real Deno in process specs |
| `ITimer`: wait, abortable | `NodeTimer` (`node.timer.ts`) | core | `FakeTimer` advancing a fake `IClock` |

- **No new spawn path:** the sandbox runs through `IProcessRunner`, bound to core's one `ChildProcessService`, so
  `stop` and `kill` reach Deno. **No `process.env`:** core's `EnvService` environment is passed in the request.
- **Time.** `IClock` stamps output; `IMonotonicClock` (`PerformanceClock`) measures latency; `ITimer` waits.
- **The Runscope API** goes only through `RunscopeApiClient` (`runscope-api-client.service.ts`), on
  `GithubApiClient`'s pattern, with a configurable base URL, used only by `import runscope --bucket`.

### 3.3 Composition root

- `IStainlexCore` gains **one field**, `monitor: IMonitorCore` (appendix §D.2), with `run`, `daemon`, `init`,
  `importRunscope`, `generate`, `explain` and the readonly `checkFileSchema` and `runReportSchema`, built by `createMonitorMethods` in `monitor.wiring.ts`.
- It binds the ports, `PerformanceClock`, `options.clock` and the environment; resolves Deno through `ToolchainService`
  lazily (a run with no scripts never needs it); and passes `loadApiModel`, a wrapper of `BuildService.inspectModel`
  returning the SDK model and the raw spec, or `null` (`Monitor/ApiModelUnavailable`). Monitor cannot import core, so
  requests carry a monitor-owned `IMonitorBuildSource` that the wiring maps to `IBuildRequest`.
- **`call` needs a `stainless.yml`:** a spec alone builds no resources. `request`-only checks need neither file.

### 3.4 Command surface

| Command | Flags | Writes | Network |
|---|---|---|---|
| `monitor run [names…]` | `--dir monitors`, `--state <file>`, `--due`, `--environment <name>`, `--label <text>`, `--runner-interval <d>`, `--no-notify` | the state file | the checks' hosts; Slack |
| `monitor daemon` | `--dir`, `--state`, `--environment`, `--label` | the state file | as `run` |
| `monitor init --ci github\|gitlab` | `--dir`, `--output <file>` | one workflow file, never over a file | none |
| `monitor import runscope [files…]` | `--bucket <key>`, `--token-env <NAME>`, `--api-url`, `--out monitors`, `--dry-run` | check files, `runscope-import-report.md` | only with `--bucket` |
| `monitor generate` | `--out monitors/generated`, `--dry-run` | check files | none |
| `monitor explain <report.json>` | none | nothing | none |
| `monitor schema` | `--report` (the run report's schema) | nothing | none |

- **Formats.** Every command honours the global `--format pretty|json`. `run` also takes `junit`, a new
  `OutputFormat` member that the existing `preAction` hook refuses on every other command, as it refuses `jsonl`
  (§17). `daemon` prints one `jsonl` line per run under `--format jsonl`.
- **Exit codes** (F42's `ExitCode`): `0` every check passed and every message was delivered; `1` a check failed, a
  message was not delivered, or a `Monitor/*` Error was raised; `2` usage; `3` internal; `130`/`143` interrupted.
- **Non-interactive.** No command prompts. Every failure has a stable code (§13) or a report field.

## 4. The check-file format

Full interfaces: appendix §A. Summary:
- **Files.** `monitors/*.monitor.yml` (one check per file) and an optional `monitors/environments.yml`. YAML is read
  through `YamlSourceService`, so every diagnostic has a file, line and column; Ajv validates against
  `monitorCheckFileSchema` (`JSONSchemaType<IMonitorCheckFile>`). `monitor schema` prints it for editors.
- **Steps.** Exactly one of `request`, `call` or `pause` per step (and `use`, added 2026-12-12: see F48). `request` takes `method` and `url` or `path`
  (joined to `{{baseUrl}}`), `headers`, `query`, and one body: `json`, `form`, `multipart` or `text`. `call` names an
  SDK-model method by its resource path (`cards.retrieve`, `accounts.cards.list`) with `with:` arguments by the
  SDK's parameter names. `pause` is a duration from `1s` to `180s` (the larger of Runscope's two limits, raw 10 §1.2).
- **Assertions.** `{ source, path | name, is, value }` with sources `status`, `header`, `json`, `text`,
  `responseTime`, `responseSize`, and the 14 operators of the mapping page §3; or `{ matchesSchema: true }`.
- **Extraction.** `{ from: json | header | status, path | name, as }`; `from: text` (the whole body) added 2026-12-12 (F48).
- **Scripts.** `scripts: { before, after }`, inline JavaScript, written only by the importer (or by hand), run in
  the sandbox (§10).
- **Check level.** `name` (unique, `[a-z0-9-]+`), `description`, `environment`, `schedule: { every } | { cron }`,
  `notify` (default `failures`), `slack: { webhook: "{{env.NAME}}" }`, `retries` (0–3, default 0), `timeoutMs`
  (default for steps, 30 000), `variables`.
- **Literal secrets are refused in review, not at run time:** a literal value in an `Authorization`, `Cookie`,
  `X-API-Key` or `Proxy-Authorization` header, or in a `webhook`, raises `Monitor/LiteralSecret` (Warning).

## 5. The run algorithm

1. **Load.** Read every `*.monitor.yml` under `--dir`, sorted by path; validate; a file with an Error is skipped
   and its diagnostic is reported (the run goes on: one broken file must not silence monitoring). Duplicate names
   are an Error on the second file. Select by `names…` (an unknown name exits 2, `stainlex.unknownCheck`); with `--due`, keep only checks whose schedule is due (§8.1), after step 4's state read.
2. **Model, once, only if needed.** If a selected check has `call`, `matchesSchema` or a spec-derived base URL, it runs
   once; failure raises `Monitor/ApiModelUnavailable` on those checks, which are skipped.
3. **Pre-flight per check.** Resolve the environment (`--environment` > the check's > none); its base URL from
   `environments.yml`, else the SDK model environment of that name, else the spec's first server. Every
   `{{env.NAME}}` the check names must be set, else `Monitor/EnvironmentVariableMissing` and the check is skipped
   (reported as `skipped`, which fails the run). Each resolved secret value joins the run's **redaction set**.
4. **Read the state** (§7). An unreadable state is `Monitor/StateUnreadable` (Warning) and treated as empty.
5. **Run checks**, at most 4 at once, each one attempt at a time:
   - variables start as built-ins (`baseUrl`), then environment `variables`, then check `variables`;
   - for each step in order: `before` script; build the request (templates resolved; an unresolved `{{x}}` fails
     the step as `unresolvedVariable`); send with the step's `timeoutMs`; extractions; assertions in order (all are
     evaluated, so one report shows every failed assertion); `after` script; a `pause` waits on `ITimer`;
   - the first failed step ends the attempt; the attempt fails;
   - a failed attempt is retried from step 1 with fresh variables, up to `retries`, 1 000 ms apart; the check passes
     if any attempt passes, and records `attempts`;
   - a check runs at most 10 minutes in all, then fails as `checkTimeout`.
6. **Compute transitions** against the state: `recovered` (failed before, passed now), `missedRuns` (§8.2),
   `consecutiveFailures`.
7. **Notify** (§6), unless `--no-notify`: one message per webhook, for the checks routed there whose `notify` and
   transitions call for it.
8. **Write the state**, after the delivery attempt, whatever its result (§7 explains the trade-off).
9. **Report** in the chosen format (appendix §C); every string passes through the redaction set first.

**Assertion semantics** are stainlex's, because Runscope's are not documented beyond their names (raw 10 §1.2).
Appendix §A.4 defines each operator per value type (string, number, boolean, null, array, object, missing).
- **Reuse.** `ValueMatcherService` is a string-list matcher (`equals`, `pattern`, `present`, `absent`, `sameAs`).
  Only `header` with `equals` delegates to it. Every other operator needs the new `AssertionEvaluatorService`
  (§17 row 2).
- **JSONPath.** A subset: `$`, `.name`, `['name']`, `[n]`, `[-n]`. Anything else (filters, wildcards, recursive
  descent) raises `Monitor/JsonPathUnsupported` at load. Runscope's `property` syntax is UNCONFIRMED; the importer
  maps `a.b[0]` to `$.a.b[0]` (decision U-5).

**`matchesSchema`** validates the body against the operation's response schema for the received status, read from
the raw spec at `IMethodModel.specPointer` (the SDK model's `responseType` is not a JSON Schema), with Ajv. A
`request` step finds its operation by path-template match. Rules and failure texts: appendix §A.6.

## 6. Slack

- **One message per run per webhook**, as `{"text": …}` with Slack `mrkdwn`. The exact texts are appendix §B, the
  single source the renderer's specs pin.
- **The header line** (§B.1): `✅ <label> · <passed>/<total> passed · p95 <n> ms`, or `❌ … · <failed> failed …`.
  `<label>` is `--label`, else the single check's name, else the working directory's base name. p95 is
  nearest-rank over every step's latency in the run.
- **Expanded block** per failed check (at most 5, then `…and <n> more failed checks`): the check, the step number and
  its label, the attempt, each failed assertion with expected and actual, and a response excerpt of at most 500
  characters in a code block.
- **Recovered** and **missed runs** are lines in the same message, so a run is always one message.
- **Sent when** a check routed there has `notify: every-run`, failed (skipped counts), recovered or missed runs.
- **Delivery.** Messages to one webhook are at least 1 100 ms apart (about 1 per second per channel, raw 10 §2). A
  `429` is retried after its `Retry-After` seconds (whether webhooks send it is UNCONFIRMED; absent, 30 s), at most
  twice. Any other failure, or a third `429`, marks the delivery `failed`: reported, exit `1`, never thrown.
- **The webhook URL is a secret:** it comes only from `{{env.NAME}}`, joins the redaction set, and is never printed.

## 7. The state file

Format: appendix §C.1. JSON, `schemaVersion: 1`, `checks` as an array sorted by name, each with `lastRunAt`,
`lastStatus`, `consecutiveFailures`, `failingSince`, `scheduleIntervalMs`. LF, two-space indent, written to
`<file>.tmp` then renamed.
- **No secret and no response body.** The state holds names, times and statuses only (F48).
- **Written after delivery, whatever its result.** If Slack is down for a run that recovered, the next run does not
  repeat "recovered". The alternative, keeping it pending, repeats it after an outage; decision U-7.
- **One writer:** the daemon is one process; the workflow has a `concurrency` group. Otherwise the last write wins.
- **Lost state** (an evicted cache, a new volume) loses one "recovered" or "missed"; it is never an error.

## 8. Scheduling

### 8.1 Schedules and `--due`

- `every`: `1m` to `1d` in `m`, `h`, `d`. Runscope's 30 s rounds up to `1m` on import ("with changes").
- `cron`: five fields, UTC, numbers, ranges, lists and steps; no `L`, `W`, `#` or seconds. The library or an
  in-house evaluator is spike 901's call (decision U-3).
- **Due:** `--due` keeps a check if it has no state entry, or its next fire time after `lastRunAt` is at or before
  now plus 30 s of slack (so a 5-minute CI cron that runs at 4 min 50 s does not skip a 5-minute check).
- **A check with no schedule** runs only by name or without `--due`.

### 8.2 Missed runs

- `scheduleIntervalMs` is `every`'s value, or for cron the gap between the first two fire times after `lastRunAt`.
- A check **missed runs** when `now − lastRunAt > 2 × max(scheduleIntervalMs, runnerIntervalMs)`; the count is
  `floor((now − lastRunAt) / interval) − 1`. `runnerIntervalMs` is what the CI workflow passes
  (`--runner-interval 5m`); the daemon passes none.
- **The blind spot.** Missed runs are reported by the next run. If the scheduler stops for good (GitHub disables the
  workflow after 60 days without activity in a public repo, raw 10 §2), nothing runs and nothing is sent. The agent
  guide and `init` say so; an external heartbeat is a later phase (§16).

### 8.3 CI and the daemon

- **`init --ci github|gitlab`** writes one workflow from the templates of appendix §G: an odd-minute cron off the
  hour, `workflow_dispatch`, a `concurrency` group, the state in `actions/cache` (GitLab: `cache:`), and
  `monitor run --due --runner-interval 5m`. It never overwrites (`Monitor/InitTargetExists`); a check below 5
  minutes raises `Monitor/ScheduleBelowRunnerMinimum`. How the workflow gets stainlex is decision U-1.
- **`daemon`.** One process, one loop:
  - compute every check's next fire time from `IClock`, `ITimer.wait` until the earliest, then run every due check
    as one run (§5);
  - **no overlap:** a check still running when it falls due again is not started twice; its fire is counted as
    `overlapSkipped` in the next report;
  - **shutdown:** the CLI's first SIGINT or SIGTERM aborts the run and `stop`s every child; an interrupted run (also
    under `run`) sends nothing and writes no state, so a restart never alerts; a second signal kills at once.
- **Docker** (`docker/monitor/Dockerfile`): Node 24 slim, the pinned Deno and its seeded cache, `stainlex` built from
  the checkout, `VOLUME /state`, `ENTRYPOINT ["stainlex", "monitor", "daemon", "--state", "/state/state.json"]`.
  Building and pushing an image is manual, never in tests or CI; publishing waits on U-1.

## 9. The Runscope import pipeline

Read (files, or a read-only pull with the user's token) → map per the mapping page, each item `exact`,
`withChanges` or `manual` → secrets to `{{env.RUNSCOPE_<NAME>}}` (§11) → scripts copied verbatim and scanned →
emit check files, `environments.yml` and `runscope-import-report.md`, never over a file; `--dry-run` writes
nothing. Every stage, the UNCONFIRMED shapes it tolerates and the fidelity count: appendix §F.1.

**Fixtures** (appendix §F) live in `test/fixtures/runscope/`: a **coverage bucket** holding every step type, every
assertion source, every comparison, every extraction source, every auth kind, every integration and each script
pattern, which proves that everything is reported; and **three representative buckets** (a checkout flow, an
auth-token chain, a scripted bucket), which are held to the 90 % bar. Every name raw 10 marks UNCONFIRMED is listed
in `fixture-assumptions.json` beside the file that assumes it.

## 10. The script sandbox

**The shim.** `packages/monitor/sandbox/runscope-shim.ts` reads one JSON request on stdin (the script, the request,
the response, the variables), evaluates the script with these globals, and writes one JSON result on stdout (the
variables after, the assertion results, the log lines, an error):
- `request`, `response`, `variables.get(name)`, `variables.set(name, value)`, `assert` (Chai's), `log(...)`;
- `_`, `moment`, `CryptoJS` and `chai`, from the vendored set (spike 901 pins versions; the targets are raw 10 §1.2's).

**The shim's member names are UNCONFIRMED.** Raw 10 cites the engine and the libraries, not the script API. Spike
902 reads Runscope's script documentation read-only (decision U-2); until then the shim follows the plan's names,
and `fixture-assumptions.json` records each one the synthetic scripts use.

**Security model.** One Deno process per script, through `IProcessRunner`:
- `deno run --no-prompt --cached-only --no-config --no-lock --v8-flags=--max-old-space-size=128`
  `--allow-net=<the check's hosts> <shim>`;
- **no** `--allow-read` (modules load from `DENO_DIR` without it, UNCONFIRMED until spike 904), no `--allow-write`,
  `--allow-run`, `--allow-env`, `--allow-ffi`, `--allow-sys` or `--allow-import` beyond the cache;
- `isEnvironmentIsolated: true` with only `DENO_DIR` and `NO_COLOR` passed, so no secret reaches the script except
  the variables the check gives it;
- `timeoutMs` 5 000 per script (Runscope's limit is UNCONFIRMED), `outputLimitChars` 65 536;
- the check's hosts are the hosts of its environment base URL and its steps' resolved URLs. A script that calls
  another host fails with Deno's permission error, reported on the step.

Task 958 pins with named tests that a write, a subprocess, an environment read, a second host and an endless loop
are each refused.

## 11. P8 and secrets

- **P8.** Every request goes to a host the user's check names, to the user's Slack webhook, or (with `--bucket`
  only) to the Runscope API with the user's token. No stainlex host, no telemetry, no account.
- **Secrets never sit in files.** Check files hold `{{env.NAME}}`; `generate` writes only env references for
  credentials, from `IClientOptionModel.environmentVariable` (the SDK's own variables, F11); the importer scans every
  imported literal (script source, request body, query, header, URL and environment values) and replaces each
  secret-shaped one with `{{env.NAME}}` (decision U-6, controller ruling 2026-12-10: key names
  `auth|token|secret|password|key|cookie|session|signature`, and `Bearer`, JWT, token and high-entropy shapes), listed
  in the report under "secrets moved to env"; every other `initial_variables` value is listed for review.
- **Outputs are redacted.** Every resolved `{{env.NAME}}` value of 4 characters or more is replaced by
  `{{env.NAME}}` in the pretty, JSON and JUnit reports, Slack texts, response excerpts, log lines and `explain`
  output. The state holds none by construction. `Authorization`, `Cookie` and `Set-Cookie` header values are never
  printed at all.

## 12. Generate, explain and the agent guide

- **`generate`.** For each resource, depth first in model order: a `list` method with no required path parameter
  becomes a step; a `retrieve` method whose one path parameter has an `IParameterModel.example` becomes a step with
  it (`IMethodExampleModel` holds per-language snippets, not read), else with
  `{{<param>}}` extracted from the list's first item when the method's pagination model names the items path, else
  it is left out and named in the output. Each step asserts `status` in `200`–`299` and `matchesSchema`. One file per
  top-level resource, `schedule: { every: 5m }`, `notify: failures`, no `environment`. No timestamps; same bytes on every run.
- **`explain <report.json>`** reads a `--format json` run report (decision U-8) and prints, per failed check: what
  failed, the evidence, the likely class (`network`, `timeout`, `status`, `schemaDrift`, `assertion`,
  `unresolvedVariable`, `script`, `configuration`) by fixed rules, and the next command to run.
- **`docs/agents/monitor.md`** is written for a cold agent: install, create a check, `monitor schema`, run,
  read the JSON report, explain, fix, schedule (`init --ci`, `daemon`), import, and the exit codes and codes.

## 13. New diagnostics

Static or pre-flight problems only; **a failed check is a run result, never a diagnostic.** Rows go into F4's table,
owner F48, then the catalogue is regenerated (task 908). Full rows: appendix §E.
`Monitor/CheckFileInvalid`, `Monitor/CheckNameDuplicate`, `Monitor/JsonPathUnsupported`,
`Monitor/ScheduleInvalid`, `Monitor/OperationUnknown`, `Monitor/OperationNotFound`, `Monitor/ApiModelUnavailable`,
`Monitor/ResponseSchemaMissing`, `Monitor/EnvironmentVariableMissing`, `Monitor/LiteralSecret`,
`Monitor/StateUnreadable`, `Monitor/ScheduleBelowRunnerMinimum`, `Monitor/InitTargetExists`,
`Monitor/ImportFileInvalid`, `Monitor/ImportTargetExists`, `Monitor/SlackWebhookMissing`. Deno missing reuses
`Toolchain/NotFound` (F20).

## 14. Testing strategy

No real network: the HTTP target, Slack and the Runscope API are each a `NodeScriptedServer`. Fake time: a
`FakeClock` and a `FakeTimer`. Real pinned Deno offline in `processSpecs`. Byte-identical written files. Sentinel
secrets scanned in every output. The generator's determinism manifest unchanged. Detail: appendix §I.

## 15. Acceptance mapping

| F48 acceptance | Proof | Tasks |
|---|---|---|
| 1. Each fixture ≥ 90 % unchanged; every exception named | `f48-acceptance-1` over the three representative buckets; the coverage bucket: every item in the report | 909, 950–961, 980 |
| 1. Real exports re-run | The fidelity re-run, awaiting the user's exports | 989 |
| 2. Export to first Slack message in under 10 minutes | Scripted guide walk-through e2e, plus a timed manual run recorded | 973, 981 |
| 3. Daemon 24 h, 1-minute, no miss; GitHub gap reported | Fake-clock daemon spec (1 440 runs); missed-run spec at a 5-minute runner; the recorded soak | 937, 944, 982, 983 |
| 4. One message per run; failure details; recovered | Fake-Slack e2e over three runs | 939, 940, 984 |
| 5. `matchesSchema` catches drift | A drifted field on the scripted server fails the run | 935, 985 |
| 6. An agent with only the guide succeeds | A recorded cold-agent trial; a spec that every command in the guide parses | 972, 986 |
| 7. No secret in any produced file | Sentinel scan over import, generate, state, reports and Slack bodies | 930, 955, 987 |

## 16. Risks

1. **Runscope's undocumented surface** (bucket and environment exports, enum names, the script API, the auth
   header). Synthetic fixtures encode guesses; the real exports (989) are the test. Each guess is in
   `fixture-assumptions.json`. So the 90 % bar on synthetic fixtures is partly self-fulfilling.
2. **The real exports may arrive late** (989); M15 cannot close without them.
3. **Silence when the scheduler dies** (§8.2). Missed-run detection needs a next run.
4. **Deno on Windows, offline, with npm libraries.** Spike 904 proves it first; fallback: scripts import as
   "needs attention" (D136's cost).
5. **The M8 overlap.** M13 builds `ToolchainKind.deno`, `seed:deno` and the stack v6 page that M8 tasks 716, 717 and
   712 also claim. M8's plan needs a dated note before M8 starts (the controller's).
6. **Secret detection is a heuristic** over every imported literal; one that fits no shape stays, and the report lists
   every kept value for review.
7. **Distribution.** Without a published `stainlex`, the workflow and the image cannot be used by a customer (U-1).

## 17. Code facts that differ from the plan or raw 10

Eight, with their resolution on appendix §H: `--format text` is `pretty` and `junit` is new; `IValueMatcher`
matches string lists only; the shim's API is unsourced; `process.env` is core's alone; F39 does not publish
stainlex; `responseType` is not a JSON Schema; the sync workflow's cron and `uses:` step differ; M8's Deno tasks.

---

## 18. Decisions for the user

| # | Decision | Options | Recommendation | Cost if wrong |
|---|---|---|---|---|
| U-1 | How customers get `stainlex` for CI and the daemon | (a) publish `@stainlex/cli` to npm and an image to GHCR at M15; (b) a `monitor` action sub-directory; (c) build from source only | **(a)**, as a release task in M15 gated on your say-so; templates use `npx --yes @stainlex/cli@<version>` | (c) fails acceptance 2's 10 minutes |
| U-2 | Network to read Runscope's script docs (spike 902) | (a) read-only fetches, recorded in raw 11; (b) none, the shim stays UNCONFIRMED | **(a)** | (b) shim mismatches surface only on real exports |
| U-3 | Cron and JSONPath | (a) small libraries pinned in stack v6; (b) in-house subsets | **(b) JSONPath subset, (a) cron library**, per spike 901 | (b) for cron is one more evaluator to own and test |
| U-4 | Fixtures for acceptance 1 (F48 dated note, proposed 2026-12-10) | (a) a coverage bucket (all reported) plus representative buckets (≥ 90 %); (b) every fixture ≥ 90 % | **(a)**; (b) contradicts covering every unsupported step type | (b) cannot pass |
| U-5 | What "converted unchanged" counts | (a) syntactic rewrites (a `property` to a JSONPath, `retry_on_failure` to `retries: 1`) count; scripts count when they use only the shim and vendored libraries; (b) only byte-faithful fields | **(a)**, with the engine difference stated once in the report | (b) makes every JSON assertion "with changes" |
| U-6 | Which imported values are secrets | (a) name and shape heuristic over every literal (ruled 2026-12-10) plus a review list; (b) every `initial_variables` value | **(a)** | (b) moves base URLs into env vars |
| U-7 | State when Slack delivery fails | (a) write anyway (a lost "recovered"); (b) keep transitions pending | **(a)** | (b) repeats messages after an outage |
| U-8 | What `explain <run>` reads | (a) a saved `--format json` report; (b) a capped failure summary in the state | **(a)**: the state stays name, time and status only | (b) grows the state and risks secrets in it |
| U-9 | Phase 1 extras | XML source, cookies, `verify_ssl`, OAuth helpers | **None**; the importer reports each | A switcher with those tests edits by hand |

## 19. Names to confirm

`@stainlex/monitor`; `IMonitorCore`; `IHttpRequester`, `ISlackNotifier`, `IMonitorStateStore`, `IScriptSandbox`,
`ITimer`; the five adapter suffixes; `monitors/environments.yml`; `--due`, `--runner-interval`, `--label`,
`--token-env`, `RUNSCOPE_ACCESS_TOKEN`; the `Monitor/*` codes (§13); `runscope-import-report.md`;
`fixture-assumptions.json`; `stainlex-monitor.yml`; the step and assertion keys (appendix §A). Alternatives go on the
names page (task 990).
