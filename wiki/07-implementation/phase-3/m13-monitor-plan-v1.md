---
title: M13 monitor plan (v1) — tasks 900–999, stainlex monitor (F48)
version: 1
status: draft 2026-12-10, awaiting the user's approval
milestone: M13–M15
---

# M13 monitor plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section below or on
> [tasks 2](m13-monitor-plan-tasks-2-v1.md) (lane A, the runner, Slack and scheduling; lane C, generate and the
> guides) or [tasks 3](m13-monitor-plan-tasks-3-v1.md) (lane B, the Runscope import; M15; the self-review). Read the
> [M13 monitor design](m13-monitor-design-v1.md) once for context. Every shape a brief names (interfaces, Slack
> texts, the state and report formats, the port signatures, the diagnostic rows, the fixture matrix) has its single
> canonical copy on the [design appendix](m13-monitor-design-appendix-v1.md); a brief cites the section, never
> restates the body.

**Goal.** Ship `stainlex monitor`: scheduled, multi-step API checks kept as files in Git, run by `monitor run` in the
customer's CI or by `monitor daemon`, reporting to Slack, checking responses against the OpenAPI spec, with
`import runscope`, `generate` and `explain`, built for AI agents. Stainlex is the open-source SDK generator with the
full functionality of Stainless and native `stainless.yml` migration.

**Spec.** [F48](../../02-spec/f48-stainlex-monitor.md) and its acceptance 1–7; the
[Runscope mapping](../../04-migration/runscope-mapping.md); [raw 10](../../99-method/raw/10-monitor-research.md);
D132–D138 in the [phase 3 decision log](../../06-decisions/decision-log-phase-3.md). The design is a draft until the
user rules on its §18 decisions; a ruling against a recommendation changes the briefs before dispatch. The branch is
`p3-integration` (or the monitor integration branch the controller names), from `origin/docs/p3-plans` `545f05e6`.
Lanes stack on it in `C:/AtoaWorkspace/stainlex/worktrees/lane-*`; check a lane is free first.

## Global constraints

- **Code limits** (`eslint.config.mjs` `budget`): production files ≤ **300** counted lines; functions ≤ **60** lines
  and ≤ **15** statements; cyclomatic complexity ≤ **8**; cognitive ≤ 10; nesting ≤ 3; parameters ≤ 4. Tests ≤ 800
  lines. Blank and comment lines do not count. `packages/monitor/sandbox/` follows the runtime ESLint block (task 905).
  A cap is met by extracting a named unit, never by `eslint-disable`.
- **Code style.** No `any`, no inline object types, no inline string-literal unions (use an enum), no `unknown` in a
  signature except parsed input narrowed at once by Ajv, no unnecessary `as`. `I`-prefixed interfaces, one per file
  in `interfaces/`. Typed `DomainException`s in `exceptions/`. Detailed JSDoc on every export. Names are the
  appendix's; a new one goes to the names page (990).
- **Placement.** `tools/check-file-placement.mjs` as amended by task 905; nothing else changes it.
- **Ports, not globals.** Time only through `IClock` (output) and `IMonotonicClock` (latency); waits only through
  `ITimer`; child processes only through writer-kit's `IProcessRunner` bound to core's `ChildProcessService`; the
  environment only as the `environment` field core passes in. `process.env` stays in `EnvService`; stdout and stderr
  only in `apps/cli/src/services/*reporter*.ts`, the one glob ESLint frees (`monitor-reporter.service.ts`,
  `monitor-run-reporter.service.ts`).
- **Diagnostics.** Only the `Monitor/*` rows of appendix §E, added by task 908 before any code raises one. A failed
  check is a run result, never a diagnostic.
- **Never invent Runscope behaviour.** Cite raw 10 or the mapping page, or write UNCONFIRMED and record it in
  `test/fixtures/runscope/fixture-assumptions.json`. Paraphrase vendor docs; never copy them.
- **Network.** Builds and tests read none: every HTTP target, Slack and Runscope is a `NodeScriptedServer`. The only
  network is (a) spike 902's recorded read-only documentation fetches, if the user approves U-2; (b) spike 903's pull
  with the user's own token, run by the user or on their say-so; (c) the seed commands of 911, from the registry, by
  pinned version and hash. No spec makes a DNS lookup: `LoopbackOnlyHttpRequester` refuses every non-loopback host
  before any resolve and answers `.monitor.invalid` names from a stub table (913).
