---
title: M2a client plan tasks, part 2 (v1) — tasks 26–34
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a client plan tasks, part 2 (v1)

Tasks 26–34 of the [M2a client plan v1](m2a-client-plan-v1.md), continuing
[part 1](m2a-client-plan-tasks-v1.md) (tasks 20–25), whose "Conventions on this page" apply here too. The
constraints, decisions (M2-Q*n*, N1–N11), cross-plan assumptions (CP1–CP8) and the slot table are on the plan
page.

---

## Step 3: F10, client options and environments (continued)

### Task 26: Default headers, default query and option transports (contracts 6, 7; D67; Gate N6)

**Files.**
- sdk-model:
  - `interfaces/i-client-model.ts` (`defaultHeaders`);
  - new `interfaces/i-header-entry-model.ts`;
  - `interfaces/i-client-option-model.ts` (`transport`);
  - new `interfaces/i-option-transport-model.ts`;
  - new `enums/option-transport-location.enum.ts`;
  - the option service.
- config: honoured keys.
- TS:
  - the template's new `defaultHeaders` and `defaultQuery` slots;
  - the `defaultHeaders` and `defaultQuery` members of `ClientOptions`, and `defaultQuery()`;
  - `buildURL`, which merges `{...pathQuery, ...defaultQuery(), ...query}` (X3);
  - `resource-method.service.ts` and `request-entry.service.ts`, for the body and path transports.
- Wiki: [F10](../../02-spec/f10-client-and-environments.md) contract 7, with a dated note (D67).

**Interfaces.**
- `IClientModel += defaultHeaders: readonly IHeaderEntryModel[]`, where `IHeaderEntryModel` is
  `{ name, value: string }`, in config order.
- `IClientOptionModel += transport: IOptionTransportModel | null`, where `IOptionTransportModel` is
  `{ location: OptionTransportLocation; name: string }`, and the locations are `header`, `query`, `body`
  and `path`.

**Pinned.**
- **Header order (D67).** Idempotency, then the platform group, then auth, then the user's
  `defaultHeaders`, then body headers, then per-request.
- **Config `default_headers` and header transports** fill the platform group's `defaultHeaders` slot, as AN
  places its own fixed headers (AN-M2a row 3). An option that is `null` sends nothing.
- **Query.** `defaultQuery()` returns the query transports, then `_options.defaultQuery`. A per-request
  `undefined` removes a key.
- **Body transport.** The property joins every JSON-object body the call does not set it in.
- **Path transport.** The argument becomes optional, falling back to the client option. With neither, the
  call throws `<Client>Error` before anything is sent.
- **Unconfirmed forms.** Each transport form is UNCONFIRMED, with a D38 ruling (N6). Two `send_*` keys on
  one option raise `Config/NotYetHonoured` on the second.

- [ ] **Step 1: Write the failing tests.**
  - `default_headers are sent, and a defaultHeaders option or a per-request value overrides them`;
  - `defaultHeaders {X-A: null} per request removes X-A`;
  - `defaultQuery {trace: '1'} is sent, and a per-request undefined removes it`;
  - one test per transport location;
  - `a call's own body property wins`;
  - `a path transport with neither value throws and sends nothing`;
  - `two send_* keys raise NotYetHonoured`.
- [ ] **Steps 2–5.** Commit `feat(sdk-model,target-typescript): send default headers, default query and option transports`.

### Task 27: Resource default headers and the F10 scenarios

**Files.**
- sdk-model: `interfaces/i-resource-model.ts` (`defaultHeaders`) and `services/resource-tree.service.ts`.
- config: honoured keys (`resources.*.default_request_options.headers`).
- TS: `resource-method.service.ts`.
- conformance:
  - the fixture `fixtures/client-core/`;
  - `scenarios/client/*.yml`;
  - **harness change** (extends harness tasks 13 and 14): `IExpectedError += message?: IValueMatcher`. A
    constructor throw is already outcome kind `client` (harness task 14).

