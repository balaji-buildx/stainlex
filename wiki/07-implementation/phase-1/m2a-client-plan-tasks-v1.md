---
title: M2a client plan tasks (v1) — tasks 20–25
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a client plan tasks (v1)

These are the task bodies 20–25 of the [M2a client plan v1](m2a-client-plan-v1.md); tasks 26–34 are on
[part 2](m2a-client-plan-tasks-2-v1.md). They are kept off the plan page for the
wiki's page budget. The plan page holds:
- the constraints;
- the decisions (M2-Q*n* and N1–N11);
- the cross-plan assumptions (CP1–CP8);
- the slot table.

**Conventions on this page.**
- **Paths.** "TS" is `packages/targets/typescript/src/`, "runtime" is
  `packages/targets/typescript/runtime/src/`, and "conformance" is `packages/conformance/`.
- **Scenarios** follow the harness plan's format: `scenarios/<ContractRow>/<id>.yml`, with
  `IExpectedRequest` matchers and `IExpectedGap` (`backoff` or `directed`). Each one is listed as
  `id` (row): scripted → expected.
- **Running them.** Scenarios run through `test/e2e/m2a-conformance.e2e.spec.ts` (harness task 19). One
  runs with `pnpm vitest run --project e2e -t <id>`.
- **Fixtures** are `conformance/fixtures/<name>/`, holding `openapi.yml`, `stainless.yml` and
  `.stainless/workspace.json`, as the harness plan's "Adding a scenario" sets out.
- **Harness changes.** A new neutral name, matcher or driver ability is a harness change, made in the task
  that first needs it and citing the harness task it extends (harness cross-plan assumption 5).
- **Every task** follows the same steps:
  - step 2 runs its specs and sees them fail;
  - step 3 implements;
  - step 4 passes them and runs `pnpm check` and `pnpm test:parity`;
  - step 5 is one commit with no attribution trailer.

---

## Step 2b: base-class convergence and F18-a (D62, D65, D71)

### Task 20: Runtime helpers at the reference's paths (design §5.1 "What moves")

**Files.**
- Move runtime `internal/env.ts` to `internal/utils/env.ts`, and `internal/base64.ts` (with its spec) to
  `internal/utils/base64.ts`.
- Create, each with a spec:
  - `internal/utils/sleep.ts`;
  - `internal/utils/values.ts` (`isAbsoluteURL`, `safeJSON`, `validatePositiveInteger`, `isEmptyObj`,
    `hasOwn`);
  - `internal/errors.ts` (`castToError`, `isAbortError`);
  - `internal/types.ts` (`HTTPMethod`, `PromiseOrValue`, `FinalizedRequestInit`).
- Modify `internal/headers.ts`, `internal/request-options.ts` and `internal/retry.ts`, TS
  `services/client-file.service.ts` (the import paths), and the specs that import the moved files.

**Interfaces.**
- `buildHeaders(newHeaders: HeadersLike[]): NullableHeaders`, where `NullableHeaders` is
  `{ values: Headers; nulls: Set<string> }` behind a private brand symbol, as AN's `internal/headers.ts`.
- `HeadersLike` also accepts header tuples and a `NullableHeaders`.

**Pinned.**
- **Merging is unchanged.** A later set replaces a header name, matched case-insensitively. `null` removes
  it, and `nulls` records the name.
- **`readEnv` is unchanged.** It trims, and an empty value is `undefined`.
- **No behaviour changes.** The behaviour-unchanged gate applies.

- [ ] **Step 1: Write the failing tests.**
  - `buildHeaders([{a: '1'}, {A: null}]) has no a, and nulls {'a'}`;
  - `a NullableHeaders passed back in keeps its nulls`;
  - `tuples [['x', '1'], ['x', '2']] append`;
  - `safeJSON('x') is undefined`;
  - `castToError keeps a plain object's message`;
  - `the generated client imports readEnv from ./internal/utils/env`.
- [ ] **Steps 2–5.** Commit `refactor(target-typescript): move runtime helpers to the reference SDK's paths`.

### Task 21: The slot engine (D71; Review Focus 1)

**Files.** Create in TS, with a spec for the service:
- `enums/client-base-slot.enum.ts`: the 14 slots the slot table gives task 22 (not appendix E's 14; later
  tasks add the rest);