- **Secrets.** No secret value in any file, report, Slack body or log line; the sentinel scanner (appendix §I) runs in
  every task that writes or prints user data.
- **Determinism.** Every written file is byte-identical across two runs; the import report's date comes from
  `IClock`. No change to SDK output: tasks 905, 910, 912 and 914 run `node tools/hash-build-output.mjs --out
  determinism --os before` on the parent commit, `--os after` on theirs, then `node tools/compare-determinism.mjs
  determinism/determinism-before.json determinism/determinism-after.json` (exit 0), recorded in the ledger.
- **Wiki.** Dated notes only on spec pages; never rewrite a versioned page; never touch `wiki/_exports/` or
  `wiki/99-method/raw/` except creating a new raw file. Run `python tools/verify-wiki.py` and
  `python tools/generate-exports.py` after a wiki change. Indexes are the controller's.
- **Tests.** vitest `--maxWorkers=2`. A spec that starts Deno or waits on a real process against a clock joins
  `processSpecs` in `vitest.config.ts`. Implementers run the affected specs, ESLint on changed files and one
  `pnpm typecheck`; the controller runs the full gate.
- **Commits.** One local commit per task with the exact message given and no trailers; never `--no-verify`, never
  `git stash`. Only the controller pushes, on the user's say-so.

## Review focus

Each failure mode is pinned by a named test; a reviewer checks the test exists and fails without the fix.
1. **A secret leaks** into a file, a report, a Slack body or a log. `f48-acceptance-7` (987);
   `it('redacts an env value echoed in the response excerpt')` (930); `it('writes no initial_variables secret into
   any imported file')` (961); `it('moves a secret-shaped body literal to {{env.NAME}}')` (955).
2. **One broken check file silences monitoring.** `it('runs the valid checks and reports the invalid file')` (941).
3. **A run sends more than one message per webhook, or none on failure.** `it('posts exactly one message per
   webhook per run')`, `it('posts on failure under notify: failures')` (940); `f48-acceptance-4` (984).
4. **A Slack outage crashes the run or is hidden.** `it('reports a failed delivery and exits 1 without throwing')`,
   `it('waits Retry-After then retries a 429 at most twice')` (940).
5. **Missed runs go unreported, or are false alarms in CI.** `it('reports missed runs when the gap exceeds twice the
   interval')`, `it('uses the runner interval when it is larger than the check interval')` (937).
6. **The daemon overlaps or loses the state on shutdown.** `it('never starts a check that is still running')`,
   `it('writes the state before exiting on SIGTERM')` (944).
7. **The sandbox escapes.** `it('refuses a write')`, `it('refuses a subprocess')`, `it('refuses an environment
   read')`, `it('refuses a host outside the check')`, `it('kills an endless loop at the timeout')` (958).
8. **`matchesSchema` passes when it cannot check.** `it('skips, never passes, when the status has no schema')` (935).
9. **The importer drops an item silently.** `it('lists every coverage-bucket item in the report')` (960).
10. **Output drifts.** `it('writes the same bytes on two runs')` in 943, 954, 960, 970; the generator determinism
    compare in 905, 910, 912, 914.
11. **A test reaches the network.** `it('refuses a non-loopback host in specs')` (913): every monitor spec builds
    its requester through `LoopbackOnlyHttpRequester`, which refuses a non-loopback host before any resolve; 902 and 903 are the only network
    steps and are never specs.

---

## Task index