**Pinned.**
- **The `client-core` fixture:**
  - `organization.name: acme`;
  - environments `production`, `sandbox` and `regional` (`https://{region}.conformance.invalid`);
  - options:
    - `api_key` (read_env `ACME_API_KEY`, bearer);
    - `acme_version` (`send_in_header: Acme-Version`, `default: v3`);
    - `region` (`server_variable`, `default: eu`);
  - methods `cards.list` (`GET /cards`), `cards.retrieve` (`GET /cards/{card_id}`) and `cards.create`
    (`POST /cards`);
  - `cards` has `default_request_options.headers: {X-Cards: '1'}`.
- **Resource headers** are written as `headers: buildHeaders([{…}, options?.headers])`. Sub-resources
  inherit them, the nearest resource winning (UNCONFIRMED, with a ruling).

**Scenarios** (all in `client`). A scenario has one client set-up, so an acceptance that needs two is split
into `-a` and `-b` (protocol X7):
- `f10-acceptance-1-a`: env `ACME_API_KEY=k_env` → `Bearer k_env`. `f10-acceptance-1-b`: the same env and
  the option `api_key: k_arg` → `Bearer k_arg`.
- `f10-acceptance-2`: no key and no env → `{kind: client, message: {pattern: ACME_API_KEY}}`.
- `f10-acceptance-3-a`: no environment → origins `[https://production.conformance.invalid]`.
  `f10-acceptance-3-b`: `environment: sandbox` → `[https://sandbox.conformance.invalid]`.
- `f10-acceptance-4`: `ACME_BASE_URL` and `environment: sandbox` → `client`, with
  `{pattern: Ambiguous URL}`.
- `f10-acceptance-5`: `acme-version` equals `v3`. A per-request `{Acme-Version: null}` → absent.
- `f10-server-variable`: `environment: regional` → origins `[https://eu.conformance.invalid]`.
- `f10-resource-headers`: `x-cards` is present, and a per-request `X-Cards: 2` wins.

- [ ] **Step 1: Write the failing tests:** the nine scenario files, and `a sub-resource inherits X-Cards`.
- [ ] **Steps 2–5.** Commit `feat(sdk-model,target-typescript,conformance): send resource headers and prove F10`.

---

## Step 4: F12, retries, timeouts and idempotency

### Task 28: Retry and timeout config values, and method defaults (contracts 1, 2; Gate M2-Q45, N8)

**Files.**
- sdk-model:
  - `constants/retry-defaults.constant.ts`, which loses its "M0 does not honour" remarks;
  - the client model service;
  - new `services/duration.service.ts`, with a spec;
  - `interfaces/i-method-model.ts`;
  - new `interfaces/i-request-defaults-model.ts`;
  - the method model service.
- config: honoured keys.
- TS: the four retry and timeout fills, and `resource-method.service.ts`.

`Config/InvalidDuration` is already in F4's table.

**Interfaces.**
- `IMethodModel += requestDefaults: IRequestDefaultsModel | null`, where `IRequestDefaultsModel` is
  `{ timeoutMs, maxRetries: number | null }`.
- `DurationService.parseDurationMs(value: number | string): number | null`, where `null` means invalid.

**Pinned.**
- **Durations.**
  - A non-negative integer is milliseconds.
  - An ISO 8601 duration `P[nD][T[nH][nM][n[.n]S]]` is converted.
  - Years, months, weeks and anything else are `Config/InvalidDuration` [E], at the key.
- **Defaults.** `default_timeout` fills `defaultTimeout`. `default_retries` fills `defaultMaxRetries` and
  the two delays, in seconds.
- **Method defaults (M2-Q45)** are written as `{ …entries, timeout: 2000, maxRetries: 0, ...options }`.
  Per request beats the method, which beats the constructor, which beats the config.
- **`timeout: null`** raises `Config/NotYetHonoured` (N8).

