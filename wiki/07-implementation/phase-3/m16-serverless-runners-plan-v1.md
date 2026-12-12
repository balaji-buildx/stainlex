---
title: M16 serverless runners plan (v1) — tasks 1000–1062, stainlex monitor (F48) off the production cloud
version: 1
status: approved 2026-12-12 by the maintainer, with the dated changes noted on the page
milestone: M16
---

# M16 serverless runners plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section below or on
> [tasks 2](m16-serverless-runners-plan-tasks-2-v1.md) (the three provider lanes, the docs, the close and the
> self-review). Read the [M16 design](m16-serverless-runners-design-v1.md) once for context. Every shape a brief
> names (ports, the run entry, the bundle layout, the stored shapes, the deploy-file outlines, the diagnostic rows,
> the acceptance matrix, the UNCONFIRMED register) has its single canonical copy on the
> [design appendix](m16-serverless-runners-design-appendix-v1.md); a brief cites the section, never restates it.

> **Dated 2026-12-12 (the maintainer, approval).** Approved with the design's §17 recommendations, except S-5 (every
> run writes its report, newest 20 kept per runner) and no ESLint exception for the entries (`IRunnerEnvironment`,
> one allowed reader file). Briefs 1005, 1009, 1021 and 1031 are edited in place; D139 is approved.

**Goal.** Run the same monitor check files, every minute, on AWS Lambda, Cloudflare Workers or Google Cloud Run in
the user's own account on a provider other than production's, with `monitor bundle`, `monitor init --target` and
`monitor serve`. Stainlex is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration.

**Spec.** [F48](../../02-spec/f48-stainlex-monitor.md) and its dated 2026-12-12 note; D139 (approved 2026-12-12) in the
[phase 3 decision log](../../06-decisions/decision-log-phase-3.md); the M13 pages, whose behaviour M16 keeps. The
design is a draft until the user rules on its §17 decisions; a ruling against a recommendation changes the briefs
before dispatch. The branch is the monitor integration branch the controller names, from `m13-monitor`
`a3542b27`. Lanes stack on it in `C:/AtoaWorkspace/stainlex/worktrees/monitor-lane-*`; check a lane is free first.

## Global constraints

- **Every M13 global constraint holds** ([M13 plan](m13-monitor-plan-v1.md) "Global constraints", with its dated
  notes): the code limits, the code style, ports not globals, diagnostics, secrets, determinism, wiki, tests and
  commits. This list adds to it.
- **No cloud.** No spec, build or tool reaches AWS, Cloudflare or Google. No deploy, no credentials, no
  `wrangler`, `sam` or `gcloud` run, in a spec or by an implementer. The only network is task 1000's recorded
  read-only documentation fetches, if the user approves decision S-10, and the registry installs of new pins.
- **Never invent a provider fact.** Cite a design §3 key, or raw 12 once task 1000 lands, or write UNCONFIRMED and
  add the item to appendix §G through the controller. A deploy-file field marked (U) in appendix §D is written only
  with its raw 12 source, or with an `UNCONFIRMED` comment in the file.
- **New dependencies** (`@aws-sdk/client-s3` in 1020; `esbuild` `0.28.2` as a dev dependency of
  `@stainlex/monitor-runners` in 1009, the pin `apps/action` already uses) pass `minimumReleaseAge` and
  `trustPolicy` and carry a licence compatible with AGPL-3.0-or-later. No other dependency is added.
- **The run path stays runtime-neutral** after 1007: no `node:` import, `eval` or `new Function` in any file the
  Workers runtime bundles; 1009's static scan fails the build otherwise.
- **The CLI and the daemon do not change behaviour.** Every M13 spec passes unchanged except where a task names a
  signature change (the async state store, 1005). `node tools/compare-determinism.mjs` runs in 1004–1008 as M13's
  905 did; SDK output stays byte-identical.
- **Secrets.** The sentinel scanner runs over every bundle, deploy file, state row and report object a spec writes.
- **Merging.** Lanes touch `packages/monitor-runners/src/index.ts` and `vitest.config.ts`; the controller merges
  them in order (AWS, then Cloudflare, then GCP).

## Review focus

Each failure mode is pinned by a named test; a reviewer checks the test exists and fails without the fix.
1. **Two runs overlap and both alert.** `m16-workers-acceptance-2` (1033); `m16-cloud-run-acceptance-2` (1043);
   `it('gives the lease back when the run throws')` (1008).
