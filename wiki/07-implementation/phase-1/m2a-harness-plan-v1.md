---
title: M2a harness plan (v1) — tasks 10–19
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a Runtime Foundation — Conformance Harness Implementation Plan (tasks 10–19)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one commit on the local branch `m2a-runtime`. Never push.
>
> **Order.** This is M2a step 2a ([M2 design](m2-design-v1.md) §4.2). It opens lane 1 after the
> [foundation plan](m2a-foundation-plan-v1.md) (tasks 1–9), and the [client plan](m2a-client-plan-v1.md)
> follows it on the same lane; the [M2a execution order](m2a-foundation-plan-v1.md#m2a-execution-order)
> table is the one schedule. Every task in the client and [protocol plan](m2a-protocol-plan-v1.md) that
> writes a scenario starts after Task 19.

**Goal:** Build the minimal F20 conformance harness for **stainlex**, the open-source SDK generator with
the full functionality of Stainless and native `stainless.yml` migration. The harness is
`@stainlex/conformance`, a data-only scenario format with neutral names (D77), a scripted `node:http`
server, the `IConformanceDriver` port with the TypeScript driver emitted by the TypeScript writer, and
core's `runConformance`. Fixtures are built into `packages/conformance/.fixtures/` (D78). One smoke
scenario passes on Node 24 through a vitest e2e entry. There is no CLI yet (M2b).

**Architecture:** `@stainlex/conformance` sits below core ([architecture v2](../architecture-v2.md)) and
depends on `source-positions`, `diagnostics`, `writer-kit` and `config` (for `JsonValue` only). It
declares three ports: `IScriptedServer` (adapter `node.scripted-server.ts`), `IDriverRunner` (bound by
core to `ChildProcessService`) and `IMonotonicClock`. Writer-kit gains `IConformanceDriver`, so the
TypeScript target ships its driver without importing conformance (D69). Core composes the run: it builds
each fixture through the real pipeline, writes and compiles the driver beside it, and hands each scenario
to `ScenarioRunService`.

**Tech Stack:** Node 24, TypeScript strict, pnpm 11, Vitest, Ajv 8, `yaml` 2.9.1 through
`@stainlex/source-positions`. No new third-party dependency: `ws` and `standardwebhooks` arrive in M2b
(D78).

**Spec:** [M2 design](m2-design-v1.md) §5.2, §4.2 step 2a, §11; [appendix](m2-design-appendix-v1.md) §B
(names) and §C (F20 row); D60, D68, D69, D70, D77 and D78 in the
[M2 decision log](../../06-decisions/decision-log-phase-1-m2.md); [F20](../../02-spec/f20-target-contract.md);
recon A §F20.4 (`.superpowers/sdd/m2-recon-a.md`).

## Decisions this plan waits on

None open. The harness rests on decided rulings only: D68 (jitter bands, not exact `U`), D69 (driver port
in writer-kit), D70 (localhost layers, workspace `tsc`, Node child), D77 (neutral names) and D78 (fixture
location and dependencies). No task carries a gate.

## Cross-plan assumptions (for the controller to reconcile)

1. **The foundation plan lands first.** Its tasks change what Tasks 16 and 18 build on.
   - **Task 3** splits `createStainlexCore` to 48 lines or fewer, leaving room for the `runConformance`
     wiring, and splits `createTypescriptModule`.
   - **Task 5 (M17)** changes the module to `createTypescriptModule(modelNamingService)`, and
     `ITypescriptModule` gains `typeScriptNamingService`. Task 16 builds the driver from that shared naming
     service.
   - **Task 6** adds `ChildProcessService.launch()` and makes `CheckCommandUnavailableException` a
     `DomainException`. Task 18 binds `IDriverRunner` to the same service's `run()`, so there is no third
     spawn path (foundation assumption 5). It adds `isEnvironmentIsolated` to `run()`'s request only.
2. **This plan owns the three placement rows** `*.scripted-server.ts`, `*.conformance-driver.ts` and
   `*.driver-runner.ts`, the `IDriverRunner` binding note, and their dated code-conventions §1 append (design
   §5.1, amendments row 3), as foundation assumption 4 agrees. Foundation task 1 makes the architecture and
   §0 amendments, and foundation task 3 makes the §1 module row.
3. **`@stainlex/config` is a fourth dependency** of `@stainlex/conformance`, beyond design §5.2's three,
   for `JsonValue`. Writer-kit already reaches it through `sdk-model`. The alternative is a parallel JSON
   type, which the conventions forbid.
4. **Runtime surface the driver relies on**, which client-plan step 2b keeps:
   - the default export of `src/index.ts` is the client class, built with `new Client(options)`;
   - the error class names `APIError`, `APIUserAbortError`, `APIConnectionError` and
     `APIConnectionTimeoutError`, and `status` on `APIError`;
   - `AbstractPage`'s `hasNextPage()`, `getNextPage()`, `getPaginatedItems()` and async iteration;
   - `APIPromise.withResponse()` (F18-a).

   The driver touches no `internal/*` path. Client plan CP3 accepts this. The first end-to-end scenario in
   `withResponse` mode is client task 23 (F18-a), after client task 22's `APIPromise`. Until then, that
   mode is covered by the driver's unit spec only.
5. **Later plans add scenarios, fixtures and format extensions** as [Adding a scenario](#adding-a-scenario)
   says; its [format extensions](#format-extensions-made-by-later-tasks) table lists every extension and its
   owning task, and its [fixture list](#m2a-fixtures) every fixture. A constructor throw becoming outcome
   kind `client` is Task 14's, not a later extension. The M2b actions (`chunks`, `binary`, `echoMultipart`,
   WebSocket) and the `consumeStream` mode are M2b's.
6. **F16's `requestID` needs no harness change.** The driver already reports it, and `IExpectedError`
   matches it. F16's error class does need one: `IExpectedError.errorClass`, added by client task 31.
7. **Departures from the design wording**, each a builder's call to confirm:
   - `IConformanceDriver` gains `compileCommand`. A run command alone cannot express the compile step,
     which runs once per fixture.
   - The driver writes its report to a file, not to stdout, because `ChildProcessService` keeps only a
     capped tail (its own doc says so).
   - `refuse` means "close without answering" (FIN after the request head). A route action cannot refuse
     a connection it has already accepted.
   - The scenario schema compiles through `ajv.compile<IScenario>()`. `JSONSchemaType` cannot express the
     matcher unions, as `stainless-config.schema.ts:64` records for the config.

## Global Constraints

All of the [config plan's Global Constraints](m1a-config-plan-v1.md#global-constraints) still bind, plus:
- **TDD.** Every step 1 is a failing test with the exact assertion named. One local commit per task, with a
  conventional message and no attribution trailer. Never push, never `--no-verify`.
- **Budgets.** 300 counted lines per file, 60 per function, complexity 8, 4 parameters, tests ≤ 800 lines.
  No `any`, no inline object types, `I`-prefixed interfaces in `interfaces/`, detailed JSDoc on every new
  export. Each package builds its services in its `*.module.ts`.
- **Localhost only (P8, D70).** No test or scenario reaches beyond `127.0.0.1`. A failing guard is a test
  failure, never a skip.
- **Measured, never slept against (D68).** Gaps are compared from the server's monotonic stamps against the
  bands below. No assertion depends on a wall-clock sleep.
- **No Stainless behaviour is defined here.** The harness asserts what scenarios state; every expected
  value comes from the feature plan that owns it.
- Unchanged gates: `pnpm test:parity` stays 42 passed and 2 skipped (the harness changes no generated SDK
  file); `pnpm check` exit 0; `python tools/verify-wiki.py` PASS.

## Review Focus

1. **Error-kind order.** An `APIConnectionTimeoutError` is reported as `timeout`, never `connection`
   (it extends it). An `APIUserAbortError` is `abort`, never `status`. Task 14.
2. **A fresh connection per attempt.** Every scripted response carries `connection: close`, so
   `503, 503, 200` records exactly three requests with three distinct `connectionIndex` values. Task 11.
3. **The localhost guard.**
   - A call whose client resolves to `http://example.com` is refused by the driver's `fetch` guard and
     reported in `refusedOrigins`, and the scenario fails.
   - The child's environment has no `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` or `NODE_OPTIONS`.
   - Tasks 14 and 18.
4. **A rerun needs no cleanup.** A second `runConformance` in the same checkout passes. The SDK sits alone in
   `sdk/`, so the output writer's ownership check holds, and `conformance/` and `build/` are recreated.
   Task 18.
5. **The name map reuses the writer's naming.** `messages.count_tokens` maps to the member path
   `['messages', 'countTokens']`, and a path parameter `account_id` is positional. Both come from
   `ResourceLayoutService` and `TypeScriptNamingService`, never from re-casing. Task 16.
6. **A hung route never hangs the run.** `stop()` resolves within 1 s with a `hang` socket open. Task 12.

## The scenario format

This is the contract the client and protocol plans write against. Shorthand as in the config plan:
`a, b: T` means each field has type `T`; `?` marks a key a YAML file may leave out. Every enum is a string
enum whose values equal its member names. All files live in `packages/conformance/src/`.

**Enums** (`enums/`)
- `ContractRow`: `client`, `authentication`, `retries`, `timeouts`, `idempotency`, `pagination`, `streaming`,
  `uploads`, `errors`, `webhooks`, `escapeHatches`, `serialisation`, `harness`. These are the twelve
  F20 contract rows, plus `harness` for the harness's own checks. The M2b coverage audit counts every row
  except `harness`.
- `CallMode`: `await`, `iterateAll`, `pages`, `abortAfterMs`, `concurrent`, `withResponse` (M2a).
  `consumeStream` is M2b.
- `ScriptedAction`: `respond`, `delayHeaders`, `hang`, `resetSocket`, `refuse` (M2a). `chunks`, `binary`
  and `echoMultipart` are M2b.
- `ErrorKind`: `connection`, `timeout`, `abort`, `status`, `client`.
- `RequestOrder`: `arrival`, `any`.
- `GapKind`: `backoff`, `directed`.

**Interfaces** (`interfaces/i-*.ts`; `JsonValue` comes from `@stainlex/config`)

```
IScenario            { fixture: string; description: string; client: IScenarioClient;
                       routes: IScriptedRoute[]; calls: IScenarioCall[]; expect: IScenarioExpectation;
                       divergences: IDivergence[] }
IScenarioClient      { options?: Record<string, JsonValue>; env?: Record<string, string> }
IScriptedRoute       { method: string; path: string; responses: IScriptedResponse[] }
IScriptedResponse    { action: ScriptedAction; status?: number; headers?: Record<string, string>;
                       body?: JsonValue; rawBody?: string; delayMs?: number }
IScenarioCall        { target: string; args?: Record<string, JsonValue>;
                       requestOptions?: Record<string, JsonValue>; mode: CallMode;
                       abortAfterMs?: number; concurrency?: number }
IScenarioExpectation { requests: IExpectedRequest[]; requestOrder?: RequestOrder; gaps?: IExpectedGap[];
                       outcomes: IScenarioOutcome[]; origins?: string[] }
IExpectedRequest     { method: string; path: string; rawQuery?: string;
                       query?: Record<string, IValueMatcher>; headers?: Record<string, IValueMatcher>;
                       body?: IExpectedBody }
IValueMatcher        { equals?: string; present?: true; absent?: true; sameAs?: number; pattern?: string }
IExpectedBody        { json?: JsonValue; text?: string; empty?: true }
IExpectedGap         { from, to: number; kind: GapKind; baseMs: number }
IScenarioOutcome     { result?: JsonValue; error?: IExpectedError; response?: IExpectedResponse;
                       runs?: IScenarioOutcome[] }
IExpectedError       { kind: ErrorKind; status?: number; requestID?: string }
IExpectedResponse    { status: number; headers?: Record<string, IValueMatcher> }
IDivergence          { target: string; editions: string[]; expect: IScenarioExpectation }
ILoadedScenario      { row: ContractRow; id: string; path: string; scenario: IScenario }
```

**Rules the loader enforces**, each failing with `ScenarioInvalidException` at `<path>:<line>:<column>`:
- **Paths and ids.**
  - A scenario lives at `scenarios/<row>/<id>.yml`, where `<row>` is a `ContractRow` value.
  - `<id>` matches `^[a-z0-9]+(?:-[a-z0-9]+)*$` and is unique across every row.
  - There is no `id` key: the file name is the id.
  - `fixture` names a directory `fixtures/<fixture>/` that holds `stainless.yml`.
- **Neutral names (D77).**
  - `calls[].target` is the config path, joined with dots: resource keys, then the method key, for example
    `accounts.retrieve` or `cards.transactions.list`. A client-level method is its key alone.
  - `args` keys are parameter wire names. `client.options` and `requestOptions` keys are config spellings:
    an option under `client_settings.opts`, or a built-in name from Task 16's tables (`api_key`,
    `max_retries`, `base_url`, `idempotency_key`).
  - Header names in matchers are lower case.
- **Responses.**
  - `respond` needs `status`, and `delayHeaders` needs `status` and `delayMs`. `hang`, `resetSocket` and
    `refuse` take no other key.
  - `body` (serialised as JSON, with `content-type: application/json` unless `headers` sets one) and
    `rawBody` (sent as is) are mutually exclusive.
  - The responses of a route are consumed in order, one per request.
- **Calls.** `abortAfterMs` is required exactly when `mode: abortAfterMs`. `concurrency` (2 or more) is
  required exactly when `mode: concurrent`.
- **Matchers.**
  - Each `IValueMatcher` has exactly one key, and each `IExpectedBody` exactly one.
  - `sameAs: n` means "equal to the same header, or query parameter, of recorded request `n`". The index
    is 0-based in arrival order.
  - *(Added 2026-11-06, Task 13 fix round 1.)* `sameAs` passes when both requests lack the name, so it
    does not imply presence: pin request `n` with `present` or `pattern`.
  - `pattern` is an ECMAScript regular expression, anchored by the author.
  - Query matchers apply to `URLSearchParams.getAll(name)`:
    - `present` means at least one value, and `absent` means none;
    - `equals` and `pattern` need exactly one value;
    - `sameAs` compares the whole list.
  - `rawQuery` is the exact text after `?` (an empty string means no query).
- **Indices.**
  - `outcomes` has one entry per call, in call order.
  - Every `sameAs` and every gap index is below `requests.length`.
  - `runs` appears exactly when its call is `concurrent`, with `concurrency` entries.
  - `response` appears only for `withResponse`.
- **Outcomes.**
  - `result` is deep-equal JSON:
    - `await` gives the parsed data;
    - `iterateAll` gives the item array;
    - `pages` gives one item array per page, following `hasNextPage()` and `getNextPage()`;
    - `withResponse` gives `data`.
  - An error matches on `kind`, plus `status` and `requestID` when they are given. A TypeScript class name
    is shape (F20 policy rule 5) and is never compared. Client task 31 adds a neutral `errorClass`.
  - When the client constructor throws, no call runs, and every outcome is that error. A `<Client>Error`
    has kind `client`.
- **Requests.** The recorded log must match `requests` one for one: same count, in arrival order, or
  matched one-to-one when `requestOrder: any`. Headers and query keys that are not listed are not
  checked. An unmatched request (answered `599`) always fails the scenario.
- **Gaps.** A gap is `receivedAtMs[to] − receivedAtMs[from]`. For `backoff` it must fall in
  `[0.75·baseMs − 25, baseMs + 250]`; for `directed`, in `[baseMs − 25, baseMs + 250]`. The constants
  `gapToleranceBelowMs = 25`, `gapToleranceAboveMs = 250` and `backoffJitterFloor = 0.75` are in
  `constants/gap-tolerance.constant.ts`.
- **Origins.** `origins` lists, in first-use order, the origins the driver saw before rewriting them, for
  example `https://sandbox.conformance.invalid`.
- **Divergences.** `divergences` is validated in M2a and must not name the target being run. Selecting a
  divergence by edition lands with the first target that has one (F20 policy rule 2).

**Smoke scenario** (`scenarios/harness/harness-smoke-1.yml`, Task 19):

```yaml
fixture: basic
description: One GET through the generated client returns the parsed body.
client: { options: { api_key: test-key } }
routes:
  - method: GET
    path: /accounts/acc_1
    responses: [{ action: respond, status: 200, body: { id: acc_1, name: Jane } }]
calls: [{ target: accounts.retrieve, args: { account_id: acc_1 }, mode: await }]
expect:
  requests:
    - method: GET
      path: /accounts/acc_1
      rawQuery: ''
      headers: { authorization: { equals: Bearer test-key } }
      body: { empty: true }
  outcomes: [{ result: { id: acc_1, name: Jane } }]
  origins: [https://api.conformance.invalid]
divergences: []
```

### Adding a scenario

1. **Write the file.** Add `packages/conformance/scenarios/<row>/<id>.yml`.
   - Name an acceptance scenario `<feature>-acceptance-<n>` (`f12-acceptance-2`) and any other
     `<feature>-<topic>` (`f16-status-404`).
   - A scenario has one fixture and one client set-up. An acceptance criterion that needs two is split
     into parts `<feature>-acceptance-<n>-a`, `-b` (and so on), which match the id pattern. The criterion is
     counted once, when every part passes (protocol X7; protocol task 57's coverage assertion).
   - Use an existing fixture if it has the methods and options you need.
2. **Add a fixture only when none fits.**
   - Create `packages/conformance/fixtures/<name>/openapi.yml`, `stainless.yml` and
     `.stainless/workspace.json`, with `targets.typescript.output_path` set to
     `../../../.fixtures/<name>/sdk`.
   - Every `environments` URL uses a `*.conformance.invalid` host.
3. **Run the suite.** `pnpm test:e2e` runs every scenario through `test/e2e/m2a-conformance.e2e.spec.ts`,
   one `it` per id, with no edit to the spec, the driver or core. To run one, use
   `vitest run --project e2e -t <id>`.
4. **When the format cannot say it**, a new `CallMode`, `ScriptedAction`, field or neutral built-in name
   is a harness change. Extend the enum, the schema, the server or driver template, and the tables in Task
   16, with a test, in the feature's own task, citing the harness task it extends. F20 acceptance 5 classes
   that as an adapter change. Add the extension to the table below.

#### Format extensions made by later tasks

| Extension | Owning task | Extends harness tasks |
|---|---|---|
| `IExpectedError.message?: IValueMatcher`; the loader rejects `sameAs` on it (no recorded request has a message) | client 27 | 10, 13, 14 |
| `IExpectedError.errorClass?: string`, neutral class keys mapped by the TS driver (F16 acceptance 1) | client 31 | 13, 14 |
| Verb-helper targets (`get`, `post`, `put`, `patch`, `delete` with `args {path, body, query}`) | client 33 | 14, 16 |
| `IScenarioClient.captureLogs`, `IDriverReport.logs`, `IScenarioExpectation.logs`, built-in client name `log_level` | client 34 | 13, 14, 16 |
| `IScenarioCall.waitMs?: number`, the wait before a call (M2-Q35) | protocol 46 | 10, 15 |

#### M2a fixtures

Every fixture is `fixtures/<name>/{openapi.yml, stainless.yml, .stainless/workspace.json}` (step 2). M2a
adds **nine**, more than the design's estimate of about six; the extra three come from criteria that need a
second configuration (split `-a`/`-b` scenarios). This is the one list; other plans reference it.

| Fixture | Owning task | Purpose |
|---|---|---|
| `basic` | harness 19 | Smoke; F18-a (client 23) |
| `client-core` | client 27 (extended in 30) | F10 options, environments, resource headers; F12 and F16 scenarios |
| `client-quiet` | client 32 | `client-core` with `omit_stainless_headers: true` (F18 acceptance 5-b) |
| `auth-legacy` | protocol 46 | F11 under edition `2025-10-08` |
| `auth` | protocol 46 | F11 under edition `2026-01-30`: per-endpoint, query key, OAuth2 |
| `serialisation` | protocol 52 | F19 under the default query formats |
| `serialisation-repeat-dots` | protocol 52 | F19 under `repeat` and `dots` |
| `pagination` | protocol 55 | F13: every scheme kind |
| `pagination-single` | protocol 55 | F13 acceptance 5: one scheme, no `paginated` key |

**Appended 2026-11-07 (M2b task 63): the M2b format extensions and fixtures.** These rows join the two
tables above from the [M2b capabilities plan](m2b-capabilities-plan-v1.md#m2b-format-extensions-and-fixtures).
Tasks 64–66 add their extension rows to this block.

| Extension | Owning task | Extends harness tasks |
|---|---|---|
| `ScriptedAction.chunks` (needs `status` and `chunks`; no `body`, `rawBody` or `delayMs`); `IScriptedResponse.chunks?: string[]`, `chunkDelayMs?` (default 0; both only on `chunks`); recorded `responseEnd: ResponseEnd \| null` (`finished`, `closedByClient`; `null` for every other action) and `chunksWritten`; `IExpectedRequest.responseEnd?` | M2b 63 | 10, 11, 13 |
| `CallMode.consumeStream`; `IScenarioCall.breakAfter?: number` (1 or more, only on `consumeStream`; a harness choice, not Stainless behaviour) | M2b 63 | 10, 15 |

| Fixture | Owning task | Purpose |
|---|---|---|
| `uploads` | M2b 70 | Multipart upload with a file, `tags` and a nested object; binary download; binary and text request bodies; a text response; a form-urlencoded body |
| `uploads-repeat` | M2b 70 | `multipart_settings.array_format: repeat` (F15 acceptance 2) |
| `streaming` | M2b 74 | F14 acceptance 1's exact handler list; dual-mode SSE `messages.create`; JSONL with a `streaming` block |
| `streaming-handlers` | M2b 74 | `done`, `error`, `break`, `continue` and `yield` on distinct triggers, no fallthrough (unmatched skip) |
| `streaming-default` | M2b 74 | No `on_event` (M2-Q41 default); an always-streaming method; JSONL without `streaming` (MB-1) |
| `websocket` | M2b 78 | One `websocket` method with client and server event unions |
| `webhooks` | M2b 81 | Synthetic OpenAPI 3.1 `webhooks`; `unwrap` (base64 key), `unwrap_raw` (`utf-8`), `unsafe_unwrap` (`null`) |

**Appended 2026-11-07 (M2b task 64): request bytes, multipart parts, `binary`, file arguments and
`downloadToFile`.** These rows extend the task 63 block above (MB-10, MB-11, MB-17).

| Extension | Owning task | Extends harness tasks |
|---|---|---|
| The byte cycle: byte `i` is `i mod 251`, declared once in `byte-cycle.constant.ts` (`createByteCycle`, `hashByteCycle`) | M2b 64 | 10, 11, 13, 17 |
| Recorded `bodySize`, `bodySha256` (the SHA-256 of no bytes until the body is read) and `parts: IRecordedPart[] \| null`. Parts come from `Request.formData()`, for `multipart/form-data` only, in wire order. `null` is recorded for another content type and for a multipart body that does not parse. A text part has `filename` and `contentType` `null` and its `text`; a file part has `text: null`. Bodies are read by `RequestBodyService` | M2b 64 | 11 |
| `IExpectedBody.multipart?: IExpectedPart[]` and `bytes?: IExpectedBytes` (`byteCycleSize`). `multipart` checks the count, then each part in order. A part's `filename` and `contentType` matchers allow no `sameAs`, and their patterns are compiled at load. `bytes` compares the size, then the hash. Bodies are compared by `RequestBodyComparisonService` | M2b 64 | 10, 13 |
| `ScriptedAction.binary` with `IScriptedBinary { size, chunkSize, hangAfterBytes? }`. It needs `status` and `binary`, takes no `body`, `rawBody` or `delayMs`, and no other action takes `binary`. It writes the byte cycle in `chunkSize` pieces and honours `drain`. With `hangAfterBytes` it stops there and never ends, and `settle` does not wait for it. `ScriptedResponseWriterService` writes the `respond` and `binary` answers | M2b 64 | 10, 11, 12 |
| `$file` arguments (`IFileArgument { name, type?, size, source: FileSource }`, `FileSource { path, bytes, stream }`), checked on top-level `args` values. `name` is one path segment, never `.` or `..`. `ScenarioRunService` writes the byte cycle to `runs/<key>/files/<name>` and passes the driver `{ $file: { path, name, type, source } }`. `runsDirectoryName` and `filesDirectoryName` are now conformance constants, which core reads | M2b 64 | 10, 17, 18 |
| `CallMode.downloadToFile`; `IScenarioCall.readBytes?` (1 or more, only on `downloadToFile`; a harness choice). The driver pipes the `Response` body to `runs/<key>/download.bin`. With `readBytes` it stops there and aborts the call's signal. It reports `{ bytesWritten, sha256 }` of the file. File arguments are opened per invocation; `toFile` is read from the SDK's module object, and a `bytes` or `stream` argument with no `toFile` is a fault | M2b 64 | 14, 15 |

**Appended 2026-11-07 (M2b task 64, fix round 1).** These are corrections to the task 64 rows above.
- **File arguments.**
  - A `$file` is valid only as a top-level `args` value. One deeper in a value is refused at load, at its `$file` node.
  - The driver opens only argument-level values: positional values and the params object's own members.
  - File names are unique without regard to case.
  - The harness types the driver's value as `IDriverFileArgument` and `IDriverFileArgumentValue`, and the template's drift check mirrors both.
- **`binary`.**
  - `hangAfterBytes` must be below `size`.
  - No `content-length` is added. Node frames the body with chunked encoding.
  - When `stop` drops a hanging socket mid-body, undici's `fetch` reports a clean end of a `connection: close` message. With a scripted `content-length` it rejects with `terminated` instead. So a scenario that needs the truncation detected scripts that header.
- **Timing.** `abortAfterMs` now starts once the file arguments are open.
- **Names.** `RequestBodyService` is now `RequestBodyReaderService`, and the template's `ICallEnvironment` is now `ICallContext`. Both names are still unconfirmed.

**Appended 2026-11-07 (M2b task 65): the scripted WebSocket server, the `ws` guard and `webSocketSession` (MB-9).**

| Extension | Owning task | Extends harness tasks |
|---|---|---|
| `IWebSocketStep { send?, receive?, waitMs?, close?, terminate? }`, exactly one key. Server steps take `send`, `receive`, `close` and `terminate`; client steps take `send`, `receive`, `waitMs` and `close`; the other side's key is refused at load. `close` must be a code `ws` can send (1000–1003, 1007–1014, 3000–4999), a harness choice `ScriptedAction.webSocket` with `IScriptedResponse.webSocket`; it takes no status, header or body key, and no other action takes `webSocket`. A `GET` with `Upgrade: websocket` takes the route's next response: `webSocket` is accepted through a `WebSocketServer({ noServer: true })` per server start (`ScriptedWebSocketService`); anything else, or no route, is answered 599 and recorded unmatched. A plain request that draws `webSocket` is answered 599 and recorded unmatched. `receive: n` counts on from the messages already received. `settle` waits for accepted sockets to close (`pendingChunkResponses` is now `pendingResponseEnds`); `stop` terminates them `IRecordedRequest.webSocketMessages: JsonValue[] \| null` (each message parsed as JSON, else kept as text) and `closeCode: number \| null` (1006 for no close frame); `IExpectedRequest.webSocketMessages?`, compared exactly | M2b 65 | 10, 11, 12, 13 |
| `CallMode.webSocketSession`; `IScenarioCall.session?`, required exactly on that mode. The driver reads `webSocketEntry` from the method's name-map entry through a guard (task 66 types it), imports `build/sdk/src/<modulePath>` dynamically (a missing entry, module or class is a fault), builds the class with the client and the mapped request options, takes its iterator at once, runs the steps, then reads on to the `close` item. `receive` counts `message` items, `reconnects` counts `reconnected` items. Result `{ received, closeCode, reconnects }`. `reconnect: continue` passes `{ onReconnecting: () => undefined }`, because task 76's runtime has no `true` result; any other value is a fault. The TS name map gains the request option `reconnect` The `ws` guard (`ws-guard.ts`): before the SDK is imported, `ws` is resolved from `build/sdk` and its module-cache exports become a subclass of `WebSocket` that rewrites a `*.conformance.invalid` host to the server (`ws:` for `http:`) and throws on any other origin, recording it in `refusedOrigins`. `ws`'s own members are copied onto the subclass, whose `WebSocket` names itself, because `import * as WS` copies only own members. Nothing is installed when `ws` does not resolve | M2b 65 | 14, 15, 16 |

## Tasks

The task bodies are on two pages, split out for the page budget: [tasks 10–14](m2a-harness-plan-tasks-v1.md)
and [tasks 15–19](m2a-harness-plan-tasks-2-v1.md).

| Task | Builds | Produces for other plans |
|---|---|---|
| 10 | The package, the format's enums, interfaces and schema, and `ScenarioLoaderService` | The scenario format |
| 11 | `NodeScriptedServer`: routing, `respond`, `delayHeaders`, the log, 599 | `IScriptedServer` |
| 12 | `hang`, `resetSocket`, `refuse`; a stop that never hangs | The M2a actions |
| 13 | `RequestLogComparisonService` and the driver report schema | The matchers and gap bands |
| 14 | Writer-kit's `IConformanceDriver`, and the TS driver template's `await` mode, guard and error kinds | `IConformanceDriver`, `IToolCommand` |
| 15 | The `iterateAll`, `pages`, `abortAfterMs`, `concurrent` and `withResponse` modes | The M2a modes |
| 16 | `TypeScriptConformanceDriver` and its name map. **Note (2026-11-06, Task 14 review):** the emitted `conformance/tsconfig.json` states `module: commonjs` and `moduleResolution: node` itself rather than inheriting them from `../sdk/tsconfig.json`, and `build/package.json` stays `{"type":"commonjs"}`; the `files()` spec asserts both, because the driver's `__dirname` and its extensionless `await import(...)` need the CommonJS emit | The neutral-name tables |
| 17 | `IDriverRunner` and `ScenarioRunService`. **Note (2026-11-06, Task 14 review):** when `IDriverInput` lands, add its row to the template's drift check, `packages/targets/typescript/conformance/src/mirrored-types/mirrored-types.spec.ts`: the source `IDriverInput` must be assignable to the template's | — |
| 18 | Core's `runConformance`, the isolated environment, `buildWithModel` | `IStainlexCore.runConformance` |
| 19 | The `basic` fixture, `harness-smoke-1` and `test/e2e/m2a-conformance.e2e.spec.ts`; the plan-end gates | The e2e entry every scenario runs through |

## Names to confirm

These go beyond [appendix §B](m2-design-appendix-v1.md#b-names-to-confirm), which already proposes the
ports, adapters, services, `ErrorKind`, `IConformanceNameMap` and six scenario interfaces. All of them are
suggest-and-confirm.

| Kind | Proposed | Task |
|---|---|---|
| Enums | `ContractRow`, `CallMode`, `ScriptedAction`, `RequestOrder`, `GapKind` | 10 |
| Format | `IScenarioClient`, `IScriptedRoute`, `IScenarioExpectation`, `IValueMatcher`, `IExpectedBody`, `IExpectedGap`, `IExpectedError`, `IExpectedResponse`, `ILoadedScenario`; `ScenarioInvalidException` | 10 |
| Server | `IMonotonicClock`, `PerformanceClock` (`performance.clock.ts`), `IScriptedServerHandle`, `IRecordedRequest` | 11 |
| Report | `IDriverReport`, `IDriverCallOutcome`, `IDriverError`, `IDriverResponse`; `OutcomeComparisonService` if split | 13 |
| Writer-kit | `IToolCommand`, `IConformanceDriver.compileCommand`, `IConformanceNamePair`, `IConformanceMethodName` | 14 |
| Template | `packages/targets/typescript/conformance/src/` (`driver.ts`, `fetch-guard.ts`, `call-runner.ts`) | 14 |
| TS driver | `TypeScriptConformanceDriver`, `conformance-option-names.constant.ts` | 16 |
| Run | `IDriverRunRequest`, `IDriverRunOutcome`, `IDriverInput`, `IScenarioRunContext`, `IScenarioResult` | 17 |
| Core | `ConformanceRunnerService`, `ChildProcessDriverRunner`, `IConformanceRequest`, `IConformanceReport`, `IBuildWithModel`, `buildWithModel`, `resolveIsolatedEnvironment`, `ConformanceFixtureBuildException`, `ConformanceDriverMissingException` | 18 |
| Data, e2e | fixture `basic`; `harness/harness-smoke-1`; `test/e2e/m2a-conformance.e2e.spec.ts` | 19 |

## Amendment, 2026-11-07 (M2a client task 27)

This amends "The scenario format"; the text above stays as written. Client task 27 extends harness tasks
13 and 14:
- `IExpectedError` gains `message?: IValueMatcher`, which checks the error's message as the one value of a
  value list (`equals`, `present`, `absent` or `pattern`). The schema refuses `sameAs` there, because it
  names a recorded request, which has no message.
- The loader compiles a message `pattern` as it compiles every other one, so a bad regular expression is
  refused at load, at its node.
- `OutcomeComparisonService` reports a mismatch as `call <n> error message: expected …, got '<message>'`.
- The first user is the `client` row: `f10-acceptance-2` (`{kind: client, message: {pattern:
  ACME_API_KEY}}`) and `f10-acceptance-4` (`{pattern: Ambiguous URL}`), against the new fixture
  `client-core`.
