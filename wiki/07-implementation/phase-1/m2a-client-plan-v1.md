---
title: M2a client plan (v1) — tasks 20–34
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a Runtime Foundation — Client Implementation Plan (tasks 20–34)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one commit on the local branch `m2a-runtime`. Never push.
>
> **Task bodies** are on [tasks, part 1](m2a-client-plan-tasks-v1.md) (20–25) and
> [part 2](m2a-client-plan-tasks-2-v1.md) (26–34). This page holds the constraints,
> the decisions and cross-plan assumptions, the slot table and the task index.

**Goal:** Converge the TypeScript SDK runtime of **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration, on the reference base-class shape, and
then build the client half of the runtime contract on it. That is M2 design §4.2 step 2b (the base-class
template with value slots, D71, plus the real `APIPromise`, F18-a, D65) and steps 3, 4, 5 and 7: F10
client options and environments, F12 retries, timeouts and idempotency, F16 errors, and the rest of F18.

**Architecture:** `runtime/src/client-base.ts` becomes a typed code template. It holds `BaseStainlexClient`,
`ClientOptions` and the request loop that today lives in `internal/request-options.ts` and
`internal/retry.ts`. The template type-checks in the runtime tree with stand-in code in its slots. It is
never shipped as a file of its own. `ClientBaseTemplateService` fills the slots from the SDK model and writes
the result at the top of the generated `src/client.ts`. `export class <Client> extends Base<Client>` follows
it and holds only the resources and the client's own methods. Every later task in this plan adds its
runtime behaviour to the template and its per-SDK values to a slot. No feature code is written into the
old `internal/` loop, so nothing is written twice (design §3 anti-goal).

**Tech Stack:** Node 24, TypeScript strict, pnpm 11, Vitest; the F20 minimal harness from the harness plan
(`m2a-harness-plan-v1.md`, tasks 10–19); no new dependency.

**Spec:** [M2 design v1](m2-design-v1.md) §4.2, §4.5, §5.1 and §6, and the
[appendix](m2-design-appendix-v1.md) §A (M2-Q13, Q14, Q15, Q37, Q42, Q45), §B, §C, §D and §E. Decisions
D60–D78 are in the [phase 1 decision log, M2](../../06-decisions/decision-log-phase-1-m2.md). Feature pages:
[F10](../../02-spec/f10-client-and-environments.md), [F12](../../02-spec/f12-retries-timeouts-idempotency.md),
[F16](../../02-spec/f16-errors.md) and [F18](../../02-spec/f18-escape-hatches.md). Evidence: recon A (F10,
F12, F16) and recon B (F18) in `.superpowers/sdd/`. The runtime-shape reference is Anthropic TS SDK 0.85.0
at `node_modules/@anthropic-ai/sdk/src/` (D61), cited as **AN**.

## Global Constraints

The [M1a config plan's Global Constraints](m1a-config-plan-v1.md#global-constraints) bind this plan, as they
bound M1b, with these changes and additions:
- **Budgets.** Production code: 300 counted lines per file, 60 per function, cyclomatic complexity 8, 4
  parameters. Tests: 800 lines. No `eslint-disable`. A file that would pass its cap is split in the task
  that grows it, and the task names the new file.
- **The runtime is SDK code** (code conventions §0, as the foundation plan amends it). The ESLint runtime
  block switches off the size rules and naming only. `no-explicit-any`, `no-unsafe-*`,
  `strict-boolean-expressions` and `no-floating-promises` still bind. AN's `as any` casts (`withOptions`,
  `fetchWithTimeout`, `requestAPIList`, `uuid4`) are re-implemented with typed forms. The behaviour is
  paraphrased and re-implemented. **No AN file is copied.** Anthropic-only content is never written:
  `anthropic-version`, `anthropic-dangerous-direct-browser-access`, `HUMAN_PROMPT`, `AI_PROMPT`,
  `_calculateNonstreamingTimeout`, `calculateNonstreamingTimeout`, the fifth `type` argument of `APIError`,
  and `defaultBaseURL` with `#baseURLOverridden`, which stainlex has no per-endpoint servers for.
- **Every AN behaviour this plan relies on is in the evidence rows** that the foundation plan records in
  `typescript-output-observed.md` (design §6, M2a row). A task that relies on an AN line the rows do not
  record adds a dated append for it in the same commit, paraphrased, citing the `src/` path and 0.85.0.