- [ ] **Step 1: Write the failing tests.**
  - `PT60S is 60000, PT1M30.5S is 90500, and P1Y is invalid`;
  - `PT10M writes DEFAULT_TIMEOUT = 600000`;
  - `default_retries {4, 1, 20} fill the three slots`;
  - `'soon' is Config/InvalidDuration at its line`;
  - `a method's timeout 2000 is written before ...options`;
  - `timeout null raises NotYetHonoured`.
- [ ] **Steps 2–5.** Commit `feat(sdk-model,target-typescript): honour default retries, timeouts and method defaults`.

### Task 29: The idempotency key and the retry visibility headers (contracts 7, 8; Review Focus 4)

**Files.**
- sdk-model: `interfaces/i-client-model.ts` (`idempotencyHeader: string | null`), and the client model
  service.
- config: honoured keys (`client_settings.idempotency` and its `.header`).
- runtime:
  - new `internal/utils/uuid.ts`, with a spec;
  - the template's new `idempotencyHeader` slot, `defaultIdempotencyKey`, and the `buildHeaders` groups;
  - `internal/request-options.ts` (`idempotencyKey?: string`).
- TS: the `idempotencyHeader` fill.

**Pinned** (AN-M2a rows 4 and 5).
- **The key.** A non-GET request sets `options.idempotencyKey ??= this.defaultIdempotencyKey()` once,
  before its first attempt. The key is `stainless-node-retry-<uuid4>`. A caller's key, or an explicit
  header, wins.
- **Every attempt** sends `X-Stainless-Retry-Count: <n>`, and `X-Stainless-Timeout:
  <trunc(timeout/1000)>` when a timeout is set. A caller's value wins, because it is applied last.
- **`uuid4`** uses `crypto.randomUUID`, else a typed RFC 4122 v4 fallback.

- [ ] **Step 1: Write the failing tests.**
  - `a retried POST sends one key three times`;
  - `a GET sends none`;
  - `idempotencyKey 'k' is kept`;
  - `the key matches ^stainless-node-retry-[0-9a-f-]{36}$`;
  - `retry counts go 0, 1, 2`;
  - `timeout 2500 sends X-Stainless-Timeout: 2`;
  - `a caller's retry count is kept`.
- [ ] **Steps 2–5.** The M2 header parity cases stay expected failures until task 32. Commit
  `feat(sdk-model,target-typescript): send idempotency keys and retry visibility headers`.

### Task 30: F12 scenarios and page amendments (Gate M2-Q14; Review Focus 3, 4)

**Files.**
- conformance:
  - `client-core` gains `idempotency.header: Idempotency-Key` and `cards.export` (`GET /cards/export`, with
    `default_request_options.timeout: 2000`);
  - `scenarios/{retries,timeouts,idempotency}/*.yml`.
- Wiki, each with a dated note:
  - [F12](../../02-spec/f12-retries-timeouts-idempotency.md) acceptance 1 (D68) and acceptance 6 (M2-Q14);
  - beside `sdk-runtime-features.md:57` and the config reference `:79`, recording that the observed form is
    `stainless-node-retry-<uuid4>`.

**Scenarios.** All use client defaults unless stated.
- `f12-acceptance-1` (retries): 503, 503, 200 → 3 requests, with `backoff` gaps of 500 and 1000.
- `f12-acceptance-2` (retries): 400 → 1 request, `status 400`.
- `f12-acceptance-3` (retries): 429 with `retry-after-ms: 1500` → a `directed` gap of 1500. Then 429 with
  `retry-after: 120` → a `backoff` gap of 500.
- `f12-acceptance-4` (retries): 500 with `x-should-retry: false` → 1 request. 400 with `true` → 2 requests.
- `f12-acceptance-5` (idempotency): `cards.create` against 503, 503, 200 → `idempotency-key`
  `{pattern: ^stainless-node-retry-}`, then `{sameAs: 0}` twice. A GET → `absent`.