- `enums/client-base-slot-fault.enum.ts`;
- `interfaces/i-client-base-slot-fill.ts` and `interfaces/i-client-base-slot-writer.ts`;
- `exceptions/client-base-slot.exception.ts`;
- `services/client-base-template.service.ts`.

Wiki: the [appendix](m2-design-appendix-v1.md) §E gets a dated amendment section recording the slot
table's growth from 14 to 22 in M2a (the plan page's slot-table note), each addition with its owning task.

**Interfaces.** This task produces the seam; protocol tasks 43 and 48 consume it (CP5).
```ts
// IClientBaseSlotFill   { slot: ClientBaseSlot; code: string }          // '' is a legal empty fill
// IClientBaseSlotWriter { listSlotFills(model: ISdkModel): readonly IClientBaseSlotFill[] }
// ClientBaseSlotFault   = missing | duplicate | unknown | unfilled | filledTwice | leftover
// ClientBaseSlotException extends Error { slot: string; fault: ClientBaseSlotFault }   // internal fault, exit 3
// ClientBaseTemplateService(slotWriters: readonly IClientBaseSlotWriter[])
//   .fillTemplate(template: string, fills: readonly IClientBaseSlotFill[]): string
```

**Pinned.**
- **Value slots.** A value slot's stand-in is one token: a number, a single-quoted string without escapes,
  `true`, `false`, `null` or `undefined`.
- **Block slots.** A block fill replaces the marker lines and everything between them. An empty fill leaves
  no line.
- **Faults.**
  - `missing`: an enum member has no marker.
  - `duplicate`: a member is marked twice.
  - `unknown`: a marker names no member.
  - `unfilled`: a member has no fill.
  - `filledTwice`: two writers fill one slot.
  - `leftover`: an unclosed block, or a value marker with no stand-in token.
- **What is scanned.** Markers are scanned on the template before any fill is inserted. A fill is never
  scanned, so a user's text that contains `@stainlex-slot` is written verbatim.
- **Not a `DomainException`.** No user input can cause a fault, as with `DuplicateTargetWriterException`.

- [ ] **Step 1: Write the failing tests.**
  - `a block stand-in is replaced and its markers removed`;
  - `/* @stainlex-slot defaultTimeout */ 60000 becomes 600000`;
  - `an empty fill leaves no blank line`;
  - one test per fault, each naming the slot;
  - `a fill containing @stainlex-slot is written verbatim`;
  - `two runs give identical bytes`.
- [ ] **Steps 2–5.** Commit `feat(target-typescript): fill the client base template's slots`.

### Task 22: The template, the request loop, the real `APIPromise` and the writer switch (D62, D65, D71; Gate M2-Q15, N1)

This is one commit. The new `APIPromise(client, responsePromise, parseResponse)` cannot serve the old
`makeRequest`, so there is no green commit between them.

