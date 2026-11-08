---
title: M2a protocol plan (v1) — tasks 40–58
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a Runtime Foundation — Protocol Implementation Plan (tasks 40–58)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one commit on the local branch `m2a-runtime`. Never push.
>
> **Execution order** ([M2 design](m2-design-v1.md) §4.2). This plan is steps 6 (F11), 8 (F19), 9 (F13)
> and 10 (close). It is lane 2 after the [foundation plan](m2a-foundation-plan-v1.md) (tasks 1–9), beside
> the [harness](m2a-harness-plan-v1.md) and [client](m2a-client-plan-v1.md) plans on lane 1. The F19 work
> that needs no client template (49–51) comes first; then 40–41, 47–48 and 52 (after client 22), 42–43
> (after client 26), 44–46 and 53–55 (after client 29). Client task 34 waits for task 45. Tasks 56–58 run
> last. The [M2a execution order](m2a-foundation-plan-v1.md#m2a-execution-order) table is the schedule.
>
> Tasks 40–41 are on this page. Tasks 42–49 are on the [tasks page](m2a-protocol-plan-tasks-v1.md), and tasks
> 50–58 on the [second tasks page](m2a-protocol-plan-tasks-2-v1.md).

**Goal:** Give **stainlex**, the open-source SDK generator with the full functionality of Stainless and
native `stainless.yml` migration, three runtime contracts in TypeScript:
- authentication with config overrides, per-endpoint security, an API key in the query and OAuth2 client
  credentials ([F11](../../02-spec/f11-authentication.md));
- the query formats, header parameters and the refused-kind rulings
  ([F19](../../02-spec/f19-serialisation-and-presence.md));
- the pagination leftovers ([F13](../../02-spec/f13-pagination.md)).

Each feature's acceptance passes as conformance scenarios, and the plan closes M2a against design §4.5.

**Architecture:**
- `ISdkModel` stays the only writer input.
- Runtime behaviour lives in the base-class template `runtime/src/client-base.ts` (design §5.1, D71), or
  in a runtime file at the reference's path. The writer fills the template's slots.
- Acceptance is proved by YAML scenarios run by the minimal harness (§5.2), never by vitest-only tests
  (D66). The vitest acceptance specs that exist are renamed into writer tests.

**Tech Stack:** as the [M1b types plan](m1b-types-plan-v1.md). No new dependency: the OAuth token
manager and the query encoder are written in the runtime (F21's zero-dependency rule, M2-Q38).

**Spec:** [M2 design](m2-design-v1.md) §4.2 (steps 6, 8, 9 and 10), §4.5, §5.1 and §5.2; the
[appendix](m2-design-appendix-v1.md) §A–§E; D60–D78 in the
[decision log, M2](../../06-decisions/decision-log-phase-1-m2.md). Evidence: recon A, F11, F13 and F19
(`.superpowers/sdd/m2-recon-a.md`), and AN 0.85.0 `src/` (`client.ts:449-560`, `:955-1043`;
`internal/utils/query.ts`; `core/pagination.ts`; `resources/models.ts:18-55`).

## Decisions this plan waits on

Each task is written against the recommendation. A task that names a gate does not start until that
entry is ruled, or the user tells the builder to go ahead on the recommendation.

| Entry | Recommendation the tasks follow | Tasks |
|---|---|---|
| M2-Q16 | Per-endpoint security is O7's per-request `__security`, which the client resolves. The first satisfiable alternative wins, and a pre-send error is raised when none fits (both UNCONFIRMED) | 42, 43, 45, 46 |
| M2-Q17 | P12-c: the model names the options of one satisfiable alternative. Generated tests use them in M2c (F35) | 41 |
| M2-Q18 | F19 acceptance 5's strict half does not apply to TypeScript. Only the lenient half is tested | 52 |
| M2-Q35 | OAuth expiry is tested with `expires_in: 31` against the 30 s skew, a real wait of about 1.5 s. There is no clock hook | 44, 46 |
| M2-Q36 | The token request is a form POST with HTTP Basic client authentication (RFC 6749 §2.3.1) | 44, 46 |
| M2-Q38 | The runtime's own encoder takes `{arrayFormat, nestedFormat}`. `qs` is not vendored | 48 |
| M2-Q39 | T43-a stays: a paginated method with an unwrapped response is still refused | 53, 55 |
| M2-Q40 | A `readOnly` or `writeOnly` property of a shared declared model is one type, written optional | 51 |
| M2-Q46 | A schema-less JSON body becomes `unknown`. A `content: application/json` query parameter is sent JSON-stringified. `pathParameterType` stays refused | 50 |

**Not in the register: proposed for it.** The controller should add these entries. Until then, the
tasks follow the "Written against" column.

| # | Question | Written against | Tasks |
|---|---|---|---|
| PR-1 | F19 contract 3 says a `null` query value is not sent. AN's `stringifyQuery` and today's runtime send `key=` | AN: `key=`. If the user rules for the contract, task 48 drops `null` instead, and task 52's scenario flips | 48, 52 |
| PR-2 | An API key in a **cookie**, and cookie parameters. Recon A proposes keeping both refused (UNCONFIRMED: no source) | Kept refused. The owner string becomes `F11 (phase 2)` or `F19 (phase 2)` | 43, 49 |

`M2-Q44` (`multipart_settings.array_format` as a model field) is **not** used in M2a. F15 applies the key
in M2b, so it adds the field then; a field with no reader would be speculative. M2-Q37 and M2-Q45 belong
to the client plan.

## Cross-plan assumptions

The sibling plans have landed, so each row cites the producing task. The controller reconciles what is
still open (marked **open**).

| # | From | Assumption |
|---|---|---|
| X1 | Foundation tasks 1, 2, 4 | Task 1 records the design §6 AN rows. Task 4 moves `SecuritySchemeAuthService`'s role checks to `SecurityRoleCheckService`. Task 2 moves the client's auth writing to `ClientAuthHeaderService` and `listPathTypeShapes` to `PathParameterShapeService`. Tasks 44, 49 and 54 append the AN rows §6 does not list: `URLSearchParams` passed through by body building, the header-parameter call form, and the `<Items>Page` alias |
| X2 | Foundation task 2; client tasks 21, 22 | `authMembers` holds `validateHeaders`, `authHeaders` and one `protected async <helper>(opts)` per scheme, filled through the client writer's `IClientBaseSlotWriter`. **Resolved (R1):** the helper is the scheme name in camelCase (`BearerAuth` → `bearerAuth`, after AN's `apiKeyAuth` and `bearerAuth`), and `__security` keys use the same names. Tasks 43 and 45 grow `ClientAuthHeaderService` (foundation task 2; client task 22 makes it the slot writer); there is no second unit. **Note, 2026-11-06 (ruling OD-5, client task 22 fix round 1):** the helper is camelCase(scheme name) plus `Auth`, unless it already ends in `Auth` (`ApiKeyAuth` → `apiKeyAuth`, `bearer` → `bearerAuth`, `api_key` → `apiKeyAuth`), as AN names its helpers, so a helper never takes an option's own name (`apiKey`). The `__security` keys stay the plain camelCase(scheme name): they are internal routing keys, not members |
| X3 | Client task 22 | `stringifyQuery` lives in `internal/utils/query.ts`, behind `protected stringifyQuery`. **Adopted by client tasks 22 and 26 (client CP5):** the template merges the query as AN's `buildURL` does (`{...pathQuery, ...defaultQuery, ...query}`), passes a `URLSearchParams` body through unchanged (AN `client.ts:1028`), and keeps AN's `makeRequest` and `retryRequest` shape. If the passthrough is missing, task 44 adds it |
| X4 | Client task 21 | **Resolved (R2):** this plan's three slots (`authQuery`, task 42; `queryArrayFormat` and `queryNestedFormat`, task 48) are rows of the client plan's [slot table](m2a-client-plan-v1.md#the-slot-table-runtimesrcclient-basets), the one source. Each is added to `ClientBaseSlot` and the template in its task. **2026-11-07 (task 48, ruling 21-a):** `queryArrayFormat` and `queryNestedFormat` are not in `ClientBaseSlot`. They form the query template's own slot set, `QueryFormatSlot`, with their markers in `internal/utils/query.ts` (`queryFormat`). `ClientBaseTemplateService.fillQueryFormat` fills them from `querySettings`, and `client-base.ts` passes `queryFormat` to `stringifyQuery` |
| X5 | Client task 34 | F18 redaction reads the credential header and query names from `IClientModel.securitySchemes`, so task 34 runs after task 45 (client CP5). The F11 redaction scenario is F18's |
| X6 | Client CP6, task 23 | `Milestone.m2a`, `currentMilestone = m2a`, and each promoted case's `dueAt` moved to `m2a`, with the reason in `derivation-log.md`. Client task 23 makes the change if no earlier task has. Promotions do not move the vitest tally, because an expected failure also counts as passed: it is 42 passed / 2 skipped before client task 23 and 42 / 3 from it (the `request-id` case). Task 49 may be the first promoter. Task 57 owns the final tally, 42 / 3 (client CP7; R6) |
| X7 | Harness, the scenario format | Rows `authentication`, `serialisation` and `pagination` (`ContractRow`). An acceptance criterion that needs two fixtures is split into `<feature>-acceptance-<n>-a` and `-b`, which match the id pattern. Task 57 counts it once, when every part passes |
| X8 | Harness, "Adding a scenario" (resolved, R5) | A fixture is `fixtures/<name>/{openapi.yml, stainless.yml, .stainless/workspace.json}`, with every URL on a `*.conformance.invalid` host. The token URL `https://auth.conformance.invalid/oauth/token` therefore reaches the scripted server |
| X9 | Harness, the scenario format | No change is needed. `rawQuery` pins exact order and encoding (`ids=a&ids=b`), and `body.text` pins a form-encoded token request |
| X10 | Harness, "Adding a scenario" step 4 | **A wait between calls**, `IScenarioCall.waitMs`, is a harness change that task 46 makes, citing harness tasks 10 and 15. Acceptance 4's expiry check needs it |
| X11 | Harness task 19 | The M2a entry is `test/e2e/m2a-conformance.e2e.spec.ts`. Task 57 adds the coverage assertion to it |
| X12 | Fixtures | **Resolved (R5):** this plan adds six of M2a's nine fixtures; the larger count is accepted. The [harness fixture list](m2a-harness-plan-v1.md#m2a-fixtures) is the one list |
| X13 | Catalogue | **Open:** `ClientOpt/UnnecessarilyRequired` is owned by F10 in the catalogue, but appendix §C places it in F11. Task 41 raises it and leaves the catalogue owner unchanged |
| X14 | Foundation task 1 | Foundation task 1 makes the phase 1 errata, the parity §5 note and the pending-work ticks (rows 18, 36 and 37). This plan claims F19 acceptance 5 (task 52) and the parity plan's M2a amendment (task 56) |

## Builder's calls under D38 (UNCONFIRMED)

These are pinned by tests and labelled UNCONFIRMED in code and on the F-page.

| Call | Pinned as | Task |
|---|---|---|
| `[{}, {ApiKey}]` with a key set | `{}` is first, so nothing is sent | 42 |
| Where `__security` goes, and its form | After `...options`, as O7 places it. One alternative is written as an object (`{ bearerAuth: true }`); several as an array. An OAuth2 entry carries its scopes (`{ oAuth: ['read'] }`) | 43, 45 |
| Query API key precedence | `{...pathQuery, ...authQuery, ...defaultQuery, ...query}`, mirroring the header order (auth, then defaults, then per-request) | 42 |
| Token cache | Keyed by the sorted, de-duplicated scope set. A `withOptions` copy gets its own cache | 44 |
| Expiry | A token is refreshed once `expires_in − 30` s has passed. With no `expires_in`, it is kept until a 401 | 44 |
| 401 replay | Once per logical request, with no backoff and consuming no retry. It keeps the idempotency key and `X-Stainless-Retry-Count` | 44 |
| The token POST | An ordinary request through the loop: retries, timeout, `X-Stainless-*` headers, and the idempotency key when one is configured | 44 |
| `Pagination/MissingProperty` | Raised when no fragment property of a scheme carries a purpose its kind needs. It replaces today's `Config/NotYetHonoured` there | 53 |
| `<Items>Page` plural | See task 54 | 54 |

## Global Constraints

The plan-authoring brief's constraints (`.superpowers/sdd/m2-design/plan-authoring-brief.md`) bind every
task. So do the [config plan's Global Constraints](m1a-config-plan-v1.md#global-constraints), except where this
page says otherwise:
- TDD: write the failing test first, with exact assertions. One local commit per task on `m2a-runtime`,
  with no tool attribution. Never push, never `--no-verify`.
- Caps: 300 counted lines per file, 60 per function, complexity 8, 4 parameters, tests ≤ 800 lines. No
  `any` and no inline types. `I`-prefixed interfaces live in `interfaces/`. Every new member has JSDoc.
  Services are built in their package's `*.module.ts`.
- **Re-measure before editing.** Counted lines now (grep estimate): `pagination.service.ts` 261,
  `pagination-scheme.service.ts` 254, TS `type-declaration.service.ts` 273, `resource-method.service.ts`
  231, `resource-file.service.ts` 221, `client-shape.service.ts` 220. Measure with the ESLint `max-lines`
  command of the [M1b types plan](m1b-types-plan-v1.md#global-constraints). A file that would pass 300 is
  split in the same task.
- **Runtime files follow AN's shape, not generator conventions** (CLAUDE.md). Runtime types are `type`
  aliases with no `I` prefix, as in AN. Runtime tests stub `fetch` and use vitest fake timers. Runtime
  time comes from `Date.now()`, because P3 binds the generator, not the shipped SDK.
- **Scenarios use neutral names** (D77): snake_case options, arguments and paths, for example
  `bearer_token` and `things.list`. They never use a TypeScript name.
- **Writer rule.** A model field that changes TypeScript output is written in the same task, or refused
  with a located kind and an owner. A refused kind left after M2a gets an owner outside M2a (PR-2).
- **Gates per task:** the task's targeted tests, then `pnpm check`. Run `pnpm test:parity` in every
  task that touches `packages/targets/typescript` or the runtime: the current tally (X6), with any case
  that passes early promoted. Run `python tools/verify-wiki.py` in every task that edits the wiki.

**Commands.**
- Unit: `pnpm vitest run --project unit <path>`.
- Scenario: `pnpm vitest run --project e2e test/e2e/m2a-conformance.e2e.spec.ts -t <id>` (X11); a whole
  row is its id prefix, such as `-t f11-`.
- Plan end: `pnpm check` exit 0, `pnpm test:parity` 42 passed / 3 skipped (task 57), and
  `python tools/verify-wiki.py` PASS.

## Review Focus

1. **`[{}, {ApiKey}]` with a key set sends no key, and an unsatisfiable requirement throws before
   `fetch` is called.** Tasks 42 and 46.
2. **OAuth.** Ten concurrent first requests make one token call. Two scope sets keep two tokens. The
   token request carries none of the client's own credentials, so it cannot recurse. A `withOptions`
   copy refetches. Task 44.
3. **`array_format: repeat` sends `ids=a&ids=b`.** Today's `searchParams.set` would collapse the key
   to `ids=b`. Task 48.
4. **A legacy config's output does not move.** Under edition `2025-10-08` no `__security` is written,
   the `authQuery` slot is empty and `authMembers` keeps its M1b form, so `client.ts` and the resources
   are byte-identical (task 43). Task 48's diff for a default config is the one `stringifyQuery` line,
   and its requests are wire-identical.
5. **A header parameter is written in AN's form.** A caller's `options.headers` overrides it, and its
   doc comment starts with `Header param:`. Task 49.

---

### Task 40: Scheme sources, the root `security` list and the OAuth2 model (F11 "Scheme sources"; recon A F11 §3)

**Files:**
- Create sdk-model `services/security-scheme-source.service.ts` and
  `interfaces/i-security-requirement-model.ts`.
- Modify `services/client-model.service.ts` (schemes come from the new service),
  `services/carried-extension.service.ts` (`listSecurityAlternatives` reads the effective root list and
  keeps scopes), `services/security-scheme-auth.service.ts` (`resolveAuth`, `reportUnappliedConfigAuth`),
  `interfaces/i-security-scheme-model.ts`, `interfaces/i-method-model.ts`, and `sdk-model.module.ts`.
- Modify openapi `interfaces/i-openapi-security-scheme.ts` (`flows`), and config
  `constants/honoured-keys.constant.ts` and `schemas/stainless-config.schema.ts` (`security_schemes.*`
  accepts a whole scheme, if it does not yet).
- Modify the TS consumers of `securityAlternatives`: `client-shape.service.ts` and
  `test-value-finding.service.ts`.
- Tests: `security-scheme-source.service.spec.ts`, and `client-model.service.spec.ts`.

**Interfaces:** Produces:
- `ISecurityRequirementModel { schemeName: string; scopes: readonly string[] }`.
- `IMethodModel.securityAlternatives: ReadonlyArray<readonly ISecurityRequirementModel[]>`, which was
  `ReadonlyArray<readonly string[]>`.
- `ISecuritySchemeModel.tokenUrl: string | null`.
- `SecuritySchemeSourceService.resolveSchemes(context: IModelDeclarationContext):
  ReadonlyMap<string, IOpenApiSecurityScheme>`.
- `SecuritySchemeSourceService.resolveRootSecurity(context): ISecurityRequirementModel[][] | null`.

Pinned:
- **Scheme overrides.** A config `security_schemes.<name>` that sets `type` replaces the spec scheme of
  that name whole, and its own `x-stainless-auth` applies. A name the spec lacks adds a scheme. An entry
  holding only `x-stainless-auth` keeps today's meaning: it overlays the spec scheme's (F8).
- **`Security/SchemeNotValid`** (Warning). An entry that sets neither `type` nor only `x-stainless-auth`
  raises it at the config key, and is skipped. The ruling that the replacement is whole is UNCONFIRMED
  (D38): S3 says only "replaces by name".
- **The root list.** A config `security` replaces the spec's root list. An operation's own `security`
  still wins (contract 5).
- **`tokenUrl`** is `flows.clientCredentials.tokenUrl`, written as given. A relative URL is resolved
  against the base URL at run time, because `buildURL` treats a non-absolute path that way
  (UNCONFIRMED).
- **An OAuth2 scheme with no `clientCredentials` flow** has `tokenUrl: null`. Its `value` option is sent
  as a bearer token (F11 must-do: the user brings their own token).
- **Invalid schemes.** `Security/SchemeNotValid` (Warning) is raised at the scheme's pointer, and the
  scheme is skipped, for each of these:
  - an `apiKey` with no `name`, or with `in` not `header`, `query` or `cookie`;
  - an `http` with no `scheme`;
  - an `oauth2` with no `flows`;
  - a `clientCredentials` flow with no `tokenUrl`;
  - an unknown `type`.

  Today such a scheme silently gets no entry.
- **`Security/MissingConfiguration`** (Note) is raised once, at the document root, when the effective
  root list is absent or empty and `components.securitySchemes` (or the config) defines at least one
  scheme. When it fires is UNCONFIRMED.
- **Newly honoured keys:** `security`, `security[]`, `security_schemes.*` and its `.type`,
  `.description`, `.scheme`, `.bearerFormat`, `.in`, `.name`, `.flows`, `.flows.*.authorizationUrl`,
  `.tokenUrl`, `.refreshUrl` and `.scopes`.
  - `authorizationUrl` and the authorization-code and implicit flows generate nothing (F11 must-do).
  - `refreshUrl` is unused, because a client-credentials grant issues no refresh token (RFC 6749
    §4.4.3).
- The writer still refuses OAuth2 until task 45.

- [ ] **Step 1: Write the failing tests:**
  - `a config security_schemes.BearerAuth with type apiKey replaces the spec's bearer scheme`;
  - `a config entry with only x-stainless-auth still overlays the spec scheme`;
  - `config security [{ApiKeyAuth: []}] replaces the spec root list; an operation's own security still wins`;
  - `an oauth2 clientCredentials scheme has tokenUrl https://auth.example.com/token`;
  - `an oauth2 scheme with only authorizationCode has tokenUrl null and accepts a value option`;
  - `security: [{OAuth: [read, write]}] gives securityAlternatives [[{schemeName: 'OAuth', scopes: ['read','write']}]]`;
  - `an apiKey scheme with no name raises one Security/SchemeNotValid (Warning) at /components/securitySchemes/Key and is skipped`;
  - `a clientCredentials flow with no tokenUrl raises Security/SchemeNotValid`;
  - `no root security beside a defined scheme raises one Security/MissingConfiguration (Note)`;
  - `a config using security and security_schemes.*.flows.*.tokenUrl raises no Config/NotYetHonoured`;
  - `the TS missingCredentialOption check reads the new alternatives unchanged` (the existing spec, adapted).
- [ ] **Step 1b:** Lint the acme `m0` and `m1` fixtures, the parity derived config and the benchmark spec.
  List every new `Security/SchemeNotValid` or `Security/MissingConfiguration` finding in the commit body,
  and update each e2e or lint expectation it changes in this task.
- [ ] **Step 2:** `pnpm vitest run --project unit packages/sdk-model packages/config`; expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** PASS. Run `pnpm check` and `pnpm test:parity`.
- [ ] **Step 5:** Commit `feat(sdk-model,config): read security scheme overrides, the root security list and OAuth2 flows`.

### Task 41: `ClientOpt/UnnecessarilyRequired` and the P12-c model half (F11 must-do; M2-Q17)

**Files:**
- Create sdk-model `services/security-requirement.service.ts` (two methods: one reports, one selects).
- Modify `services/client-model.service.ts`, `interfaces/i-client-model.ts` and `sdk-model.module.ts`.
- Test `security-requirement.service.spec.ts`.

**Interfaces:** Produces:
- `SecurityRequirementService.reportUnnecessarilyRequired(options, alternatives, context): void`;
- `SecurityRequirementService.selectTestCredentialOptions(options, alternatives): string[]`;
- `IClientModel.testCredentialOptionNames: readonly string[]`.

**Gate:** M2-Q17.

Pinned:
- **`ClientOpt/UnnecessarilyRequired`** (Warning) is raised at `client_settings.opts.<name>` for a
  credential option that is required (not `nullable`) when its scheme is missing from at least one
  alternative of the effective root list, or of any written operation's effective security. So `{}` beside
  a key raises it for the key's option.
  - It is raised whatever the edition. When it fires is UNCONFIRMED (S9 names only the code).
  - Its fix says: `Set nullable: true on <name>.`
- **`testCredentialOptionNames`** names the options of the first alternative that every scheme of it can
  be supplied by an option, nullable or not. Alternatives are taken from the root list first, then from
  each written operation in source order, skipping `{}`. It is empty when there is none.
  - Generated tests do not read it until F35 (M2c), so E2E case 4b and every generated test are
  unchanged in M2a.

- [ ] **Step 1: Write the failing tests:**
  - `a required api_key under [{}, {ApiKeyAuth: []}] raises ClientOpt/UnnecessarilyRequired (Warning) at client_settings.opts.api_key`;
  - `a nullable api_key raises nothing`;
  - `an option every alternative needs raises nothing`;
  - `testCredentialOptionNames is ['client_id', 'client_secret'] for [{OAuth: []}, {ApiKeyAuth: []}] with all bound`;
  - `testCredentialOptionNames is [] when the only alternative is {}`;
  - `the acme M1 generated files are unchanged` (run `pnpm test:e2e`).
- [ ] **Step 1b:** Lint the acme `m0` and `m1` fixtures, the parity derived config and the benchmark spec
  with task 41 applied. List every new `ClientOpt/UnnecessarilyRequired` finding in the commit body, and
  update each e2e or lint expectation it changes in this task. It is a Warning, so no build fails.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`.
- [ ] **Step 5:** Commit `feat(sdk-model): raise ClientOpt/UnnecessarilyRequired and name the test credential options`.

---

Tasks 42–49 (the rest of F11, and F19 to header parameters) are on the [tasks page](m2a-protocol-plan-tasks-v1.md).
Tasks 50–58 (the rest of F19, F13 and the M2a close), the names to confirm and the self-review are on
the [second tasks page](m2a-protocol-plan-tasks-2-v1.md).

**Dated note, 2026-11-07 (OD-9, protocol task 56).** The final M2a parity tally is 43 passed and 3 skipped, not
42 / 3: `adaptations.spec.ts` (task 49) added one passed test. The case-by-case account is
[parity gate plan §13](parity-gate-plan-v1.md#13-amendments-during-m2a-2026-11-07).