- **Stainless behaviour beats AN where a spec page pins it.** Where AN 0.85.0 differs from a contract
  that cites Stainless sources, the contract stands. The difference is recorded in the evidence append.
  The case known now is F12 contract 4. AN's `retryRequest` honours any server delay and falls through to
  `retry-after` when `retry-after-ms` is `0`. Stainlex keeps the 0–60 s bound, and honours `0`.
- **Behaviour-unchanged gate for step 2b** (tasks 20–22).
  - These stay green with no edits: the M1 e2e (`test/e2e/m1a-pipeline.e2e.spec.ts`,
    `m1b-real-apis.e2e.spec.ts`) and `pnpm test:parity` at 42 passed and 2 skipped.
  - The behaviour of every acceptance spec under `packages/targets/typescript/src/services/` stays the
    same. A spec that pins old text or old internals is rewritten in the same task, and the task names it:
    `fetchWithRetries`, `makeRequest`, the constructor text, and the synchronous `authHeaders()`.
- **Scenarios** are data in the harness plan's format ("The scenario format" on that page):
  `packages/conformance/scenarios/<ContractRow>/<id>.yml`, with neutral snake_case names (D77).
  - Acceptance scenarios are named `<feature>-acceptance-<n>`, and others `<feature>-<topic>`. An
    acceptance that needs two fixtures or two client set-ups is split into `-a` and `-b` parts, counted
    once when every part passes (harness "Adding a scenario" step 1; protocol X7).
  - They run through `test/e2e/m2a-conformance.e2e.spec.ts` (harness task 19). No acceptance is a
    vitest-only test (M2-Q3, D66).
  - Timing is asserted as `IExpectedGap` bands, never exactly. Exact-`U` checks stay in runtime unit specs,
    with `Math.random` stubbed (M2-Q5, D68).
- **Fixtures** for this plan live in `packages/conformance/fixtures/<name>/`, in the harness form
  (`openapi.yml`, `stainless.yml`, `.stainless/workspace.json`), with hosts under `*.conformance.invalid`.
  This plan creates `client-core` (task 27, then extended) and `client-quiet` (task 32); task 23 uses the
  harness's `basic`. The [harness fixture list](m2a-harness-plan-v1.md#m2a-fixtures) is the one list.
- **Parity.** A task that turns an M2 parity case green promotes it in the same commit (parity gate plan
  §3), using the mechanism in CP6. Promotion does not change the vitest count, because an expected
  failure already counts as passed.
- **Per plan end:** `pnpm check` exits 0; `pnpm test:parity` shows the tally in the self-review; `python
  tools/verify-wiki.py` reports PASS.

## Decisions this plan waits on

Each task is written against the recommendation. A task marked **Gate** changes only in the stated part if
the ruling goes the other way. Rows N1–N11 are not in the register. They are new, and they are listed for the
controller to number.