**Files.**
- **Runtime, create:**
  - `client-base.ts`: `ClientOptions`, `Fetch`, `BaseStainlexClient`, and the 14 slots with stand-ins for a
    one-option, one-environment client;
  - `client-base.spec.ts`;
  - `internal/parse.ts`;
  - `internal/utils/query.ts` (`stringifyQuery`, holding today's comma and brackets encoders), with a spec;
  - `core/api-promise.spec.ts`.
- **Runtime, rewrite:**
  - `core/api-promise.ts`;
  - `core/pagination.ts`: `PagePromise` calls `super(client, request, parse)`;
  - `core/resource.ts`: types `BaseStainlexClient`;
  - `client.d.ts`: one line, `export type { BaseStainlexClient } from './client-base'`;
  - `internal/request-options.ts`: keeps only the two option types.
- **Runtime, delete:** `internal/retry.ts`, `retry.spec.ts` and `request-options.spec.ts`. Their cases move
  to the new specs.
- **TS:**
  - `services/runtime-files.service.ts`: skip `client-base.ts` and `client.d.ts`; always ship
    `core/pagination.ts` (N1); add the third placeholder; add `readClientBaseTemplate()`;
  - `client-base-template.service.ts`;
  - `ClientClassService` and the foundation's `ClientAuthHeaderService` (CP1) implement
    `IClientBaseSlotWriter`;
  - `client-file.service.ts`;
  - `typescript.writer.ts`, `typescript.module.ts` and `interfaces/i-typescript-writer-parts.ts`.
- **TS tests:** create `client-base-template.service.spec.ts` and `runtime-files.service.spec.ts`. Two
  existing specs pin text this task changes, so they are rewritten in this commit with their behaviour
  unchanged:
  - `typescript.writer.spec.ts:222,228` asserts the constructor text `readEnv('ACME_BASE_URL')`, which
    moves into the `constructorOptions` fill;
  - `authentication.acceptance.spec.ts:148-179` calls a synchronous public `authHeaders()`. It now reads
    the headers through a request to its stub server, because `authHeaders(opts)` becomes
    `protected async` (protocol X2).

**Interfaces.**
```ts
// RuntimeFilesService.readRuntimeFiles(clientClassName: string): Promise<IOutputFile[]>   // isPaginated dropped (N1)
// RuntimeFilesService.readClientBaseTemplate(): Promise<string>
// ClientBaseTemplateService.buildClientBase(model: ISdkModel, template: string): string  // renames, then fills
// ClientFileService.buildClientFile(model: ISdkModel, clientBase: string): IOutputFile
// APIResponseProps { response: Response; options: FinalRequestOptions; controller: AbortController }
// APIPromise<T> extends Promise<WithRequestID<T>>: _thenUnwrap(transform: (data: T, props: APIResponseProps) => U);
//   asResponse(): Promise<Response>; withResponse(): Promise<{ data; response; request_id }>
```

**Pinned: members** (design §5.1; AN-M2a row 1; protocol X2 and X3).
- **Public:** `buildURL`, `request` (returns `new APIPromise(this, this.makeRequest(…))`), `getAPIList`,
  `requestAPIList`, `fetchWithTimeout`, `buildRequest`, `get`, `post`, `patch`, `put` and `delete`.
- **Protected:**
  - `stringifyQuery`, `makeStatusError`, `prepareOptions` and `prepareRequest` (both of the last two are
    no-ops);
  - in `authMembers`: `validateHeaders`, a no-op until F11; `async authHeaders(opts)`; and one
    `protected async <schemeName camelCased>(opts)` per scheme.
    **Note, 2026-11-06 (ruling OD-5):** the helper is `<schemeName camelCased>Auth`, with no second
    `Auth` when the name already ends in it (client plan CP2).
- **Private:** `methodRequest`, `makeRequest`, `retryRequest`, `shouldRetry`,
  `calculateDefaultRetryTimeoutMillis`, `buildHeaders`, `buildBody` and `_makeAbort`.
- **Arriving later, with their features:** `withOptions` and `defaultQuery` (tasks 25 and 26),
  `defaultIdempotencyKey` (29) and `getUserAgent` (32).
- `fetch` joins `ClientOptions` now, as in AN.

**Pinned: behaviour, which stays as today.**
- 408, 409, 429 and 5xx are retried, and `x-should-retry` overrides that.
- A server delay of 0–60 s is honoured, `0` included. This keeps F12 contract 4 against AN; see Review
  Focus 3.
- Backoff is `min(initial·2ⁿ, max)·(1 − 0.25·Math.random())`. The bounds are the `initialRetryDelay` and
  `maxRetryDelay` slots, in seconds, as AN writes them.
- A timeout bounds each attempt, and `APIConnectionTimeoutError` comes after the last one.
- An abort is never retried. An abort while the body is read is `APIUserAbortError`.
- Headers go `Accept`, then auth, then per-request.
- The body is JSON, except that a `URLSearchParams` body passes through unchanged (X3). Other body kinds
  are F15, in M2b.
- The query keeps today's encoding, behind `stringifyQuery`.

**Pinned: `APIPromise`** (AN-M2a row 7).
- The response is parsed once, lazily, through `then`, `catch` and `finally`.
- `withResponse()` gives `{ data, response, request_id }`, with the ID read from `requestIDHeader` (Gate
  M2-Q15). That is one constant in `internal/headers.ts`.
- `addRequestID` sets a non-enumerable `_request_id` on a parsed object.

**Pinned: `src/client.ts`.** It is, in order:
1. the template's imports;
2. `clientImports`;
3. `environments`;
4. `ClientOptions`;
5. `Base<Client>`;
6. `export class <Client> extends Base<Client>`, holding the resources and the client's own methods.

The template owns every runtime import.

- [ ] **Step 1: Write the failing tests.**
  - **`client-base.spec.ts`**, with a stand-in subclass, an injected `fetch`, fake timers and
    `Math.random` stubbed (M2-Q5):
    - `503, 503, 200 waits 500 then 1000 ms at random 0`;
    - `delays fall in [375, 500] and [750, 1000] at random 0.999`;
    - `400 makes one attempt`;
    - `x-should-retry true retries a 400, and false stops a 500`;
    - `retry-after-ms 1500 waits 1500`;
    - `retry-after 120 uses backoff`;
    - `retry-after-ms 0 retries at once`;
    - `an HTTP-date retry-after is honoured`;
    - `a hung server raises APIConnectionTimeoutError after maxRetries + 1 attempts`;
    - `an abort is APIUserAbortError and not retried`;
    - `a fetch TypeError is APIConnectionError with its cause`;
    - `per-request maxRetries and timeout win`.
  - **`api-promise.spec.ts`:**
    - `awaiting twice parses once`;
    - `asResponse leaves the body unread`;
    - `withResponse gives request_id from x-request-id`;
    - `_thenUnwrap passes props and keeps _request_id`;
    - `a PagePromise awaits to a page and iterates`.
  - **Writer specs:**
    - `every ClientBaseSlot has one marker in client-base.ts`;
    - `src/client.ts declares BaseAcme and Acme extends BaseAcme`;
    - `no SDK file contains @stainlex-slot, and none ships client-base.ts or client.d.ts`;
    - `BaseStainlexClient becomes BaseAcme in every copied file`;
    - `an unpaginated SDK ships core/pagination.ts but does not export PagePromise`;
    - `the members have the pinned modifiers` (TypeScript compiler API);
    - `the acme m1 fixture compiles under the SDK flags and plain strict`.
- [ ] **Steps 2–5.** Step 3 also type-checks the runtime with its stand-ins in its own tsconfig. Step 4
  adds the behaviour-unchanged gate. Commit
  `refactor(target-typescript): move the request loop into the client base template`.

### Task 23: F18-a: raw responses, as a scenario and a parity case (D65; Gate M2-Q15)

**Files.**
- Create `conformance/scenarios/escapeHatches/f18-acceptance-1.yml`, on the harness's `basic` fixture.
- Modify `test/parity/anthropic-0.85.0/cases.ts`, `derivation-log.md` and `test/parity/enums/milestone.enum.ts`
  (CP6), together with `test/parity/parity-milestone.ts`.

**Pinned.**
- **`f18-acceptance-1`** (escapeHatches):
  - scripted: `GET /accounts/acc_1` → 200 `{id: acc_1}`, with `x-request-id: req_1`;
  - expected: `withResponse` gives `response {status: 200, headers: {x-request-id: {equals: req_1}}}` and
    `result {id: acc_1}`.
- **`wire.models.retrieve.raw-response`** stops being planned work and becomes a wire case. Both SDKs call
  `.withResponse()`, and the `result` aspect compares `{ status, data }`. It is promoted to `m2a`.
- **`wire.models.retrieve.request-id`** is a new case that compares `request_id`. It is `needsRealConfig`,
  because AN reads `request-id` (M2-Q15).

- [ ] **Step 1: Write the failing tests:** the scenario and the two parity cases.
- [ ] **Steps 2–5.** Tally: 42 passed, 3 skipped (CP6). Commit
  `test(conformance,parity): prove raw responses and promote the raw-response case`.

---

## Step 3: F10, client options and environments

### Task 24: Client keys and option values (contracts 1, 2; Gate M2-Q37)

**Files.**
- sdk-model: `interfaces/i-client-option-model.ts`, and `services/client-model.service.ts`, splitting out
  `services/client-option-model.service.ts`.
- config: `constants/honoured-keys.constant.ts`, then key ownership regenerated.
- TS: the `clientOptions`, `constructorOptions` and `optionAssignments` fills, and
  `typescript-naming.service.ts`.

**Interfaces.** `IClientOptionModel += description: string | null; example, defaultValue: ClientOptionValue |
null`, where `ClientOptionValue = string | number | boolean`.

**Pinned.**
- **The class name** is `client_settings.default_client_name`, PascalCased. It falls back to
  `organization.name`.
- **The prefix** is `default_env_prefix`, upper-snake-cased. An explicit `read_env` is not prefixed.
- **Option resolution.** An option resolves from its argument, then its environment variable, then
  `default`: `readEnv('ACME_X') ?? 'v3'`.
- **Docs.** `description` becomes the option's JSDoc, ending with a `Defaults to process.env[...]` line
  (AN-M2a row 10).
- **`example`** is model-only until F34 and F35.
- **Required options (M2-Q37).** `isRequired = nullable !== true`, kept with a recorded ruling. An option
  with a `default` is never required.

- [ ] **Step 1: Write the failing tests.**
  - `default_client_name acme_cloud names the class AcmeCloud`;
  - `default_env_prefix acme_cloud reads ACME_CLOUD_BASE_URL, and read_env stays as written`;
  - `default v3 resolves argument, then env, then v3`;
  - `a description becomes the doc comment`;
  - `the five keys raise no Config/NotYetHonoured`;
  - `a required option still throws at construction, naming its variable`.
- [ ] **Steps 2–5.** Commit `feat(sdk-model,target-typescript): honour client names, option defaults and descriptions`.

### Task 25: Environments, server variables and `withOptions` (contracts 3–5, 8, 9; Gate M2-Q13, N7; Review Focus 2)

**Files.**
- sdk-model: `interfaces/i-client-option-model.ts` (`serverVariable: string | null`), and a new
  `services/environment-model.service.ts`, which builds the environments and raises the `Environment/*`
  findings, moved out of `client-model.service.ts`.
- config: honoured keys.
- TS:
  - the `baseUrl` fill, and the new `withOptionsCarry` slot and its fill;
  - the template's `withOptions`;
  - `client-shape.service.ts`, the writer-kit `UnwritableShapeKind` and the owners constant, which lose
    `noEnvironment`.

**Pinned.**
- **Checks at generation.** Each `{var}` is replaced by `x` before the URL is parsed.
  - A URL that still does not parse is `Environment/InvalidURL` [E].
  - A URL starting `//host` is `Environment/ProtocolRelativeURL` [N].
  - A `{var}` that no `server_variable` fills is `Environment/InvalidURL` (N7).
- **Filling at construction.** Each `{var}` of the chosen environment is filled with
  `encodeURIComponent(value)`. An unfilled one throws `<Client>Error`.
- **No environments (M2-Q13).** `baseURL` or `<PREFIX>_BASE_URL` is required, and construction throws
  without either. Construction does no I/O.
- **`withOptions(options: Partial<ClientOptions>): this`** copies `_options`, then the resolved values and
  the credentials (`withOptionsCarry`), then `options`. A carried `baseURL` is dropped in two cases:
  - an environment is in force and the original had no explicit `baseURL`;
  - the override names an environment.

- [ ] **Step 1: Write the failing tests.**
  - `{region} with no option is Environment/InvalidURL`;
  - `//api.acme.test is Environment/ProtocolRelativeURL`;
  - `region 'eu/1' fills as eu%2F1`;
  - `a missing variable throws AcmeError`;
  - `no environments builds, and new Acme() without a base URL throws`;
  - **runtime:**
    - `withOptions on a sandbox client keeps sandbox and does not throw`;
    - `withOptions({environment: 'production'}) drops the inherited baseURL`;
    - `the original is unchanged`.
- [ ] **Steps 2–5.** Commit `feat(sdk-model,target-typescript): fill server variables, check environments and add withOptions`.

---

Tasks 26–34 and the names to confirm continue on [tasks, part 2](m2a-client-plan-tasks-2-v1.md).

**Dated note, 2026-11-07 (OD-9, protocol task 56).** The final M2a parity tally is 43 passed and 3 skipped, not
42 / 3: `adaptations.spec.ts` (task 49) added one passed test. The case-by-case account is
[parity gate plan §13](parity-gate-plan-v1.md#13-amendments-during-m2a-2026-11-07).
