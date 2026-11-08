---
title: M2a protocol plan tasks (v1) — tasks 42–49
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a protocol plan — tasks 42–49

This page continues the [M2a protocol plan](m2a-protocol-plan-v1.md) for **stainlex**, the open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration. The plan is split
over three pages to keep each within the page budget. The plan page's decisions (M2-Q*n*, PR-1, PR-2),
cross-plan assumptions (X1–X14), builder's calls, Global Constraints and Review Focus bind every task
below. Tasks 42–46 finish F11 (design §4.2 step 6). Tasks 47–49 start F19 (step 8).

---

### Task 42: Per-endpoint selection and the query API key in the runtime (F11 contracts 2 and 5)

**Files:**
- Modify runtime `src/client-base.ts`. In the `authMembers` stand-in, give a two-scheme client a
  selection, `authQuery` and the pre-send error. Add a block slot `authQuery` at the query merge site of
  `buildRequest` (client task 21: a slot is added by the task that first needs it). Its stand-in merges
  `await this.authQuery(options)`, and its fill is empty unless a scheme sends its key in the query.
- Modify `src/internal/request-options.ts`: `RequestOptions.__security`, and
  `export type SecurityRequirement`.
- Test: `src/client-base.spec.ts` (the client plan's), in a new `describe('per-endpoint security')`.

**Interfaces:** Produces these runtime members:
- `type SecurityRequirement = { [helper: string]: true | readonly string[] }`;
- `RequestOptions.__security?: SecurityRequirement | readonly SecurityRequirement[]`;
- `protected async authQuery(opts: FinalRequestOptions): Promise<Record<string, string> | undefined>`.
  It is written only when a scheme sends its key in the query. AN has no such member (raw 09 §14: "no
  TypeScript output found"), so it is UNCONFIRMED surface.
- A private selection helper: `#selectHelpers(opts): readonly string[]`, the helpers to call. It, and the
  `__security` handling, are written only by an `authMembers` fill that needs them (per-endpoint security
  or an OAuth2 scheme), so a legacy SDK's `client.ts` keeps its M1b auth members.
- Block slot `authQuery` (X4's rule; added to `ClientBaseSlot`).

Consumes X2 and X3.

**Gate:** M2-Q16.

Pinned:
- **No `__security`** sends every helper's credential, as M1b did.
- **With `__security`,** the alternatives are tried in listed order. The first whose helpers all have
  their options set (basic needs both, OAuth2 both id and secret) is used, and only its credentials are
  sent.
  - `{}` sends nothing.
  - An explicit `__security: {}` sends nothing, whatever the edition. The OAuth2 token request uses it
    (task 44).
- **When none fits,** `authHeaders` throws `<Client>Error` before `fetch` is called. The message is
  `No credentials for this request: set apiKey, or clientId and clientSecret.`: the options of each
  alternative are joined by ` and `, the alternatives by `, or `. The wording is UNCONFIRMED.
- **The query key** is merged as `{...pathQuery, ...authQuery, ...defaultQuery, ...query}`.

- [ ] **Step 1: Write the failing tests:**
  - `__security {bearerAuth: true} with apiKey and bearerToken set sends Authorization only`;
  - `[{apiKeyAuth: true}, {bearerAuth: true}] with only bearerToken set sends Authorization: Bearer t`;
  - `[{}, {apiKeyAuth: true}] with no key sends no auth header`;
  - `[{}, {apiKeyAuth: true}] with a key set sends no X-Api-Key (first satisfiable, UNCONFIRMED)` (Review Focus 1);
  - `an unsatisfiable requirement rejects with StainlexError "No credentials for this request: set bearerToken." and fetch is never called`;
  - `a query key sends ?api_key=k; the call's own api_key wins`;
  - `__security {} sends no credential with per-endpoint off`;
  - `no __security sends every credential`.
- [ ] **Step 2:** `pnpm vitest run --project unit packages/targets/typescript/runtime`; FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** PASS. Type-check and lint the runtime tree. Run `pnpm check` and `pnpm test:parity`.
- [ ] **Step 5:** Commit `feat(runtime): select credentials per endpoint and send an API key in the query`.

### Task 43: The writer passes each method's requirement, and `perEndpointSecurity` is honoured (F11 contract 5; F3)

**Files:**
- Grow TS `services/client-auth-header.service.ts` (foundation task 2; X2). It renders the `authMembers`
  fill for selection and for `authQuery`, and the per-method `__security` literal. If it would pass 300
  counted lines, split the per-method literal into its own unit in this task.
- Modify `client-shape.service.ts`: remove `multipleSecuritySchemes`; narrow `unsupportedSecurityScheme`
  to cookie keys and OAuth2 client credentials (task 45 removes the OAuth2 case); delete the remark about
  the edition switch.
- Modify `resource-method.service.ts` (`__security` in the request options), the client writer's
  `IClientBaseSlotWriter` fill for `authMembers` (client task 22), `typescript.module.ts`, writer-kit
  `enums/unwritable-shape-kind.enum.ts`, the owners constant, and config
  `constants/edition-registry.constant.ts` (`perEndpointSecurity.isHonoured: true`).
- Tests: `security-requirement.acceptance.spec.ts` (extend) and `client-auth-header.service.spec.ts`.

**Interfaces:** Produces:
- `ClientAuthHeaderService.renderRequirement(method: IMethodModel, client: IClientModel): string | null`;
- `ClientAuthHeaderService.renderAuthMembers(client: IClientModel, casing: ICasingModel): string` (it
  grows the method foundation task 2 moved, under whatever name task 2 confirms).

**Gate:** M2-Q16. **Supersedes:** ruling T42-b's use of `multipleSecuritySchemes`, and the
`client-shape.service.ts` remark.

Pinned:
- **Under per-endpoint security,** every method gets `__security`, written after `...options`.
  - One alternative is an object (`{ bearerAuth: true }`); several are an array (`[{}, { apiKeyAuth: true }]`).
  - An operation with no effective security gets `__security: {}`.
- **Under an older edition** (or `per_endpoint_security: false`), nothing is written, so the output is
  byte-identical to today's: the `authQuery` slot's fill is empty and `authMembers` keeps its M1b form.
- **An API key in the query** is now written under both editions.
- **An API key in a cookie** stays refused, with owner `F11 (phase 2)` (PR-2).

- [ ] **Step 1: Write the failing tests:**
  - `edition 2026-01-30 writes __security: { bearerAuth: true } after ...options for an operation listing only BearerAuth`;
  - `[{}, {ApiKeyAuth: []}] writes __security: [{}, { apiKeyAuth: true }]`;
  - `edition 2025-10-08 writes no __security, and the M1 e2e output is byte-identical` (Review Focus 4);
  - `two schemes under per-endpoint security build`;
  - `a query API key builds, and authQuery returns { api_key: this.apiKey }`;
  - `a cookie API key stays refused as unsupportedSecurityScheme, owner F11 (phase 2)`;
  - `the generated SDK of a three-scheme per-endpoint config type-checks`;
  - `edition 2026-01-30 raises no Config/NotYetHonoured for perEndpointSecurity`.
- [ ] **Step 2:** Run the typescript, config and writer-kit projects; FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** PASS. Run `pnpm check` and `pnpm test:parity`.
- [ ] **Step 5:** Commit `feat(target-typescript,config): write per-endpoint security and the query API key, and honour perEndpointSecurity`.

### Task 44: The OAuth2 client-credentials token manager (F11 contract 6; M2-Q35, M2-Q36)

**Files:**
- Create runtime `src/internal/oauth.ts` and `src/internal/oauth.spec.ts`.
- Modify `src/client-base.ts`:
  - the `authMembers` stand-in gains one OAuth2 helper and its manager field;
  - a private 401-replay helper is called from `makeRequest`;
  - add the `URLSearchParams` passthrough if X3 left it out.
- Step 0: append a dated row to
  [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md). Body building
  passes `URLSearchParams` and `FormData` through unchanged, and sends an object body whose content type
  is form-urlencoded through `stringifyQuery` (AN `client.ts:1002-1043`). Paraphrase it.

**Interfaces:** Produces these runtime members (names to confirm):
- `type ClientCredentials = { tokenURL: string; clientID: string; clientSecret: string }`;
- `class ClientCredentialsTokenManager`, with
  `constructor(client: BaseStainlexClient, credentials: () => ClientCredentials | null)`,
  `getToken(scopes: readonly string[]): Promise<string>` and `invalidate(token: string): void`.

**Gate:** M2-Q35, M2-Q36. **After:** client task 29 (the idempotency key and `X-Stainless-Retry-Count`
the replay test checks). `AuthenticationError` already exists (`core/error.ts:130`).

Pinned:
- **The token request.** The first `getToken` sends `client.post(tokenURL, { body, headers, __security: {} })`:
  - `body` is a `URLSearchParams` of `grant_type=client_credentials`, then `scope` (the scopes joined by
    a space) when there are any;
  - the headers are `Content-Type: application/x-www-form-urlencoded` and
    `Authorization: Basic base64(formEncode(id) + ':' + formEncode(secret))` (RFC 6749 §2.3.1).
- **The token response.** `access_token` must be a string, or the request throws `<Client>Error`:
  `The token endpoint returned no access_token.`. `token_type` is not checked (UNCONFIRMED).
- **The cache.** One entry per sorted, de-duplicated scope set. Each entry is single-flight: a pending
  promise is shared, and a rejection clears it.
- **Freshness.** A token is fresh while `now < obtainedAt + (expires_in − 30) · 1000`. With no
  `expires_in`, it stays until it is invalidated.
- **The 401 replay.** When a 401 answers a request that sent an OAuth2 token, the token is invalidated (if
  it is still the cached one), and the request is re-sent once with a fresh token.
  - The replay has no backoff, uses no retry, and keeps the idempotency key and `X-Stainless-Retry-Count`.
  - A second 401 surfaces as `AuthenticationError` (F16).
- **Copies.** A `withOptions` copy constructs its own manager.

- [ ] **Step 1: Write the failing tests:**
  - `ten concurrent getToken calls send one token request` (Review Focus 2);
  - `the token request is POST with body grant_type=client_credentials&scope=read+write and Authorization: Basic Y2lkOmNzZWNyZXQ=` (id `cid`, secret `csecret`);
  - `the token request carries no X-Api-Key or Bearer credential of the client`;
  - `with expires_in 31 the token is reused at +0.9 s and refetched at +1.1 s` (fake timers);
  - `a token with no expires_in is reused until a 401`;
  - `scopes [read] and [write] keep two tokens; [write, read] reuses [read, write]`;
  - `a rejected token request clears the entry, and the next call refetches`;
  - `token 503, 503, 200 succeeds after two retries`;
  - `a 401 refetches once and replays with the same Idempotency-Key and X-Stainless-Retry-Count`;
  - `a second 401 rejects with AuthenticationError`;
  - `a withOptions copy fetches its own token`;
  - `access_token missing rejects with "The token endpoint returned no access_token."`.
- [ ] **Step 2:** Run the runtime project; FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** PASS. Type-check and lint the runtime tree. Run `pnpm check` and `pnpm test:parity`.
- [ ] **Step 5:** Commit `feat(runtime): fetch, cache and refresh OAuth2 client-credentials tokens`.

### Task 45: OAuth2 is written (F11 contract 6, TypeScript surface)

**Files:**
- Modify TS `client-auth-header.service.ts` (the OAuth2 helper fill), `runtime-files.service.ts` (copy
  `internal/oauth.ts` only when a scheme has a `tokenUrl`), `client-shape.service.ts` (remove the OAuth2
  case of `unsupportedSecurityScheme`), and the owners constant.
- Tests: `client-auth-header.service.spec.ts`, `security-requirement.acceptance.spec.ts`, and
  `runtime-files.service.spec.ts`.

**Interfaces:** Consumes task 44's manager and X2's helper naming.

Pinned:
- **The helper.** For an OAuth2 scheme with a `tokenUrl`, it returns `undefined` when the `client_id` or
  `client_secret` option is unset. Otherwise it returns `Authorization: Bearer <token>`.
- **Scopes.** Under per-endpoint security they come from the selected `__security` entry. Under an older
  edition they come from the root list's requirement for that scheme, written as a constant.
- **Option names** are the config's own, cased: `client_id` becomes `clientId` (F11 TypeScript surface).
- **A scheme with no `tokenUrl`** writes a bearer helper (task 40).

- [ ] **Step 1: Write the failing tests:**
  - `an oauth2 clientCredentials config builds with clientId and clientSecret options, and copies internal/oauth.ts`;
  - `an SDK with no OAuth2 scheme ships no internal/oauth.ts`;
  - `an operation requiring {OAuth: [read]} writes __security: { oAuth: ['read'] }`;
  - `an authorizationCode-only scheme writes a bearer helper`;
  - `the generated OAuth2 SDK type-checks`;
  - `unsupportedSecurityScheme is raised only for a cookie key`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`.
- [ ] **Step 5:** Commit `feat(target-typescript): write OAuth2 client credentials`.

### Task 46: F11 scenarios, the vitest rename and the F11 status note (`f11-acceptance-1..5`)

**Files:**
- Create `packages/conformance/fixtures/auth-legacy/` (edition `2025-10-08`; `ApiKeyAuth` in the
  `X-Api-Key` header; `BearerAuth` with `scheme_keyword: Token`).
- Create `packages/conformance/fixtures/auth/` (edition `2026-01-30`; `ApiKeyAuth`, `BearerAuth`,
  `QueryKey` (`in: query`, `api_key`), and `OAuth` (`clientCredentials`, `tokenUrl:
  https://auth.conformance.invalid/oauth/token`, scope `read`); every option `nullable`).
- Create in `packages/conformance/scenarios/authentication/`:
  - `f11-acceptance-1.yml`, `-2-a.yml`, `-2-b.yml`, `-3.yml`, `-4.yml`, `-5.yml`;
  - `f11-query-api-key.yml`, `f11-unsatisfiable-before-send.yml`, `f11-optional-auth-with-key.yml`,
    `f11-token-rejected-replayed.yml` and `f11-token-rejected-twice.yml`.
- Harness change (X10; harness "Adding a scenario" step 4): add `IScenarioCall.waitMs?: number` (a
  non-negative integer) to the interface, the Ajv schema and the TS driver template, citing harness tasks
  10 and 15. The driver waits that long before starting the call. Test: `a call with waitMs: 200 starts
  no earlier than 200 ms after the previous call settled`.
- Modify `authentication.acceptance.spec.ts`: rename `f11-acceptance-1` to
  `a scheme keyword replaces Bearer` (D66).
- Modify wiki [F11](../../02-spec/f11-authentication.md): add a dated M2a status note, and record the
  ruling on acceptance 4 (M2-Q35: a real 31 s expiry against the 30 s skew, not a mock clock).
- Modify [pending work](../../05-roadmap/pending-work.md) §2: tick the F11 rows; the cookie row stays,
  owner phase 2.

**Gate:** M2-Q35. **After:** client task 29 (scenario `5` checks `x-stainless-retry-count`).
**Consumes:** X7–X10 and X12.

Pinned (each assertion is in the scenario's expected request log):

| Scenario | Fixture and call | Expected |
|---|---|---|
| `1` | `auth-legacy`, `bearer_token: abc` | `authorization` exactly `Token abc` |
| `2-a` | `auth-legacy`, both credentials, an operation that lists only `BearerAuth` | `x-api-key` and `authorization` present |
| `2-b` | `auth`, the same | `authorization: Bearer t` present; `x-api-key` absent |
| `3` | `auth`, no credentials, `[{}, {ApiKeyAuth: []}]` | No auth header; the result is ok |
| `4` | `auth`, `client_id: cid`, `client_secret: csecret`, `mode: concurrent`, `concurrency: 10`; then a call with `waitMs: 1500` | Exactly one token POST before the ten GETs, with `body.text` exactly `grant_type=client_credentials&scope=read` and `authorization: Basic Y2lkOmNzZWNyZXQ=`. The GETs carry `Bearer t1`. The later call causes a second token POST and carries `Bearer t2`. The token responses have `expires_in: 31` |
| `5` | `auth`, token route answers 503, 503, then 200 | Three token POSTs, with gaps in the F12 bands around 500 ms and 1000 ms, and `x-stainless-retry-count` 0, 1 and 2; the API call succeeds |
| `query-api-key` | `auth`, `query_key: k` | Query pair `api_key=k`; no `x-api-key` |
| `unsatisfiable-before-send` | `auth`, no credentials, a `BearerAuth`-only operation | Error kind `client`; no request reaches the server |
| `optional-auth-with-key` | `auth`, `api_key: k`, `[{}, {ApiKeyAuth: []}]` | `x-api-key` absent (first satisfiable, UNCONFIRMED) |
| `token-rejected-replayed` | `auth`; API answers 401, then 200 | Two token POSTs; the API calls carry `Bearer t1`, then `Bearer t2`; the result is ok |
| `token-rejected-twice` | `auth`; API answers 401 twice | Error kind `status`, 401 |

- [ ] **Step 1:** Write the fixtures and scenarios. Run the authentication row; it must FAIL only where a
  behaviour is missing, never on a loader error.
- [ ] **Step 2:** Fix what fails within tasks 40–45's scope. Rename the vitest test.
- [ ] **Step 3:** The authentication row passes on Node 24. Run `pnpm check`, `pnpm test:parity` and
  `python tools/verify-wiki.py`.
- [ ] **Step 4:** Commit `test(conformance): F11 authentication scenarios and status`.

### Task 47: `query_settings` in the SDK model, and bracket-named parameters (F19 contracts 1–3; ruling R22 superseded)

**Files:**
- Create sdk-model `interfaces/i-query-settings-model.ts`, `enums/array-format.enum.ts` and
  `enums/nested-format.enum.ts`.
- Modify `interfaces/i-sdk-model.ts`, `constants/query-style.constant.ts` (the sent style depends on the
  format; `defaultQuerySettings` is deleted once orphaned), `services/parameter-serialisation.service.ts`,
  `services/method-parameter.service.ts` (bracket names), the SDK-model builder, and config
  `honoured-keys.constant.ts` (its R22 remark).
- Tests: `parameter-serialisation.service.spec.ts` and `method-parameter.service.spec.ts`.

**Interfaces:** Produces:
- `IQuerySettingsModel { arrayFormat: ArrayFormat; nestedFormat: NestedFormat }`;
- `ISdkModel.querySettings: IQuerySettingsModel`;
- `enum ArrayFormat { comma, repeat, indices, brackets }` and `enum NestedFormat { brackets, dots }`.

The defaults are `comma` and `brackets` (CR:114-115).

Pinned:
- **Every value is honoured.** No `Config/NotYetHonoured` is raised for `query_settings` (supersedes
  R22).
- **The style check reads the format.**
  - `comma` agrees with `form` and `explode: false`; `repeat` with `form` and `explode: true`.
  - `indices`, `brackets` and `dots` have no OpenAPI style, so an explicit array or object `style` raises
    `Parameter/StyleNotHonoured`, naming what is sent.
- **Bracket names** (F19 contract 3):
  - Under `brackets`, a trailing `[]` is stripped from the SDK name and raises
    `Parameter/NameHasBrackets` (Note). The runtime adds the brackets back.
  - Under `brackets`, an array query parameter without `[]`, beside one that has it, raises
    `Parameter/MissingBrackets` (Error) at the parameter without.
  - A `[]` name under any other format raises `Parameter/BracketsFormatNotSet` (Warning). The SDK name
    is stripped, and the wire name is kept as written.
  - When each code fires is UNCONFIRMED. S9 names the codes only.

- [ ] **Step 1: Write the failing tests:**
  - `query_settings {array_format: repeat, nested_format: dots} gives querySettings {repeat, dots} and no Config/NotYetHonoured`;
  - `no query_settings gives {comma, brackets}`;
  - `style form, explode true under repeat raises nothing; under comma raises Parameter/StyleNotHonoured`;
  - `ids[] under brackets is named ids and raises one Parameter/NameHasBrackets (Note)`;
  - `ids[] beside tags under brackets raises Parameter/MissingBrackets (Error) at tags`;
  - `ids[] under comma raises Parameter/BracketsFormatNotSet (Warning), and the wire name stays ids[]`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`.
- [ ] **Step 5:** Commit `feat(sdk-model): honour every query_settings format and diagnose bracket-named parameters`.

### Task 48: The query encoder takes the format (F19 contracts 1–3; M2-Q38; PR-1)

**Files:**
- Modify runtime `src/internal/utils/query.ts` (X3), which takes a format, and its
  `src/internal/utils/query.spec.ts`.
- Modify `src/client-base.ts`: `protected stringifyQuery` passes `{ arrayFormat: /* @stainlex-slot
  queryArrayFormat */ 'comma', nestedFormat: /* @stainlex-slot queryNestedFormat */ 'brackets' }`.
- Modify TS `enums/client-base-slot.enum.ts` (two members), the client writer's slot fills (client task 22;
  X4), and `client-base-template.service.spec.ts` (the slot table).

**Interfaces:** Produces:
- `type QueryFormat = { arrayFormat: 'comma' | 'repeat' | 'indices' | 'brackets'; nestedFormat: 'brackets' | 'dots' }`;
- `stringifyQuery(query: object, format: QueryFormat): string`;
- value slots `queryArrayFormat` and `queryNestedFormat` (X4).

**Gate:** M2-Q38, PR-1.

Pinned:
- **Each pair** is `encodeURIComponent(key)=encodeURIComponent(value)` joined by `&`, in key order, as AN
  does. So a space is `%20`, where today's `searchParams` writes `+`.
- **Arrays:**
  - `comma`: `ids=a,b`;
  - `repeat`: `ids=a&ids=b`, never collapsed;
  - `indices`: `ids[0]=a&ids[1]=b`;
  - `brackets`: `ids[]=a&ids[]=b`.
- **Objects:** `brackets` gives `filter[status]=open` and `dots` gives `filter.status=open`, depth first.
- **An object inside an array** is encoded only under `indices` (`items[0][name]=x`). Every other format
  throws `<Client>Error`, as today.
- **Values:** `undefined` is dropped, and `null` is `key=` (PR-1, as AN). Booleans are `true` and
  `false`, and strings pass as given, so a date is sent as the ISO 8601 text it holds.
- **The slot.** A default config fills it with exactly the stand-in, so the output does not change
  (Review Focus 4).

- [ ] **Step 1: Write the failing tests:**
  - `comma: {ids: ['a','b'], filter: {status: 'open'}} gives ids=a%2Cb&filter%5Bstatus%5D=open`;
  - `repeat + dots gives ids=a&ids=b&filter.status=open` (Review Focus 3);
  - `indices gives ids%5B0%5D=a&ids%5B1%5D=b`;
  - `brackets gives ids%5B%5D=a&ids%5B%5D=b`;
  - `null gives k=; undefined is dropped`;
  - `an object in an array throws under comma and encodes under indices`;
  - `a space is %20`;
  - `the query-format slots hold 'repeat' and 'dots' for that config`;
  - `a default config's generated diff from the previous commit is the one stringifyQuery line, and its
    requests are wire-identical` (the M1 e2e snapshots are updated in this task);
  - `the slot table and the template's markers match one for one`.
- [ ] **Step 2:** Run the runtime and typescript projects; FAIL. **Step 3: Implement.**
- [ ] **Step 4:** PASS; `pnpm check`; `pnpm test:parity`.
- [ ] **Step 5:** Commit `feat(runtime,target-typescript): encode queries in every query_settings format`.

### Task 49: Header parameters, and `stripHeaderParameters` removed (F19 contract 5; F10; parity plan §4)

**Files:**
- Modify sdk-model `services/method-parameter.service.ts`: `Parameter/HeaderIsNullable`,
  `Parameter/PathIsOptional` and `Parameter/PathIsNullable`, all Notes.
- Modify TS `method-shape.service.ts` (`listParameterShapes` places headers; `paramsLocation` narrows to
  cookies, owner `F19 (phase 2)`; PR-2), `resource-method.service.ts` (header destructuring and
  `buildHeaders`), `constants/params-argument-names.constant.ts` (add `Header param:`),
  `resource-type-declaration.service.ts`, and the owners constant.
- Modify `test/parity/anthropic-0.85.0/adaptations.ts`: delete `stripHeaderParameters`; `adaptations`
  becomes `[]`.
- Step 0: append a dated row to
  [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md), paraphrased,
  for the call form AN uses (`resources/models.ts:18-53`). A header parameter is destructured from the
  params with the query fields, and sent as `headers: buildHeaders([{ ...(x?.toString() != null ? {
  '<wire-name>': x?.toString() } : undefined) }, options?.headers])`.
- Tests: `parameter-locations.acceptance.spec.ts` and `method-parameter.service.spec.ts`.

Pinned:
- **The call form** is AN's.
  - A required header parameter uses the same spread form (UNCONFIRMED).
  - An array value is sent through `toString()`, so it is comma-joined (AN).
  - The caller's `options.headers` comes later in `buildHeaders`, so it overrides the parameter (Review
    Focus 5).
- **The doc comment** of a field in a params type that mixes locations starts with `Header param:`
  (recorded).
- **The SDK name** is cased like a query name, with a hyphen read as a word break: `x-trace-id` becomes
  `xTraceID` under the default initialisms. The wire name is sent as the spec writes it.
- **A nullable header** becomes non-nullable, and `Parameter/HeaderIsNullable` is raised.
- **A path parameter** marked `required: false` raises `Parameter/PathIsOptional`. A nullable one raises
  `Parameter/PathIsNullable`. Both are treated as required and non-nullable, which M1b already does
  silently.
- **An `x-stainless-const` header** is filled in.
- **A cookie parameter** stays refused (PR-2).
- **Parity.** Once the adaptation is gone, the reference's header parameters (`anthropic-version`, `anthropic-beta`, `x-api-key`) become optional params. **Corrected 2026-11-08 (OD-59, M2c task 135):** `anthropic-version` does not. AN has no such field on any method and its client sends the header itself, so a header parameter named by a `client_settings.default_headers` key or an option's `send_in_header` is client-managed and left out of params (`isParamsField`, UNCONFIRMED against Stainless); the derived parity config declares `anthropic-version: '2023-06-01'` as a default header. `anthropic-beta` stays a params field (`betas`); `x-api-key` is unchanged, an open difference.
  The wire cases pass none, so they are unchanged. `wire.models.list.page-result` is expected to start
  passing: the page's serialised `options.headers` then match AN's `buildHeaders` result. If it passes,
  promote it (X6). If not, task 55 finds the difference.

- [ ] **Step 1: Write the failing tests:**
  - `a header parameter anthropic-beta writes buildHeaders([{ ...(anthropicBeta?.toString() != null ? { 'anthropic-beta': anthropicBeta?.toString() } : undefined) }, options?.headers])`;
  - `options.headers overrides a header parameter at run time`;
  - `the header field's doc starts with Header param:`;
  - `a nullable header raises Parameter/HeaderIsNullable (Note) and is typed non-nullable`;
  - `a path parameter with required: false raises Parameter/PathIsOptional (Note)`;
  - `a cookie parameter stays refused as paramsLocation, owner F19 (phase 2)`;
  - `the parity adaptations list is empty`;
  - `pnpm test:parity` passes at the current tally (X6), the build case passing without the adaptation.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`.
- [ ] **Step 5:** Commit `feat(sdk-model,target-typescript): write header parameters and drop stripHeaderParameters`.

---

Tasks 50–58 continue on the [second tasks page](m2a-protocol-plan-tasks-2-v1.md).
