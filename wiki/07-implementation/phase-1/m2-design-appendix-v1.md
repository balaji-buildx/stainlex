---
title: M2 design appendix (v1) — decision register, names to confirm, per-feature work
version: 1
status: approved 2026-11-06 (D60–D78)
milestone: M2
---

# M2 design appendix

This page belongs to the [M2 design](m2-design-v1.md) of **stainlex**, the open-source SDK generator with the
full functionality of Stainless and native `stainless.yml` migration. It holds what was moved out of the design for
the page budget:
- **§A**, the decision register;
- **§B**, the names to confirm;
- **§C**, the per-feature work behind the design's step tables;
- **§D**, the spec-page amendments;
- **§E**, the client-base template slots;
- **§F**, the line-cap splits;
- **§G**, the overlaps counted once.

The A*n* and B*n* ids are the recon reports' own (`.superpowers/sdd/m2-recon-a.md`, `m2-recon-b.md`).
UNCONFIRMED keeps its wiki meaning: Stainless's behaviour is not known.

## A. Decision register

**Already settled** by the 2026-11-06 rulings (design §2):
- A1 (D61);
- A2 (D60);
- A4 and B2 (D62);
- B4 (D63).

The user's answers of 2026-11-06 (rulings M2-5 to M2-12) decide every group (i) entry and M2-Q29. They are
numbered **D64–D78** and recorded in the [phase 1 decision log, M2](../../06-decisions/decision-log-phase-1-m2.md):
- D64–D75 are M2-Q1 to M2-Q12, in order;
- D76 is M2-Q29;
- D77 (scenario names) and D78 (fixture dependencies) are new and have no register row (design §2).

The answers of 2026-11-06 to the M2a decision batch take D79–D84. D79 decides 15 entries: M2-Q13 to Q18, Q35 to
Q40, Q42, Q45 and Q46, all as recommended.

A decided row keeps its recommendation for the record.

### (i) Needed before M2a starts (12, all decided)