| Task | Lane | Size | What |
|---|---|---|---|
| 900 | wiki | S | Build vs buy: the dated section has landed; verify it, record the outcome for a D-number |
| 901 | spike | M | Library pins and stack decisions v6 (Deno, cron, the vendored script libraries, Ajv on OpenAPI 3.0) |
| 902 | spike | S | Runscope's script API surface (network per U-2); raw 11 |
| 903 | spike | S | The Runscope API pull with the user's token (awaiting the user) |
| 904 | spike | S | The Deno sandbox on Windows, offline: flags and limits |
| 905 | code | S | `packages/monitor` scaffold; the five adapter suffixes; the sandbox ESLint block |
| 906 | code | M | The check-file interfaces, enums and JSON schema |
| 907 | code | M | The check-file loader: YAML, environments, durations, templates, JSONPath subset |
| 908 | code+wiki | S | The `Monitor/*` diagnostics in F4 and the catalogue |
| 909 | test | L | Synthetic Runscope fixtures and `fixture-assumptions.json` |
| 910 | code | S | `ToolchainKind.deno` (takes M8 716's code half) |
| 911 | code | M | `pnpm seed:deno`: Deno and the vendored libraries, offline (takes M8 717) |
| 912 | code | M | The ports, `IMonitorCore`, `monitor.wiring.ts`, `IStainlexCore.monitor` |
| 913 | code | S | `NodeHttpRequester` and `NodeTimer` |
| 914 | code | M | The CLI `monitor` group, `monitor-reporter.service.ts`, `OutputFormat.junit` |
| 915 | code | M | Walking skeleton: `monitor run` with one request check against the scripted server |
| 916 | close | S | The M13 gate |
| 930–945 | A | — | Runner, assertions, `matchesSchema`, state, schedules, Slack, `run`, JUnit, `init`, `daemon`, Docker ([tasks 2](m13-monitor-plan-tasks-2-v1.md)) |
| 950–961 | B | — | Runscope reader, API client, mapping, secrets, scripts and the sandbox, the report, the command ([tasks 3](m13-monitor-plan-tasks-3-v1.md)) |
| 970–973 | C | — | `generate`, `explain`, the agent guide, the migration guide ([tasks 2](m13-monitor-plan-tasks-2-v1.md)) |
| 980–993 | M15 | — | Acceptance 1–7, the soak, fidelity, names, proof, release, close ([tasks 3](m13-monitor-plan-tasks-3-v1.md)) |

**Order.**
- **M13.** 900–902 and 904 start at once (902 waits on the user's U-2 ruling; 903 waits for 961 and the user's
  token; nothing blocks on either except the shim names, which 957 takes from 902 or from the UNCONFIRMED list). 905 → 908 → 906 → 907; 909 beside them; 910 → 911 after 901 and
  904; 912 after 905 and 906; 913 and 914 after 912; 915 after 907, 913, 914; 916 last.
- **M14,** three lanes from the M13 tip, one worktree each:
  - **A:** 930 → 931 → 933 → 934 → 935 → 936; 938 → 937 beside them; 939 → 940; 941 after 936, 937, 938, 940; 942
    after 941; 943 after 938; 944 after 941; 945 after 944 and 911.
  - **B:** 950 → 951; 952 and 955 after 950; 953 after 952, 955 and lane A's 938; 954 any time after 906; 957 → 958; 959 on lane A's tip
    after 936; 956 after 952; 960 → 961 last.
  - **C:** 970 after 935 and lane B's 954; 971 after 941; 972 after 961, 970, 971 and lane A's 943 and 944; 973 after 972.
- **M15:** 980–987 after their lanes; 988 after 980; 989 on the user's exports; 990–993 close.

**Estimate.** 45–70 agent hours for 62 tasks, calibrated on M8's 25–40 hours for 38: three L-sized tasks (909, 936,
953) and a sandbox new to the repository.

---

## M13 — evidence and seams

### Task 900: build vs buy, confirmed (S)
- **Files.** `wiki/06-decisions/build-vs-buy.md`: the 2026-12-10 section exists. Check each claim against raw 10 §2
  and fix only a wrong citation, by a dated note.
- **Behaviour.** Record the outcome ("build standalone; borrow ideas, not code") for the D-number the controller
  assigns.
- **Tests.** `python tools/verify-wiki.py`. **Commit:** `docs(wiki): build vs buy for the monitor, confirmed`.
- **Depends on:** —. **Consumes:** raw 10 §2. **Produces:** the outcome text for the D-entry.

### Task 901: spike, library pins and stack decisions v6 (M)
- **Question.** Which versions does the monitor pin, under `minimumReleaseAge: 10080` and `trustPolicy`?
- **Do.**
  - Deno: the newest stable release at least seven days old, with per-platform SHA-256.
  - The vendored script libraries at raw 10 §1.2's versions, as npm packages Deno loads (`npm:chai@4.3.8`,
    `npm:moment@2.29.4`, `npm:underscore@1.13.6`, and the `crypto-js` release matching CryptoJS 3.1.2): each one's
    licence and integrity hash. Chai JSON-Schema, chai-fuzzy, json2 and marknote are listed, not vendored (the
    importer reports scripts that use them).
  - Cron (U-3): a maintained MIT library with UTC five-field parsing and next-fire computation, or "in-house" if
    none passes the supply-chain rules.
  - Ajv 8 (already a dependency): compile a fixture OpenAPI 3.0 schema with `nullable` and `discriminator`; record
    whether Ajv needs the design's `nullable` translation.