| Entry | Question | Recommendation the tasks use | Tasks |
|---|---|---|---|
| M2-Q13 | A config with no `environments` | `baseURL` or `<PREFIX>_BASE_URL` is required at construction, and its absence throws `<Client>Error`. The `noEnvironment` refusal is removed. Spec `servers[0]` is not used | 25 |
| M2-Q14 | F12 acceptance 6 cannot observe "60 s" | The sibling survives a 3 s delay. `X-Stainless-Timeout` is `60` against `2` | 30 |
| M2-Q15 | Request-ID header | Read `x-request-id` (UNCONFIRMED), from one runtime constant. Any AN parity comparison of the ID is `needsRealConfig` | 22, 23, 31 |
| M2-Q37 | `nullable: false` means required | Keep `isRequired = nullable !== true`. A ruling is recorded | 24 |
| M2-Q42 | `client_settings.response_headers` | Keep `Config/NotYetHonoured` and the D22 Warning | 34 |
| M2-Q45 | Written form of a method's `default_request_options` | `{ …entries, timeout: 2000, maxRetries: 0, ...options }` in the generated call | 28 |
| N1 | `core/pagination.ts` ships only when the SDK is paginated, but the template's `getAPIList` and `requestAPIList` import it | Ship `core/pagination.ts` in every SDK, as AN does. The reason it was conditional (no `requestAPIList` to call) is gone once the base class has one. `src/index.ts` still exports `PagePromise` only when paginated | 22 |
| N2 | Appendix E's 14 slots do not cover every per-SDK site. Values sit at separate places in AN, and a slot may appear only once | Six more slots: `clientImports`, `environments`, `optionAssignments`, `defaultQuery`, `initialRetryDelay` and `maxRetryDelay` (the slot table below). `browserGuard` is F21 (M2c) and is not in M2a | 21, 22, 26 |
| N3 | Where `VERSION` comes from. No config key or SDK-model field holds a package version, and no `version.ts` is written today | `runtime/src/version.ts`, copied byte for byte: `VERSION = '0.1.0-alpha.1'`, the documented first version ([repo and release](../../03-stainless-reference/repo-and-release.md), F38). It is replaced when F38 or F37 supplies a release version | 32 |
| N4 | `wire.models.retrieve.user-agent` compares exactly, and AN sends `Anthropic/JS 0.85.0` | Compare `<Class>/JS ` exactly, and the version by presence only, as `x-stainless-package-version` already is. Otherwise the case stays an expected failure in M2a | 32 |
| N5 | The log redaction set is per SDK. AN hard-codes four names in the byte-copied `internal/utils/log.ts` | The `authMembers` fill writes a private static list of the auth-bound header and query names. `formatRequestDetails` takes it as a second argument, an internal deviation from AN | 34 |
| N6 | How `send_in_header`, `send_as_query_param`, `send_as_body_param` and `send_as_path_param` are written (no source) | Header: in the `defaultHeaders` group. Query: in `defaultQuery()`. Body: merged into every JSON-object body, under the call's own value. Path: an optional argument that falls back to the client option, with `<Client>Error` before sending when both are missing. Each is UNCONFIRMED, with a D38 ruling | 26 |
| N7 | An environment URL with a `{var}` that no option fills | `Environment/InvalidURL` (Error): the template cannot be filled. UNCONFIRMED, with a ruling | 25 |
| N8 | `default_request_options.timeout: null`, which the config reference allows | `Config/NotYetHonoured` on that key. Whether `null` means "no timeout" or "the client default" is UNCONFIRMED | 28 |
| N9 | Design §5.1 says the generated subclass overrides `authHeaders`, but appendix E's `authMembers` slot and protocol X2 put the auth members in the base class | The appendix E reading: `authMembers` fills `validateHeaders`, `authHeaders` and the per-scheme helpers in `Base<Client>`, and the subclass holds only resources. The §5.1 sentence predates D71's slots | 21, 22 |
| N10 | §5.1: the writer fails when "any `@stainlex-slot` marker remains in the output" | Markers are scanned in the template only, before fills are inserted. A user's text containing the marker (a description, say) then builds instead of exiting 3 (Review Focus 1). Everything §5.1 asks for is still caught: missing, duplicate, unknown, unfilled and malformed markers | 21 |
| N11 | AN 0.85.0's `retryRequest` honours any server delay, and reads `retry-after` when `retry-after-ms` is `0` | Keep F12 contract 4 and acceptance 3: the 0–60 s bound, with `0` honoured. D61 makes AN the shape reference, and F12 cites Stainless sources (S21–S24) for the bound. The difference is recorded in the evidence append | 22, 30 |

## Cross-plan assumptions

These were checked against the sibling plans as drafted on 2026-11-06. They are for the controller to
reconcile.

- **CP1. Foundation plan.**
  - **Task 1** records the evidence rows that this plan cites as **AN-M2a row *n*** (rows 1–10).
  - **Task 1** also makes the architecture v2 and conventions §0 amendments, the F18 strike of
    "UNCONFIRMED: TS `defaultHeaders`/`defaultQuery`", and the F21 lithic → Anthropic note.
  - **Task 2** splits `ClientAuthHeaderService` out of `ClientClassService`. Task 22 makes both of them
    `IClientBaseSlotWriter`s, so the constructor, options and statics writing (`:132-182`) and the auth
    writing become slot fills.
    **Note, 2026-11-07 (task 22 review, M8):** there are three slot writers, not two. `ClientFileService`
    also fills the file-level slots (`clientImports`, `environments`, `clientOptions`, `maxRetriesDoc`);
    `ClientClassService` fills the constructor, default and static slots (`constructorDoc` among them);
    `ClientAuthHeaderService` fills `authMembers`. The slots they fill are disjoint.
  - **Appendix D rows this plan owns** (foundation cross-plan assumption 3): F10 contract 7, F12
    acceptance 1 and 6, the key-format notes, F16 contract 2 and the F16 G24 lithic → Anthropic note.