- `f12-acceptance-6` (timeouts):
  - set-up: `max_retries: 0`;
  - `cards.export` against `delayHeaders 3000` → `timeout`, with `x-stainless-timeout: 2`;
  - `cards.retrieve` against `delayHeaders 3000` → a result, with `60`.
- `f12-zero-retries` (retries): `max_retries: 0` and 503 → 1 request.
- `f12-connection-reset` (retries): `resetSocket`, then 200 → 2 requests.
- `f12-caller-key` (idempotency): `idempotency_key: k` → `equals k` on every attempt.
- `f12-retry-count` (retries): 503, 503, 200 → `x-stainless-retry-count` 0, 1, 2.

- [ ] **Step 1: Write the failing tests:** the ten scenarios.
- [ ] **Steps 2–5.** A gap any scenario shows is fixed in its owning package, test first. Commit
  `test(conformance): prove F12 and amend F12 acceptance 1 and 6`.

---

## Step 5: F16, the error hierarchy

### Task 31: `requestID`, the status matrix and the error scenarios (Gate M2-Q15)

**Files.**
- runtime: `core/error.ts` gains `readonly requestID: string | null | undefined`, read from
  `requestIDHeader`, with a spec.
- conformance:
  - `scenarios/errors/*.yml`;
  - **harness change** (extends harness tasks 13 and 14): `IExpectedError += errorClass?: string`. The TS
    driver's `error-kind.ts` maps class names to the neutral keys `bad_request`, `authentication`,
    `permission_denied`, `not_found`, `conflict`, `unprocessable_entity`, `rate_limit`, `internal_server`
    and `api`.
- Wiki: [F16](../../02-spec/f16-errors.md) contract 2 (M2-Q15), and the G24 note's lithic v0.143.0 →
  Anthropic 0.85.0 runtime reference (D61), each with a dated note (appendix §D; moved from foundation task 1).

**Pinned.**
- Only `requestID` is added.
- AN's fifth `type` argument is Anthropic's own and is not written.
- Every class name and message is unchanged (P2).

**Scenarios** (all in `errors`):
- `f16-acceptance-1`: `max_retries: 0`, with ten calls against 400, 401, 403, 404, 409, 422, 429, 500, 503
  and 418 → `errorClass` `bad_request`, `authentication`, `permission_denied`, `not_found`, `conflict`,
  `unprocessable_entity`, `rate_limit`, `internal_server`, `internal_server` and `api`.
- `f16-acceptance-2`: 404 with `{message: no such card}` and `x-request-id: req_9` → message `equals 404 no
  such card`, `status 404` and `requestID req_9`.
- `f16-acceptance-3`: a first call against `refuse` ×3, with the client defaults → `connection`, after 3
  requests. A second call against `hang`, with `requestOptions {timeout: 200, max_retries: 0}` (harness
  built-in request names) → `timeout`.
- `f16-acceptance-4`: `abortAfterMs 100` against `hang` → `abort`, with 1 request.
- `f16-message-forms`, each against a 404:

  | Body | Message |
  |---|---|
  | `{message: {code: 1}}` | `404 {"code":1}` |
  | `{detail: x}` | the whole body |
  | none | `404 status code (no body)` |
  | `rawBody: oops` | `404 oops` |

- `f16-last-attempt`: 503, 503, 404 → `not_found`.

- [ ] **Step 1: Write the failing tests:** `APIError reads requestID from x-request-id`, and the six
  scenarios.
- [ ] **Steps 2–5.** Commit `feat(target-typescript,conformance): read the request ID and prove F16`.

---

## Step 7: F18, the rest (task 34 waits for protocol task 45, X5)

### Task 32: Platform headers, `User-Agent` and `omit_stainless_headers` (contracts 9, 10; Gate N3, N4)

**Files.**
- runtime:
  - new `internal/detect-platform.ts`, with a spec;
  - new `version.ts`;
  - the template's `getUserAgent`, and the platform part of the `defaultHeaders` group.
