---
title: M2 design (v1) — the runtime contract, new capabilities and the complete TypeScript target
version: 1
status: approved 2026-11-06 (D60–D78)
milestone: M2
---

# M2 design

This page describes what milestone M2 of **stainlex** must deliver. Stainlex is the open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration. The page is the
input to the M2 task plans, in the shape of the [M1 design](m1-design-v1.md).

It draws on two read-only recon reports, taken on 2026-11-06 at `m1-pipeline` `2b24b94`:
- **recon A** covers F10–F13, F16, F19 and F20;
- **recon B** covers F14, F15, F17, F18, F21, F34, F35 and pending work.

Both live in `.superpowers/sdd/` (`m2-recon-a.md`, `m2-recon-b.md`). Every claim this page relies on is
restated here, so the page stands without them.

The decision register, the names to confirm and the per-feature work detail are in the
[appendix](m2-design-appendix-v1.md). Register entries are cited as **M2-Q*n***.

## 1. Intent and why now

M1b closed on 2026-11-06. PRs #1 (`m1-pipeline` → `main`, M1a) and #2 (`m1b-pipeline` → `m1-pipeline`,
M1b) are merged; `main` is at `e73270d`. The [benchmark](m1b-benchmark-v1.md) passed at
`8a64ded`:
- **3,296 of Cloudflare's 3,645 methods** build, type-check and pass all 6,592 generated tests against
  Prism;
- **349 methods are pruned**, because the writer cannot write their shapes yet.

Recon B reproduced the 349 exactly and attributed each one to its owner.
- **186** are owned by recon B's features, and **175** by recon A's. Twelve methods need both.
- Two S fixes free 104 of them:
  - the scalar-`allOf` path parameter false positive frees 74;
  - the pattern walk frees 30.

What is left of phase 1 is the **runtime contract** (F10–F19), the **conformance suite** (F20) and the
**complete TypeScript target** (F21, F34, F35). The SDKs stainlex writes today:
- send no `X-Stainless-*` header and no `User-Agent`;
- have a placeholder `APIPromise`;
- keep the request loop in `internal/`, where the reference SDK keeps it in a client base class;
- cannot stream, upload, verify webhooks, use OAuth2 or select security per endpoint.

**M2 is done when** an unchanged `stainless.yml` builds a TypeScript SDK that:
- honours every runtime contract row;
- passes the conformance suite with localhost-only networking;
- meets the M2 parity cases against Anthropic 0.85.0.

The proof gate is ruled (§9, D64).

## 2. Rulings already made (user, 2026-11-06)

The user approved this design on 2026-11-06. These rulings are recorded in the
[phase 1 decision log, M2](../../06-decisions/decision-log-phase-1-m2.md).
- **D60–D63** are the first rulings (M2-1 to M2-4).
- **D64–D78** are the second (M2-5 to M2-12):
  - D64–D75 decide M2-Q1 to M2-Q12, in order;
  - D76 decides M2-Q29;
  - D77 and D78 are below.

Later register answers take D79 onward.

| # | Ruling | Settles |
|---|---|---|
| D60 | M2 is three stacked milestones. **M2a**, the runtime foundation: quick wins, the F20 minimal harness, the runtime restructure, then F10, F12, F16, F11, F19, F13 and F18. **M2b**, the new capabilities: F15, F14 including WebSockets, F17, and the F20 completion with its CLI. **M2c**, the complete TypeScript target: F21, F34 and F35 | A2 (minimal harness first). B1 is satisfied: F18 lands in M2a, before F15 and F14 |
| D61 | The runtime-shape reference is **Anthropic TS SDK 0.85.0**, installed at `node_modules/@anthropic-ai/sdk/src/`. lithic notes apply only where Anthropic has nothing (environments, `cursor_id`, webhooks) | A1 |
| D62 | The runtime converges on the reference base-class shape **first**, before F10, F11 and F12. A runtime base-class template is spliced into `client.ts`; D71 makes it a typed code template with value slots (§5.1) | A4, B2 |
| D63 | WebSockets (F14 acceptance 5) are **built in M2b**. Their defaults are UNCONFIRMED | B4 |
| D77 | Scenarios use **neutral config and wire names** (snake_case, as in `stainless.yml`). Each target's driver maps them through the SDK model's casing | Builder check 2 |
| D78 | Fixture SDKs' third-party dependencies (`standardwebhooks`, `ws`) are **pinned devDependencies of `@stainlex/conformance`**. Fixtures are built inside the workspace, so Node resolves them offline | Builder check 3 |

