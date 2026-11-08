---
title: M2b capabilities plan (v1) — tasks 60–88
version: 1
status: draft — approved by controller under the user's overnight delegation (2026-11-06)
milestone: M2b
---

# M2b New Capabilities — Implementation Plan (tasks 60–88)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one local commit on its lane branch, integrated onto
> `m2b-capabilities` (D74, D84). Never push, never `--no-verify`.
>
> **Task bodies** are on [tasks, part 1](m2b-capabilities-plan-tasks-v1.md) (60–66: step 0 and the
> harness), [part 2](m2b-capabilities-plan-tasks-2-v1.md) (67–74: F15 and F14 SSE/JSONL) and
> [part 3](m2b-capabilities-plan-tasks-3-v1.md) (75–88: F14 WebSockets, F17, F20, close; names to
> confirm). The [execution order](#m2b-execution-order) below is the one schedule.

**Goal:** Give the TypeScript SDKs of **stainlex**, the open-source SDK generator with the full functionality
of Stainless and native `stainless.yml` migration, the four capabilities of M2 design §4.3: file uploads,
multipart and binary bodies ([F15](../../02-spec/f15-file-uploads.md)); SSE and JSONL streaming and
WebSockets ([F14](../../02-spec/f14-streaming-and-websockets.md), D63); webhook verification and unwrap
([F17](../../02-spec/f17-webhooks.md)); and the [F20](../../02-spec/f20-target-contract.md) completion:
`stainlex conformance`, the row-coverage audit, F20 acceptance 1, 2, 5 and 6, and the runtime-matrix
runner. M2b is done when `stainlex conformance --target typescript` is green on Node 24 with every
contract row covered (design §4.5, D64), and the matrix run on Node 22 and Bun is recorded.

**Architecture:**
- `ISdkModel` stays the only writer input. F15 adds a request encoding and a response kind to
  `IMethodModel`; F14 adds a streaming model and the global handler list; WebSocket and webhook-unwrap
  methods become their own models on `IResourceModel`, no longer refused in `ResourceMappingService`.
- Runtime behaviour follows Anthropic 0.85.0 (D61): `internal/uploads.ts`, `internal/to-file.ts`,
  `internal/shims.ts`, `core/uploads.ts`, `core/streaming.ts`, `internal/decoders/{line,jsonl}.ts`, and
  the `__binaryResponse` and `stream` branches of `internal/parse.ts`. Two of them become **templated
  runtime files** with their own slot sets, as `internal/utils/query.ts` is (M2a ruling 21-a): `uploads.ts`
  (the multipart array format, M2-Q21) and `streaming.ts` (the rendered `on_event` handlers, M2-Q23).
- Webhooks delegate to `standardwebhooks` and WebSockets use `ws` (F21's two exceptions; D23, D78).
- Acceptance is proved by YAML scenarios through the M2a harness (D66). The harness gains its M2b actions
  and driver modes in one lane first, so feature lanes only add fixtures and scenarios.

**Tech Stack:** Node 24, TypeScript strict, pnpm 11, Vitest; the M2a harness (`@stainlex/conformance`).
New devDependencies of `@stainlex/conformance` only (D78): `ws`, `@types/ws` (ws ships no types, so `tsc`
cannot compile a fixture that imports it without them) and `standardwebhooks`, at the versions task 60
reads (lithic v0.143.0's `standardwebhooks` pin; `ws` and `@types/ws` from a Stainless SDK that ships
WebSockets, else the current 8.x release, recorded).

**Spec:** [M2 design](m2-design-v1.md) §3, §4.3, §4.5, §5.2, §6 (M2b evidence row), §9; the
[appendix](m2-design-appendix-v1.md) §A (M2-Q19–Q25, Q41, Q44), §C (F14, F15, F17, F20 rows), §D (M2b
rows), §F (`type-reference.service.ts`); D60–D84 in the
[decision log, M2](../../06-decisions/decision-log-phase-1-m2.md); recon B §2 F14, F15, F17 and §4–§5
(B3–B10), recon A §F20 (`.superpowers/sdd/`). The plan-authoring brief is
`.superpowers/sdd/m2-design/m2bc-plan-authoring-brief.md`.

## Global Constraints

The [M2a harness plan's Global Constraints](m2a-harness-plan-v1.md#global-constraints) and the
[M2a client plan's](m2a-client-plan-v1.md#global-constraints) bind every task, plus:
- **TDD.** Step 1 is a failing test with its exact assertion. One local commit per task, conventional
  message, no attribution trailer.
- **Budgets.** 300 counted lines per file, 60 per function, complexity 8, 4 parameters; tests ≤ 800 lines.
  No `any`, no inline object types, `I`-prefixed interfaces in `interfaces/`, detailed JSDoc on every new
  export, services built in their package's `*.module.ts`, no `eslint-disable`. **Re-measure** with the
  ESLint `max-lines` command of the [M2a foundation plan](m2a-foundation-plan-v1.md#global-constraints)
  before editing; a file a task would take past 300 is split in that task, and the task names the file.
- **Runtime files follow AN's shape** (CLAUDE.md, D61). Paraphrase and re-implement; no AN file is copied.
  AN's `as any` casts are re-implemented typed. Anthropic-only content is never written: the hard-coded
  `message_start` … `ping` event names of AN `core/streaming.ts` (they are the rendered form of a
  customer's `on_event`), `AnthropicError` wording, `BunFile` only if `@types/bun` would be needed.
- **Evidence before code** (D75). A task that relies on an AN, lithic or `standardwebhooks` line that task
  60 did not record adds a dated, paraphrased append to
  [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md) in the same
  commit. `wiki/99-method/raw/` is never modified. Stainless behaviour without a source is labelled
  UNCONFIRMED with a D38 ruling (the MB rows below).
- **Never invent a Stainless key, default or diagnostic.** Every code this plan raises is in the catalogue
  (`packages/diagnostics/src/constants/{stainless,stainlex}-diagnostics.constant.ts`) at the severity it
  lists.
- **Localhost only (P8, D70).** Every fixture URL is `*.conformance.invalid`. WebSockets get their own
  guard (MB-9). Webhook scenarios make no HTTP request at all.
- **Writer rule (P1).** A model field that changes TypeScript output is written in the same task, or
  refused with a located kind and an owner. Every refusal this plan lifts is lifted in the task that writes
  the shape, together with its parity `refuse.*` case.
- **Per-task gates:** the targeted tests, `pnpm harness`, `pnpm lint`, `pnpm typecheck`. A task that
  changes generated output or diagnostics also runs `pnpm vitest run --project unit packages/core apps/cli`
  and `pnpm test:parity`. A task that adds scenarios runs them:
  `pnpm vitest run --project e2e test/e2e/m2a-conformance.e2e.spec.ts -t <id-prefix>`. Implementers run
  targeted tests only; Prism's port 4010 is shared (D84).
- **Plan end** (task 87): `pnpm check` exit 0; `pnpm test:parity` at the tally in the self-review;
  `python tools/verify-wiki.py` PASS.

## Decisions this plan waits on

**Register entries.** Each task is written against the recommendation and marked **Gate**. If a ruling
goes the other way, only the stated part of the task changes.

| Entry | Recommendation the tasks use | Tasks |
|---|---|---|
| M2-Q19 | Nested multipart values are `key[name]` and `key[]` parts (AN `addFormValue`); the fallback filename is `unknown_file`. F15 contracts 1 and 2 are amended | 60, 68, 70 |
| M2-Q20 | Async-iterable and stream uploads are buffered (AN), so every upload is retried. F15 contract 5 and acceptance 4 are rewritten | 60, 68, 70 |
| M2-Q21 | `multipart_settings.array_format` is honoured in TS when set; unset means `brackets`, as AN | 67, 68, 70 |
| M2-Q22 | NDJSON and JSONL **request** bodies stay refused (`nonJsonRequestBody`, owner `F15 (M3)`). Text and binary request bodies are written | 67, 69 |
| M2-Q23 | `on_event` handlers are rendered per SDK into `core/streaming.ts` (a templated runtime file) | 72, 73 |
| M2-Q24 | D38 research first (task 60). Only the reconnect maximum retries, initial delay and maximum delay are UNCONFIRMED; the close-code list and the 1 MB queue are sourced (F14, S7). `ws` is a devDependency of `@stainlex/conformance` and a conditional peer of the SDK (D23, D78) | 60, 62, 75–78 |
| M2-Q25 | Verification delegates to `standardwebhooks`, after task 60 reads lithic v0.143.0's exact `src/resources/webhooks.ts` signatures. The library's `WebhookVerificationError` propagates (MB-12) | 60, 79, 80 |
| M2-Q41 | An unmatched event is skipped; no `on_event` means one fallthrough `yield`; JSONL applies only `data_starts_with` and fallthrough handlers. All UNCONFIRMED | 71, 72, 74 |
| M2-Q44 | `multipart_settings.array_format` stays registered to F19 as a model field (`IMultipartSettingsModel`, reusing protocol task 47's `ArrayFormat`); F15 applies it | 67 |

**Decided entry changed downstream.** M2b writes every model against decided M2-Q40 (D79): one optional
shared type for `readOnly`/`writeOnly` (protocol task 51). M2c's TS-2 **changes** that ruling to `X` and
`XParam` for both-sided models only ([M2c plan](m2c-typescript-plan-v1.md#decisions-this-plan-waits-on));
the controller logs the change as OD-6. No M2b task depends on either form.

**New builder's-call rulings (D38), not in the register.** Prefix **MB** (M2b), clear of the B-, F-, N-,
PR-, C- and H- rows. Each is UNCONFIRMED unless marked observed; the controller numbers them.

| Id | Ruling proposed | Why | Tasks |
|---|---|---|---|
| MB-1 | A JSONL success response (`application/x-jsonl`, `application/jsonl`, `application/x-ndjson`) **without** a `streaming` block is written in AN's form: `_thenUnwrap((_, props) => JSONLDecoder.fromResponse(props.response, props.controller))` with `__binaryResponse: true`; the item type is the response schema | Observed: AN `resources/messages/batches.ts:164-166` from the derived parity config, which has no `streaming` block | 71, 73 |
| MB-2 | A `text/event-stream` response without a `streaming` block is a binary response | F15 must-do: "not a configured stream" is binary | 67, 69 |
| MB-3 | A binary request body is one body parameter typed `Uploadable`, sent as its bytes with `Content-Type` set to the spec media type; a `text/*` body is typed `string`. AN 0.85.0 has no binary request body | No source; F15 lists the TS upload types | 67–69 |
| MB-4 | A `text/*` response whose schema is not `type: string` raises `Response/SchemaTypeNotValidForText` (Note) and is still returned as `string`. A `multipart/*` response raises `Response/UnsupportedContentType` (Note) and is binary | Notes do not stop writing; nothing else is unsupported once binary exists | 67 |
| MB-5 | The request and response media type is chosen per method as the first, JSON first then code-unit order, that **every generated target** may use under `x-stainless-only`. `excludedMediaType` and `excludedResponseMediaType` stay only for a conflict between generated targets (owner `F15 (phase 2)`), which phase 1 cannot reach | F15 "each language gets exactly one encoding"; the model stays target-neutral otherwise | 67 |
| MB-6 | `settings.require_websocket_dependencies: true` writes `ws` as a non-optional peer; false or unset keeps D23's optional peer. F14's "effect UNCONFIRMED" is amended to cite the config reference | The [config reference](../../03-stainless-reference/config-reference-readme-openapi-settings.md) documents the effect | 60, 77 |
| MB-7 | `streaming.method_name` and `event_name_separator` have no TypeScript output (Go/Ruby and Python only). They stay registered to F14 and unhonoured, so the existing report applies | No TS meaning; honouring them for TS would be a no-op claim | 71, 75 |
| MB-8 | The TS WebSocket surface: per resource, a Node class `<Resource>WS` in `src/resources/<resource>/ws.ts` (imports `ws`) and a browser class `<Resource>WebSocket` in `src/resources/<resource>/websocket.ts` (global `WebSocket`), written only for unauthenticated, query or `Sec-WebSocket-Protocol` auth (F14 contract 4). Neither is reachable from the root import. Members: `send`, `on(type, handler)`, async iteration (never both: `<Client>Error`), `close`. Reconnect only with a `reconnect` handler, on 1001, 1005, 1006, 1011, 1012, 1013, 1015; backoff `maxRetries` 5, initial 0.5 s, max 8 s with F12's jitter; queue 1 MB, overflow throws `<Client>Error` | F14 shape; defaults UNCONFIRMED (M2-Q24). Task 60's research may replace any part, with a dated note | 75–78 |
| MB-9 | D70 layer 3 for WebSockets: the driver replaces the `ws` module in the child's module cache, before importing the SDK, with a subclass that rewrites `*.conformance.invalid` to the server and refuses any other origin into `refusedOrigins` | `fetch` is not on the `ws` path; overriding `baseURL` would break environment scenarios (A17) | 65 |
| MB-10 | The recorded request keeps its bytes: `body` stays the UTF-8 text, and `bodySize`, `bodySha256` and, for `multipart/form-data`, the parsed `parts` (via `Request.formData()`) are added | A UTF-8 string corrupts binary bodies | 64 |
| MB-11 | The design's `echoMultipart` action is not built. Multipart is asserted in the request log (MB-10), where every other request assertion lives | One mechanism; an echo would couple the assertion to the SDK's response parsing | 64 |
| MB-12 | TS webhook surface (Gate M2-Q25): verified `unwrap(body: string, { headers, key? }): <Event>` (F17 page) and unverified `(body: string): <Event>`, both synchronous. If lithic v0.143.0's generated form differs, lithic's wins (P2) and F17's TS surface is amended in task 60. A missing key throws `<Client>Error`; a bad signature or timestamp throws the library's `WebhookVerificationError` | lithic delegates to the library (S27) | 79, 80 |
| MB-13 | `description` and `summary` are honoured on `webhook_unwrap` and `websocket` methods (JSDoc). On an `http` method they stay `Config/NotYetHonoured`, reported by method type as alias keys are | The keys are registered once (F17) but the meaning is per variant | 75, 79 |
| MB-14 | `stainlex conformance --scenario <pattern>` is repeatable; `*` matches any run of characters except `/`, matched against `<row>/<id>` and `<id>`. No match is exit 2. Exit 1 when a scenario fails or, on an unfiltered run, a contract row has no passing scenario | Concrete form of F42's command; no glob dependency | 83 |
| MB-15 | The runtime matrix records, never gates (D64 gates Node 24). `IDriverRunRequest` gains `executable`; Node 22 and Bun are installed locally by task 84 (D72, user-approved) and their runs recorded with each failure's cause; Node 18 and Deno are gaps until M3 (D72) | D64, D72 | 84 |
| MB-16 | F17 scenarios sign at run time: a call's `webhook` directive makes the driver compute `webhook-id`, `webhook-timestamp` (now plus an offset) and `webhook-signature` with `node:crypto`. The vendored Standard Webhooks vectors run in a writer spec under `vi.setSystemTime` | Vectors carry fixed past timestamps outside ±300 s; no SDK clock hook (as M2-Q35) | 66, 80, 81 |
| MB-17 | F15 acceptance 5 ("not held in memory") is proved by a proxy: the server sends part of the body and then hangs; the driver writes the first N bytes to disk and aborts. A buffering client would wait for the end and time out | Memory is not observable reliably across runtimes | 64, 70 |

## Cross-plan assumptions (for the controller to reconcile)

1. **Branch.** `m2b-capabilities` is cut from the `m2a-runtime` tip after protocol task 57 (the M2a proof);
   task 58 (benchmark) need not have run. Lanes run in their own worktrees as D84 sets out; the controller
   integrates by rebase and fast-forward and runs `pnpm check` after each integration. **Early start
   (controller R5):** a task whose M2a prerequisites are all integrated may start before the cut, on a lane
   branch from the current `m2a-runtime` tip, and is rebased onto `m2b-capabilities` when it is cut. The
   execution order's "M2a waits on" column names, per task, the M2a tasks it needs.
2. **M2a paths this plan edits that do not exist yet** (on `m2a-runtime` at `b7a4ad4` only harness tasks
   10–11 and client tasks 20–21 are built). Each is cited by the M2a task that creates it:
   - runtime `client-base.ts`, `internal/parse.ts`, `core/api-promise.ts` (rewritten) and
     `internal/utils/query.ts`: client task 22 (query formats: protocol task 48);
   - `APIPromise._thenUnwrap`, `asResponse`, `withResponse`, `APIResponseProps.controller`: client task 22;
   - `IClientBaseSlotWriter`, `ClientBaseTemplateService.fillTemplate<TSlot>(template, slots, fills)`:
     client task 21 (built, `f27d776`, `065e754`);
   - conformance `request-log-comparison.service.ts`, `schemas/driver-report.schema.ts`,
     `IDriverReport`: harness task 13; `IConformanceDriver`, `IConformanceMethodName`: harness task 14;
     `packages/targets/typescript/conformance/src/{driver,fetch-guard,call-runner,error-kind}.ts`: harness
     tasks 14–15; `typescript.conformance-driver.ts`: harness task 16; `IDriverRunner`,
     `IDriverRunRequest`, `scenario-run.service.ts`: harness task 17; core
     `conformance-runner.service.ts`, `child-process.driver-runner.ts`, `IConformanceRequest`,
     `IConformanceReport`: harness task 18; `test/e2e/m2a-conformance.e2e.spec.ts`: harness task 19;
   - `IScenarioCall.waitMs`: protocol task 46; `IExpectedError.message`: client task 27;
     `IExpectedError.errorClass` and the neutral key `api`: client task 31;
   - `ArrayFormat` and `IQuerySettingsModel`: protocol task 47; `Milestone.m2a`: client task 23 or protocol
     task 49 (X6); the `client-core` fixture with `idempotency.header` set: client tasks 27, 29 and 30.
3. **The harness format grows in lane H first** (tasks 63–66), not in each feature task as the harness
   plan's "Adding a scenario" step 4 says, so the five feature lanes share no harness file. Each change
   still cites the harness task it extends and adds its row to the
   [format extensions](m2a-harness-plan-v1.md#format-extensions-made-by-later-tasks) table (below).
4. **Runtime-matrix runner (appendix §G conflict; settled by controller R2).** §G counts the runner in F21
   (M2c); the brief puts it in M2b. **M2b builds it (task 84)**, with `--runtime` and
   `IDriverRunRequest.executable`, and records Node 22 and Bun. M2c consumes it in task 120 (TS-13, its
   CP1) and does not rebuild it; the appendix gets a dated note (task 60).
5. **M2c consumes**: `toFile` and `type Uploadable` exported from the SDK root (task 69, AN `src/index.ts`),
   which F21's root-export check audits; the conditional `standardwebhooks` dependency and `ws` peer
   (tasks 77, 80), which F21 acceptance 2 checks; `Stream`, `JSONLDecoder` (task 72) and the WebSocket
   classes (task 77; runtime task 76) for F34's README slots and F35's client-core tests. When M2c adds
   the `exports` map (M2-Q27), it must list the `resources/*/ws` and `resources/*/websocket` subpaths, or
   MB-8's classes become unimportable. The derived parity config gains `beta.files` in task 69 and the
   `streaming` block in task 73.
6. **Parity.** `Milestone.m2b` sits between `m2a` and `m2`. The first M2b task to promote a case (69 or
   73) adds it and sets `currentMilestone`, as protocol X6 did. Each task that lifts a refusal retires the
   matching `refuse.*` case in the same commit; the planned case of the same feature becomes a wire case.
   The tally starts from M2a's end, **43 passed, 3 skipped** (protocol task 57; the parity project counts
   every `it` in `test/parity/**/*.spec.ts`, so `adaptations.spec.ts` adds one, and client task 23's
   `needsRealConfig` `request-id` case is the third skip). A retired refusal is −1 passed; a promotion is
   0 (an expected failure already counts). Task 69: −2 → 41 / 3. Task 73: −2 → **39 / 3**, task 87's tally.
   No other M2b task adds or removes a parity `it`.
7. **F20 acceptance 2** has no M2a scenario of that name: `f12-retry-count` checks the count only. Task
   85 adds `retries/f20-acceptance-2` on `client-core`, asserting the key, the count and both bands.
8. **Contract rows** `client`, `authentication`, `retries`, `timeouts`, `idempotency`, `pagination`,
   `errors`, `escapeHatches` and `serialisation` have M2a scenarios (client tasks 23–34, protocol tasks
   46, 52, 55). M2b adds `streaming`, `uploads` and `webhooks`. The audit (task 83) counts the 12 rows.

## M2b execution order

Step 0 runs first in three lanes; then six lanes run side by side. Task numbers 89–99 are unused.
"M2a waits on" names the M2a tasks (by their plans' numbers) whose work a task edits or calls; **early**
marks a task that may start before the branch cut (assumption 1), because it needs no unbuilt M2a work.

| Tasks | Lane | Starts after (M2b) | M2a waits on | Why |
|---|---|---|---|---|
| 60 | 0a (wiki) | — | none: **early** | Evidence, WebSocket and webhook research, spec amendments |
| 61 | 0b | — | none: **early** (no M2a task lists either file; rebase over `sdk-model.module.ts`) | Splits: `type-reference.service.ts` (299), `resource-mapping.service.ts` (263) |
| 62 | 0c | 60 (the pinned versions) | harness 18 (it also writes `pnpm-lock.yaml`): **early** once 18 is integrated | The three devDependencies and `pnpm-lock.yaml`, once |
| 63 → 64 → 65 → 66 | H (harness) | 62 (65 also 60) | harness 13–17; scenario runs need harness 19 | SSE/JSONL chunks; bytes, multipart, `binary`; WebSocket server and guard; webhook and call-shape extensions |
| 67 → 68 → 69 → 70 | U (F15) | 67: 60, 61. 68: 72. 69: 67, 68. 70: 64, 69 | 67: protocol 47. 68, 69: client 22. 69: protocol 57 (the parity tally). 70: harness 19 | 68 waits for 72 because `internal/parse.ts` has one owner at a time |
| 72 → 71 → 73 → 74 | S (F14 SSE/JSONL) | 72: 60. 71: 67. 73: 69, 71. 74: 63, 73 | 72: client 22. 73: protocol 57. 74: harness 19 | 71 after 67 (`i-method-model.ts`); 73 after 69 (`listBodyShapes`, `resource-method.service.ts`) |
| 75 → 76 → 77 → 78 | W (F14 WebSockets) | 75: 60, 61. 77: 76. 78: 65, 77 | 75: none (**early** after 60, 61). 76, 77: client 22. 78: harness 19 | WebSocket model, runtime, writer, scenarios |
| 79 → 80 → 81 | K (F17) | 79: 60, 61. 80: 79, 77 (package file). 81: 66, 80 | 79: none (**early** after 60, 61). 80: client 22. 81: harness 19, client 31 (`IExpectedError.errorClass`) | Webhook model, runtime and writer, scenarios |
| 82 → 83 → 84 | F (F20) | 82: —. 83: 82. 84: 83 | 82: none: **early**. 83, 84: harness 18 | `targets.*.skip` and `TargetDependencyMissing`; the CLI; the matrix |
| 85 | F | 70, 74, 78, 81, 83 | client 27, 29, 30 (`client-core`), protocol 52, 55 (scenario lists) | F20 acceptance 2 and 5, the coverage assertions |
| 86, 87 | — | every other task | protocol 57 (the M2a close) | Close: records, proof run and tally |
| 88 | — | 87, and ≥ 9 GB RAM free | — | Benchmark re-run (≤ 100); controller-run, the per-milestone run is approved |

**Early start, in short:** 60, 61, 82 now; 62 once harness 18 is integrated (and after 60); 75 and 79
after 60 and 61. Every other task waits on the M2a tasks named, and those that change the parity tally
(69, 73) or prove the milestone (86, 87) wait on the M2a close (protocol 57). Task 84 is not user-gated:
installing Node 22 and Bun was approved with M2-Q9 (D72).

**Peak parallelism** is six lanes (H, U, S, W, K, F) after step 0; lane S starts with its runtime task, so
it does not wait for F15's model.

**Hotspots (one owner at a time).**
- `internal/parse.ts` and `internal/request-options.ts`: task 72 (`stream`), then task 68
  (`__binaryResponse`, text).
- `i-method-model.ts` and `method-binding.service.ts`: task 67, then task 71.
- `method-shape.service.ts` `listBodyShapes`, `UnwritableShapeKind`, `unwritable-shape-owners.constant.ts`,
  `resource-method.service.ts`: task 69, then task 73.
- artefacts `typescript-package-files.service.ts`: task 77 (`ws` peer), then task 80 (`standardwebhooks`).
- `resource-mapping.service.ts`: after task 61 each of tasks 75 and 79 adds one dispatch line to its own
  new service; `IResourceModel` gains one field in each (append-only). M2a client tasks 24–32 also add
  `IResourceModel.defaultHeaders`, so an early 75 or 79 rebases over them and re-runs the sdk-model specs.
- `typescript.conformance-driver.ts` (name map): task 66 adds the call shapes; tasks 77 and 80 each add
  one entry kind.
- Append-only, rebase and re-run gates: `honoured-keys.constant.ts` (67, 71, 75, 79, 82), the generated key
  ownership, `test/parity/anthropic-0.85.0/{cases.ts,stainless.yml,derivation-log.md}` (69, 73).

**Cycle check.** None. Lane U's 68 waits for lane S's 72, and lane S's 71 and 73 wait for lane U's 67 and
69. 72 waits only for 60, and 67 for 60 and 61, so neither chain loops. Across plans the edges run one way: M2b
waits only on M2a tasks, and M2c starts after task 87 (its CP1), so M2a → M2b → M2c has no cycle
(controller R5).

## M2b format extensions and fixtures

These rows join the harness plan's [format extensions](m2a-harness-plan-v1.md#format-extensions-made-by-later-tasks)
and [fixture](m2a-harness-plan-v1.md#m2a-fixtures) tables (task 63 makes the dated appends).

| Extension | Task | Extends harness tasks |
|---|---|---|
| `ScriptedAction.chunks`; `IScriptedResponse.chunks?: string[]`, `chunkDelayMs?`; recorded `responseEnd: ResponseEnd` (`finished`, `closedByClient`) and `chunksWritten`; `IExpectedRequest.responseEnd?` | 63 | 10, 11, 13 |
| `CallMode.consumeStream`; `IScenarioCall.breakAfter?: number` | 63 | 10, 15 |
| Recorded `bodySize`, `bodySha256`, `parts?: IRecordedPart[]`; `IExpectedBody.multipart?: IExpectedPart[]`, `bytes?: IExpectedBytes` | 64 | 11, 13 |
| `ScriptedAction.binary`; `IScriptedResponse.binary?: IScriptedBinary` (`size`, `chunkSize`, `hangAfterBytes?`); file arguments `{ $file: IFileArgument }` materialised by the runner under `runs/<key>/files/` | 64 | 10, 11, 17 |
| `CallMode.downloadToFile`; `IScenarioCall.readBytes?: number` | 64 | 10, 15 |
| `ScriptedAction.webSocket`; `IScriptedResponse.webSocket?: IWebSocketStep[]` (`send`, `receive`, `waitMs`, `close`, `terminate`); recorded `webSocketMessages?`, `closeCode?` | 65 | 10, 11, 13 |
| `CallMode.webSocketSession`; `IScenarioCall.session?: IWebSocketStep[]`; request option `reconnect` | 65 | 10, 14, 15, 16 |
| `IConformanceMethodName.callShape: ConformanceCallShape` (`request`, `webhookUnwrap`, `webSocket`), `webSocketEntry?`; `hasRequestOptionsArgument` | 66 | 14, 16 |
| `IScenarioCall.webhook?: IWebhookSigning` (MB-16); `IScenarioOutcome.missing?: true` (an absent target is an outcome, no longer a fault) | 66 | 10, 13, 14 |

| Fixture | Task | Purpose |
|---|---|---|
| `uploads` | 70 | Multipart upload with a file, `tags` and a nested object; binary download; binary and text request bodies; a text response; a form-urlencoded body |
| `uploads-repeat` | 70 | `multipart_settings.array_format: repeat` (F15 acceptance 2) |
| `streaming` | 74 | F14 acceptance 1's exact handler list; dual-mode SSE `messages.create`; JSONL with a `streaming` block |
| `streaming-handlers` | 74 | `done`, `error`, `break`, `continue` and `yield` on distinct triggers, no fallthrough (unmatched skip) |
| `streaming-default` | 74 | No `on_event` (M2-Q41 default); an always-streaming method; JSONL without `streaming` (MB-1) |
| `websocket` | 78 | One `websocket` method with client and server event unions |
| `webhooks` | 81 | Synthetic OpenAPI 3.1 `webhooks`; `unwrap` (base64 key), `unwrap_raw` (`utf-8`), `unsafe_unwrap` (`null`) |

## Review Focus

1. **`break` versus `done`.** `break` aborts the controller, so the server records `closedByClient` before
   its last chunk; `done` reads to EOF and the server records `finished`. Tasks 72 and 74.
2. **Nothing is retried after the first event**, and a non-2xx status raises before any event. Task 72.
3. **A retried upload sends identical parts** on every attempt, from bytes and from a stream (M2-Q20); the
   boundary differs and is never asserted. Tasks 68 and 70.
4. **`ws` and `standardwebhooks` never reach an SDK that does not need them**, and the root import never
   loads `ws` (MB-8; F21 acceptance 2). Tasks 77 and 80.
5. **A 1006 is produced by dropping the TCP connection** (RFC 6455 §7.4.1 forbids sending it), and a send
   made while reconnecting arrives on the second connection. Tasks 65 and 78.
6. **Timestamps 299 s and 301 s old** pass and fail with no clock hook in the SDK (MB-16). Task 81.
7. **No conformance traffic leaves localhost**, including WebSockets (MB-9). Tasks 65 and 85.

## Task index

| Task | Lane | Title | Gates |
|---|---|---|---|
| 60 | 0a | Evidence, research and spec amendments (wiki only) | M2-Q19, Q20, Q24, Q25 |
| 61 | 0b | Splits: `type-reference.service.ts`, `resource-mapping.service.ts` (R33) | — |
| 62 | 0c | `ws`, `@types/ws`, `standardwebhooks` as conformance devDependencies (D78) | — |
| 63 | H | Chunked responses, the stream end, `consumeStream` | — |
| 64 | H | Request bytes and multipart parts, `binary`, file arguments, `downloadToFile` | MB-10, MB-11, MB-17 |
| 65 | H | The scripted WebSocket server, the `ws` guard, `webSocketSession` | MB-9 |
| 66 | H | Call shapes: unwrap and WebSocket entries, signing directives, `missing` | MB-16 |
| 67 | U | F15 model: file type, encodings, response kinds, diagnostics, media choice, multipart settings | M2-Q21, Q22, Q44; MB-2–MB-5 |
| 68 | U | F15 runtime: uploads, `toFile`, shims, binary and text bodies and responses | M2-Q19, Q20, Q21 |
| 69 | U | F15 writer: `Uploadable`, multipart calls, binary and text, refusals lifted | M2-Q22; MB-3 |
| 70 | U | F15 fixtures, scenarios, parity and status | M2-Q19, Q20 |
| 71 | S | F14 model: streaming methods, the handler list, the checks | M2-Q41; MB-1, MB-7 |
| 72 | S | F14 runtime: `Stream`, the SSE parser, decoders, the handler template | M2-Q23, Q41 |
| 73 | S | F14 writer: overloads, split params, JSONL, handler fills | M2-Q23; MB-1 |
| 74 | S | F14 SSE/JSONL fixtures, scenarios, parity and status | M2-Q41 |
| 75 | W | WebSocket model and checks | M2-Q24; MB-6, MB-7, MB-13 |
| 76 | W | WebSocket runtime: connection, reconnect, queue, Node and browser sockets | M2-Q24; MB-8 |
| 77 | W | WebSocket writer and the conditional `ws` peer | MB-6, MB-8 |
| 78 | W | WebSocket fixture and scenarios (`f14-acceptance-5`) | M2-Q24 |
| 79 | K | Webhook-unwrap model and checks | M2-Q25; MB-13 |
| 80 | K | Webhook runtime and writer, the conditional `standardwebhooks` dependency | M2-Q25; MB-12, MB-16 |
| 81 | K | Webhook fixture and scenarios (`f17-acceptance-1..5`) | MB-16 |
| 82 | F | `targets.*.skip` for every target, `Config/TargetDependencyMissing`, `f20-acceptance-6` | — |
| 83 | F | `stainlex conformance`: the command, patterns, report, row audit | MB-14 |
| 84 | F | The runtime-matrix runner and the Node 22 and Bun runs | MB-15 (installs approved, D72) |
| 85 | F | `f20-acceptance-2`, `f20-acceptance-5` and the coverage assertions | — |
| 86 | — | Close: trackers, status notes, pending work, parity amendments | — |
| 87 | — | Close: the M2b proof run | — |
| 88 | — | Close: the benchmark re-run (controller-run when ≥ 9 GB RAM is free) | — |

## Self-review

- **Coverage of design §4.3.** Step 0: 60 (evidence, M2-Q24 research), 61 (split). Step 1: 63–66. Step 2
  (F15): 67–70. Step 3 (F14 SSE/JSONL): 71–74. Step 4 (WebSockets): 75–78. Step 5 (F17): 79–81. Step 6
  (F20): 82–85. Step 7: 86–88.
- **Acceptance.** `f15-acceptance-1..5` (70; 3 is the TS half, 4 as amended by M2-Q20, 5 by MB-17);
  `f14-acceptance-1..4` (74), `-5` (78); `f17-acceptance-1..5` (81; 5 also a writer test in 80);
  F20 acceptance 1 (83 audit, 85 assertions, 87 CLI run), 2 (85), 5 (85), 6 (82). F20 acceptance 3 and 4
  are not M2 (no Ruby or Go).
- **Appendix §C rows.** F15 model (67), runtime (68), writer (69), scenarios (70). F14 model (71, 75),
  runtime (72, 76), writer (73, 77), scenarios (74, 78). F17 model (79), runtime and writer (80),
  scenarios (81). F20 CLI, `TargetDependencyMissing`, skip, audit and acceptance (82–85).
- **Appendix §D M2b rows**: all four F15 rows and the F14 acceptance 5 row are task 60's, with MB-6's F14
  note and, if M2-Q25's read differs, the F17 TS surface. Status notes: 70 (F15), 74 and 78 (F14), 81
  (F17), 86 (F20, F42).
- **Parity.** Task 69 retires `refuse.multipart-request-body` and `refuse.binary-response` and promotes
  `wire.beta.files.upload.multipart` and `.download.binary` to `m2b`; task 73 retires
  `refuse.jsonl-response` and `refuse.streaming-config` and promotes `wire.messages.batches.results.jsonl`
  and `wire.messages.create.streaming`. Each retirement removes one passing case; a promotion moves
  nothing: from M2a's final **43 passed, 3 skipped** (protocol task 57, as reconciled 2026-11-06) to 41 / 3
  after task 69 and **39 passed, 3 skipped** after task 73. Task 87 records it.
- **Benchmark.** F15 and F14 free the `nonJsonRequestBody` (except 5 NDJSON), `nonJsonResponse` and
  `excludedMediaType` rows of recon B §1: the M2b bound ≤ 100 (task 88).
- **Type consistency.** `ArrayFormat` (protocol 47) is reused by `IMultipartSettingsModel`;
  `ResponseKind` is set by 67 and read by 69, 71 and 73; `IStreamingHandlerModel` by 71, 72 (template) and
  73; `IWebSocketMethodModel` by 75–77 and the name map; `IWebhookUnwrapMethodModel` by 79, 80 and the
  name map; `IDriverRunRequest.executable` by 84.
- **Names to confirm** are on [part 3](m2b-capabilities-plan-tasks-3-v1.md#names-to-confirm).