- **Pass.** Every pin has a version, a licence compatible with AGPL-3.0-or-later and a hash.
- **Fallback.** A library that fails the rules is dropped and named; scripts using it import as "needs attention".
- **Files.** `wiki/07-implementation/stack-decisions-v6.md` (create; v5 untouched): S17 onward. M8 task 712 then
  extends v6 or writes v7 (the controller's dated note on the M8 plan).
- **Commit:** `docs(wiki): stack decisions v6 (the monitor's pins)`. **Depends on:** —. **Consumes:** raw 10 §1.2,
  `pnpm-workspace.yaml`. **Produces:** the pins 910, 911, 938, 935 read.

### Task 902: spike, Runscope's script API surface (S)
- **Question.** Which globals and members does a Runscope script see (`request`, `response`, `variables`, `assert`,
  `log`, and their fields)?
- **Do.** Only if the user approves U-2: read-only fetches of BlazeMeter's API Monitoring script pages, each URL with
  its retrieval date and an archive link, paraphrased. Without approval: record "not run" and stop.
- **Pass.** Every member the shim exposes has a cited source or an UNCONFIRMED label.
- **Fallback.** The shim keeps the plan's names, all UNCONFIRMED, listed in `fixture-assumptions.json`.
- **Files.** `wiki/99-method/raw/11-runscope-script-api.md` (create; immutable once committed);
  `99-method/index.md` row (controller). **Commit:** `docs(wiki): raw 11, the Runscope script API`.
- **Depends on:** U-2. **Consumes:** raw 10 §1.2. **Produces:** the shim's member list for 957, 956 and 909.

### Task 903: spike, the Runscope API pull (S, awaiting the user)
- **Question.** Does `https://api.runscope.com` with `Authorization: Bearer <token>` list a bucket's tests, steps and
  environments, and in which shapes?
- **Do.** The user runs `stainlex monitor import runscope --bucket <key> --dry-run` (after 961) with their own token,
  or a short read-only script on their say-so. Record the status codes and the response field names only, never a
  value.
- **Pass.** The base URL, the header and the four response shapes 951's fake Runscope serves (appendix F.1 step 1) are
  recorded as field names: the bucket; the bucket's tests; a test's detail with its steps; the bucket's environments.
  `RunscopeApiClient`'s defaults match.
- **Fallback.** Defaults stay UNCONFIRMED; file import stays the documented path.
- **Files.** A dated note on the mapping page. **Commit:** `docs(wiki): the Runscope API pull, observed`.
- **Depends on:** 961, the user. **Consumes:** `RunscopeApiClient`, raw 10 §1.4. **Produces:** confirmed or corrected
  defaults for 951.

### Task 904: spike, the Deno sandbox on Windows offline (S)
- **Prerequisite.** Deno installed on the implementer's machine (it is not on the controller's today); record
  `deno --version` and the path, and stop if missing.
- **Question.** Do design §10's flags hold: `--cached-only` with `npm:` imports seeded in a repo-local `DENO_DIR`;
  module loads without `--allow-read`; `--allow-net=<host>` refusing a second host; `--v8-flags=--max-old-space-size`
  bounding memory; the startup time per script?
- **Do.** A throwaway script per question, under `.cache/spike-904/` (never committed), run on Windows and, if
  available, WSL.
- **Pass.** Each answer recorded with the exact command and output in the ledger and as a dated note on F48.
- **Fallback.** If modules need `--allow-read`, grant it to `DENO_DIR` only; if `--cached-only` cannot load `npm:`
  specifiers, vendor the four libraries as files under `packages/monitor/sandbox/vendor/` with their licences.
- **Commit:** `docs(wiki): the Deno sandbox flags, observed (F48)`. **Depends on:** 901 (the Deno pin).
  **Consumes:** stack v6's Deno pin. **Produces:** the flag list 957 uses; the Deno defaults M8 task 716 records.

### Task 905: the `packages/monitor` scaffold (S)
- **Files.** `packages/monitor/package.json` (`@stainlex/monitor`, `type: module`, the `exports` shape of
  `packages/core/package.json`, dependencies `@stainlex/config`, `conformance`, `diagnostics`, `openapi`,
  `sdk-model`, `source-positions`, `writer-kit`, `ajv`, `yaml`), `tsconfig.json`, `tsconfig.build.json`,
  `src/index.ts` (exports arrive with 906; `monitor.module.ts` with 912); `tools/check-file-placement.mjs`: the five
  rows `.http-requester.ts`, `.slack-notifier.ts`, `.monitor-state-store.ts`, `.script-sandbox.ts`, `.timer.ts` in
  `services/`, and `packages/monitor/sandbox/` treated as a shipped tree (no `@stainlex/*` import);
  `eslint.config.mjs`: the runtime block extended to `packages/monitor/sandbox/**`;
  `wiki/07-implementation/conventions/code-conventions-amendments-v1.md`: a dated amendment naming the rows.