- **CP2. One unit fills `authMembers` (resolved, R1).** Foundation task 2 creates
  `ClientAuthHeaderService`; task 22 makes it the `IClientBaseSlotWriter` for `authMembers`; protocol tasks
  43 and 45 grow it. There is no second unit (`filledTwice` would fail the build). Each scheme helper is
  `protected async <camelCase(scheme name)>(opts)`, and `__security` keys use the same names (protocol X2).
  **Note, 2026-11-06 (ruling OD-5, task 22 fix round 1):** a helper is camelCase(scheme name) plus
  `Auth`, unless it already ends in `Auth` (`api_key` → `apiKeyAuth`, `BearerAuth` → `bearerAuth`), after AN,
  so it never collides with an option field. `__security` keys stay the plain camelCase(scheme name). A
  top-level resource whose property is a `Base<Client>` member (`fetch`, `request`, …) is refused as
  `clientMemberCollision` (F21, UNCONFIRMED).
- **CP3. Harness plan (tasks 10–19), consumed as its "The scenario format" section defines it:**
  - `IScenario` and its parts;
  - `ContractRow`, `CallMode`, `ScriptedAction`, `ErrorKind` and `GapKind`;
  - `IExpectedGap`, `IExpectedResponse` and the `sameAs` and `pattern` matchers;
  - the `basic` fixture and the e2e entry (task 19);
  - the driver's built-in option names (task 16).

  Its cross-plan assumption 4 is accepted: step 2b keeps the client default export, the error class
  names, `AbstractPage`'s members and `APIPromise.withResponse()`.
- **CP4. Harness changes this plan makes in its own tasks** (harness cross-plan assumption 5). Each is a
  test-first edit to the harness's schema, comparison service or driver template, citing the harness task
  it extends:
  The [format extensions](m2a-harness-plan-v1.md#format-extensions-made-by-later-tasks) table on the
  harness page lists them: `IExpectedError.message` (task 27), `IExpectedError.errorClass` (task 31; kind
  plus status cannot show that 503 is `InternalServerError` while 418 is `APIError`), the verb-helper
  targets (task 33), and `captureLogs`, `logs` and `log_level` (task 34). A constructor throw becoming
  outcome kind `client` is harness task 14's.
- **CP5. Protocol plan.**
  - X2 (per-scheme `protected async` helpers in `authMembers`) and X3 (`stringifyQuery` at
    `internal/utils/query.ts`, the `defaultQuery` merge, `URLSearchParams` passed through) are adopted by
    tasks 22 and 26.
  - X4: the protocol's three slots (`authQuery`, task 42; `queryArrayFormat` and `queryNestedFormat`, task
    48) are rows of the slot table below, each added to `ClientBaseSlot` and the template together.
  - X5: task 34 runs after protocol task 45.
  - The protocol plan's F19 removes `stripHeaderParameters`, and its F13 promotes
    `wire.models.list.page-result`.
- **CP6. Parity promotion** is protocol X6: `Milestone.m2a` sits between `m1` and `m2`, and the first task
  to promote a case adds it and sets `currentMilestone`. If no earlier task has done so (protocol 49 may),
  task 23 does.
- **CP7. The final parity tally** across the four plans is protocol task 57 (step 10): 42 passed and 3
  skipped. This plan's deltas are in the self-review.
- **CP8. Fixture form (resolved, R5).** Every fixture, this plan's and the protocol's (X8), has
  `openapi.yml`, `stainless.yml` and `.stainless/workspace.json`.

## The slot table (`runtime/src/client-base.ts`)

A block slot is the pair of line comments `// @stainlex-slot <name>` and `// @stainlex-slot-end`. A value
slot is `/* @stainlex-slot <name> */` followed by a stand-in literal.
- Slots never nest. Each slot appears exactly once in the template.
- An **empty fill** (`code: ''`) is legal, and differs from no fill, which throws.
- Each slot is added to the template and to `ClientBaseSlot` in the task that first needs it, so the
  one-for-one check holds after every commit.