- sdk-model: `IClientModel.isStainlessHeadersOmitted`.
- config: honoured keys.
- TS: the `defaultHeaders` fill.
- conformance: a new fixture `client-quiet` (`client-core` plus `omit_stainless_headers: true`), and the
  scenarios `scenarios/escapeHatches/f18-acceptance-5-a.yml` and `-b.yml` (protocol X7).
- Parity:
  - the parity `stainless.yml` gains `default_timeout: 600000` (AN's 10 minutes), recorded in the
    derivation log;
  - `cases.ts` promotes `.stainless-headers`, and `.user-agent` if N4 holds;
  - `wire-comparison.ts` compares the user agent's version by presence (N4).

**Pinned** (AN-M2a row 8).
- **The values.** The OS, Arch and Runtime vocabularies are F18 contract 9's. `X-Stainless-Lang` is `js`,
  and `X-Stainless-Package-Version` is `VERSION`. They are computed once.
- **The browser branch** uses typed `globalThis` reads, with no `@ts-ignore`.
- **`User-Agent`** is `` `${this.constructor.name}/JS ${VERSION}` ``, with `VERSION = '0.1.0-alpha.1'`
  (N3).
- **`omit_stainless_headers: true`** drops the platform headers, `X-Stainless-Retry-Count` and
  `X-Stainless-Timeout`. `User-Agent` stays. The default is `false`.

**Scenarios.**
- `f18-acceptance-5-a`: on `client-core`, the six platform headers and `x-stainless-retry-count` are
  `present`.
- `f18-acceptance-5-b`: on `client-quiet`, all eight are `absent`.

- [ ] **Step 1: Write the failing tests.**
  - `win32 is Windows, and aarch64 is arm64`;
  - `User-Agent is Acme/JS 0.1.0-alpha.1`;
  - the two scenarios;
  - the parity promotions.
- [ ] **Steps 2–5.** Tally: 42 passed, 3 skipped (CP6). Commit
  `feat(sdk-model,target-typescript): send platform headers and User-Agent, and honour omit_stainless_headers`.

### Task 33: `fetchOptions`, undocumented calls and extra fields (contracts 3–7)

**Files.**
- runtime:
  - the template: `fetchOptions` on `ClientOptions` and on the instance, merged in `buildRequest` as
    `{…, ...this.fetchOptions, ...options.fetchOptions}`;
  - `internal/types.ts` (`MergedRequestInit`);
  - `internal/request-options.ts`.
- conformance:
  - `scenarios/escapeHatches/f18-acceptance-2.yml` and `-3.yml`;
  - **harness change** (extends harness tasks 14 and 16): a `target` of `get`, `post`, `put`, `patch` or
    `delete` with no method of that name calls the client's verb helper, with `args {path, body, query}`.

**Pinned.**
- **Undocumented calls.** The verb helpers go through `request()`, so auth, retries and errors apply.
- **Undocumented params.** One on a non-GET method reaches the body through the rest spread. One on a GET
  reaches the query. `options.body` and `options.query` replace them, as AN does.
- **Unknown response properties** are kept.

**Scenarios.**
- `f18-acceptance-2`: `post /undocumented` with body `{a: 1}`, against 503 then 200 → 2 requests, each
  with `authorization` present and body `{a: 1}`.
- `f18-acceptance-3`: a response of `{id: card_1, foo: bar}` → the result has `foo`.

- [ ] **Step 1: Write the failing tests.**
  - `fetchOptions {keepalive: true} reaches fetch, and the per-request value wins`;
  - `a custom fetch is called with this undefined`;
  - the two scenarios.
- [ ] **Steps 2–5.** Commit `feat(target-typescript,conformance): add fetchOptions and prove undocumented calls`.

### Task 34: Logging and redaction (contract 8; Gate M2-Q42, N5; Review Focus 5)

**Files.**
- runtime:
  - new `internal/utils/log.ts`, with a spec;
  - the template: `logLevel` and `logger`, the new `logEnvName` slot, and AN's debug and info lines in
    `makeRequest`;
  - `internal/parse.ts`: the props gain `requestLogID`, `retryOfRequestLogID` and `startTime`.
- TS: the `logEnvName` fill, and the redaction list in the `authMembers` fill. The list comes from
  `securitySchemes` (protocol X5), through whichever unit fills `authMembers` (CP5).
- conformance:
  - `scenarios/escapeHatches/f18-acceptance-4.yml`;
  - **harness change** (extends harness tasks 13, 14 and 16): `IScenarioClient.captureLogs?: true` makes the
    driver pass a recording `logger`; `IDriverReport.logs: string[]`; `IScenarioExpectation.logs?:
    {present?, absent?: string[]}`; and the built-in client name `log_level` maps to `logLevel`.

**Pinned** (AN-M2a row 9).
- **Levels.** `LogLevel` is `off`, `error`, `warn`, `info` or `debug`, with default `warn`. A bad value
  warns and is ignored.
- **Sources.** The `logLevel` option beats `<PREFIX>_LOG`.
- **Redaction.** `formatRequestDetails(details, redactedNames)` writes `***` for each redacted header, and
  for each redacted query parameter in the URL. The redacted names are:
  - `authorization`, `cookie` and `set-cookie`;
  - each API-key header or query name;
  - each auth-bound `send_in_header` or `send_as_query_param` (N5).
- **`response_headers`** keeps `Config/NotYetHonoured` (M2-Q42).

**Scenario.** `f18-acceptance-4`: `captureLogs`, `log_level: debug` and `api_key: secret_k` → the logs
contain `sending request` and do not contain `secret_k`.

- [ ] **Step 1: Write the failing tests.**
  - `ACME_LOG=debug logs, and logLevel off logs nothing`;
  - `a basic-auth debug log has no credential`;
  - `a query API key is *** in the logged URL`;
  - the scenario.
- [ ] **Steps 2–5.** Commit `feat(target-typescript,conformance): log requests with credentials redacted`.

---

## Names to confirm

Each is suggest-and-confirm. None is used until it is confirmed.

| Kind | Proposed | For | Alternatives |
|---|---|---|---|
| Engine | `ClientBaseSlot`, `ClientBaseSlotFault`, `IClientBaseSlotFill`, `IClientBaseSlotWriter`, `ClientBaseSlotException` | Task 21 | `ClientTemplateSlot…` |
| Slots (N2) | `clientImports`, `environments`, `optionAssignments`, `defaultQuery`, `initialRetryDelay`, `maxRetryDelay` | Tasks 22, 26 | one `retryBackoff` block |
| Runtime constant | `requestIDHeader` in `internal/headers.ts` | Tasks 22, 31 | a literal at each read, as AN does |
| Model | `ClientOptionValue`, `IHeaderEntryModel`, `IOptionTransportModel`, `OptionTransportLocation`, `IRequestDefaultsModel`, `IResourceModel.defaultHeaders`, `IClientModel.isStainlessHeadersOmitted` | Tasks 24–32 | `IDefaultHeaderModel` |
| Services | `ClientOptionModelService`, `EnvironmentModelService`, `DurationService` | Tasks 24, 25, 28 | — |
| Fixtures | `client-core`, `client-quiet` | Tasks 27, 32 | `client`, `client-omit-headers` |
| Harness additions | `IExpectedError.message`, `.errorClass` (and its neutral keys), `captureLogs`, `logs`, verb-helper targets | Tasks 27, 31, 33, 34 | — |
| Parity | `wire.models.retrieve.request-id` | Task 23 | — |

**Dated note, 2026-11-07 (OD-9, protocol task 56).** The final M2a parity tally is 43 passed and 3 skipped, not
42 / 3: `adaptations.spec.ts` (task 49) added one passed test. The case-by-case account is
[parity gate plan §13](parity-gate-plan-v1.md#13-amendments-during-m2a-2026-11-07).