- **Tests.** `it('accepts node.http-requester.ts in services/')`, `it('refuses a sandbox file importing
  @stainlex/config')` in `tools/harness.spec.ts`; `pnpm harness`; the determinism compare.
- **Commit:** `feat(monitor): the @stainlex/monitor package and its placement rows (F48)`.
- **Depends on:** —. **Consumes:** `folderBySuffix`, the runtime ESLint block. **Produces:** the package every later
  task writes into; the five adapter suffixes.

### Task 906: check-file interfaces, enums and schema (M)
- **Files.** `packages/monitor/src/interfaces/i-monitor-check-file.ts` and one file per interface of appendix §A.1–A.3
  and §A.5; `src/enums/monitor-notify-mode.enum.ts`, `assertion-source.enum.ts`, `comparison-operator.enum.ts`,
  `extraction-source.enum.ts`; `src/schemas/monitor-check-file.schema.ts` (`monitorCheckFileSchema:
  JSONSchemaType<IMonitorCheckFile>`), `monitor-environments-file.schema.ts`; exports in `index.ts`.
- **Behaviour.** The schema enforces "exactly one of" for steps, request targets and bodies, and the assertion forms;
  `additionalProperties: false` everywhere, so a misspelt key is an error, never ignored (P1 in spirit).
- **Tests.** `it('accepts the F48 example check')`; `it('refuses a step with both request and call')`;
  `it('refuses an unknown key with its path')`; `it('refuses value on isNull')`; `it('refuses a pause of 181s')`.
- **Commit:** `feat(monitor): the check-file format and its JSON schema (F48)`.
- **Depends on:** 905. **Consumes:** Ajv's `JSONSchemaType`, `JsonValue`. **Produces:** appendix §A's types and the
  schemas for 907, 912, 954.

### Task 907: the check-file loader (M)
- **Files.** `src/services/check-file-loader.service.ts` (`CheckFileLoaderService.load(directory: string):
  ICheckFileLoad`), `duration-parser.service.ts`, `template-parser.service.ts` (finds `{{name}}`, `{{env.NAME}}`,
  `\{{`), `json-path.service.ts` (`parse`, `read`; the subset of appendix §A.4); `interfaces/i-check-file-load.ts`
  (`checks: ILoadedCheck[]`, `environments`, `diagnostics`), `i-loaded-check.ts` (the file, its path, its source
  positions, its env names), `i-loaded-step.ts` (the step config, its index, its label, its timeout in ms),
  `i-loaded-schedule.ts` (`everyMs: number | null`, `cron: string | null`).
- **Behaviour.** Design §4 and §5 step 1: files sorted by path; YAML through `YamlSourceService` so each diagnostic is
  located; schema errors to `Monitor/CheckFileInvalid`; a second name to `Monitor/CheckNameDuplicate`; bad paths to
  `Monitor/JsonPathUnsupported`; bad durations and cron to `Monitor/ScheduleInvalid` (cron through 938's parser once it
  lands; until then the field is checked for five fields only); literal secrets to `Monitor/LiteralSecret`; a
  `slack.webhook` that is not exactly one env reference to `Monitor/SlackWebhookMissing`. A file with an Error is
  dropped from `checks`.
- **Tests.** `it('locates a schema error at its line and column')`; `it('keeps loading after an invalid file')`;
  `it('raises CheckNameDuplicate on the second file')`; `it('refuses $..id with JsonPathUnsupported')`;
  `it('reads $.data[-1].id')`; `it('collects the env names a check uses, scripts included')`; `it('warns on a literal Authorization
  header')`.
- **Commit:** `feat(monitor): load and validate check files (F48)`. **Depends on:** 906, 908.
- **Consumes:** `YamlSourceService`, `monitorCheckFileSchema`, the `Monitor/*` codes. **Produces:**
  `CheckFileLoaderService`, `JsonPathService`, `TemplateParserService`, `DurationParserService`, `ILoadedCheck`,
  `ILoadedStep`, `ILoadedSchedule`, `ICheckFileLoad`.