2. **A Worker compiles code at run time.** `m16-workers-acceptance-3` (1033); `it('fails the build on a node:
   import in the Workers runtime')` (1009).
3. **`matchesSchema` passes when nothing was pre-compiled.** `it('skips matchesSchema, never passes, when the schema
   was not pre-compiled')` (1006).
4. **A scripted check ships to Workers.** `m16-workers-acceptance-4` (1033); `it('refuses a script for
   cloudflare-workers and writes nothing')` (1011).
5. **A secret lands in a bundle, deploy file, state or report.** `m16-aws-acceptance-3` (1023);
   `it('writes no secret value into any deploy file')` (1012).
6. **The state is lost or overwritten.** `it('keeps the newer state and raises StateConflict')` (1040);
   `it('reads a missing object as empty state with no problem')` (1020, 1030, 1040).
7. **The CLI changes behaviour.** The full M13 monitor suite passes after 1004–1008; the determinism compare.
8. **A spec reaches a cloud.** Every requester is `LoopbackOnlyHttpRequester`; the client fakes are in memory.
9. **The AWS bundle cannot deploy.** `it('refuses a bundle over 250 MB with BundleTooLarge')` (1011).

---

## Task index

| Task | Lane | Size | What |
|---|---|---|---|
| 1000 | spike | S | Provider facts from documentation: raw 12 (network per S-10) |
| 1001 | spike | S | Deno from a read-only directory on Linux x64, and its size |
| 1002 | spike | S | Ajv standalone ES modules; the SDK model through JSON |
| 1003 | code+wiki | S | The five new `Monitor/*` rows |
| 1004 | code | M | `IMonitorFileSource` and its two adapters; the loader reads through it |
| 1005 | code | M | The async state store, `IRunReportStore`, `runnerLabel` |
| 1006 | code | M | `ISchemaValidatorSource` and its two adapters |
| 1007 | code | S | A run path with no `node:` import; `GlobalTimer`; `RefusingScriptSandbox` in production |
| 1008 | code | M | `createMonitorRunner`, `runMonitorOnce`, `IRunLease`, `NoRunLease` |
| 1009 | code | M | `@stainlex/monitor-runners`, placement rows, the prebuilt runtimes, the static scan |
| 1010 | code | M | The SDK-model snapshot and `BundledApiModelLoader` |
| 1011 | code | L | `monitor bundle` |
| 1012 | code | M | `monitor init --target` |
| 1020–1023 | AWS | — | S3 stores, the Lambda entry, `template.yaml`, acceptance ([tasks 2](m16-serverless-runners-plan-tasks-2-v1.md)) |
| 1030–1033 | Cloudflare | — | D1 store and lease, R2 and the Worker entry, `wrangler.toml`, acceptance ([tasks 2](m16-serverless-runners-plan-tasks-2-v1.md)) |
| 1040–1043 | GCP | — | Cloud Storage stores, `monitor serve`, the deploy files, acceptance ([tasks 2](m16-serverless-runners-plan-tasks-2-v1.md)) |
| 1050–1051 | docs | — | The guides and the "off your production cloud" page ([tasks 2](m16-serverless-runners-plan-tasks-2-v1.md)) |
| 1060–1062 | close | — | Names, proof, the gate ([tasks 2](m16-serverless-runners-plan-tasks-2-v1.md)) |

**Order.**
- **Seams, one lane.** 1000, 1001, 1002 and 1003 start at once (1000 waits on S-10). Then 1004 → 1005 → 1006 (after
  1002) → 1007 → 1008, in sequence, because each changes `MonitorRunService` or `IMonitorModuleParts`. 1010 after
  1002, beside them. 1009 after 1008. 1011 after 1001, 1009, 1010. 1012 after 1008.
- **Providers, three lanes** from the seams tip, one worktree each, once 1011 and 1012 have merged:
  - **AWS:** 1020 → 1021 → 1022 → 1023; 1022 also after 1000.
  - **Cloudflare:** 1030 → 1031 → 1032 → 1033; 1030, 1031 and 1032 also after 1000.
  - **GCP:** 1040 → 1041 → 1042 → 1043; 1040 and 1042 also after 1000.
- **Close:** 1050 and 1051 after 1023, 1033 and 1043; 1060 and 1061 after them; 1062 last.
- **Dated 2026-12-12 (controller, pre-flight P17).** The controller serialises the dated notes on F48 (1001, then
  1002; done) and merges 1011 before 1012, or 1012 rebases: both edit `monitor-command.service.ts`, the monitor
  `index.ts` and core's wiring; 1009 and 1010 both edit `index.ts`. Trivial merges, in that order.