| Slot | Kind | Site in the template (AN 0.85.0 analogue) | Filled from | Tasks |
|---|---|---|---|---|
| `clientImports` (N2) | block | after the template's own imports | the generated imports: `API`, the client methods' types, `toBase64` when basic auth is written | 22 |
| `environments` (N2) | block | module level, before `ClientOptions` (none in AN) | `environments`: the map and `type Environment` | 22 |
| `clientOptions` | block | first members of `ClientOptions` (`client.ts:252`) | options, then `environment` | 22, 24 |
| `optionFields` | block | first instance fields (`:353-354`) | options | 22 |
| `maxRetriesDoc` (OD-10) | block | the doc comment of `ClientOptions.maxRetries` (`client.ts:300-307`) | `retryPolicy.maxRetries`, as `@default` (`ClientFileService`) | 22 |
| `constructorDoc` (OD-10) | block | the constructor's doc comment (`:369-381`) | options and their environment variables, the environments, prefix, `timeoutMs`, `retryPolicy` (`ClientClassService`) | 22 |
| `constructorOptions` | block | the destructuring pattern (`:382-386`) | options, `<PREFIX>_BASE_URL` | 22, 24 |
| `requiredChecks` | block | after destructuring | required options | 22 |
| `baseUrl` | block | Ambiguous URL check and `const options` (`:388-393`) | environments, prefix, server variables | 22, 25 |
| `optionAssignments` (N2) | block | end of the constructor (`:418-419`) | options | 22, 24 |
| `defaultTimeout` | value | `static DEFAULT_TIMEOUT` (`:1050`), outside `statics` | `timeoutMs` | 22, 28 |
| `defaultMaxRetries` | value | `options.maxRetries ?? …` (`:412`) | `retryPolicy.maxRetries` | 22, 28 |
| `initialRetryDelay`, `maxRetryDelay` (N2) | value | `calculateDefaultRetryTimeoutMillis` (`:900-901`) | `retryPolicy` | 22, 28 |
| `authMembers` | block | `validateHeaders`, `authHeaders` and one `protected async` helper per scheme (`:453-493`, protocol X2) | `securitySchemes`. F11 extends it (CP2), and task 34 adds the redaction list | 22, 34 |
| `statics` | block | `static <Client> = this` and the error classes (`:1047-1064`) | `className`, `apiErrorClassNames` | 22 |
| `withOptionsCarry` | block | inside the `withOptions` literal (`:426-438`) | credential options, environments | 25 |
| `defaultQuery` (N2) | block | body of `defaultQuery()` (`:449-451`) | query transports | 26 |
| `defaultHeaders` | block | the second `buildHeaders` group (`:974-984`) | `default_headers`, header transports. F18's omit switch drops the platform part | 26, 32 |
| `idempotencyHeader` | block | `protected idempotencyHeader?: string` (`:365`) | `idempotencyHeader` | 29 |
| `logEnvName` | value | `readEnv('<PREFIX>_LOG')` (`:409`) | prefix | 34 |

| `authQuery` (protocol X4) | block | the query merge in `buildRequest`; `await this.authQuery(options)` (none in AN) | query API-key schemes; empty fill otherwise | protocol 42, 43 |
| `queryArrayFormat`, `queryNestedFormat` (protocol X4) | value | `stringifyQuery`'s format literal (`internal/utils/query.ts`) | `querySettings` | protocol 48 |

This table is the **one slot table** for M2a; the other plans reference it and do not restate it. It holds
22 slots. **Appendix E's 14 grew**: `browserGuard` stays F21 (M2c), and nine are added: `clientImports`,
`environments`, `optionAssignments`, `defaultQuery`, `initialRetryDelay`, `maxRetryDelay` (N2), `authQuery`,
`queryArrayFormat` and `queryNestedFormat` (protocol X4). Task 21 owns the dated note on the
[appendix](m2-design-appendix-v1.md) §E that records this growth.

**Note, 2026-11-07 (ruling OD-10, task 22 fix round 2):** two block slots were added, `constructorDoc`
and `maxRetriesDoc`, for 24. The constructor's `@param` lines and `maxRetries`' `@default` are per-SDK
text that no other slot held, so the template had written them generically. A block slot may hold a
doc comment: its markers are line comments around it. `ClientBaseSlot` gains both in task 22.