### Task 908: the `Monitor/*` diagnostics (S)
- **Files.** `wiki/02-spec/f04-diagnostics.md`: appendix §E's sixteen rows in "Stainlex-only codes", "Specified on"
  F48, as a dated addition; `packages/diagnostics/src/constants/stainlex-diagnostics.constant.ts` regenerated by
  `node tools/generate-diagnostic-catalogue.mjs`.
- **Tests.** `node tools/generate-diagnostic-catalogue.mjs --check`; `it('catalogues Monitor/CheckFileInvalid at
  Error, owner F48')` in `diagnostic-catalogue.constant.spec.ts`; `python tools/verify-wiki.py`.
- **Commit:** `feat(diagnostics): the Monitor diagnostic family (F48)`. **Depends on:** —.
  **Consumes:** F4's table, the catalogue generator. **Produces:** the sixteen codes every monitor task raises.

### Task 909: synthetic Runscope fixtures (L)
- **Files.** `test/fixtures/runscope/` per appendix §F.2: `coverage-bucket/`, `checkout-bucket/`,
  `auth-chain-bucket/`, `scripted-bucket/`, each with its export JSON, `scripted-server.json` (a JSON array of conformance's `IScriptedRoute`: `method`, `path`,
  `responses` of `IScriptedResponse`, as `NodeScriptedServer.start` takes them) and sentinel secrets;
  `fixture-assumptions.json` (entries `{ name, usedIn, rawSection, status }`) typed by
  `packages/monitor/src/interfaces/i-fixture-assumption.ts` (`IFixtureAssumption`) and
  `packages/monitor/src/enums/assumption-status.enum.ts` (`AssumptionStatus`); `expected/` trees are written by 960
  and reviewed there.
- **Behaviour.** Fields only from raw 10 §1.2 and §1.4 and the mapping page; every guessed enum name, shape and shim
  member is listed in `fixture-assumptions.json`. Scripts use only what 902 confirms or lists.
- **Tests.** `packages/monitor/src/fixtures/runscope-fixtures.spec.ts` (vitest's `unit` project includes
  `packages/**/src/**/*.spec.ts` and nothing under `test/fixtures`, and specs sit beside their subject, so the spec
  moves rather than the include widening): `it('covers every step type, source, comparison and
  extraction source of the mapping page')` (reads the mapping tables); `it('lists every UNCONFIRMED name a fixture
  uses')`; `it('holds at least 30 request steps across the representative buckets')`.
- **Commit:** `test(monitor): synthetic Runscope fixtures (F48)`. **Depends on:** 902 (or its fallback).
  **Consumes:** raw 10 §1.2–§1.4, the mapping page. **Produces:** the fixtures 950–961, 980, 988 read.

### Task 910: `ToolchainKind.deno` (S)
- **Files.** `packages/writer-kit/src/enums/toolchain-kind.enum.ts` (`deno = 'deno'`);
  `packages/core/src/constants/external-toolchains.constant.ts`: `{ tool: 'Deno', executableNames: ['deno'],
  environmentVariable: 'STAINLEX_TOOLCHAIN_DENO', installHint }`, the hint naming `pnpm seed:deno`.
- **Behaviour.** As M8 716's code half: resolved like `go`; a miss is `Toolchain/NotFound` (F20). The runtime
  matrix's launch arguments are unchanged.
- **Tests.** `it('resolves deno from STAINLEX_TOOLCHAIN_DENO before PATH')`; `it('reports Toolchain/NotFound for a
  missing deno with its install hint')`; the determinism compare.
- **Commit:** `feat(core): Deno as a toolchain (F48, M8 716)`. **Depends on:** 901. **Consumes:** `ToolchainKind`,
  `IExternalToolchain`, `ToolchainService`. **Produces:** `ToolchainKind.deno` for 911, 912, 957 and M8.

### Task 911: `pnpm seed:deno` (M)
- **Files.** `tools/seed-deno.mjs`, `tools/seed-deno.d.mts`, `tools/seeds/deno.json` (version, per-platform SHA-256,
  the four `npm:` specifiers with integrity); `tools/check-toolchains.mjs` (the Deno row); `package.json`
  `seed:deno`; specs in `tools/seed-offline-caches.spec.ts`.
- **Behaviour.** Download the 901 Deno into `.cache/deno/`, verify its hash, cache the libraries into a repo-local
  `DENO_DIR` (`.cache/deno-dir/`), print the cache key. Offline miss: fail naming `pnpm seed:deno`. Prove the Windows
  path. This is M8 717's seed; M8 reuses it.