## 3. Goals, non-goals and anti-goals

**M2 overall**

| Kind | Content |
|---|---|
| Goals | Every numbered acceptance criterion that names TypeScript or no target, on F10–F19, F20 (1, 2, 5, 6), F21 (1, 2, 5, 6), F34 and F35, as named tests or scenarios `<feature>-acceptance-<n>`. Every M2 parity case in [parity gate plan](parity-gate-plan-v1.md) §5, with no adaptations left. The Cloudflare pruned count brought down to the M2c bound (§4.4) |
| Non-goals | Python, Go and every other target. F21 acceptance 3 and 4, which are M3. `enable_treeshaking` (M2-Q28). Two-OS determinism and CI (M3). Adopting existing repositories (F37) |
| Anti-goals | A runtime behaviour or default presented as Stainless's without a source; unsourced ones are labelled UNCONFIRMED (D38). A copied reference file: paraphrase and re-implement only. Any network beyond localhost in conformance or tests (P8). A runtime dependency outside F21's documented exceptions (P4). A regression of the M1 e2e, parity or benchmark results. Feature code written twice because the base class arrived late |

**Per milestone**

| | M2a: runtime foundation | M2b: new capabilities | M2c: TypeScript target complete |
|---|---|---|---|
| Goals | The base-class runtime shape. F10, F11, F12, F13, F16, F18 and F19 acceptance as scenarios. The minimal harness. Header parameters, which remove `stripHeaderParameters` | F14 (SSE, JSONL, WebSockets), F15 and F17 acceptance. `stainlex conformance --target typescript`. F20 acceptance 1, 2, 5 and 6 | F21 acceptance 1, 2, 5 and 6. F34 acceptance 1–6. F35 acceptance 1–5. The parity compile case. The runtime matrix, with its gaps recorded |
| Non-goals | Streaming, uploads and webhooks. The CLI command | The README slots (F34). Dual ESM/CJS output | Tree-shaking. M3's surface diff |
| Anti-goals | Pre-restructure feature code. vitest-only acceptance tests (M2-Q3) | WebSocket defaults presented as confirmed. `ws` as an unconditional dependency (D23) | A README block that does not type-check. An install that needs the network in tests (M2-Q33) |

## 4. Milestone breakdown

### 4.1 Sizing rules

- **S** is a day or less. **M** is 2–3 days. **L** is a week or more.
- Feature totals are the recons' own engineer-days at the M1b cadence, review rounds included. Recon A's
  L items are about 5 days; recon B converts S=1, M=2.5 and L=6. This page does not re-convert them.