**Note, 2026-11-07 (protocol task 44, review I1 and I2):** two block slots were added, giving 26.
Both names are UNCONFIRMED. `ClientAuthHeaderService` fills both (CP2), and both fills are empty
until protocol task 45 writes an OAuth2 client-credentials scheme.

| Slot | Kind | Site | Source | Tasks |
|---|---|---|---|---|
| `authFields` | block | instance fields before the constructor: the token manager, and the per-call record of the token sent with the replayed calls (none in AN) | `securitySchemes`, an `oauth2` scheme with a `tokenUrl`; empty fill otherwise | protocol 44, 45 |
| `authReplay` | block | in `makeRequest`, the 401 branch that calls `replayWithFreshToken` (in `authMembers`) before `shouldRetry` (none in AN) | the same; empty fill otherwise | protocol 44, 45 |

**Note, 2026-11-07 (task 32, carry-overs from tasks 26 and 29):** no slot was added and none was split.
`defaultHeaders` now holds AN row 3's whole client group: `Accept`, `User-Agent`, `X-Stainless-Retry-Count`,
the conditional `X-Stainless-Timeout`, `...getPlatformHeaders()`, then the default headers and header
transports. Task 29's retry and timeout group moved into it, so `omit_stainless_headers` drops that group
and the platform spread from one fill. `OptionTransportService` stays the slot's single writer. The fill
reads `buildHeaders`' `retryCount` and `options`. `User-Agent` is still built from `this.constructor.name`
and `VERSION`, and is a fill entry only so that a configured `User-Agent` replaces it rather than
duplicating the key (TS1117).

**Note, 2026-11-07 (M2c task 117, preflight scan S18):** `browserGuard` is added, the 27th member of
`ClientBaseSlot` (the counts in the notes above were not kept in step with the enum). `ClientClassService`
fills it, and also writes the guard's call into `requiredChecks` and the `dangerouslyAllowBrowser` `@param`
into `constructorDoc`; `ClientFileService` writes the option into `clientOptions` and `isRunningInBrowser`
into `clientImports`; `OptionTransportService` writes the browser headers into `defaultHeaders`, after the
platform spread (TS-9). Under `allow` the slot is empty and none of the others carries any of it.

| Slot | Kind | Site | Source | Tasks |
|---|---|---|---|---|
| `browserGuard` | block | the private `#assertBrowserAllowed` method, after the constructor (the check is inline in AN's constructor, `client.ts:395-399`; a method here because the constructor's complexity is past the cap, preflight S20) | `IClientModel.browser`: `state`, `message`, and the client name for the default text; empty under `allow` | M2c 117 |

`User-Agent` needs no slot: it is built from `this.constructor.name` and `VERSION` (design §5.1).

There are three placeholders:
- `StainlexClient` → `<Client>`;
- `StainlexError` → `<Client>Error`;
- `BaseStainlexClient` → `Base<Client>`.

The placeholders are renamed in the template **before** the slots are filled, so a user's text in a fill
is never renamed.

## Review Focus

1. **An option `description` that contains the text `@stainlex-slot`** still builds. The leftover-marker
   check runs on the template's text outside the slot regions, never on the user's text in a fill. Task 21.
2. **`withOptions` on a client built with `environment: 'sandbox'`** keeps sandbox, and does not throw
   Ambiguous URL. A copy given `environment: 'production'` drops an inherited `baseURL`, and the original
   is not mutated (F10 contract 8). AN carries `baseURL` unconditionally, because Anthropic has no
   environments. Task 25.
3. **`retry-after: 120` is ignored and backoff is used** (F12 acceptance 3), although AN 0.85.0 would wait
   120 s. `retry-after-ms: 0` retries at once. Tasks 22 and 30.
4. **A retried POST sends one idempotency key on all three attempts.** A GET sends none. A caller's
   `idempotencyKey`, or an explicit header, is never overwritten. Tasks 29 and 30.
5. **A `debug` log of a request authenticated by a query API key or by basic auth** contains no
   credential, in its headers or in its URL. Task 34.

## Task index