- **Dated 2026-12-12 (controller, pre-flight P14).** Each task adds only its own placement row: 1004
  `.monitor-file-source.ts`, 1005 `.run-report-store.ts`, 1006 `.validator-source.ts`, 1008 `.run-lease.ts`, 1009
  `.runner-environment.ts`. "The existing specs unchanged" in 1004–1009 means unchanged in their assertions; their
  constructor and `await` call sites are updated (`json-file.monitor-state-store.spec.ts`,
  `monitor-daemon.service.spec.ts`, `monitor-run.service.spec.ts`, `monitor.module.spec.ts`,
  `check-file-loader.spec-support.ts` and any other caller of a changed signature).

**Estimate.** 22–34 agent hours for 30 tasks, calibrated on M13's 45–70 for 62: one L-sized task (1011) and three
lanes of four that run in parallel.

---

## M16 — evidence and seams

### Task 1000: spike, provider facts from documentation (S)
- **Question.** What do the providers' own pages say for each appendix §G item marked 1000?
- **Do.** Only if the user approves S-10: read-only fetches of the providers' documentation pages, each URL with its
  retrieval date, paraphrased, never copied. No console, API or CLI call. Without approval: record "not run" and stop.
- **Pass.** Each item has a cited source or stays UNCONFIRMED with the reason.
- **Fallback.** The templates keep each (U) field with an `UNCONFIRMED` comment; the guides say so.
- **Files.** `wiki/99-method/raw/12-serverless-runner-facts.md` (create; immutable once committed); the
  `99-method/index.md` row (controller). **Commit:** `docs(wiki): raw 12, serverless runner facts (F48)`.
- **Depends on:** S-10. **Consumes:** appendix §G. **Produces:** the sources 1020, 1022, 1030–1032, 1040–1042, 1050
  cite.

### Task 1001: spike, Deno read-only on Linux x64 (S)
- **Question.** Does the pinned Deno run a script that imports the four vendored libraries with `--cached-only` when
  its binary and `DENO_DIR` are read-only and only `/tmp` is writable? How large are the binary and the cache
  unzipped?
