---
title: M5 design appendix (v1) — task table and conformance applicability
version: 1
status: accepted 2026-11-10 by the controller on the user's overnight delegation (ON-16); pending the user's review
milestone: M5
---

# M5 design appendix

This page belongs to the [M5 design v1](m5-design-v1.md) of **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. It holds three things:
- §A, the task table;
- §B, how the 120 conformance scenarios apply to Python and Go;
- §C, the lane detail moved out of the design (writer services, drivers, tests, README).

Section numbers such as "§3.0.4" refer to the design. Sizes: S is up to about 0.75 agent-hours, M about 1.5 and L
about 3, each including review and one fix round.

---

## A. Task table

### M5a — Python (400–439)

| # | Size | Task | Depends on |
|---|---|---|---|
| 400 | M | Evidence:<br>- pin lithic-python (pre-stlc, bannered, surface only) and read it with task 311's openai-python read, for environments, webhooks (names and the `standardwebhooks` extra), WebSockets and OAuth;<br>- `git log -S` on A's `_streaming.py` event dispatch and on `_decoders/jsonl.py`.<br>Output: `python-output-observed-v1-3.md` and a dated F22 note | M4 311 |
| 401 | M | Scenario `targetExceptions` (schema, loader, the five report outcomes, the audit, `Conformance/ExceptionNowPasses` added to F4 first); `IDivergence` optional `routes` and `timeoutMs`; the fixture-isolation check | M4 close |
| 402 | M | Driver port v2: `prepareCommands`, `runVariants`, `buildVariants`, `fixtureProgram`, the fixture target overlay. The TS driver is migrated with no output change | 315 |
| 403 | S | Exception data: the four browser scenarios are `notApplicable` for `python` and `go` | 401 |
| 404 | M | Seeds:<br>- cp39 and cp314 wheels;<br>- uv-managed CPython 3.9 and 3.14 in a repo-local install dir;<br>- mypy 1.17;<br>- cache keys by platform and ABI.<br>Amend S11 | M4 324 |
| 405 | M | Runtime 1: `_types`, `_compat`, `_utils/*` (with `_path`), `_qs` (all four array formats), `_files` | 325 |
| 406 | L | Runtime 2: `_base_client`:<br>- retries and headers;<br>- request building;<br>- the page bases and `AsyncPaginator`;<br>- the httpx and aiohttp clients | 405 |
| 407 | M | Runtime 3: `_models` (with `EagerIterable`), `_response`, the `_streaming` template, `_decoders/jsonl` | 406, 400 |
| 408 | M | `PythonNamingService` (with the `Resource` suffix, D46 and `Python/NameNotAllowed`); the profile's naming members | 325 |
| 409 | L | Models and params: Pydantic, aliases, `Literal`, `TypeAlias`, discriminated unions, `TypedDict`/`Required`/`PropertyInfo`, the `*_param` twins, the streaming split, `types/shared`, `types/__init__` | 408 |
| 410 | L | Resources: the sync and async classes, method shape, path guards, `path_template`, the `stream` overloads with `@required_args`, the wrappers, `resources/__init__` | 409 |
| 411 | M | `_client`, `_exceptions`, `__init__`, `_version`, `_resource`, `_constants`:<br>- env vars;<br>- auth per scheme;<br>- the `qs` comma default;<br>- `copy`/`with_options`;<br>- `default_http_limits` | 410 |
| 412 | M | `pagination.py`, one pair per configured scheme; `_get_api_list` | 406, 409 |
| 413 | M | Uploads and bodies: multipart paths, JSON parts, raw `content=`, NDJSON raw bytes, binary and text responses | 410 |
| 414 | M | Auth: bearer, header, query, basic; `_validate_headers`; OAuth client credentials to the contract (decision 1) | 411 |
| 415 | M | The F12, F16 and F18 runtime rows:<br>- the idempotency slot;<br>- timeouts;<br>- `<PREFIX>_LOG` and `<PREFIX>_CUSTOM_HEADERS`;<br>- the platform, retry-count and read-timeout headers | 411 |
| 416 | M | Webhooks and WebSockets, built or refused according to 400. Refused means `Unsupported/NotYetWritten` plus `notWritten` entries | 400, 411 |
| 417 | M | `PythonUnwritableShapeFinder`, and the Stainless `Python/*` codes that have documented triggers | 409–411 |
| 418 | S | Ruff pipeline: format, check (I001), apply the edits, format again. No unused imports emitted; an idempotence and cross-OS bytes test | 321 |
| 419 | M | Package files:<br>- `pyproject.toml`, the Rye or uv form;<br>- `.python-version`, `Brewfile`, `noxfile.py`;<br>- no lock files | 411 |
| 420 | M | Scripts: `bootstrap`, `format`, `lint`, `mock` (Steady 0.22.1 with validator flags), `test` (the version × Pydantic loop), `utils/ruffen-docs.py`; the CI file with no hosted steps | 419 |
| 421 | L | Generated tests: `tests/api_resources/**`, `conftest.py`, `utils.py`, a fresh `test_client.py` | 410, 411 |
| 422 | M | README (O's section plan) and `api.md` (the Python form), through the profile | 423 |
| 423 | M | Profile growth (§3.0.5), with the TypeScript output byte-identical | 317–319 |
| 424 | L | Python conformance driver: the sync and async variants, every mode, error kinds, file arguments, webhook signing | 402, 411 |
| 425 | M | Conformance green: 3.14 × Pydantic v2, sync and async, 0 fail; the exceptions recorded | 405–424 |
| 426 | M | `check:matrix`: 3.9 and 3.14 × Pydantic v1 and v2 | 404, 425 |
| 427 | M | pyright 1.1.399 strict and mypy 1.17 on every fixture SDK and on the Anthropic-spec SDK (F22-5) | 425 |
| 428 | M | The F22-2 checklist against anthropic v0.90.0, isaacus and OneBusAway | 425 |
| 429 | S | F22-4: edition and `use_uv` acceptance tests on the emitted text | 419, 420 |
| 430 | S | The options honoured; `Config/NotYetHonoured` for `use_eager_iterables`; regenerate the key ownership | 411 |
| 431 | M | e2e: the generated pytest suite on 3.14 against Prism through `TEST_API_BASE_URL`, offline | 421 |
| 432 | S | Wiki: the F22 corrections (checklist targets, defaults, query default, `Resource` suffix, mock, mypy) and the F4 rows | 425–431 |
| 433 | S | The M5a lane proof note | 432 |

### M5b — Go (440–489)

| # | Size | Task | Depends on |
|---|---|---|---|
| 440 | M | Evidence:<br>- pin lithic-go (v1, bannered, about 2026-08) and openai-go (v2, last commit before 2026-08-12), surface only;<br>- environments, webhooks, WebSockets, OAuth, v1 streaming;<br>- re-diff the fixed runtime set against O and H;<br>- `git log -S` on A's `ssestream.go` switch;<br>- Go's licence text.<br>Output: `go-output-observed-v1-2.md` | M4 close |
| 441 | M | `GoSourceRenderer` (tabs, import groups, field, tag and `const` alignment). Golden zero-diff against the pinned gofmt | 322, 326 |
| 442 | M | `GoNamingService` (initialisms, enum constants, file names, keywords, `Go/NameNotAllowed`); the profile's naming members | 326 |
| 443 | M | `ModulePathService`, `go.mod`, the `go` directive defaults; `Go/ModulePathConflict` (F4 first) | 442 |
| 444 | S | Surface selection; `Go/ConflictingSurfaceOptions`; `v2_migration` refused; the edition rules (`Config/UnverifiedEdition`, `nullable_map_items`) | 443 |
| 445 | L | The common runtime: `option` (the template) and `middleware`, `requestconfig` (the template: uncapped Retry-After, no default timeout), `apierror`, `version`, `default_http_client`, `testutil`, `apiform/form`, `aliases` | 441 |
| 446 | L | The v2 runtime: `field.go`, `packages/param`, `respjson`, `ssestream` (the template), `paramutil`, the v2 codecs | 445 |
| 447 | L | Vendored `encoding/json` from Go 1.24.0, with the fresh shims (`omitzero`, sentinel null, skip-compaction) and Go's `LICENSE` | 446, 465 |
| 448 | L | v2 response structs, unions, enums, `shared/constant` | 442, 446 |
| 449 | L | v2 params: `Opt`, `omitzero`, `paramObj`, `MarshalJSON`/`UnmarshalJSON`, query and header fields, `Of*` unions with getters and constructors, multipart | 448 |
| 450 | L | v2 services: value services, methods, path-parameter errors, `Streaming`, `ListAutoPaging`, `delete` returning `error`, raw bodies | 449 |
| 451 | M | v2 `client.go` (`DefaultClientOptions` order, `<PREFIX>_CUSTOM_HEADERS`), the `With<Env>` and `With<Auth>` options, `shared/shared.go` | 450 |
| 452 | M | `packages/pagination` per scheme, the auto-pager (both surfaces) | 450 |
| 453 | M | The v1 runtime: `field.go`, `internal/param`, the v1 `apijson`, `apiquery` and `apiform` | 445 |
| 454 | L | v1 types and params: `param.Field`, `xxxJSON`, interface unions with `RegisterUnion`, `IsKnown`, `shared.Union*` | 453, 442 |
| 455 | L | v1 services and client: pointer services, `*Client`, the `append` idiom | 454 |
| 456 | M | Streaming: `ssestream` on both surfaces, `packages/jsonl` (rule (c)). v1 SSE is built or refused according to 440 | 450, 455 |
| 457 | M | Uploads, query and path:<br>- `File`/`FileParam`, JSON parts;<br>- query settings per struct (comma and brackets by default);<br>- `fmt.Sprintf` paths;<br>- `escape_html_in_json`;<br>- binary and text responses | 450, 455 |
| 458 | M | Auth (bearer, header, query, basic); OAuth and idempotency to the contract (decision 1) | 451 |
| 459 | M | Webhooks, WebSockets and environments, built or refused according to 440 | 440, 451 |
| 460 | M | `GoUnwritableShapeFinder`; the `Go/*` codes with triggers; `Config/NotYetHonoured` for the six options | 450, 455 |
| 461 | M | Go driver generator: `main.go` and `calls.go` per surface, every mode; `prepareCommands`; `buildVariants` | 402, 451 |
| 462 | S | Go exception and divergence data:<br>- the F20 rows (uncapped Retry-After, no logger);<br>- `f12-acceptance-3` (route override `retry-after: 61`, `timeoutMs` 90 s);<br>- the three `captureLogs` scenarios | 401 |
| 463 | M | Conformance green on v2 at 1.27.3 | 446–452, 456–462 |
| 464 | M | Conformance green on v1 at 1.27.3 | 453–461 |
| 465 | M | Seed the `golang.org/toolchain` modules (1.22.12 and 1.24.0, per platform); `check:matrix` at 1.22 and 1.27.3 × v1 and v2 | M4 324 |
| 466 | M | Generated tests and scripts (`mock` is Steady 0.22.1); `ci.yml` with no hosted job; e2e `go test` against Prism | 463 |
| 467 | M | README (the H/K/O sections, v1 and v2) and `api.md` (the Go form), through the profile | 423, 463 |
| 468 | M | F23-4: `go vet`, `go build` and `gofmt -l` clean on every fixture SDK, both surfaces | 463, 464 |
| 469 | M | The F23-2 checklists against hypeman-go and anthropic-go (v2), and OneBusAway and knock (v1) | 463, 464 |
| 470 | S | F20-4: an edition-overlay unit test (four Go editions, no default timeout) and `f12-acceptance-6` passing for Go | 463 |
| 471 | S | Wiki:<br>- F23 corrections (selection, defaults, Retry-After, logger, checklists, the `"window"` defect);<br>- the F20 divergence rows;<br>- the F4 rows;<br>- a dated go-observed note correcting UNCONFIRMED 13 | 463–470 |
| 472 | S | The M5b lane proof note | 471 |

### M5c — TypeScript carry-over (490–529)

| # | Size | Task | Depends on |
|---|---|---|---|
| 490 | M | Evidence triage (§3.3, last row), including the openai-node v7.0.0 (`cf810ed5`) read under the full provenance rule. Writes a verdict per item as a dated F-page note: a build row (507–516) or phase 3 | — |
| 491 | M | Mini-design `m5c-method-scope-design-v1.md`: per-resource method names, amending D38 | — |
| 492 | L | Build 491; re-run the Cloudflare benchmark; re-baseline parity | 491 |
| 493 | M | `paginated-response-naming` | — |
| 494 | M | The sub-resource class-name clash diagnostic; the union-merge Note | — |
| 495 | M | The four F21 runtime rows (34) | — |
| 496 | S | F18 `.asResponse()` and `_thenUnwrap` | 495 |
| 497 | M | F15 NDJSON bodies; `paginatedMultipartBody` in the runtime | — |
| 498 | S | F8 `x-stainless-param` string form; raise `Unsupported/ConstantNotEmitted` | — |
| 499 | M | The Node 20 matrix run (D96); the Deno driver resolution fix; record the matrix | — |
| 500 | S | F35 `testValue` | — |
| 501 | M | F42 `lint --watch --format jsonl` | — |
| 502 | S | F42 `--fix` | 501 |
| 503 | S | F42 acceptance 1 amended to keep D36 (phase plan decision 9) | — |
| 504 | S | Split the two test files over the cap | — |
| 505 | S | The composition-root duplicates | — |
| 506 | S | D51 UNC hardening | — |
| 507–516 | M each | The reserved pool: one task per build row that 490 admits; unused numbers lapse | 490 |
| 517 | S | The M5c lane proof note; tick pending work | 490–516 |
| 520 | M | **M5 close**:<br>- the proof page and names page;<br>- `pnpm check`, `check:matrix`, `verify-wiki`, `check-phase-gate`;<br>- one manual CI run, asked first;<br>- the F-page status notes.<br>The controller records the D-number | 433, 472, 517 |

---

## B. Conformance applicability (120 scenarios)

"Run" means the scenario runs and must pass. Python runs it under both variants, and Go on both surfaces unless
marked. "nW unless E" means `notWritten` (owner phase 3) unless evidence task E finds the shape. The floor figures
assume every evidence task comes back negative.

| Rows and fixtures | Count | Python | Go |
|---|---|---|---|
| `harness`, `basic` (with F18-1 and F18-4) | 3 | run | run |
| `client` (F10-1…5, resource headers, server variable) | 9 | run | run |
| `client` browser: `f21-acceptance-6`, `f21-browser-dangerous-allow` | 2 | notApplicable | notApplicable |
| `authentication` on `auth` and `auth-legacy` | 6 | run | run |
| `authentication` and F18 on `auth-oauth` (OAuth to the contract) | 6 | run | run |
| `errors` | 6 | run | run |
| `escapeHatches` on `client-core` and `client-quiet`, and `f18-log-query-api-key` | 5 | run | run. Three `captureLogs` scenarios (F18-4, `log-query-api-key`, `log-oauth-token-request`) are a **divergence**: Go has no logger |
| `idempotency`, `retries` (`f12-acceptance-3` is a **divergence** for Go, with a `retry-after: 61` route override), `timeouts` | 12 | run | run |
| `pagination`, `pagination-single` | 14 | run | run |
| `serialisation`, `serialisation-repeat-dots` | 13 | run | run |
| `uploads`, `uploads-repeat` | 13 | run | run |
| `streaming` and `streaming-default`, SSE and JSONL | 9 | run | v2 run; v1 nW unless 440 |
| `streaming-handlers` (`on_event`, written to the F14 contract) | 5 | run | run |
| WebSocket on Node (`f14-acceptance-5`, `exchange`, `header-key`, `no-reconnect-1000`) | 4 | nW unless 400 | nW unless 440 |
| WebSocket in the browser | 2 | notApplicable | notApplicable |
| `webhooks` | 11 | nW unless 400 | nW unless 440 |

The counts add to 120. The F18 OAuth log scenario is counted under `auth-oauth`, and F18-4 under `basic`.

**Floors** (runnable scenarios that must pass):

| Target | notApplicable | notWritten at worst | Runnable floor |
|---|---|---|---|
| Python, per variant | 4 | 15 | 101 |
| Go v2 | 4 | 15 | 101, four of them as declared divergences |
| Go v1 | 4 | 24 | 92, four of them as declared divergences |

Every `notWritten` entry names its owner, and every divergence its F20 row. `Conformance/ExceptionNowPasses` fails the
run when a listed exception starts passing.

---

## C. Lane detail moved from the design

This section carries the M5a and M5b detail of design §3.1 and §3.2, to keep the design within its page budget.

### C.1 M5a — Python

**Writer services**, one concern each, in the TS layering:
- `PythonNamingService`: snake case, `Resource` suffix (I and O), D46 `reservedTypeNames`, keywords and builtins;
- `ModelFileService`, with Pydantic, `FieldInfo(alias=…)`, `Optional`, `Literal`, `TypeAlias` and discriminated unions;
- `ParamsFileService`, with `TypedDict(total=False)`, `Required`, `PropertyInfo`, the `*_param.py` twins and the
  streaming split;
- `TypesIndexService`;
- `ResourceFileService`, with the method shape of topic 6, path guards, `path_template` and the three `stream`
  `@overload`s with `@required_args`;
- `ResourceWrapperService`;
- `ClientFileService`, covering the env vars, auth per scheme (including the query key), the `qs` property and
  `copy`/`with_options`;
- `ExceptionsFileService`;
- `PaginationFileService`, one sync and async pair per configured scheme;
- `UploadBodyService`, covering multipart, JSON parts for `encoding.contentType`, raw `content=` and NDJSON raw bytes
  (M4 W4);
- `PythonPackageFilesService`;
- `PythonScriptsService`;
- `PythonTestFileService`;
- `PythonUnwritableShapeFinder`;
- `RuffFormatter`: format, then `check` (I001), then apply the edits, then format again. The writer **emits no unused
  import**, because only I001 is proven (ON-2).

**Package files** (decision 8):
- `pyproject.toml`, hatchling 1.26.3;
- `requires-python` comes from `python_version_range`, default `>= 3.9` (I and O), with classifiers 3.9–3.14;
- the extras: `aiohttp`, and the websockets and webhooks names when those are written;
- the tool sections of topic 2: ruff line 120, pyright strict 1.1.399, mypy 1.17;
- the Rye form or the uv form by `use_uv`, else the edition;
- **no lock file is emitted**. Locks are resolved by `scripts/bootstrap` on the user's machine, so the build stays
  offline and deterministic (decision 10).

**Conformance driver.**
- `driver.py` reads the input JSON, walks `target` by the profile's name map, and calls with keyword arguments.
- It runs the `sync` or the `async` variant: `Client` or `AsyncClient`, with `async for` and `asyncio` throughout.
- The modes are:
  - `await`: a call; or a webhook unwrap;
  - `consumeStream`;
  - `iterateAll`: `for` or `async for`;
  - `pages`: `get_next_page`;
  - `withResponse`: `with_raw_response`;
  - `concurrent`: threads or `gather`;
  - `abortAfterMs`: a cancelled task for async, or a closed client for sync;
  - `downloadToFile`: `with_streaming_response`, then `iter_bytes`.
- Errors map to kinds through the exception classes of topic 9.
- `prepareCommands` creates `.venv` with uv-managed Python and installs `sdk/` offline from the wheelhouse.

**Generated tests and the mock** (F35).
- The tests are `tests/api_resources/**` (four tests per method, plus `test_path_params_*`), `conftest.py`,
  `utils.py`, and a fresh `test_client.py` covering topic 12's list.
- `scripts/mock` runs **Steady `@stdy/cli@0.22.1`**, with validator flags from the query settings (`O scripts/mock:35`;
  D103 item 8).
- stainlex's own e2e runs the generated tests on 3.14 against its Prism, through `TEST_API_BASE_URL`, so Steady is
  never run by stainlex. `Config/MockServerSubstituted` stays TypeScript-only.

**README and `api.md`.**
- The README takes its sections from O's headings (topic 14). Pagination, upload and nested-params sections appear
  only when they apply.
- `api.md` uses the Python form: a `Types:` fenced import, then the `Methods:` `<code>` lines. Both are rendered
  through the profile.

### C.2 M5b — Go

**Writer services:**
- `GoSourceRenderer`, which writes gofmt-canonical output: tabs, sorted import groups, column-aligned struct fields,
  tags and `const` blocks;
  - its gate: zero diff from the pinned gofmt (M4 task 322) on every fixture SDK, both surfaces.
- `GoNamingService`, with the closed initialism list (go-observed "Naming") and the enum-constant rule. The `TTLTTL5m`
  form is UNCONFIRMED, so a digit-leading value raises `Go/NameNotAllowed`.
- `ModulePathService`.
- `SurfaceSelectionService`.
- **v2 writers:** `ResponseStructService` (`api:` tags, `JSON` metadata, `ToParam`), `ParamStructService` (`Opt`,
  `omitzero`, `paramObj`, shadow `MarshalJSON`, `URLQuery` error), `UnionService` (flattened response unions,
  `Of*` request unions with getters and constructors) and `ServiceFileService` (value services and `slices.Concat`).
- **v1 writers:** `V1StructService` (`param.Field`, `xxxJSON`, interface unions with `RegisterUnion`, `IsKnown`) and
  `V1ServiceFileService` (pointer services, `append(r.Options[:]…)`).
- `ClientFileService`.
- `PaginationFileService`, named by the configured scheme.
- `GoPackageFilesService`.
- `GoScriptsService`.
- `GoTestFileService`.
- `GoUnwritableShapeFinder`.

**Conformance driver.** The driver is **generated from the SDK model** for each fixture and surface: `main.go` plus
`calls.go`, with typed parameter construction and no reflection.
- It is built once by `prepareCommands`: `go build`, with `GOPROXY` set to the file cache and `GOFLAGS=-mod=mod`.
- It runs as a `fixtureProgram`.
- The modes are:
  - `await` and `pages`: `GetNextPage`;
  - `iterateAll`: `ListAutoPaging`, then `Next`/`Current`;
  - `consumeStream`: `Next`, then `Close` on break;
  - `withResponse`: `option.WithResponseInto`;
  - `concurrent`: goroutines;
  - `abortAfterMs`: context cancel;
  - `downloadToFile`.
- Errors are read through `errors.As` on `*Error`. A transport error is a connection kind; a deadline is a timeout
  kind.

**Generated tests and the mock.**
- The tests are `<resource>_test.go`, `usage_test.go` and a fresh `client_test.go` (go-observed "Tests").
- `scripts/{bootstrap,format,lint,mock,test}`: `format` is `gofmt -s -w`, `lint` is `go build ./...`, and `mock` is
  Steady 0.22.1 (O).
- e2e runs `go test ./...` against Prism through `TEST_API_BASE_URL`.

**README and `api.md`.** The README uses the H/K/O section list (go-observed "Tests, README"), with the v2-only union
sections. `api.md` uses the Params Types, Response Types and Methods form. Both come through the profile.