| Task | Step | Title | Gates |
|---|---|---|---|
| 20 | 2b | Runtime helpers at the reference's paths | — |
| 21 | 2b | The slot engine: `ClientBaseTemplateService.fillTemplate` | N2 |
| 22 | 2b | The template, the request loop and the real `APIPromise`, with the writer switch | M2-Q15, N1, N2 |
| 23 | 2b | F18-a: raw responses, as a scenario and a parity case | M2-Q15 |
| 24 | 3 | F10: client keys and option values | M2-Q37 |
| 25 | 3 | F10: environments, server variables and `withOptions` | M2-Q13, N7 |
| 26 | 3 | F10: default headers, default query and option transports | N2, N6 |
| 27 | 3 | F10: resource default headers and the F10 scenarios | — |
| 28 | 4 | F12: retry and timeout config values, and method defaults | M2-Q45, N8 |
| 29 | 4 | F12: the idempotency key and the retry visibility headers | — |
| 30 | 4 | F12: scenarios and page amendments | M2-Q14 |
| 31 | 5 | F16: `requestID`, the status matrix and the error scenarios | M2-Q15 |
| 32 | 7 | F18: platform headers, `User-Agent` and `omit_stainless_headers` | N3, N4 |
| 33 | 7 | F18: `fetch` and `fetchOptions`, undocumented calls, extra fields | — |
| 34 | 7 | F18: logging and redaction | M2-Q42, N5 |

**Order.**
- This plan runs on lane 1 after the harness (tasks 10–19), as the
  [M2a execution order](m2a-foundation-plan-v1.md#m2a-execution-order) sets out: 20 → 21 → 22 → 23; then
  24 → 25 → 26 → 27; then 28 → 29 → 30 → 31; then 32 → 33 → 34. Task 34 also waits for protocol task 45.
- The template, the new `APIPromise` and the writer switch are one task (22). The new `APIPromise`
  constructor cannot serve the old `makeRequest`, so no intermediate commit would be green.
- Tasks 35–39 are unused.

## Self-review

- **Coverage.**
  - Design §4.2 step 2b: tasks 20–23 (D62, D65, D71). §5.1 "What moves" is tasks 20 and 22.
  - Step 3 (F10): tasks 24–27.
  - Step 4 (F12): tasks 28–30.
  - Step 5 (F16): task 31.
  - Step 7 (F18, the rest): tasks 32–34.
- **Acceptance.**
  - `f10-acceptance-1..5`: task 27.
  - `f12-acceptance-1..6`: task 30.
  - `f16-acceptance-1..4`: task 31.
  - `f18-acceptance-1`: task 23. `-2` and `-3`: task 33. `-4`: task 34. `-5`: task 32.
- **Appendix D amendments this plan makes** (the rest are foundation task 1's, CP1):
  - F10 contract 7: task 26.
  - F12 acceptance 1 and 6, and the `sdk-runtime-features.md:57` and config reference `:79` key-format
    notes: task 30.
  - F16 contract 2 and the F16 G24 note: task 31.
- **Appendix C rows.**
  - F10: model (24–27), runtime (25, 26), writer (24–27).
  - F12: model (28, 29), runtime and writer (28, 29).
  - F16: runtime (31).
  - F18: `APIPromise` and `parse.ts` (22), platform headers and `User-Agent` (32), `fetchOptions` and the
    extra body (33), logging (34), and `omit_stainless_headers` (32).
- **Parity deltas.**
  - Task 23 promotes `wire.models.retrieve.raw-response`. It also adds `wire.models.retrieve.request-id`
    as `needsRealConfig` (M2-Q15).
  - Task 32 promotes `wire.models.retrieve.stainless-headers`, and `.user-agent` if N4 holds.
  - Promotion does not move the vitest count (CP6). From task 23 on, the count is 42 passed and 3
    skipped: the new skip is `request-id`. The final M2a tally, also 42 / 3, is protocol task 57's (CP7).
- **Names to confirm.** These are on [tasks, part 2](m2a-client-plan-tasks-2-v1.md#names-to-confirm).

**Dated note, 2026-11-07 (OD-9, protocol task 56).** The final M2a parity tally is 43 passed and 3 skipped, not
42 / 3: `adaptations.spec.ts` (task 49) added one passed test. The case-by-case account is
[parity gate plan §13](parity-gate-plan-v1.md#13-amendments-during-m2a-2026-11-07).