- **Do.** A local Linux x64 container from `docker/monitor`'s `deno` stage, run with a read-only root and a `/tmp`
  tmpfs (Lambda's layout per L-QUO); the design §10 flags of M13. Never a cloud.
- **Pass.** Exit 0 and the four libraries load; sizes recorded in megabytes.
- **Fallback.** If Deno must write, 1021 copies `DENO_DIR` to `/tmp` once per cold start, and the bundle summary
  counts it against `/tmp`'s 512 MB minimum.
- **Files.** A dated note on F48 with the commands and output. **Commit:** `docs(wiki): Deno read-only on Linux,
  observed (F48)`. **Depends on:** —. **Consumes:** `tools/seeds/deno.json`, the seeded `DENO_DIR`.
  **Produces:** G5's answer for 1011 and 1021.

### Task 1002: spike, Ajv standalone and the model through JSON (S)
- **Question.** (a) Does Ajv's standalone code, as an ES module, compile the check-file, environments-file and state
  schemas and the basic fixture's response schemas with the run's options, and which modules does the output import?
  (b) Which `ISdkModel` and `ISpecDocument` fields are a `Map` or `Set`, and does the basic fixture's model survive
  `fromSnapshot(toSnapshot())` with only those encoded?
- **Do.** A throwaway script under `.cache/spike-1002/` (never committed).
- **Pass.** (a) A list of the output's imports and no `new Function` or `eval` in it; (b) the Map and Set field list.
- **Fallback.** (a) If a schema cannot be emitted standalone, its `matchesSchema` skips on Workers with the reason;
  (b) if the model cannot round-trip, S-8's alternative (refuse `call` steps for Workers) applies.
- **Files.** A dated note on F48. **Commit:** `docs(wiki): Ajv standalone and the model snapshot, observed (F48)`.
- **Depends on:** —. **Produces:** G14 and G15's answers; `apiModelMapFields` for 1010; the helper imports for 1009.

### Task 1003: the new `Monitor/*` rows (S)
- **Files.** `wiki/02-spec/f04-diagnostics.md`: appendix §E's five rows, "Specified on" F48, as a dated addition;
  `packages/diagnostics/src/constants/stainlex-diagnostics.constant.ts` regenerated by
  `node tools/generate-diagnostic-catalogue.mjs`.
- **Tests.** `node tools/generate-diagnostic-catalogue.mjs --check`; `it('catalogues Monitor/StateConflict at
  Warning, owner F48')`; `python tools/verify-wiki.py`.
- **Commit:** `feat(diagnostics): the serverless monitor diagnostics (F48)`. **Depends on:** —. **Consumes:** F4's
  table. **Produces:** the five codes 1005, 1008, 1011 raise.

### Task 1004: `IMonitorFileSource` (M)
- **Files.** `ports/monitor-file-source.port.ts` (appendix §A.1); `services/node.monitor-file-source.ts`
  (`NodeMonitorFileSource`, the `readdirSync`, `readFileSync` and `existsSync` calls moved from the loader and the
  reader); `services/in-memory.monitor-file-source.ts` (`InMemoryMonitorFileSource`, constructed from
  `readonly IBundledFile[]`); `interfaces/i-bundled-file.ts` (`path`, `text`); `check-file-loader.service.ts`,
  `check-file-reader.service.ts` (read through the port); `check-file-loader.wiring.ts`
  (`createCheckFileLoader(yamlSourceService, fileSource)`); `interfaces/i-monitor-module-parts.ts` (`fileSource`);
  `packages/core/src/monitor.wiring.ts` (binds `NodeMonitorFileSource`); `tools/check-file-placement.mjs`
  (`.monitor-file-source.ts` in `services/`).
- **Behaviour.** The loader's order, diagnostics and errors are unchanged; the in-memory source lists its paths
  sorted and throws as `readFileSync` would for a missing one.
- **Tests.** `it('loads the same checks from memory as from disk')`; `it('lists in-memory paths sorted')`; the
  existing loader specs unchanged; the determinism compare.
- **Commit:** `feat(monitor): read check files through a file-source port (F48)`. **Depends on:** —.
  **Consumes:** `CheckFileLoaderService`, `CheckFileReaderService`. **Produces:** `IMonitorFileSource`, both adapters.
- **Dated 2026-12-12 (controller, pre-flight P14).** Files: only the `.monitor-file-source.ts` placement row;
  `check-file-loader.spec-support.ts` passes a file source to `createCheckFileLoader`.

### Task 1005: the async state store and the report store (M)
- **Files.** `ports/monitor-state-store.port.ts` (async, appendix §A.1); `interfaces/i-monitor-state-read.ts`
  (`revision`), `i-monitor-state-write-outcome.ts`; `services/json-file.monitor-state-store.ts` (returns promises,
  `revision` always `null`); `ports/run-report-store.port.ts`; `services/file.run-report-store.ts`
  (`FileRunReportStore`: today's tmp-and-rename and the daemon's prune); `services/run-report-name.function.ts` (the
  daemon's name rule, moved); `services/html-run-report.service.ts` (`render(report, transitions, links):
  Iterable<string>`; the file writing moves to the store); `monitor-run.service.ts`, `monitor-daemon.service.ts`
  (await the store; write through `IRunReportStore`; `StateConflict` and `StateUnwritable` from the outcome);
  `interfaces/i-monitor-daemon-request.ts` (`runnerLabel`);
  `services/slack-run-context.service.ts` (`runnerLabel` wins when set); the module parts and core's wiring.
- **Behaviour.** Appendix §A.1 and §A.2. Every run writes its report through the store, as today; the CLI passes
  `runnerLabel: null`, so its output is unchanged.
- **Tests.** `it('writes a report on a run that sent no message')`; `it('raises
  StateUnwritable and keeps the report when the state write fails')`; `it('raises StateConflict on a conflict
  outcome')`; `it('labels the runner from runnerLabel')`; `it('keeps the newest 20 reports')` (moved from the daemon
  spec); every M13 run and daemon spec passes.
- **Commit:** `feat(monitor): async state and report stores (F48)`. **Depends on:** 1003, 1004. **Consumes:**
  `MonitorRunService`, `MonitorDaemonService`, `HtmlRunReportService`. **Produces:** the two ports for 1020, 1030,
  1031, 1040.
- **Dated 2026-12-12 (controller, pre-flight P7).** `monitor-run.service.ts` is at 294 of ESLint's 300 counted lines:
  Files gain `services/run-persistence.service.ts` (name to confirm, 1060), which takes the state write, the report
  write (today's `writeReportFile`) and the `StateConflict`, `StateUnwritable` and `ReportFileUnwritable` diagnostics
  out of `MonitorRunService`. The file stays at or under 300 counted lines; lint is the gate.
- **Dated 2026-12-12 (controller, pre-flight P8).** Files gain `constants/monitor-run-links.constant.ts`: the existing
  `runnerLabels` gains `awsLambda: 'AWS Lambda'`, `cloudflareWorkers: 'Cloudflare Workers'`, `gcpCloudRun: 'Google
  Cloud Run'`, exported from `@stainlex/monitor`; no second labels constant anywhere.
- **Dated 2026-12-12 (controller, pre-flight P14).** Files: the `.run-report-store.ts` placement row is this task's.

### Task 1006: `ISchemaValidatorSource` (M)
- **Files.** `ports/schema-validator-source.port.ts`; `interfaces/i-document-validator.ts`,
  `i-response-validator-lookup.ts`; `services/ajv-compiling.validator-source.ts` (today's compile calls, the
  per-run cache moved in); `services/precompiled.validator-source.ts` (from a module of appendix §B.3's exports);
  `check-file-schema.service.ts`, `json-file.monitor-state-store.ts`, `response-schema.service.ts`,
  `schema-assertion.service.ts` (ask the source); the module parts and core's wiring; the placement row
  `.validator-source.ts`.
- **Behaviour.** The compiling source behaves exactly as today. The precompiled one returns a validator by pointer
  or `reason` (appendix §B.3); `matchesSchema` skips on a `null` validator.
- **Tests.** `it('validates a check file the same with both sources')` (a fixture module generated in the spec with
  Ajv's standalone code); `it('skips matchesSchema, never passes, when the schema was not pre-compiled')`; the M13
  `matchesSchema` specs unchanged.
- **Commit:** `feat(monitor): a validator source for compiled or bundled schemas (F48)`. **Depends on:** 1002, 1005.
  **Consumes:** `ResponseSchemaService`, `OpenapiSchemaTranslatorService`. **Produces:** both sources for 1008, 1011.
- **Dated 2026-12-12 (controller, pre-flight P5).** `IDocumentValidator<T>` is Ajv's own `ValidateFunction` shape
  (appendix §A.1 note): callable, `(document: unknown): document is T`, with `readonly errors?: readonly ErrorObject[]
  | null`. Both sources return Ajv's function, or the standalone module's export, unwrapped; no wrapper class.
- **Dated 2026-12-12 (controller, pre-flight P6).** Files gain: `interfaces/i-check-run-context.ts` and
  `i-step-context.ts` (their `ajv` and `schemaCache` fields become `validatorSource: ISchemaValidatorSource` and a
  per-run lookup cache by pointer); `check-run.service.ts`, `step-executor.service.ts`, `monitor-run.service.ts` (no
  `new ResponseSchemaService` with `createAjv`), `check-file-loader.wiring.ts` (`CheckFileSchemaService` takes the
  source), `monitor-init.wiring.ts`, `monitor.module.ts`, `operation-model.spec-support.ts` and the specs that build
  those. `ResponseSchemaService` is split: resolving the schema stays in it; creating `Ajv`/`Ajv2020` and compiling
  moves into `AjvCompilingValidatorSource`, the only file on the run path that imports Ajv at run time, so the Workers
  runtime never reaches `new Function`. Size stays M, at the top of its range.

### Task 1007: a run path with no Node built-ins (S)
- **Files.** `services/comparison.service.ts` (`isDeepStrictEqual` → `services/json-value-equality.function.ts`,
  `isJsonValueEqual(left: JsonValue, right: JsonValue): boolean`); `services/step-script.service.ts` (`STATUS_CODES`
  → `constants/http-status-text.constant.ts`); `services/slack-run-context.service.ts` (`node:path` → `/`-separated
  handling of the paths the caller already resolved); `services/global.timer.ts` (`GlobalTimer`, `setTimeout` with
  the signal); `services/refusing.script-sandbox.ts` (moved from `test-support/`, which re-exports it).
- **Behaviour.** Byte-identical results; the refusing sandbox fails a step with "scripts are not supported on this
  runner".
- **Tests.** `it('equals the node:util result on the comparison fixtures')`; `it('waits and ends early on abort')`
  (`GlobalTimer`); the M13 comparison, script and Slack-context specs unchanged.
- **Commit:** `refactor(monitor): keep the run path free of Node built-ins (F48)`. **Depends on:** 1006.
  **Produces:** `GlobalTimer`, the production `RefusingScriptSandbox`.
- **Dated 2026-12-12 (controller, pre-flight P2).** Files gain `services/operation-credential.service.ts`: basic-auth
  base64 through `TextEncoder` and `btoa`, not `Buffer` (Workers have no `Buffer`). Test: `it('encodes basic
  credentials without Buffer')`, byte-equal to today's header.
- **Dated 2026-12-12 (controller, pre-flight P3).** Files gain `services/global.clock.ts` (`GlobalClock implements
  IClock`, `new Date()`), `services/global.monotonic-clock.ts` (`GlobalMonotonicClock implements IMonotonicClock`,
  `performance.now()`) and `services/global.random.ts` (`GlobalRandom implements IRandom`, `crypto.getRandomValues`),
  beside `GlobalTimer`; every runner entry (Lambda too) uses these three. On Workers the monotonic clock is read only
  around an HTTP exchange, where it has advanced through I/O (ledger ruling; raw 12 G12). Names go to 1060. Tests:
  `it('reads the current time')`, `it('measures an awaited interval')`, `it('draws distinct values')`.
- **Dated 2026-12-12 (controller, pre-flight P4).** `IMonitorDaemonRequest` (so also the run request) gains
  `repositoryRoot: string`: the root that `editCheckPaths` are made relative to. The CLI and core compute it as today
  (`GITHUB_WORKSPACE`, else `CI_PROJECT_DIR`, else the start directory, through `resolve`) when they build the
  request; `SlackRunContextService` only does `/`-string relativisation against it; the bundled runners pass the check
  directory. Test: the M13 Slack-link specs stay green byte for byte (run them), plus `it('makes edit paths relative
  to repositoryRoot without node:path')`.

### Task 1008: the run entry (M)
- **Files.** `monitor-run.wiring.ts` (`createMonitorRunner`); `run-monitor-once.function.ts`;
  `interfaces/i-monitor-runner-parts.ts`, `i-monitor-run-once-request.ts`; `ports/run-lease.port.ts`;
  `services/no.run-lease.ts` (`NoRunLease`); `monitor.module.ts` (builds its run path through
  `createMonitorRunner`); `index.ts` exports; the placement row `.run-lease.ts`.
- **Behaviour.** Appendix §A.2 steps 1–5.
- **Tests.** `it('runs a request check from an in-memory file source without touching the disk')` (a file source
  and stores that throw on any `node:fs` path); `it('runs nothing and posts nothing when the lease is held')`;
  `it('gives the lease back when the run throws')`; `it('runs only the due checks with a one-minute runner
  interval')`; the M13 suite and the determinism compare.
- **Commit:** `feat(monitor): one run entry for every runtime (F48)`. **Depends on:** 1007. **Consumes:**
  `MonitorRunService`. **Produces:** `runMonitorOnce`, `createMonitorRunner`, `IRunLease` for 1009–1043.
- **Dated 2026-12-12 (controller, pre-flight P9).** Files gain `interfaces/i-run-once-summary.ts` (`IRunOnceSummary`:
  `checks`, `failed`, `messagesSent`, `isLeaseHeld`) and `services/run-once-summary.function.ts`
  (`summariseRunOnce(report): IRunOnceSummary`), here rather than in 1021: the CLI, AWS and Cloudflare all use it.
  Test: `it('folds a report into its summary')`.
- **Dated 2026-12-12 (controller, pre-flight P12).** `IMonitorCore` gains `runOnce(request: IMonitorRunOnceRequest,
  signal: AbortSignal): Promise<IMonitorRunReport>`; `createMonitorModule` wires `runMonitorOnce` over its own parts
  with `NoRunLease`; `monitor serve` (1041) calls it. Files gain `interfaces/i-monitor-core.ts`. Test: `it('runs once
  through IMonitorCore.runOnce')`. `createMonitorRunner` returns `MonitorRunService` only; the daemon keeps building
  its own loader (a second loader instance, harmless). `IMonitorRunOnceRequest.buildSource` is a fixed placeholder on
  the bundled runners (their model comes from `BundledApiModelLoader`), and `repositoryRoot` (P4) is the check
  directory.

### Task 1009: the `@stainlex/monitor-runners` package (M)
- **Files.** `packages/monitor-runners/package.json` (`type: module`, dependencies `@stainlex/monitor`,
  `@stainlex/conformance`, `@stainlex/writer-kit`; dev `esbuild` `0.28.2`), `tsconfig*.json`, `src/index.ts`;
  `tools/bundle-monitor-runtimes.mjs` (on `apps/action/tools/bundle-action.mjs`'s pattern: `src/aws-lambda.entry.ts`
  and `src/cloudflare-workers.entry.ts` to `dist/runtime/<target>/index.mjs`, `monitor-data.mjs` external, the Ajv
  helpers of 1002 bundled); placeholder entries that throw "not built" until 1021 and 1031;
  `tools/check-file-placement.mjs` and a dated conventions amendment (the five suffixes of design §5.3, with
  `.runner-environment.ts`); `eslint.config.mjs` (the allowed direct environment readers' block, beside
  `env.service.ts`, gains `packages/monitor-runners/src/services/process.runner-environment.ts`, the file 1021
  writes; no other exception);
  `apps/cli/package.json` (the dependency); `pnpm-lock.yaml`.
- **Behaviour.** `pnpm build` produces both runtimes; the Workers runtime is scanned and the build fails on a
  `node:` import, `eval(` or `new Function`.
- **Tests.** `it('fails the build on a node: import in the Workers runtime')` (a fixture entry);
  `it('builds the same runtime bytes twice')`; `it('accepts s3.monitor-state-store.ts in services/')`;
  `it('refuses process.env in any monitor-runners file but process.runner-environment.ts')` (ESLint on fixtures).
- **Commit:** `feat(monitor): the monitor-runners package and its runtime builds (F48)`. **Depends on:** 1008.
  **Produces:** the package and `dist/runtime/*` for 1011, 1021, 1031.
- **Dated 2026-12-12 (controller, pre-flight P1).** Files gain `"sideEffects": false` in the `package.json` of
  `config`, `conformance`, `openapi`, `diagnostics`, `sdk-model`, `source-positions`, `writer-kit` and `monitor`, each
  after a grep for top-level side effects, so esbuild drops their `node:` modules from the Workers runtime; a package
  that cannot take it gets a narrow esbuild resolve plugin instead. Build the Workers runtime first and read the scan.
- **Dated 2026-12-12 (controller, pre-flight P2).** The scan also fails on a `Buffer` identifier.
- **Dated 2026-12-12 (controller, pre-flight P8).** Files gain `src/ports/runner-environment.port.ts`
  (`IRunnerEnvironment`, appendix §A.3) and `src/constants/runner-environment.constant.ts` (the variable names of
  appendix §D, one copy), moved here from 1021 so the parallel lanes have them at lane start.
- **Dated 2026-12-12 (controller, pre-flight P14).** Placement: only the `.runner-environment.ts` row; the other four
  are 1004, 1005, 1006 and 1008's.
- **Dated 2026-12-12 (controller, pre-flight P15).** `tools/bundle-monitor-runtimes.mjs` exports
  `buildMonitorRuntimes(outDirectory: string): Promise<void>` with a `tools/bundle-monitor-runtimes.d.mts`, so 1023
  and 1033 build into a temp directory.
- **Dated 2026-12-12 (controller, spike 1002).** Ajv's standalone output `require`s `ajv/dist/runtime/ucs2length` and
  `ajv/dist/runtime/equal`: the build converts them to ES-module imports bundled into the runtime. Test: `it('resolves
  the Ajv runtime helpers inside the Workers runtime')`.

### Task 1010: the SDK-model snapshot (M)
- **Files.** `services/api-model-snapshot.service.ts` (`toSnapshot`, `fromSnapshot`, appendix §B.2);
  `constants/api-model-map-fields.constant.ts` (`apiModelMapFields`, from 1002);
  `interfaces/i-api-model-snapshot.ts`; `services/bundled-api-model-loader.service.ts` (`BundledApiModelLoader
  implements IApiModelLoader`, returns the decoded model whatever the source).
- **Tests.** `it('round-trips the SDK model of the basic fixture')`; `it('writes the same snapshot bytes twice')`;
  `it('runs a call step from the snapshot as from the built model')`.
- **Commit:** `feat(monitor): an SDK-model snapshot for bundled runners (F48)`. **Depends on:** 1002.
  **Consumes:** `IMonitorApiModel`, the basic conformance fixture. **Produces:** the snapshot for 1011.
- **Dated 2026-12-12 (controller, spike 1002).** `apiModelMapFields` is empty: the model round-trips as plain JSON, so
  no Map encoding and no constant file (drop `constants/api-model-map-fields.constant.ts`). The snapshot keeps the
  model and, of `ISpecDocument`, only `bundledDocument` and `openapiVersion`; `sourceFiles` and `positions` are not
  JSON and are not read by the run, so `fromSnapshot` sets them empty. Appendix §B.2 note.

### Task 1011: `monitor bundle` (L)
- **Files.** `services/monitor-bundle.service.ts` (`bundle(request: IMonitorBundleRequest):
  Promise<IMonitorWriteOutcome>`), `services/precompiled-validator-builder.service.ts` (appendix §B.3),
  `services/bundle-size.service.ts`; `interfaces/i-monitor-bundle-request.ts` (`target`, `checkDirectory`,
  `outputDirectory`, `buildSource`), `enums/monitor-bundle-target.enum.ts`; `IMonitorCore.bundle`;
  `apps/cli/src/services/monitor-bundle-command.service.ts`, `interfaces/i-monitor-bundle-command-options.ts`; the
  reporter's bundle summary line.
- **Behaviour.** Design §6 steps 1–7, layout appendix §B.1; never over a file (`Monitor/ImportTargetExists`'s
  writer); the layer from the seeded Deno and cache, read through `ToolchainService` and `STAINLEX_DENO_DIR`.
- **Tests.** `it('refuses a script for cloudflare-workers and writes nothing')`; `it('writes a layer only when a
  check has a script')`; `it('refuses a bundle over 250 MB with BundleTooLarge')` (a fake size);
  `it('stops on a check-file Error')`; `it('writes the same bytes on two runs')`; `it('prints the worst-case request
  count')`; the sentinel scan of the output.
- **Commit:** `feat(monitor): monitor bundle for Lambda and Workers (F48)`. **Depends on:** 1001, 1009, 1010.
  **Produces:** the bundles every AWS and Cloudflare acceptance test loads.
- **Dated 2026-12-12 (controller, pre-flight P11).** `IMonitorBundleRequest` gains `runtimeDirectory` (the prebuilt
  runtime, from `@stainlex/monitor-runners`), `denoBinaryPath` and `denoDirectory` (`null` when no check has a script)
  and `cliVersion`; the CLI command resolves them (it has `EnvService`, core's toolchain and the runners dependency).
  The bundle writes its text files through `writeAll` into an absent or empty directory, then copies the runtime, the
  Deno binary and the cache with `cpSync`. Test: `it('refuses a non-empty output directory')`.
- **Dated 2026-12-12 (controller, spike 1001; raw 12 G11).** Deno is 92 MB and the seeded `DENO_DIR` 107 MB (199 MB of
  Lambda's 250 MB): the size check sums the function and the layer, no `/tmp` copy is needed. The Workers bundle is
  also checked against the 64 MiB uncompressed script cap, with `Monitor/BundleTooLarge`. Test: `it('refuses a Workers
  bundle over 64 MiB with BundleTooLarge')`.

### Task 1012: `monitor init --target` (M)
- **Files.** `enums/monitor-ci-provider.enum.ts` → `monitor-runner-target.enum.ts` (`MonitorRunnerTarget`, the two
  CI values plus `awsLambda`, `cloudflareWorkers`, `gcpCloudRun`; S-2), every importer; `constants/
  monitor-workflow.constant.ts` (the three targets' templates, default paths and slot names);
  `services/monitor-init.service.ts` (a target may write several files); `apps/cli` init command (`--target`, `--ci`
  an alias of it); empty template files for 1022, 1032, 1042 to fill.
- **Behaviour.** Design §7: the env-name and version slots, never over a file, the same bytes twice; GitHub and
  GitLab output byte-identical to today.
- **Tests.** `it('writes no secret value into any deploy file')`; `it('accepts --ci github as --target github')`;
  `it('refuses to overwrite any of a target's files')`; the M13 init specs unchanged.
- **Commit:** `feat(monitor): monitor init --target for serverless runners (F48)`. **Depends on:** 1008.
  **Produces:** the init plumbing 1022, 1032, 1042 fill.
- **Dated 2026-12-12 (controller, pre-flight P13).** No shared `monitor-init-template.spec.ts`: each lane owns its
  spec (`aws-lambda-template.spec.ts` in 1022, `cloudflare-template.spec.ts` in 1032, `gcp-template.spec.ts` in 1042,
  all in `packages/monitor/src/services/`). `monitor-workflow.constant.ts` owns the mapping from each template file to
  its output name (`cloudflare-monitor-d1-schema.sql` → `monitor-d1-schema.sql`, and so on).