- **Overlaps between the recons are counted once.** The list, with the days removed, is in
  [appendix §G](m2-design-appendix-v1.md#g-overlaps-counted-once).

### 4.2 M2a: runtime foundation (branch `m2a-runtime`, from `main` `e73270d`)

| Step | Work | Size | Days | Gate |
|---|---|---|---|---|
| 0 | **Evidence.** Record the [AN-src] reads M2a relies on (§6) | S | 1 | Wiki rows exist before code |
| 0 | **Line-cap splits** (§5.3): `client-class.service.ts`, `method-shape.service.ts`, `security-scheme-auth.service.ts`, `sdk-model.module.ts`, `createStainlexCore`, `createTypescriptModule` | 6×S | 3 | `pnpm check` green, behaviour unchanged |
| 0 | M17: build each shared service once in the composition root; G47-I6: route Prism through one process service | 2×S | 2 | — |
| 1 | **Quick win:** a scalar `allOf` path parameter is a scalar, not an object (`method-shape.service.ts` `describeNonScalarType`) | S | 1 | 74 Cloudflare methods unpruned |
| 1 | **Quick win:** the pattern walk raises a quantifier inside an optional group, and the misleading lookaround message is fixed | S | 1 | 30 methods unpruned |
| 1 | Quick win, if M2-Q10 says yes: parameter `x-stainless-skip` and `x-stainless-deprecation-message` | S–M | 2 | 60 Cloudflare Errors gone |
| 2a | **F20 minimal harness** (§5.2), lane 2 | — | 11 | One smoke scenario green on Node 24 |
| 2b | **Base-class convergence** (§5.1) **plus F18-a**, the real `APIPromise`: AN's `request()` returns `new APIPromise(this, …)` (`client.ts:603-607`), so both land together (D65). The constructor, options, auth and statics writing moves from `client-class.service.ts` into the template's slot fill (D71). Lane 1 | L+M+S | 8.5 | M1 e2e and parity green, behaviour unchanged |
| 3 | **F10**: options, defaults, transports, server variables, `withOptions`, header and query defaults | — | 9.5 | `f10-acceptance-1..5` |
| 4 | **F12**: config values, idempotency, per-attempt headers, method defaults | — | 6.5 | `f12-acceptance-1..6`; F20 acceptance 2 |
| 5 | **F16**: `requestID` (M2-Q15), the status matrix | — | 3 | `f16-acceptance-1..4` |
| 6 | **F11**: overrides, OAuth2 model and token manager, per-endpoint selection, API key in the query | — | 12.5 | `f11-acceptance-1..5` |
| 7 | **F18, the rest**: platform headers, `User-Agent`, omit switch, `fetchOptions`, extra body, logging and redaction (needs F11) | — | 10 | `f18-acceptance-1..5` |
| 8 | **F19**: query formats, header parameters, `Parameter/*`, the refused-kind rulings | — | 10.5 | `f19-acceptance-1..5` (5 lenient only, M2-Q18) |
| 9 | **F13**: scenarios, `<Items>Page`, `max_per_page`, `MissingProperty` | — | 5 | `f13-acceptance-1..5` as scenarios |
| 10 | Close: status notes, parity promotions, benchmark re-run | S | 1 | §4.5 M2a proof |
| | **M2a total** | | **87.5** | |

After step 3 the work runs in parallel lanes, for example: lane 1 runs F12, F16 and then F18; lane 2 runs F11, F19
and then F13.

### 4.3 M2b: new capabilities (branch `m2b-capabilities`, stacked on `m2a-runtime`)

| Step | Work | Size | Days | Gate |
|---|---|---|---|---|
| 0 | Evidence for AN uploads, streaming and JSONL, for lithic v0.143.0's webhook signatures, and the WebSocket D38 research (M2-Q24). Split `type-reference.service.ts` (298) | S+S | 2 | Wiki rows exist |
| 1 | Harness: server actions `chunks` (SSE/JSONL), `binary` and `echoMultipart`; driver mode `consumeStream` | M | 2.5 | Action specs green |
| 2 | **F15**: file type, request encodings, response kinds, `x-stainless-only` media choice, uploads runtime | — | 14 | `f15-acceptance-1..5` (as amended, §6) |
| 3 | **F14 SSE and JSONL**: model, `core/streaming.ts`, decoders, handlers, overloads | — | 14 | `f14-acceptance-1..4` |
| 4 | **F14 WebSockets**: method model, client with reconnect and send queue, scripted WebSocket server | L+L | 14 | `f14-acceptance-5` |
| 5 | **F17**: webhook-unwrap model, verification, `unwrap` methods, vendored test vectors | — | 9 | `f17-acceptance-1..5` |
| 6 | **F20 completion**: CLI, `Config/TargetDependencyMissing`, `targets.*.skip` for every target, coverage audit, `f20-acceptance-1/5/6` | 3×S | 3 | `stainlex conformance --target typescript` green |
| 7 | Close | S | 1 | §4.5 M2b proof |
| | **M2b total** | | **59.5** | |

F15 and F14 SSE run in parallel. Then F14 WebSockets and F17 run in parallel. F20 acceptance 1 closes
here, because every [F20](../../02-spec/f20-target-contract.md) contract row is owned by F10–F19.

### 4.4 M2c: TypeScript target complete (branch `m2c-typescript`, stacked on `m2b-capabilities`)

| Step | Work | Days | Gate |
|---|---|---|---|
| 1 | **F21**: `targets.node` alias, browser guard, root exports, the refused kinds, parameter descriptions, dual ESM/CJS (M2-Q27), runtime matrix, `MIGRATION.md`, `open`/`ping`/`close` tests, the AN compile case (run first), and the D2-a request and response variants (D76, 6 days) | 33.5 | F21 acceptance 1, 2, 5 and 6 |
| 2 | **F35**: client-core unit tests (after F18), keys, test values from examples, `unsatisfiableComposition`, P12-c test half, 30-endpoint fixture. Split `test-value.service.ts` first | 18 | `f35-acceptance-1..5` |
| 3 | **F34**: `api.md`, README for every runtime slot (last), `LICENSE`, `file_header`, scripts, CI file, organisation documents | 16 | `f34-acceptance-1..6` |
| 4 | Cross-cutting: F7 `namingOverride` and `emptyUnion`; F6 parameter `deprecated` (model only); regenerate `wiki/_exports/` | 4.5 | — |
| 5 | Close: the M2 proof run (§9), status marks, phase 1 plan errata | 1.5 | §4.5 M2c proof |
| | **M2c total** | **73.5** | |

F21 runs on lane 1. F35 and then F34 run on lane 2.

**Benchmark bounds.** These are upper bounds on the pruned count, from recon B's only-cause column:
- **M2a ≤ 159**: 349 − 74 (scalar `allOf`) − 30 (pattern) − 74 (header parameters) − 12
  (`jsonBodyWithoutFields`, honoured as `unknown` per M2-Q46).
- **M2b ≤ 100**: F15 and F14 free 59 more.
- **M2c ≤ 9**: F21 and F35 free 79 more, and the multi-cause methods clear. What is left is 5 NDJSON
  request bodies (M2-Q22) and 4 methods on the spec's undefined `pages_upload_token`. The M2c bound
  assumes M2-Q30 rules a written form for the 66 `body`-local collisions.

### 4.5 Proof per milestone

| Milestone | Proof |
|---|---|
| M2a | Every M2a acceptance passes as a scenario through the minimal runner on Node 24 (a vitest e2e entry; no CLI yet). Parity cases promoted: `X-Stainless-*` and `user-agent`, auth and client headers, pagination objects, and `wire.models.retrieve.raw-response`. `stripHeaderParameters` is removed. M1 e2e green. Benchmark ≤ 159 pruned, build passing its tests. `pnpm check` and `verify-wiki` green |
| M2b | `stainlex conformance --target typescript` green on Node 24, with F20 acceptance 1, 2, 5 and 6. The parity refuse cases become `wire.beta.files.upload.multipart`, `.download.binary`, `wire.messages.batches.results.jsonl` and `wire.messages.create.streaming`. Benchmark ≤ 100 |
| M2c | F21, F34 and F35 acceptance. `compile.real-api-resources-tests` with zero errors. The matrix run, with gaps recorded. `test/e2e/m2-typescript-target.e2e.spec.ts` (name to confirm) green. Benchmark reported against ≤ 9. The §9 gate |

**Branches** (user, 2026-11-06). `m2a-runtime` branches off `main` at `e73270d`. `m2b-capabilities`
stacks on `m2a-runtime`, and `m2c-typescript` on `m2b-capabilities`; each opens a PR onto the one before
it. Nothing is pushed or merged without the user's say-so.

## 5. Architecture

### 5.1 Runtime base-class convergence (D62)

**Today.**
- The runtime is ten non-spec files under `packages/targets/typescript/runtime/src/`:
  - `client.d.ts`, a typecheck stand-in;
  - `core/{api-promise, error, pagination, resource}`;
  - `internal/{base64, env, headers, request-options, retry}`.
- The request loop is in `internal/request-options.ts` (`makeRequest`, `sendRequest`, `buildURL`,
  `buildRequestInit`) and `internal/retry.ts` (`fetchWithRetries`, `shouldRetry`, `calculateRetryDelayMs`).
- The writer copies each file byte for byte, renaming two placeholders: `StainlexClient` and
  `StainlexError`.

**Target**, matching AN `src/client.ts`, where `class BaseAnthropic` is at line 352 and
`class Anthropic extends BaseAnthropic` at line 1072:

| Member group | Members | Surface weight |
|---|---|---|
| Public | `withOptions`, `buildURL`, `request`, `getAPIList`, `requestAPIList`, `fetchWithTimeout`, `buildRequest`, the verb helpers | Public API (P2) |
| Protected | `defaultQuery`, `validateHeaders`, `authHeaders`, `stringifyQuery`, `defaultIdempotencyKey`, `makeStatusError`, `prepareOptions`, `prepareRequest` | Subclass and `src/lib/` surface |
| Private | `buildHeaders`, `makeRequest`, `shouldRetry`, `retryRequest`, `calculateDefaultRetryTimeoutMillis`, `getUserAgent` | None; kept in the class to read like the reference |

AN's `apiKeyAuth` and `bearerAuth` are Anthropic's own credential names. The generated subclass overrides
`authHeaders` instead. **Note, 2026-11-06 (D82, N9):** amended; the `authMembers` slot fills the auth members, `authHeaders` among them, in `Base<Client>`, and `<Client>` holds only the resources.

**Mechanism: a typed code template with value slots (D71).**
- `runtime/src/client-base.ts` holds `export class BaseStainlexClient` and `ClientOptions`.
- It is **not** copied as its own file. A shipped `client-base.ts` would be a public path the reference
  does not have (P2).
- The writer fills its named slots from the SDK model, renames the placeholders, and writes the result at
  the top of the generated `src/client.ts`. `export class <Client> extends Base<Client>` follows it,
  holding only the resources, as AN's `Anthropic` does.
- There is a **third placeholder**, `BaseStainlexClient` → `Base<Client>`, after AN's `BaseAnthropic`.
- The writing that `client-class.service.ts:132-182` does today moves into the slot fill: the constructor,
  the option bindings, the required checks and the defaults.

**The slots** (14, listed with their SDK-model source, AN 0.85.0 location and owning feature in
[appendix §E](m2-design-appendix-v1.md#e-client-base-template-slots)): `clientOptions`, `optionFields`,
`constructorOptions`, `requiredChecks`, `baseUrl`, `defaultTimeout`, `defaultMaxRetries`, `idempotencyHeader`,
`logEnvName`, `defaultHeaders`, `authMembers`, `withOptionsCarry`, `browserGuard` and `statics`.

`User-Agent` needs no slot: AN builds it from `this.constructor.name` and `VERSION` (`client.ts:502-503`),
and `VERSION` comes from the SDK's own `version.ts`.

**How slots are marked**, so the template stays a valid, type-checked TS file:
- A **block slot** is a pair of line comments, `// @stainlex-slot <name>` and `// @stainlex-slot-end`.
  Between them is type-correct stand-in code for a one-option, one-environment client.
- A **value slot** is `/* @stainlex-slot <name> */` followed by a stand-in literal, for example
  `/* @stainlex-slot defaultTimeout */ 60000`.
- The template type-checks and is linted in the runtime's own tsconfig with its stand-ins. Its relative
  imports resolve the same in the repo and in the SDK, because it sits where `client.ts` will
  (`runtime/src/`).
- The writer replaces each marked region or literal, and **fails with a typed exception** when:
  - a slot is missing or appears twice;
  - a slot is left unfilled;
  - any `@stainlex-slot` marker remains in the output.

  A spec checks that the writer's slot table and the template's markers match one for one.
- `client.d.ts` shrinks to what `core/*` imports from the client, or goes (builder's call).

**What moves.**
- The loop and the retry decision move out of `internal/request-options.ts` and `internal/retry.ts` into
  the class.
- `internal/request-options.ts` keeps the `RequestOptions` and `FinalRequestOptions` types, as AN does.
- The helpers move to AN's paths:
  - `internal/utils/{env, base64, sleep, uuid}`;
  - `internal/detect-platform`;
  - `internal/parse` (F18);
  - `internal/utils/log` (F18).
- Exact-jitter unit tests stub `Math.random` in the runtime spec, instead of an injected `random` (M2-Q5).

**AN-specific content the template must not copy.** AN's header group hard-codes `anthropic-version` and
`anthropic-dangerous-direct-browser-access` (`client.ts:975-985`). The browser header is the F21 browser
guard's to name (M2-Q26).

**Amendments**, each a dated append on the versioned page, made at M2a step 0:

| Page | Amendment |
|---|---|
| [architecture v2](../architecture-v2.md), "SDK runtime files" | The reference is Anthropic 0.85.0 (D61), not lithic v0.143.0. Runtime files are copied byte for byte with three placeholder renames, **except `client-base.ts`, which is templated**: a typed code template whose named value slots the writer fills from the SDK model (D71). It is written into `src/client.ts`, never shipped as its own file. Its correctness is checked in the runtime tree with stand-ins, and at write time by the slot check |
| [code conventions](../conventions/code-conventions-v1.md) §0 | The same. "Copied … with only two placeholder class names renamed" becomes "copied with three placeholder names renamed, and one templated file". The runtime ESLint block also covers `client-base.ts` |
| code conventions §1 and `tools/check-file-placement.mjs` | New adapter suffixes `*.scripted-server.ts` and `*.conformance-driver.ts`, and the `IDriverRunner` binding (§5.2) |

### 5.2 F20 conformance package (recon A §F20.4)

| Part | Design |
|---|---|
| Package | `packages/conformance` (`@stainlex/conformance`), already named in architecture v2. It depends on `source-positions`, `diagnostics` and `writer-kit`, never on `core` or a target |
| Ports | `IScriptedServer` (conformance); `IDriverRunner` (conformance, bound by core to `child-process.service.ts`); `IConformanceDriver { target; files(model); runCommand(dir) }` (writer-kit, so each target ships its driver within the placement rules, M2-Q6) |
| Scenario format | Data, not code. YAML at `scenarios/<row>/<id>.yml`, loaded through `source-positions` and validated by Ajv (`JSONSchemaType<IScenario>`), with located errors. **Names are neutral** (D77): resource and method paths, client options, arguments and request options use the config and wire spelling, snake_case as in `stainless.yml` (`cards.list`, `api_key`, `max_retries`). A scenario has: a fixture name, client setup (options and env), scripted responses per route, calls (`target` path, `args`, `requestOptions`, `mode`), the expected request log (method, path, query, headers, body; exact, present, absent or same-as matchers), and the result or error *kind* (`connection`, `timeout`, `abort`, `status`, `client`). It also has `divergences: [{target, editions[], expect}]`, empty in M2 |
| Scripted server | `node:http` on `127.0.0.1:0`. It routes by method and path to per-route queues. Actions: `respond`, `delayHeaders`, `hang`, `resetSocket`, `refuse` (M2a); `chunks`, `binary`, `echoMultipart`, WebSocket (M2b). It stamps each request with a monotonic time. An unmatched request gets 599 and fails the scenario |
| Driver | Generic. At generation it emits an `IConformanceNameMap` from the SDK model's casing (neutral name → TS name, for example `count_tokens` → `countTokens`), and resolves `client.<path>.<method>` through it. Python and Go drivers emit their own maps from the same model. Modes: `await`, `iterateAll`, `pages`, `abortAfterMs`, `concurrent: n` and `withResponse` (M2a); `consumeStream` (M2b). It prints one outcome JSON per call. A new scenario needs no driver change unless it needs a new mode (F20 acceptance 5) |
| Runner | Core's `runConformance`. About six shared fixtures are each built once through the real pipeline **into `packages/conformance/.fixtures/<name>/`** (git-ignored, inside the workspace; D78), compiled with the workspace's pinned `tsc` (no install, offline) and run as a Node child process (M2-Q7). Children run in parallel, each with its own server port |
| Localhost only (M2-Q7) | Five layers. (1) The server binds `127.0.0.1`. (2) Fixture hosts are `*.conformance.invalid`, which never resolve (RFC 6761). (3) The driver wraps `fetch`, records the origin, rewrites `.invalid` hosts to the server and rejects any other origin. (4) The child's env is built from scratch, with no `HTTP(S)_PROXY`. (5) The runner asserts that no unexpected request arrived |
| Timing | Measured, never slept against. A gap must fall in `[0.75·base − ε₁, base + ε₂]`, with ε₂ about 250 ms. Exact-jitter checks stay in runtime unit tests (M2-Q5) |
| Third-party dependencies (D78) | `standardwebhooks` (F17, M2-Q25) and `ws` (F14, M2-Q24) are pinned devDependencies of `@stainlex/conformance`. Node resolves them from a fixture's import by walking up to the package's `node_modules`, so nothing is installed per run and nothing reaches the network. The scripted WebSocket server uses the same `ws`. The generated SDK still declares them as it must (F21 acceptance 2; `ws` a conditional peer, D23) |
| CLI (M2b) | `stainlex conformance --target <t> [--scenario <glob>] [--format json]`, removed from `laterPhaseCommands` |

`scenarios/`, `fixtures/` and `.fixtures/` sit outside `src/`. The builder confirms they are outside the placement
checker's scope.

### 5.3 Pre-work line-cap splits (ruling R33)

Each file or function within 5 of its cap (300 counted lines per file, 60 per function) is split in the
step 0 of the first milestone that touches it: six sites in M2a, two in M2b, one in M2c. The list is in
[appendix §F](m2-design-appendix-v1.md#f-line-cap-splits).

## 6. Evidence plan and spec amendments

**Evidence before code** (M2-Q12). Each AN read is recorded as a dated append to
[TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md), whose sources
already list the `sdk-v0.85.0` tag.
- The appends are paraphrased, never copied.
- Each cites the file path under `src/` and the package version 0.85.0.
- `wiki/99-method/raw/` is not modified.
- An item is recorded in the step 0 of the milestone that relies on it.

| When | Items (AN 0.85.0 `src/` paths) |
|---|---|
| M2a | The base-class members and modifiers (`client.ts:352`, `:1072`). `withOptions` (`:425`). The header merge order (`:955-990`). The idempotency key `stainless-node-retry-<uuid4>`, non-GET only (`:507`, `:966-970`). `X-Stainless-Retry-Count` and `X-Stainless-Timeout` (`:977-978`). `requestID` from `request-id` (`core/error.ts:20,35`). `APIPromise` `_thenUnwrap`, `asResponse` and `withResponse` (`core/api-promise.ts:38-73`). The platform headers (`internal/detect-platform.ts:53-55`). Log level default `warn` (`client.ts:404`). The client options and `dangerouslyAllowBrowser` (`client.ts:323-395`) |
| M2b | `addFormValue`: brackets for objects and arrays, a `TypeError` on `null`, async iterables buffered, and a TODO on formats (`internal/uploads.ts:160-200`). Fallback filename `unknown_file` (`internal/uploads.ts:49`). `__binaryResponse` and `multipartFormRequestOptions` (`resources/beta/files.ts:94,137`). `Stream` and its controller (`core/streaming.ts:23-36`). JSONL through `_thenUnwrap` (`resources/messages/batches.ts:164-166`). lithic v0.143.0 `src/resources/webhooks.ts` signatures (fetched at the tag). WebSocket sources, or UNCONFIRMED |
| M2c | The reference's client-core tests and `tests/api-resources`, from the `sdk-v0.85.0` tag source (AN ships no tests in npm) |

**Spec-page amendments.** Seventeen page amendments (the three F15 contradictions, F10 contract 7, F12
acceptance 1 and 6, F16 contract 2, F19 acceptance 5, F14 acceptance 5 and the others) are listed in
[appendix §D](m2-design-appendix-v1.md#d-spec-page-amendments). Spec pages are amended in place with a dated
status note; versioned pages get dated amendment sections only. Each is a task in its milestone.

## 7. Decision register

There are 46 entries, M2-Q1 to M2-Q46, in [appendix §A](m2-design-appendix-v1.md#a-decision-register).
**13 are decided** (D64–D76) and **33 are still open**.

| Group | Entries | Decided | Open |
|---|---|---|---|
| (i) Needed before M2a starts | M2-Q1–Q12 | 12 | 0 |
| (ii) Needed before a named feature starts | M2-Q13–Q34 | 1 (M2-Q29) | 21 |
| (iii) Proposed builder's-call rulings (D38 style), for the user to overturn | M2-Q35–Q46 | 0 | 12 |

Settled by the rulings, and not re-asked: A1, A2, A4, B2, B4 and B1 (with D65). B25's "merge before M2
branches" is moot: PRs #1 and #2 are merged. A11 and B22 are one entry (M2-Q17).

## 8. Names to confirm

See [appendix §B](m2-design-appendix-v1.md#b-names-to-confirm).

## 9. The proof of M2 (decided: D64)

**The gate.** M2 is done when both hold:
1. **Conformance.** `stainlex conformance --target typescript` is green on Node 24, with every F20
   contract row covered (F20 acceptance 1). Node 22 and Bun run too. Node 18 and Deno are recorded as
   gaps until M3's Linux CI (D72).
2. **The Anthropic 0.85.0 compile case.** `compile.real-api-resources-tests` passes with zero errors and no
   adaptations, with every other M2 parity case ([parity gate plan](parity-gate-plan-v1.md) §5, D26).
   The D2-a request and response variants are built in M2c for it (D76).

**Reported, not gated.** The Cloudflare benchmark is reported against **≤ 9 pruned** of 3,645 (from 349).
Its residue includes a spec defect, and a build took a median 367 s at 3.75 GiB peak RSS under a 6 GiB
heap cap; the memory watchdog stopped an earlier run ([benchmark](m1b-benchmark-v1.md)).

## 10. Risks and size

| Risk | Mitigation |
|---|---|
| The restructure churns every runtime spec and the e2e snapshots; template slots add a write-time failure mode | It lands first, with no behaviour change, behind the M1 e2e and parity cases (step 2b). No feature starts before it. The slot check fails the build on a missing, duplicate or leftover slot |
| OAuth2, per-endpoint security and WebSockets have no observed Stainless output | Each rule is a recorded D38 ruling labelled UNCONFIRMED (M2-Q16, Q24, Q35, Q36). The conformance fixtures pin them, so a later change is a declared one |
| Conformance is slow or flaky on loaded Windows | Fixtures are built once; scenario timeouts are tight and upper tolerances generous; children run in parallel on separate ports; exact timing stays in unit tests |
| The F20 harness is on every feature's critical path | It is built first, on its own lane (step 2a), in parallel with the restructure |
| Spec text and the reference disagree (F15 ×3, F10 order, F12 acceptance) | Each is a register entry. A page is amended before the code that depends on it |
| Only Node 24 is installed | D72: install Node 22 and Bun; record Node 18 and Deno as gaps until M3's Linux CI |
| Volume in M2c: three L items in F21, plus the README and client-core tests | F35 runs on a second lane during F21. Tree-shaking is deferred. The compile case runs first in M2c, so D2-a (D76) is built against a measured gap |
| The benchmark build grows past memory (3.75 GiB peak; the watchdog stopped a run) | Benchmark runs are serial, under a heap cap, and are reported rather than gated (§9) |
| Line caps hit mid-feature | The splits are done in each milestone's step 0 (§5.3) |

| Milestone | Serial engineer-days | Calendar with two parallel lanes |
|---|---|---|
| M2a | 87.5 | about 48 working days (about 10 weeks) |
| M2b | 59.5 | about 37 (7–8 weeks) |
| M2c | 73.5 | about 39 (8 weeks) |
| **M2** | **220.5**: about 44 weeks serial | **about 124 working days (25 weeks)** |

The two-agent cap that set these lane estimates is lifted (user, 2026-11-06); more lanes can shorten the
calendar where the build order allows.

The recons sum to 201–208 days. This page removes the §4.1 overlaps, and adds:
- the WebSocket harness and research;
- B24;
- the evidence steps, the extra splits and the close steps;
- the slot fill (D71) and D2-a (D76).

So it ends a little higher.

## 11. Left to the builder

- Task granularity and order inside each step.
- Fixture contents and the six shared conformance fixtures.
- Internal names, proposed for confirmation.
- Whether `client.d.ts` survives the restructure.
- The stand-in content inside each template slot.
- The monotonic-clock seam for the scripted server: an `IClock` extension or a small port.
- How each group (iii) entry is recorded under D38.
- The scenario count per feature: recon estimates are about 12 for F10, 9 for F11, 13 for F12, 11 for F13,
  16 for F16, 12 for F19 and 5 each for F14, F15, F17 and F18.
- When to re-run the benchmark inside a milestone.

## 12. Calls made by the designer

These are the designer's own calls. They were approved with the design on 2026-11-06, not ruled one by one.

- **Sizes.** The §4.1 overlap removals, and +1 day in step 2b for the slot fill (D71).
- **Benchmark bounds.** ≤ 159, ≤ 100 and ≤ 9, from recon B's only-cause column. M2-Q46's honouring of
  `jsonBodyWithoutFields` is assumed.
- **Slot marker syntax and slot names** (§5.1). The comment forms, and the slot-table spec.
- **The fixture build directory** `packages/conformance/.fixtures/` (D78 fixes only "inside the
  workspace").
- **The scenario name map** is emitted by the driver from the SDK model (D77 fixes only "via the SDK
  model's casing").
- **The harness split:** M2a server actions and driver modes, and the M2b ones (§5.2).
- **Order in M2c:** F35 before F34, with the README last.
- **Evidence timing:** each AN item is recorded in the step 0 of the milestone that first relies on it.
- **D-number assignment:** Q-order for D64–D75, then D76 (M2-Q29), then D77 and D78.
- **The proposed rulings in group (iii)** (M2-Q35–Q46), as listed.