| ID | Was | Decision | Recommendation | Decided |
|---|---|---|---|---|
| M2-Q1 | — | The proof of M2 | Gate on conformance (option 1) and the AN compile case (option 3); report the benchmark against ≤ 9 without gating (design §9) | **D64** (ruling 8): gate on `stainlex conformance --target typescript` green on Node 24 (matrix gaps recorded) **and** the AN 0.85.0 `tests/api-resources` compile case. Cloudflare reported against ≤ 9 pruned, not gated |
| M2-Q2 | B1 | Where F18-a (`APIPromise` with props, controller, `asResponse`, `withResponse`) sits in M2a | Inside the base-class restructure (step 2b); AN's `request()` returns `new APIPromise(this, …)` (`client.ts:603-607`) | **D65** (ruling 12): as recommended |
| M2-Q3 | A3 | Do the vitest `f11-acceptance-1` and `f13-acceptance-1..5` count? | No: re-express them as scenarios; keep the vitest specs as writer tests under other names | **D66** (ruling 12): as recommended |
| M2-Q4 | A5 | Header merge order | Follow AN: idempotency, platform, auth, `defaultHeaders`, body headers, per-request. Resource defaults after client defaults (UNCONFIRMED). Not AN's `anthropic-version` or browser header (`client.ts:955-990`) | **D67** (ruling 9): follow Anthropic; amend F10 contract 7 |
| M2-Q5 | A6 | Timing against F12 acceptance 1's exact `U=0` | Scenarios assert jitter bands; exact-`U` stays in runtime unit tests (stub `Math.random`); reword F12 acceptance 1 | **D68** (ruling 12): as recommended |
| M2-Q6 | A16 | Where the TS conformance driver lives | `IConformanceDriver` port in writer-kit, emitted by the TS writer | **D69** (ruling 12): as recommended |
| M2-Q7 | A17, A18 | Reaching the server, proving localhost-only, running the fixture SDK | `*.conformance.invalid` hosts, a driver `fetch` guard, a scrubbed env; workspace `tsc`, offline; a Node child | **D70** (ruling 12): as recommended; fixture locations per D78 |
| M2-Q8 | — (D62) | The base-class template mechanism | Rename-only template with a third placeholder (superseded) | **D71** (ruling 5): `client-base.ts` is a **typed code template with named value slots**, filled by the writer from the SDK model and written at the top of the generated `src/client.ts`; never shipped as its own file. Architecture v2 and code conventions §0 are amended to "templated" (design §5.1) |
| M2-Q9 | B17 | The runtime matrix | Install Node 22 and Bun; record Node 18 and Deno as gaps | **D72** (ruling 10): as recommended, gaps held until M3's Linux CI |
| M2-Q10 | B24 | Parameter `x-stainless-skip` (41 Errors) and `x-stainless-deprecation-message` (19 Errors) | M2a quick wins (S–M, 2 days) | **D73** (ruling 12): as recommended |
| M2-Q11 | B25 (rest) | Housekeeping | Keep `.superpowers/sdd/` until approval; the private real-API check at M2a start; stack the branches | **D74** (ruling 11, branch base changed by the user on 2026-11-06): keep `sdd/` until approval; the private real-API check at M2a start; `m2a-runtime` branches off `main` (`e73270d`, after PRs #1 and #2 merged); `m2b-capabilities` stacks on `m2a-runtime` and `m2c-typescript` on `m2b-capabilities` |
| M2-Q12 | — | Where AN evidence is recorded | Dated appends to `typescript-output-observed.md`; no new raw note | **D75** (ruling 12): as recommended |

### (ii) Needed before a named feature starts (22; M2-Q29 and M2-Q13 to Q18 decided, 15 open)

| ID | Was | Before | Decision | Recommendation | Why |
|---|---|---|---|---|---|
| M2-Q13 | A13 | F10 | **Decided, D79 (2026-11-06): as recommended.** A config with no `environments` (D21 fills `{}`) | The SDK requires `baseURL` or `<PREFIX>_BASE_URL` at construction and throws `<Client>Error`; remove the `noEnvironment` refusal. Spec `servers[0]` is UNCONFIRMED | Invents no URL (P1) |
| M2-Q14 | A7 | F12 | **Decided, D79 (2026-11-06): as recommended.** F12 acceptance 6's "sibling uses 60 s" cannot be observed | Assert that the sibling survives a 3 s delay, and `X-Stainless-Timeout` `60` against `2` | Observable without a 60 s wait |
| M2-Q15 | A12 | F16 (and F18 `withResponse`) | **Decided, D79 (2026-11-06): as recommended.** Request ID: whether, and which header | Add `requestID`. Spend S on archive research. Until then, read `x-request-id` (UNCONFIRMED) and mark the AN parity case `needsRealConfig` | F16 cites `x-request-id` from READMEs; AN reads `request-id`; lithic has none |
| M2-Q16 | A9 | F11 | **Decided, D79 (2026-11-06): as recommended.** Per-endpoint security shape | The O7 shape: a per-request `__security` the client resolves. First-satisfiable order and the pre-send error are UNCONFIRMED rulings | The only observed form (raw 09 §14) |
| M2-Q17 | A11, B22 | F11 (model half, M2a); F35 (tests, M2c) | **Decided, D79 (2026-11-06): as recommended.** P12-c: all-nullable credentials send nothing in tests | Fill one satisfiable alternative's options in generated tests; give E2E case 4b a new trigger | Real configs keep building; `required_in_tests` points the same way |
| M2-Q18 | A14 | F19 | **Decided, D79 (2026-11-06): as recommended.** F19 acceptance 5 strict mode in TS | Not applicable to TS (F20 policy rule 5); test the lenient half | F19's TS surface has no runtime validation |
| M2-Q19 | B6 | F15 | Nested multipart values and the fallback filename | Adopt AN: `key[name]` and `key[]` parts, and `unknown_file`. Amend F15 contracts 1 and 2 | P2: observed beats an UNCONFIRMED choice |
| M2-Q20 | B7 | F15 | One-shot stream uploads | Adopt AN's buffering, so they are retried. Rewrite F15 contract 5 and acceptance 4 | Observed; no per-language divergence |
| M2-Q21 | B8 | F15 | `multipart_settings.array_format` in TS | Honour it when set; unset means brackets, as AN does | P1: a set key is never ignored |
| M2-Q22 | B9 | F15 | NDJSON and JSONL request bodies (5 Cloudflare methods) | Refuse them until sourced (M3). Text and binary bodies are in M2b | No page or reference specifies them |
| M2-Q23 | B3 | F14 | `on_event` handlers: rendered per SDK, or a table-driven runtime | Rendered per SDK into `core/streaming.ts` | AN inlines them |
| M2-Q24 | — (D63) | F14 WebSockets | Evidence for WebSockets | D38 archive research before the build; record every default (reconnect, close codes, 1 MB queue) as UNCONFIRMED. Placement of `ws` is settled by D78: a pinned devDependency of `@stainlex/conformance`, used by the scripted server and resolved by the fixture SDK; the generated SDK keeps `ws` a conditional peer (D23) | No WebSocket reference in our evidence |
| M2-Q25 | B10 | F17 | Verification: the `standardwebhooks` dependency or native WebCrypto; the error class name | The dependency, after reading lithic v0.143.0's exact signatures. Fixtures resolve it offline under D78 | Parity with lithic (S27); F21's documented exception |
| M2-Q26 | B12 | F21 | `browser.state` default | Keep `disallow` for new SDKs. The Anthropic parity config states `dangerous_allow` | F21's ruling holds; AN `client.ts:395` confirms that a migrated config carries its value |
| M2-Q27 | B13 | F21 | Dual ESM/CJS, `exports` map, Deno tsconfig | M2c | F13's `paths` workaround and Deno and Bun acceptance need it |
| M2-Q28 | B14 | F21 | `enable_treeshaking` | Defer to phase 2; keep `Config/NotYetHonoured` | L, opt-in, and no fixture uses it |
| M2-Q29 | B15 | F21, before the compile case | D2-a `X`/`XParam` request and response variants | **Decided, D76 (ruling 8): built in M2c (+6 days)**; the compile case runs first in M2c to show the rest of the gap | Parity §5 requires the compile case at M2 (D26), and the gate includes it (D64) |
| M2-Q30 | B16 | F21 | The 66 `body`-local collisions (a whole non-object body beside other params) | Read one such method in `cloudflare-typescript@6dbe1fc4` first, then rule | The whole-body form is UNCONFIRMED (M48); don't invent a rename |
| M2-Q31 | B18 | F34 | `include_stainless_attribution` default | Fix F34 to the cited `true`; a migrated SDK keeps what its README shows | One page cites a source; the other does not |
| M2-Q32 | B19 | F34 | Generated-file header wording, and `settings.file_header` | Confirm the wording; `file_header` goes above it | F34 acceptance 3 needs a rule |
| M2-Q33 | B20 | F34 | Acceptance 5 (fresh clone) needs an install | Run it against a pre-seeded offline store, or classify it as an M3 CI check | Localhost-only is a phase 1 rule |
| M2-Q34 | B21 | F34 | `noPackageName` | A config error, not an unwritable shape | `package_name` is required by Stainless |

### (iii) Proposed builder's-call rulings (D38 style; 12, 9 decided as D79)

Stainless's behaviour is UNCONFIRMED in each. The builder chooses, labels and records the choice. Each is
listed so the user can overturn it.

| ID | Was | Feature | Ruling proposed | Why |
|---|---|---|---|---|
| M2-Q35 | A8 | F11 | **Decided, D79 (2026-11-06): as recommended.** OAuth expiry is tested with `expires_in: 31` against a 30 s skew (about 1.5 s real wait). No clock hook | No non-reference surface (P2) |
| M2-Q36 | A10 | F11 | **Decided, D79 (2026-11-06): as recommended.** Token request: form POST with HTTP Basic client authentication (RFC 6749 §2.3.1) | F11's own choice; the fixture pins it |
| M2-Q37 | A15 | F10 | **Decided, D79 (2026-11-06): as recommended.** `nullable: false` means required: keep `isRequired = nullable !== true` | Current behaviour; the cost is recorded |
| M2-Q38 | A19 | F19 | **Decided, D79 (2026-11-06): as recommended.** Extend stainlex's query encoder with `{arrayFormat, nestedFormat}` instead of vendoring `qs` | No dependency, smaller. The departure from O7's `internal/qs/` is UNCONFIRMED surface |
| M2-Q39 | A20 | F13 | **Decided, D79 (2026-11-06): as recommended.** T43-a: keep refusing a paginated method with an unwrapped response | No source shows the form |
| M2-Q40 | A21 | F19 | **Decided, D79 (2026-11-06): as recommended.** `readOnly`/`writeOnly` in shared declared models: one type, optional in requests | A split is P2-visible; revisit with M2-Q29 |
| M2-Q41 | B5 | F14 | Unmatched events are skipped. No `on_event` means a fallthrough `yield`. JSONL applies only `data_starts_with` and fallthrough | Forward-compatible; nothing is sourced |
| M2-Q42 | B11 | F18 | **Decided, D79 (2026-11-06): as recommended.** `client_settings.response_headers`: keep `Config/NotYetHonoured` plus the D22 Warning | No source says what it does |
| M2-Q43 | B23 | F35 | Test values come from spec `example`s first, when they validate against the schema | It also fixes the bucket-name case |
| M2-Q44 | — | F15, F19 | `multipart_settings.array_format` stays registered to F19 (model field); F15 applies it | One owner per key; recon B noted the split |
| M2-Q45 | — | F12 | **Decided, D79 (2026-11-06): as recommended.** A method's `default_request_options` is written as `{ timeout: …, maxRetries: …, ...options }` in the generated call | The written form is unrecorded; per-request still wins |
| M2-Q46 | — (recon A F19) | F19 | **Decided, D79 (2026-11-06): as recommended.** The refused-kind forms: a schema-less JSON body (`jsonBodyWithoutFields`) is honoured as `unknown`; a `content: application/json` query parameter is sent JSON-stringified (OpenAPI's meaning); `pathParameterType` stays refused for real lists, objects and unions | No source gives a form. The design's M2a benchmark bound (≤ 159) assumes the first |

## B. Names to confirm

Names are suggest-and-confirm; none is used until confirmed.

| Kind | Proposed name | For | Alternatives |
|---|---|---|---|
| Branch | `m2a-runtime` (off `main`), `m2b-capabilities`, `m2c-typescript` | The milestones (D74) | `m2a-runtime-foundation`, `m2c-typescript-target` |
| E2E test | `test/e2e/m2-typescript-target.e2e.spec.ts` | The M2 end-to-end proof | one per milestone (`m2a-…`, `m2b-…`) |
| Runtime template | `runtime/src/client-base.ts`, class `BaseStainlexClient` → `Base<Client>` | D62, D71 | `client-template.ts` |
| Slot markers | `// @stainlex-slot <name>` … `// @stainlex-slot-end` (block); `/* @stainlex-slot <name> */ <stand-in>` (value) | D71 template | `#region slot:<name>` |
| Slot names | `clientOptions`, `optionFields`, `constructorOptions`, `requiredChecks`, `baseUrl`, `defaultTimeout`, `defaultMaxRetries`, `idempotencyHeader`, `logEnvName`, `defaultHeaders`, `authMembers`, `withOptionsCarry`, `browserGuard`, `statics` | D71 | — |
| Service | `ClientBaseTemplateService` (fills the slots; takes over the constructor, options, auth and statics writing from `client-class.service.ts`) | D71 | `ClientBaseWriterService` |
| Fixture build dir | `packages/conformance/.fixtures/<name>/` (git-ignored) | D78 | `.tmp/` |
| Runtime files | `internal/utils/{env, base64, sleep, uuid, log}`, `internal/detect-platform.ts`, `internal/parse.ts`, `internal/uploads.ts`, `internal/to-file.ts`, `core/uploads.ts`, `core/streaming.ts`, `internal/decoders/{line, jsonl}.ts`, `internal/oauth.ts` | AN's paths; OAuth has no AN path | OAuth as protected members |
| Port | `IConformanceDriver` (`conformance-driver.port.ts`, writer-kit) | A target's driver | — |
| Port | `IScriptedServer` (`scripted-server.port.ts`), `IDriverRunner` (`driver-runner.port.ts`) | Conformance | — |
| Adapter | `node.scripted-server.ts`, `typescript.conformance-driver.ts` | The two ports' adapters | — |
| Service | `ScenarioLoaderService`, `ScenarioRunService`, `RequestLogComparisonService` | Conformance | — |
| Module | `createConformanceModule()`; core `runConformance` | Wiring | — |
| Enum | `ErrorKind` (`connection`, `timeout`, `abort`, `status`, `client`) | Outcome kinds | `OutcomeErrorKind` |
| Scenario name map | `IConformanceNameMap` (neutral name → target name, built from the SDK model's casing) | D77 | — |
| Interfaces | `IScenario`, `IScriptedResponse`, `IScenarioCall`, `IExpectedRequest`, `IScenarioOutcome`, `IDivergence` | Scenario format | — |
| Driver modes | `await`, `iterateAll`, `pages`, `abortAfterMs`, `concurrent`, `withResponse`, `consumeStream` | Driver | — |
| Paths | `packages/conformance/scenarios/<row>/<id>.yml`, `packages/conformance/fixtures/<name>/` | Scenario data | — |
| Model fields | `IClientModel.{idempotencyHeader, defaultHeaders}`; `IClientOptionModel.{description, example, defaultValue, serverVariable, transport}`; `IMethodModel.requestDefaults`; `IQuerySettingsModel` on `ISdkModel` | F10, F12, F19 | — |
| CLI | `stainlex conformance --target <t> [--scenario <glob>] [--format json]` | F20, F42 | — |

## C. Per-feature work

**Sizes.** S, M and L are as in design §4.1. "Days" are each recon's total for the feature, net of the
overlaps the design removes.

| Feature | Milestone | SDK model | Runtime | Writer | Scenarios | Days |
|---|---|---|---|---|---|---|
| F10 | M2a | Option `description`, `example`, `default`, `server_variable` and `send_*` transports (M); `default_client_name`, `default_env_prefix`, `default_headers` (S); resource default headers, inheritance UNCONFIRMED (S); `Environment/*` checks (S); M2-Q13 (S) | `defaultHeaders`, `defaultQuery`, `withOptions` (an environment clears `baseURL`), merge order, server-variable fill, transports (M) | Option defaults, doc comments, transport wiring (M); resource headers (S) | About 12: acceptance 1–5, contracts 4–8 | 9.5 |
| F11 | M2a | OAuth2 flow and config overrides of `security_schemes` and `security` (M); API key in the query; cookies stay refused (S); `SchemeNotValid`, `MissingConfiguration`, `UnnecessarilyRequired` (S); per-endpoint selection (S); P12-c model half (S) | Per-endpoint selection with a pre-send error (M); query API key (S); OAuth token manager: lazy, cached, single-flight, 30 s skew, retried, one 401 retry (L) | Per-method requirement, `clientId`/`clientSecret`, refusals removed (M) | About 9 | 12.5 |
| F12 | M2a | `default_retries`, `default_timeout` (`Config/InvalidDuration`), `idempotency.header` (S–M); `requestDefaults` (S) | `idempotencyKey` and the uuid helper (S–M); retry-count and timeout headers (S); precedence (S) | Bake config values, idempotency header, method defaults (S) | About 13 | 6.5 |
| F16 | M2a | — | `requestID` (S) | Root exports checked (with F21) | About 16 | 3 |
| F18 | M2a | `omit_stainless_headers` (S); M2-Q42 | `APIPromise`, `parse.ts` (M; in step 2b); platform headers, `User-Agent` `<Client>/JS <version>` (M); `fetchOptions`, extra body (S); logging `<PREFIX>_LOG`, default `warn`, redaction (M) | Members on the generated client (S) | 5 | 12.5 |
| F19 | M2a | `IQuerySettingsModel` (S); header parameters with `HeaderIsNullable` (M); six `Parameter/*` (S); `readOnly` in shared models (M, M2-Q40); `useDefault` on models (S); refused-kind rulings (M); multipart key field (S) | Query formats (S–M); header parameters merged (S); `+json` media type (S) | Query format, header params, media type (M) | About 12 | 10.5 |
| F13 | M2a | `MissingProperty`, timing UNCONFIRMED (S); spec-schema `pagination-property` keys (S); M2-Q39 (S) | None new; check the A4 seam | `<Items>Page` alias (S); `max_per_page` docs (S) | About 11 | 5 |
| F20 | M2a + M2b | — | — | Driver port and TS driver (M) | Skeleton and loader (M); scripted server (M+M); runner (M); comparison (S); fixtures (S); CLI, `TargetDependencyMissing`, skip, coverage audit, acceptance (3×S) | 11 + 5.5 |
| F15 | M2b | File type, request encoding, response kind, four diagnostics (M); media choice under `x-stainless-only` (S) | `uploads`, `to-file`, `core/uploads`, shims (L); `__binaryResponse`, text, binary body passthrough (UNCONFIRMED, M) | `Uploadable`, `multipartFormRequestOptions`, binary and text returns (M) | 5 (the server parses multipart with `Request.formData()`) | 14 |
| F14 | M2b | Streaming method model (M); generation-time checks (S); WebSocket model (M) | `core/streaming.ts`, decoders, SSE parser (M–L); handlers (M); WebSocket client: reconnect, close codes, send queue (L) | Overloads, split params, JSONL `_thenUnwrap`, conditional `ws` peer (M) | 5 (chunked SSE, close versus drain, WebSocket server) | 28 |
| F17 | M2b | Webhook-unwrap model, `OASWebhooksMissing`, `OperationNotFound`, `UnsupportedContentType` (M) | Verification per M2-Q25 (S–M) | `unwrap` and the unverified variant, key option, conditional dependency (M) | 5 (vendored Standard Webhooks vectors; synthetic 3.1 fixture) | 9 |
| F21 | M2c | — | Browser guard (M); dual output (L) | `targets.node` (S); root exports (S–M); refused kinds (L); descriptions (M); `MIGRATION.md` (S–M); `open`/`ping`/`close` tests (S); AN compile case (L); D2-a (L, D76) | Runtime matrix (M) | 33.5 |
| F35 | M2c | Six keys (S×4); `required_in_tests` and P12-c (S–M); examples first (M); `unsatisfiableComposition` (M) | — | Client-core unit tests, no mock (L); 30-endpoint fixture and named tests (S–M) | — | 18 |
| F34 | M2c | `isDocumented`, `docs.response_property` (in `api.md`) | — | `api.md` (M); README sections (L); type-checked blocks (M); `MissingPaginationExample` (S); `LICENSE`, `file_header` (S–M); `CONTRIBUTING`, `SECURITY` (M); `CODEOWNERS` (S); scripts (S–M); CI file (S); named tests (M) | — | 16 |

**Pending-work rows that are not M2** (recon B §3, class c): the F6 response-kind heuristic; F7 row 16; the
JSONL format for `lint --watch`; `Unsupported/ConstantNotEmitted`; Q29 and `force_params_generation`; the
deferred M1a minors except the F21 mapper (which becomes a switch in M2b); real list and object path
parameters; D51 hardening unless cheap; the Linux leg (M3).

## D. Spec-page amendments

These are listed by the [M2 design](m2-design-v1.md) §6. None is made yet.
- Spec pages are not versioned. Each change is made in place with a dated status note, as in M1.
- Versioned pages get dated amendment sections only.
- None is made by this page. Each is a task in the milestone named.

| Page | Amendment | Why | Milestone |
|---|---|---|---|
| [F10](../../02-spec/f10-client-and-environments.md) contract 7 | The header order follows AN: idempotency, platform, auth, `defaultHeaders`, body headers, per-request. Resource defaults go after the client defaults (UNCONFIRMED) | M2-Q4 (D67) | M2a |
| [F12](../../02-spec/f12-retries-timeouts-idempotency.md) acceptance 1 | Delays "within the jitter band", not exact at `U=0` | M2-Q5 (D68) | M2a |
| F12 acceptance 6 | The sibling survives a 3 s delay, and sends `X-Stainless-Timeout: 60` against `2` | M2-Q14 | M2a |
| `sdk-runtime-features.md:57`, config reference `:79` | A dated note **beside** the docs' recorded `stainless-retry-<uuid>`: the observed code form is `stainless-node-retry-<uuid4>` (AN `client.ts:507`), as F12 has it. The docs' text stays as recorded | Recon A F12 docs | M2a |
| [F16](../../02-spec/f16-errors.md) contract 2 | The request-ID header per M2-Q15 | M2-Q15 | M2a |
| [F19](../../02-spec/f19-serialisation-and-presence.md) acceptance 5 | The strict half does not apply to TS (F20 policy rule 5) | M2-Q18 | M2a |
| [F18](../../02-spec/f18-escape-hatches.md); `sdk-runtime-features.md`; `targets/typescript.md` | Strike "UNCONFIRMED: TS `defaultHeaders`/`defaultQuery`". AN has both | AN `client.ts:323` | M2a |
| [F21](../../02-spec/f21-typescript.md) (lines 34, 124, 139); [F16](../../02-spec/f16-errors.md) G24 note | lithic v0.143.0 → Anthropic 0.85.0 as the runtime reference | D61 | M2a |
| [F15](../../02-spec/f15-file-uploads.md) contract 1 | Nested values as `key[name]` and `key[]` parts, not JSON text parts | **Contradiction 1**, M2-Q19 | M2b |
| F15 contract 2 | Fallback filename `unknown_file`, not `upload` | **Contradiction 2**, M2-Q19 | M2b |
| F15 contract 5, acceptance 4 | Async-iterable uploads are buffered and retried | **Contradiction 3**, M2-Q20 | M2b |
| F15 contracts 4 and 6 (additions) | `null` in a form throws; uploads are buffered, so "not buffered unless asked" holds for responses only. NDJSON request bodies are named and refused (M2-Q22) | AN; recon B row 12 | M2b |
| [F14](../../02-spec/f14-streaming-and-websockets.md) acceptance 5 | In scope for TS in M2b; defaults stay UNCONFIRMED. Add `WebSocket/EventDiscriminatorNotAnEnum` and `…EventMissingDiscriminator` (catalogued, missing from the page) | D63 | M2b |
| [F34](../../02-spec/f34-readme-and-repo-scaffolding.md) | `include_stainless_attribution` defaults to `true`, as the config reference cites | M2-Q31 | M2c |
| [Parity gate plan](parity-gate-plan-v1.md) §5 | `dropBoundsExcludingZero` is already gone from `test/parity/anthropic-0.85.0/adaptations.ts`; record where | Found while writing this page | M2a |
| [Phase 1 plan](../phase-1-plan-v1.md) §5, §8 | An errata append: the M2a/M2b/M2c split and the build order (D60); the M2 proof gate (D64) | D60 | M2a |
| [Pending work](../../05-roadmap/pending-work.md) §0–§2 | Tick off: the benchmark run and final numbers (done at `8a64ded`); "push `m1-pipeline`" (stale); "enum output beyond M0's primitive" (stale after M1b) | Recon B §3 rows 18, 36, 37 | M2a |

## E. Client-base template slots

These are the value slots of `runtime/src/client-base.ts` ([M2 design](m2-design-v1.md) §5.1, D71).

Each value differs per SDK. The AN location shows where the reference holds it.

| Slot | Filled from (SDK model) | AN 0.85.0 location | Feature |
|---|---|---|---|
| `clientOptions`: the `ClientOptions` members, with doc comments | `IClientModel.options` (type, nullability, `description`, `default`) | `client.ts:252` onward | F10, F11 |
| `optionFields`: an instance field per option | the same | `client.ts:353-357` | F10 |
| `constructorOptions`: destructuring with `readEnv('<ENV>')` per option | `environmentVariable`, `environmentVariablePrefix` | `client.ts:382-385` | F10 |
| `requiredChecks`: a missing required option throws `<Client>Error`, naming its env var | `isRequired` | today's `renderRequiredCheck` | F10 |
| `baseUrl`: `<PREFIX>_BASE_URL`, the `environments` map, the default environment, the Ambiguous URL check, "base URL overridden" | `environments`, prefix | `client.ts:382`, `:392` | F10 |
| `defaultTimeout`: the `static DEFAULT_TIMEOUT` value | `timeoutMs` | `client.ts:1050` | F12 |
| `defaultMaxRetries` | `retryPolicy.maxRetries` (and the backoff bounds) | `client.ts:412` | F12 |
| `idempotencyHeader` | `idempotencyHeader` | `client.ts:365`, `:966` | F12 |
| `logEnvName`: `<PREFIX>_LOG` | prefix | `client.ts:409` | F18 |
| `defaultHeaders`: config `default_headers`; the omit switch drops the platform group | `defaultHeaders`, `omit_stainless_headers` | `client.ts:975-988` | F10, F18 |
| `authMembers`: `validateHeaders`, `authHeaders` and one helper per security scheme | `securitySchemes`, per-endpoint selection | `client.ts` `apiKeyAuth`, `bearerAuth` | F11 |
| `withOptionsCarry`: the credential options a copy carries | `options` | `client.ts:425-441` | F10 |
| `browserGuard`: the browser check, its message, and `dangerouslyAllowBrowser` | `browser.*` | `client.ts:395` | F21 |
| `statics`: the client's static self, error classes and `DEFAULT_TIMEOUT` | `className` | `client.ts:1047-1066` | F16 |

### Amendment, 2026-11-06 (M2a, task 21)

The table above lists the 14 slots of the design. In M2a the slot table grew to 22. The one slot table
for M2a is on the [M2a client plan](m2a-client-plan-v1.md#the-slot-table-runtimesrcclient-basets), and
that page is authoritative over the table above.

- **`browserGuard` stays out of M2a.** It belongs to F21, in M2c.
- **Six slots were added by N2.** Appendix E's slots did not cover every per-SDK site, and a slot may
  appear only once:
  - `clientImports`, `environments` and `optionAssignments` (blocks): task 22;
  - `initialRetryDelay` and `maxRetryDelay` (values): tasks 22 and 28;
  - `defaultQuery` (block): task 26.
- **Three slots were added by protocol X4:**
  - `authQuery` (block): protocol tasks 42 and 43;
  - `queryArrayFormat` and `queryNestedFormat` (values): protocol task 48.

That makes 13 of the 14 kept, plus 9 added, for 22. Task 21 added the slot engine
(`ClientBaseTemplateService.fillTemplate`) and the `ClientBaseSlot` enum, holding the 14 slots that task
22 fills. Each later client-base slot joins `ClientBaseSlot` and `client-base.ts` in the task that first
needs it. The two query-format values are the exception: `queryArrayFormat` and `queryNestedFormat` sit
in `internal/utils/query.ts`, so they form that template's own slot set (task 48, ruling 21-a) and never
join `ClientBaseSlot`. The engine takes each template's slot set as an input.

- **2026-11-07 (M2c task 117).** `browserGuard` joins `ClientBaseSlot` and `client-base.ts`. It is not the last
  of §E's 14 to land (preflight scan S18): `ClientBaseSlot` already held 23 members. The slot holds only the
  private `#assertBrowserAllowed` method, after the constructor, because one block cannot span the
  constructor body and the class members. The constructor's call is written in `requiredChecks`, the
  `dangerouslyAllowBrowser` member in `clientOptions` and its `@param` in `constructorDoc`; the browser headers
  go in `defaultHeaders` (TS-9). The dated row is on the
  [M2a client plan's slot table](m2a-client-plan-v1.md#the-slot-table-runtimesrcclient-basets).

## F. Line-cap splits

The pre-work splits under ruling R33 ([M2 design](m2-design-v1.md) §5.3).

Counted lines exclude blanks and comments. The caps are 300 per file and 60 per function.

| Site | Now | Split before |
|---|---|---|
| `client-class.service.ts` | 295 | M2a step 0 (F10, F11, F12 and F18 land here) |
| `sdk-model.module.ts` | 296 | M2a step 0 |
| `method-shape.service.ts` | 288 | M2a step 0 (header parameters, transports) |
| `security-scheme-auth.service.ts` | near the cap (308 physical) | M2a step 0 (OAuth) |
| `createStainlexCore`, `createTypescriptModule` | 59 and 56 of 60 | M2a step 0 (conformance wiring) |
| `type-reference.service.ts`, `extension-scan.service.ts` | 298, 291 | M2b step 0 |
| `test-value.service.ts` | about 299 | M2c, before F35 |

## G. Overlaps counted once

Each overlap is counted once ([M2 design](m2-design-v1.md) §4.1), and subtracted from the second place it appeared.

| Overlap | Counted in | Removed from |
|---|---|---|
| Split of `client-class.service.ts` | M2a step 0 | B F18 (S) |
| `withOptions`, `defaultHeaders`, `defaultQuery` | F10 runtime half | B F18-c (−1.5) |
| `X-Stainless-Retry-Count`, `X-Stainless-Timeout` | F12 (recon A's seam table) | B F18-b (−0.5) |
| TypeScript conformance driver | F20 harness | B F21 (−2.5) |
| Runtime-matrix runner | F21 (M) | A F20 (S) |
| P12-c (M2-Q17) | model half in F11; test half in F35 | — |
| `APIPromise` with props (F18-a) | the restructure step | B F18 (−2.5) |

## Amendment, 2026-11-07 (M2b step 0, task 60)

- **§D, M2b rows.** The six M2b rows are made by task 60, as dated notes on the pages: F15 contracts 1, 2, 3, 5 and 6
  and acceptance 4 ([F15](../../02-spec/f15-file-uploads.md)); F14 acceptance 5, the two discriminator Warnings and
  the `require_websocket_dependencies` line ([F14](../../02-spec/f14-streaming-and-websockets.md)); and, because the
  lithic read differed from MB-12, the F17 TypeScript surface ([F17](../../02-spec/f17-webhooks.md)). The "None is
  made yet" line above was true when written. The page rows stay as the record of what was planned.
- **§G, runtime-matrix runner.** The row "Runtime-matrix runner: F21 (M), removed from A F20 (S)" is superseded for
  the build. **M2b builds the runner in task 84** (`--runtime`, `IDriverRunRequest.executable`, MB-15), and M2c
  **consumes** it in task 120 without rebuilding it (M2b plan assumption 4, settled by controller R2; M2c plan CP1).
  The sizing rows are not changed here: the M effort moves with the build, to M2b.

## M2 proof (dated append, 2026-11-08, M2c task 137)

The [M2 design](m2-design-v1.md) §9 gate, run on branch `m2c-lane-a-137` from the `m2c-typescript` tip `79ff1c5e`
(D64, TS-14). It is recorded here because the design page is at its 400-line budget.

1. **Conformance: met.** `stainlex conformance --target typescript --format json` ran through the built CLI
   (`node apps/cli/dist/main.js`) on Node 24.16.0 and exited 0. The report (`IConformanceJsonReport`, schema
   version 1, unchanged) has 119 results, 119 passed, `uncoveredRows: []` and `isFailing: false`, so every F20
   contract row is covered (F20 acceptance 1). Scenarios by row:
   - authentication 11, client 11, errors 6, escapeHatches 8, harness 1;
   - idempotency 2, pagination 14, retries 8, serialisation 13;
   - streaming 20, timeouts 1, uploads 13, webhooks 11.

   The full JSON is kept beside the task report, in
   `.superpowers/sdd/m2c-typescript-plan-tasks-4-v1/task-137-conformance.json`. The runtime matrix is task 120's:
   Node 24 and Node 22 passed 119/119. Bun and Deno are not installed, and Node 18 is held for M3's Linux CI. All
   three are recorded as gaps (D72, TS-13).
2. **The compile case and every other M2 parity case: met.** At `currentMilestone = M2` the compile case passes
   (9 files, 0 errors) and `adaptations` is empty. The first run had one failure, `wire.models.list.page-result`,
   because the derived parity config had no `pagination` block. OD-75 derives that block from the reference SDK's
   `Page` class, and the case now passes. The tally is 49 passed, 0 failed and 3 skipped. The delta from M2b's
   39 / 3 is in the [parity gate plan](parity-gate-plan-v1.md), §15's note of this date.
3. **E2E and check: met.** `npx vitest run --project e2e --maxWorkers=2` ran 6 files and 175 tests, and all
   passed. The new test `every M2c acceptance passes` finds each of these as an e2e test title or a conformance
   scenario:
   - `f21-acceptance-1, -2, -5, -6`;
   - `f34-acceptance-1..6`;
   - `f35-acceptance-1..5`.

   `f21-acceptance-6` is the scenario `client/f21-acceptance-6`, which the M2a conformance suite runs.
   `pnpm harness`, `lint`, `typecheck` and `build` exit 0.