- **Tests.** `it('computes the deno cache key from the pinned version and libraries')`; `it('fails offline with the
  seed command named')`; `it('refuses a binary whose hash differs')`.
- **Commit:** `feat(tools): an offline Deno and script-library seed (F48, M8 717)`. **Depends on:** 901, 904, 910.
- **Consumes:** stack v6's pins, `tools/seed-go-modules.mjs`'s pattern. **Produces:** `pnpm seed:deno`, a seeded `DENO_DIR`, its cache key.

### Task 912: ports, `IMonitorCore` and the core wiring (M)
- **Files.**
  - `packages/monitor/src/ports/`: `http-requester.port.ts`, `slack-notifier.port.ts`,
    `monitor-state-store.port.ts`, `script-sandbox.port.ts`, `timer.port.ts` (appendix §D.1) and their interfaces.
  - **Every type the ports and `IMonitorCore` name**, so M13 typechecks and later tasks add behaviour only:
    §D.2's interfaces, with `interfaces/i-monitor-build-source.ts` (`IMonitorBuildSource`); §C.1's `IMonitorState`,
    `IMonitorCheckState`; §C.2's report interfaces and its enums (`MonitorCheckStatus`, `MonitorStepStatus`,
    `MonitorFailureKind`, `MonitorNotificationStatus`, `ScriptPhase`); `MonitorCiProvider`, `FailureClass`;
    `schemas/monitor-run-report.schema.ts` (`runReportSchema`).
  - `exceptions/monitor-command-not-built.exception.ts` (`MonitorCommandNotBuiltException`, a `DomainException`, exit
    2); `src/monitor.module.ts` (`createMonitorModule(parts): IMonitorCore`; each method throws it until its task
    lands).
  - Stubs in `services/`: `not-built.http-requester.ts`, `not-built.timer.ts`, `not-built.monitor-state-store.ts`,
    `not-built.slack-notifier.ts`, `not-built.script-sandbox.ts`, each method throwing the same exception.
    `monitor.wiring.ts` binds them until 913 (requester, timer), 937 (state store), 940 (notifier) and 957 (sandbox)
    replace the binding and delete the stub.
  - `packages/core/src/monitor.wiring.ts` (`createMonitorMethods(pipelineParts, buildService, childProcessService,
    options): Pick<IStainlexCore, 'monitor'>`); `ICoreOptions` gains `monitorPartOverrides?:
    Partial<IMonitorModuleParts>`, spread over the bound parts, so specs (941, 961, 980–987) inject
    `LoopbackOnlyHttpRequester` and the fakes (the Slack notifier and `RunscopeApiClient` are built over the
    effective requester); `core.module.ts` one spread line; `i-stainlex-core.ts` `readonly monitor: IMonitorCore`;
    `core/package.json` gains `@stainlex/monitor`.
- **Behaviour.** Design §3.3. `@stainlex/monitor` cannot import `@stainlex/core` (core depends on it), so requests
  carry the monitor-owned `IMonitorBuildSource` and `monitor.wiring.ts` maps it to `IBuildRequest`
  (`failOn: FailOnThreshold.never`; `isTestStepSkipped`, `isIntegrating`, `isPushing`, `isResuming` false).
  `loadApiModel` calls `inspectModel` with it and returns `{ model, spec: loaded.spec }`; `null` when either is `null`.
- **Tests.** `it('exposes monitor on the core')`; `it('returns null from loadApiModel with no config')`;
  `it('maps IMonitorBuildSource to the pipeline request')`; `it('throws MonitorCommandNotBuiltException from a stub
  port')`; `it('uses a part override in place of the bound adapter')`; the determinism compare.
- **Commit:** `feat(core): wire the monitor (F48)`. **Depends on:** 905, 906. **Consumes:** `BuildService.inspectModel`,
  `EnvService`, `ChildProcessService`, `PerformanceClock`. **Produces:** the ports, `IMonitorCore`, every §C.1–C.2 and
  §D type, `runReportSchema`, `IStainlexCore.monitor`, for every later task.

### Task 913: `NodeHttpRequester` and `NodeTimer` (S)
- **Files.** `packages/monitor/src/services/node.http-requester.ts`, `node.timer.ts`; bound in `monitor.wiring.ts`;
  spec support for every later spec: `fake-time.spec-support.ts` (`FakeClock`, `FakeTimer`, advancing together) and
  `loopback-only.spec-support.ts` (`LoopbackOnlyHttpRequester`, which wraps the adapter and refuses any host but
  `127.0.0.1` and `localhost` before anything resolves; a `.monitor.invalid` name is answered from a stub table of
  name to scripted-server port, rewritten to `127.0.0.1:<port>`, and an unmapped one is a `network` failure; every
  monitor spec builds its requester through it).
- **Behaviour.** One `fetch` per send with `redirect: 'follow'` (Runscope's redirect behaviour is UNCONFIRMED), the
  step timeout as an `AbortSignal`, the body read fully, `timeMs` from `IMonotonicClock` around the whole exchange;
  a refused connection, DNS failure or timeout is a `failure` value (`network`, `timeout`), never a throw.
- **Tests** (against `NodeScriptedServer`): `it('times an exchange with the monotonic clock')`; `it('returns a
  timeout failure for a hung server')`; `it('returns a network failure for a refused connection')`;
  `it('sends a form body as application/x-www-form-urlencoded')`; `it('wait resolves early on abort')`;
  `it('refuses a non-loopback host in specs')`; `it('answers a .monitor.invalid host from its stub, never resolving
  it')`; `it('returns a network failure for an unmapped .monitor.invalid host')`.
- **Commit:** `feat(monitor): the HTTP requester and timer adapters (F48)`. **Depends on:** 912. **Consumes:**
  `IHttpRequester`, `ITimer`, `IMonotonicClock`. **Produces:** `NodeHttpRequester`, `NodeTimer`, `FakeClock`,
  `FakeTimer`, `LoopbackOnlyHttpRequester`.

### Task 914: the CLI `monitor` group (M)
- **Files.** `apps/cli/src/enums/output-format.enum.ts` (`junit`); `command-registration.service.ts`: the
  `preAction` hook refuses `junit` off `monitor run` (`stainlex.junitFormat`, exit 2), allows `jsonl` on
  `monitor daemon`, and registers `MonitorCommandService`.
  - `services/monitor-command.service.ts` (the group only) and **one file per subcommand with its final flags**
    (design §3.4), so the lanes never share a file: `monitor-run-command.service.ts`,
    `monitor-daemon-command.service.ts`, `monitor-init-command.service.ts`, `monitor-import-command.service.ts`,
    `monitor-generate-command.service.ts`, `monitor-explain-command.service.ts`, `monitor-schema-command.service.ts`;
    `interfaces/i-monitor-*-command-options.ts`. Each calls `IStainlexCore.monitor`, filling `buildSource` from the global
    `--config` and `--spec`.
  - `monitor-reporter.service.ts`, final here: `reportWrite` (any `IMonitorWriteOutcome`, pretty and json),
    `reportSchema`, `reportExplanation`. `monitor-run-reporter.service.ts` (`reportRun`, `reportRunLine`) is lane A's.
  - A dated note on F48: `run` takes `pretty`, not `text` (design §17).
- **Tests** (`cli-program.monitor.spec.ts`): `it('refuses --format junit on lint')`; `it('accepts jsonl on monitor
  daemon')`; `it('lists monitor in help')`;
  `it('prints the check-file schema for monitor schema')`; `it('exits 2 for a subcommand not built yet')`; the
  determinism compare.
- **Commit:** `feat(cli): the stainlex monitor command group (F48)`. **Depends on:** 912. **Consumes:**
  `CommandRegistrationService`, `OutputFormat`, `IMonitorCore`. **Produces:** the seven subcommand files and the
  reporters 941–944, 961, 970, 971 fill.

### Task 915: walking skeleton (M)
- **Files.** `packages/monitor/src/services/monitor-run.service.ts` (the minimum of design §5: load, one `request`
  step, `status` `equals`, a report), `test/e2e/m13-monitor-skeleton.e2e.spec.ts`.
- **Tests.** `it('passes a status check against the scripted server and exits 0')`; `it('fails a 500 and exits
  1')`; `it('prints a report that validates against the run report schema')`.
- **Commit:** `feat(monitor): the monitor run walking skeleton (F48)`. **Depends on:** 907, 913, 914. **Consumes:**
  `CheckFileLoaderService`, `NodeHttpRequester`, `runReportSchema`, `NodeScriptedServer`. **Produces:**
  `MonitorRunService` (minimal), which 936 completes.

### Task 916: the M13 gate (S, controller)
- **Behaviour.** `pnpm check` on Windows; `verify-wiki`; the determinism compare; the names collected so far on the
  names page draft (990). **Commit:** none, unless a fix. **Depends on:** 900–915 (902, 903 may stay open).
