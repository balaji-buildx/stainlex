---
title: M5 design (v1) — targets
version: 1
status: accepted 2026-11-10 by the controller on the user's overnight delegation (ON-16); pending the user's review; 2026-12-05: the Python writer is shipped (520-P); 2026-12-06: the Go writer is shipped (520-G) and the M5 proof is written, [m5-proof-v1](m5-proof-v1.md)
milestone: M5
---

# M5 design

This page describes what milestone M5 of **stainlex** must deliver. Stainlex is the open-source SDK generator with
the full functionality of Stainless and native `stainless.yml` migration. M5 is the targets milestone of
[phase 2](../phase-2-plan-v1.md) §4. It has three lanes:
- **M5a**, the Python target ([F22](../../02-spec/f22-python.md));
- **M5b**, the Go target ([F23](../../02-spec/f23-go.md)), v2 surface then v1 (D99);
- **M5c**, the TypeScript carry-over.

The task table and the conformance applicability matrix are in the [appendix](m5-design-appendix-v1.md). The design
mirrors the [M4 design](m4-design-v1.md). Every claim is cited to the observed pages, or to a diff made for this design
on 2026-11-10 against the pinned clones, with package and module names normalised. Where evidence is missing, the
design says UNCONFIRMED and specifies a refusal or a diagnostic. It never guesses.

---

## 1. Decisions already taken

- **D97–D103** ([phase 2 log](../../06-decisions/decision-log-phase-2.md)). Relevant here: D99 both Go surfaces;
  D103 item 2 provenance; item 3 ruff WASM and gofmt-canonical Go; item 4 unsourced items go to "phase 3, re-check on
  new evidence"; item 5 per-resource method names with a mini-design; item 7 the newest observed vintage; item 8 the
  vintage's mock in `scripts/mock`; item 10 the toolchains are required.
- **Overnight rulings** (`wiki/06-decisions/overnight-decisions-2026-11-10.md`, on the controller's branch): ON-1
  the Python fixed-runtime tier; ON-2 ruff 0.17.3 with stainlex applying the I001 edits; ON-4 option models apply no
  defaults; ON-5 `duplicateAuthHeader` is read in M5c; ON-6 the Go v1 admissibility risk; ON-7 the profile grows its
  rendering members in M5; ON-9 task 325 starts before 315.
- **Standing rule** ([code conventions](../conventions/code-conventions-v1.md) §0, G20). Runtime files are **written
  fresh** to the reference's public surface and observed behaviour, and never copied. Evidence therefore decides the
  *public shape* and the *behaviour*, not the bytes of private code.

**Entry conditions.** M5 code starts when these M4 tasks have landed on `p2-integration`: 307 (the F22 and F23
corrections), 311 (the openai-python v2.54.0 read), 315 (the conformance runner through `IToolchain`), 317–319 (the
artefacts read the profile), 324 (the seeds), 325 and 326 (the skeletons), and 327 and 328 (`check:matrix` and CI).
M5c's evidence-free items (§3.3) may start earlier.

---

## 2. Goals and non-goals

**Goals.**
1. A Python target that passes the F20 suite with the sync and the async client, at the lowest and the highest
   Python, under Pydantic v1 and v2 (F22 acceptance 1, 2, 4 and 5).
2. A Go target that passes the suite on both surfaces, at the declared and the latest Go version (F23 acceptance 1, 2,
   4 and 5, and F20 acceptance 4).
3. Every TypeScript carry-over item is built, or re-owned with a reason on its F-page.
4. Conformance grows, without loosening, to admit per-target exceptions. Each one is recorded as data, with an owner.

**Non-goals.**
- Output parity against a migrated SDK (acceptance 3 of F21, F22 and F23) is M7a.
- Surface readers and F41 are M6a. Release, publishing and CI workflows (F38–F40) are M6b.
- `lib/` is never written. Its `.keep` belongs to F37 (M6b).
- No stainlex-defined edition is introduced (decision 5).

---

## 3. Workstreams

### 3.0 Shared foundations (owned by M5a, used by M5b)

#### 3.0.1 The writability rule (decision 1)

For every runtime clause, the **behaviour** follows the [F20 contract](../../02-spec/f20-target-contract.md), unless a
pinned source shows a Stainless divergence. A divergence is then declared and reproduced, per F20 rule 2. The
**shape** (names, signatures, files) is written only from evidence: an observed instance, or a generic rule observed
across instances (option names from `client_settings.opts`, page classes from the configured scheme names).

A feature whose shape has no evidence and no generic rule is not written. It becomes `Unsupported/NotYetWritten`
with owner "phase 3, re-check on new evidence", and its conformance scenarios carry a `notWritten` entry (§3.0.4).

#### 3.0.2 The admission rule for runtime evidence (decision 2)

This extends D103 item 2 and ON-1 to one rule for Python, Go v1 and Go v2. A bannerless runtime construct is
admissible when one of these holds:
- **(a)** it is identical in two independent SDKs;
- **(b)** its difference from an older SDK is a vintage change, also seen between another independent pair;
- **(c)** a bannered generated file calls or imports it. This admits the names and signatures; the body is written
  fresh to the contract.

Anything else is single-source and UNCONFIRMED. Public shape is then refused, and private code is written to the
contract.

Settled by the diffs for this design (2026-11-10):

| Construct | Evidence | Verdict |
|---|---|---|
| Go v1 `field.go` (`F`, `Null`, `Raw`, …) and `internal/param` | K and O identical once normalised: 0 changed lines (`@4b86a0d`, `@f279718`). This corrects go-observed UNCONFIRMED 13, which compared unnormalised files | (a) admissible |
| Go v1 `apijson` `field`, `port` and `registry`; `apiform/form`; `apiquery/query` | K and O identical | (a) |
| Go v1 codec deltas (`apijson`, `apiquery` and `apiform` encoders and tags) | K→O are refactors: the `typ` field rename, explicit returns, and the `api` struct tag. The `typ` rename recurs in v2 A→H; `parseApiStructTag` is in A, H and O, but not K | (b) admissible as O's vintage |
| Go `internal/testutil`, `option/middleware.go`, `default_http_client.go` | O (v1) and H (v2) identical, same vintage (2026-07/08) | (a) |
| Go v2 `field.go`, `packages/param` (`option`, `null`, `param`), `packages/respjson`, `internal/paramutil`, most `apijson`/`apiquery`/`apiform` and `encoding/json` files | A and H identical (about 35 files) | (a) |
| Go v2 `param/encoder.go` and `encoding/json` `opt.go`/`encode.go`/`indent.go`/`stream.go`/`time.go` | H adds a skip-compaction option (`WithSkipCompaction`); A lacks it | (b): H is the newer vintage (2026-07 against 2026-04) |
| Go v2 `apijson/registry.go` custom decoders; the event switch in `ssestream.go` | A only | Single-source. The registry is A's custom code. The event switch gets a line-level provenance check (task 440) |
| Python `EagerIterable`, `deepcopy_with_paths` | O only (`O _models.py:476`, `_files.py:128@b90fe1f`) | Single-source: private, written to O's shape and never wired to an option |
| Python `JSONLDecoder` and Go `packages/jsonl` | Called from bannered files (`A resources/beta/messages/batches.py:363@40155da`, `A betamessagebatch.go:176@80df704`) | (c): names admitted, bodies written fresh to F14 |

**Vintages reproduced** (D103 item 7):
- Python: O, OneBusAway python v1.31.0 `b90fe1f`. Every Python edition uses it; the editions differ only in Rye or uv.
- Go v1: O, OneBusAway go v1.16.0 `f279718`.
- Go v2: H, hypeman-go v0.21.0 `8dd4897`.

K and A are recorded as older vintages, so their deltas are divergences, not targets. **No second v1 SDK is needed**
(decision 3). The lithic-go pin of task 440 corroborates; it does not gate.

#### 3.0.3 Further settled evidence

- **Query default.** Neither the isaacus nor the hypeman config sets `query_settings` (both are hash-verified pairs).
  isaacus emits `Querystring(array_format="comma")` (`I _client.py:140@12b6674`), and hypeman emits comma and brackets
  (`H build.go:306-307@8dd4897`). OneBusAway's `repeat` is configured (`query_settings` in `OneBusAway@c42d3d0a`).
  - So the default with no setting is comma and brackets for Python and Go, as the docs say.
  - Python's `_qs.py` class default of repeat is overridden by the client every time.
  - This settles the M4 W4 "Python contradicts the docs" row. ON-4's per-target map stays empty, because the global
    default is already right.
- **Go surface selection.** The hypeman config sets `enable_v2: true` under `go.2025-10-08`, and its output is v2. The
  knock and OneBusAway configs set neither `enable_v2` nor `code_style`, and their output is v1. So the edition does
  not choose the surface: `enable_v2` does, and it defaults to v1. How `code_style: v2_migration` maps is UNCONFIRMED
  and refused.
- **Go Retry-After has no 60 s cap in the reproduced vintage.** The delay is `max(0, retryAfterDelay)`, with no upper
  bound in `parseRetryAfterHeader` (`H requestconfig.go:300-325,365-366@8dd4897`; `O :369-370@f279718`). K, the
  older vintage, caps it at one minute. The README is silent, so this is a divergence, not a bug (F20 rule 4), and it
  gets a new F20 row (decision 4).
- **Go has no logger.** The option set has no log option (`H option/requestoption.go@8dd4897`), and
  `DefaultClientOptions` reads no `<PREFIX>_LOG`. That is an observed absence, so it is declared as an F20 divergence.
- **Go idempotency** appears in no Go runtime, but no Go fixture config sets `client_settings.idempotency`. The absence
  is unobserved, not a divergence, so the contract applies (decision 1).
- **Go `go` directive.** O declares 1.22 with no `go_language_version`, so 1.22 is the v1 default. The v2 directive is
  UNCONFIRMED: A has 1.23.0 plus a `toolchain` line and is customised; H has 1.24.0 alongside hand-written `lib/`
  dependencies. See decision 7.
- **hypeman-go has no `scripts/mock`.** Its `scripts/test` is `go test ./...` alone. Why is UNCONFIRMED (its
  `.stats.yml` carries no spec URL). Go emits O's `scripts/mock`, which is the same vintage.
- **Rye or uv.** The isaacus and OneBusAway configs have no edition and no `use_uv`, and both repos are on Rye. That
  is consistent with F22 acceptance 4 (Rye by default, uv from `python.2025-11-20`), so the rule stands.

#### 3.0.4 Conformance growth (no loosening)

1. **Fixture overlay.** None of the 20 fixture configs has a `python` or `go` block. The runner injects
   `targets.<t>: {package_name: acme}` for the target under test, plus the build variant's options.
2. **Driver port v2** (`IConformanceDriver`, writer-kit):
   - `compileCommand` becomes `prepareCommands: readonly IToolCommand[]`. Python needs `uv venv` then an offline
     `uv pip install`; Go needs `go build`.
   - **`runVariants`**: Python has `sync` and `async`; TypeScript and Go have `default`. The runner replays each
     scenario once per variant, on a fresh scripted-server session.
   - **`buildVariants`**: config overlays. Go has `v1` (`{}`) and `v2` (`{enable_v2: true}`), so each fixture is built
     twice. TypeScript and Python have one.
   - The run command may name a program the prepare step produced, through a new `ToolchainKind.fixtureProgram`.
3. **Per-target exceptions in the scenario file** (decision 6):
   - a `targetExceptions` list of `{target, kind: notApplicable | notWritten, owner, reason}` beside `divergences`;
   - the report has five outcomes: pass, fail, divergence, notApplicable and notWritten;
   - the gate is **zero fail**, and every exception is listed in the lane proof and on its F-page;
   - an exception whose target now passes is itself a failure, so a stale exception cannot linger.
4. **Runtime matrix** (`check:matrix`):
   - Python: 3.9 and 3.14, each under Pydantic v2 and v1, with v1 skipped on 3.14 as `A scripts/test:67-69` does;
   - Go: 1.22 and 1.27.3, on both surfaces.
   - The pre-push hook runs 3.14 × Pydantic v2, sync and async, and Go 1.27.3 on both surfaces.

The applicability of all 120 scenarios is in [appendix](m5-design-appendix-v1.md) §B. With every evidence task
negative, the floors are 101 runnable for Python (per variant) and for Go v2, and 92 for Go v1.

**Fixture isolation.** A refusal (`Unsupported/NotYetWritten`) drops the whole fixture build for that target, not one
scenario. The audit for this design (2026-11-10) found the refusable features isolated: WebSockets (`websocket`,
`websocket-header-key`), webhooks (`webhooks`), Go v1 SSE (`streaming`, `streaming-default`). The shared fixtures carry
only writable features: `client-core` has three environments, a `{region}` server variable, `send_in_header`,
idempotency and a method `timeout`; environments are written from the documented Python `environment=` idiom (F22) and
the observed Go `WithEnvironment<Name>` rule, and `on_event` (in `streaming` too) is private runtime behaviour written to
the F14 contract (decision 1). Task 401 adds a check that fails when a `notWritten` fixture holds a scenario that does
not need the refused feature, so a later refusal cannot silently take unrelated scenarios with it.

#### 3.0.5 The language profile and the package files

- **Profile growth** (ON-7). `ILanguageProfile` gains neutral rendering members:
  - `fenceLanguage`;
  - `renderClientConstruction`;
  - `renderParamsValue`: Python keyword arguments; Go v1 `F(...)`; Go v2 struct literals with `String("x")`;
  - `renderEnvRead`;
  - `renderIteration`: sync, async and auto-paging;
  - `readmeSectionPlan`: the ordered section kinds per language;
  - `renderApiMdTypes` and `renderApiMdMethodLine`.

  TypeScript implements them with **byte-identical** fixture output; the TS parity gate is the check.
- **Package files** (decision 8):
  - Language-specific files are written by the target's own writer: `pyproject.toml`, `go.mod`, `scripts/*`,
    `Brewfile`, `noxfile.py`, `.python-version`, and the generated tests' support files.
  - `artefacts` keeps the language-neutral files: the README and `api.md` through the profile, LICENSE,
    CONTRIBUTING, SECURITY, `.stats.yml` and the bundled mock spec.
  - `typescript-package-files` stays where it is (no churn).

#### 3.0.6 Toolchains and seeds (decision 9)

- **The wheelhouse goes per ABI.** It holds cp39 and cp314 wheels, because pydantic-core is compiled. The cache key
  already includes the ABI (task 324).
- **The uv-managed CPython 3.9 and 3.14** are installed once into a repo-local `UV_PYTHON_INSTALL_DIR` by
  `pnpm seed:python`. The cache key includes the platform.
- **mypy 1.17 is seeded** and required: F22 acceptance 5 names it, and S11's "optional" is amended.
- **The Go toolchain modules** go into the file `GOPROXY`, so `GOTOOLCHAIN=go1.22.12` runs offline:
  - `golang.org/toolchain@v0.0.1-go1.22.12.<os>-<arch>`, for the declared-version runs;
  - `go1.24.0`, the source of the vendored `encoding/json`.

  These are per platform, so the cache key gains the OS and architecture.
- `Toolchain/VersionMismatch` (phase plan decision 11) is **not added**. Ruff is bundled WASM, and the Go output is
  canonical by construction, so the build bytes cannot depend on the user's install.

### 3.1 M5a — Python (F22)

**Package** `packages/targets/python` (created by task 325):
- `src/services/`: the writer services;
- `src/constants/`;
- `runtime/src/_stainlex_pkg/`: the fresh-written runtime. Placeholders `_stainlex_pkg`, `StainlexClient` and
  `StainlexError` are renamed per SDK. The runtime is checked by pyright in strict mode;
- `runtime/templates/`: the D71 slot templates;
- `conformance/driver/`: the Python driver.

**Runtime files**, written fresh to O's surface. Evidence is the observed pages' topic numbers:

| File | Kind | Evidence |
|---|---|---|
| `_base_client.py` | static | topic 4; I and O agree on retries, headers and the loop (`I :771`, `O :775`); 2 retries, 0.5 s and 8 s, jitter ×0.75–1 |
| `_models.py`, `_compat.py` | static | topic 5; `construct`, `to_dict`/`to_json`, `DiscriminatorDetails`, `EagerIterable` (O) |
| `_types.py`, `_qs.py`, `_files.py` | static | topics 5, 10 and 11; `NotGiven`/`not_given`/`NOT_GIVEN`, `Omit`/`omit`, `indices` (A and O) |
| `_response.py` | static | topic 6; `APIResponse`, the wrappers, raw header `raw`/`stream` (I and O, not A's `_legacy_response`) |
| `_streaming.py` | **template** | topic 7; the stock loop (`I :50-62`) plus an `on_event` slot rendered to the F14 contract (private behaviour, decision 1). Task 400's `git log -S` only records whether A's dispatch is codegen |
| `_utils/*` | static | the twelve modules of topic 1, plus `_path` (`path_template`, A and O) |
| `_decoders/jsonl.py` | static, only when a JSONL method exists | rule (c) |
| `_constants.py`, `_client.py`, `_exceptions.py`, `_resource.py`, `_version.py`, `__init__.py`, `pagination.py` | **generated** (bannered) | topics 3, 4, 8 and 9 |

**Writer services, package files, the conformance driver, generated tests and the mock, README and `api.md`** are
specified in [appendix](m5-design-appendix-v1.md) §C.1. In short: package files are written by the target (decision 8),
no lock file is emitted (decision 10), the driver runs `sync` and `async` variants, and `scripts/mock` runs Steady
0.22.1 (D103 item 8) while stainlex's own e2e uses its Prism through `TEST_API_BASE_URL`.

**Editions and options.**
- `python.2025-10-08` gives Rye and `python.2025-11-20` gives uv, with the same runtime vintage.
- These keys are honoured: `package_name`, `project_name`, `use_uv`, `python_version_range`, `license_classifier`,
  `default_http_limits.*` (into `_constants.py`), both extra names when their feature is written, and
  `readme.example_requests.python.raw_streaming_response`.
- `use_eager_iterables` raises `Config/NotYetHonoured`. The type is emitted (O), but its wiring to the option is
  unobserved (§5).

### 3.2 M5b — Go (F23)

**Package** `packages/targets/go` (created by task 326):
- `src/services/`;
- `runtime/common/`, `runtime/v1/` and `runtime/v2/`: Go trees, each a module `stainlex.invalid/runtime` that compiles
  and vets on its own. Placeholders `stainlexsdk` and the module path are renamed;
- `runtime/templates/`: `requestconfig.go`, `requestoption.go` and `ssestream.go`, the slot templates;
- `conformance/`: the driver generator.

**Runtime files** (§3.0.2):
- **Common.** `option/requestoption.go` and `middleware.go`, `internal/requestconfig`, `internal/apierror`,
  `internal/version.go`, `default_http_client.go`, `internal/testutil`, `internal/apiform/form.go` and `aliases.go`.
  - Retries are uncapped (§3.0.3), with no default timeout and a 10-minute `ResponseHeaderTimeout` client (H and O).
  - The `"window"` OS-header defect is reproduced as observed (A, H and O), and recorded on F23.
- **v2.** `field.go`, `packages/param`, `packages/respjson`, `packages/ssestream`, `internal/paramutil`, and the v2
  `apijson`, `apiquery` and `apiform`.
  - `internal/encoding/json` is **vendored from Go 1.24.0's own source** (BSD, from the seeded toolchain module).
  - stainlex writes fresh shims at the observed `SHIM()` and `EDIT` points: `omitzero`, the sentinel null and
    skip-compaction.
  - It ships Go's `LICENSE` beside it (go-observed UNCONFIRMED 12; decision 11).
- **v1.** `field.go`, `internal/param`, and the v1 `apijson`, `apiquery` and `apiform`, in O's vintage.

**Writer services (with the gofmt-canonical `GoSourceRenderer`), the generated conformance driver, generated tests
and the mock, README and `api.md`** are specified in [appendix](m5-design-appendix-v1.md) §C.2.

**Editions.**
- All four strings are accepted verbatim (`go.2026-2-3` included).
- `go.2026-2-3` and `go.2026-03-10` raise the existing `Config/UnverifiedEdition` (Warning) and behave as
  `go.2025-10-08`.
- `go.2026-04-15` turns `nullable_map_items` on by default.
- No edition sets a default timeout (F20 acceptance 4).

**Options.**
- **Honoured, because their effect is stated exactly** by the [config reference](../../03-stainless-reference/config-reference.md) (as listed on F23):
  `package_name`, `module_path`/`go_module_path_override` (a conflict is an Error), `option_package_name`,
  `client_name`, `go_language_version`, `enable_v2`/`code_style`, `escape_html_in_json` (`SetEscapeHTML`, O),
  `nullable_map_items` and `back_compat_options_field_name`.
- **`Config/NotYetHonoured`** (an Error once set off its default), because the effect is not stated exactly and no
  instance is observed: `union_property_getters`, `subtle_union_naming`, `remove_params_suffix`,
  `path_param_encoding`, `x-stainless-nominal` and `x-stainless-go-rename-response-model` (§5).

### 3.3 M5c — TypeScript carry-over

| Item | Disposition |
|---|---|
| F7 per-resource method-name scope (388 rows) | Its own mini-design page (task 491, amends D38), then the build. Gated on the Cloudflare benchmark and the parity re-baseline |
| F7 `paginated-response-naming` (39) | Build (R4 evidence, M4 task 308) |
| F7 sub-resource class-name clash; the union-merge Note | Build. These are stainlex diagnostics: resource class names join `claimedTypeNames` |
| F21 `runtime-typed-forms`, `page-runtime-departures`, `runtime-own-members`, `per-endpoint-base-url` (34) | Build (bannered AN, LI and OA-v7.0.0 evidence) |
| F18 `.asResponse()` and `_thenUnwrap` | Build (`core/api-promise.ts`, same evidence) |
| F15 NDJSON request bodies; `paginatedMultipartBody` | Build: the raw body with `application/x-ndjson`, and the runtime `getAPIList` taking a promise of options |
| F8 `x-stainless-param` string form; `Unsupported/ConstantNotEmitted` | Build |
| F21 Node 20 matrix (D96) and the Deno driver resolution | Build, and record the runtime matrix |
| F35 `testValue`; F42 `lint --watch --format jsonl` and `--fix`; F42 acceptance 1 amended to keep D36 | Build (stainlex-own) |
| Hygiene: the two test files over the cap, the composition-root duplicates, D51 UNC hardening | Build |
| `duplicateAuthHeader`, `ApiKeySetter`, cookie API key, `missingCredentialOption` (F11); F10 option kinds; F13 spec-schema overlay and T43-a; F19 path, header and cookie parameters and `+json`; F6 row 25; F7 `namingOverride` and `paramVariantTypeNameClash`; the F21 refusal kinds; `enable_treeshaking`; the OD-71 gaps | **Evidence triage first** (task 490), with pinned reads (openai-node v7.0.0 `cf810ed5` for F11, under the full rule). Each one becomes a build row in the reserved pool 507–516, or is re-owned to phase 3 on its F-page |

### 3.4 Diagnostics to add (F4 table first, then code)

| Code | Severity | Raised when | Owner |
|---|---|---|---|
| `Go/ModulePathConflict` | Error | `module_path` and `go_module_path_override` are both set and differ; the message names both keys (F23 acceptance 5) | F23 |
| `Go/ConflictingSurfaceOptions` | Error | `enable_v2` and `code_style` disagree, for example `enable_v2: true` with `code_style: v1` | F23 |
| `Conformance/ExceptionNowPasses` | Error (conformance report) | A scenario with a `targetExceptions` entry passes for that target | F20 |

**Reused rather than added:**
- `Unsupported/NotYetWritten`, for `code_style: v2_migration`, Go v1 streaming (unless task 440 finds it), WebSockets,
  webhooks and so on;
- `Config/NotYetHonoured`;
- `Config/UnverifiedEdition`;
- `Toolchain/NotFound`;
- the Stainless-defined `Python/*` and `Go/*` codes, raised where the diagnostics page documents a trigger
  (`Python/RequestParamShadowsDefault`, `Python/NameNotAllowed`, `Go/AddedParamsSuffix`,
  `Go/SchemaVariantTypeNotSupported`, `Go/NameNotAllowed`). Codes with no documented trigger stay unraised, and are
  listed on F22 and F23.

---

## 4. Acceptance: the M5 gate

| Criterion | How it is met | Task |
|---|---|---|
| F22-1 | The F20 suite has 0 fail, sync and async, on 3.9 and 3.14 × Pydantic v2 and v1 (v1 skipped on 3.14). Exceptions are listed | 425, 426. Met: [M5a proof](m5a-proof-v1.md) |
| F22-2 | A structural checklist **retargeted** to the pinned fixtures, because lithic-python is not pinned: anthropic v0.90.0, isaacus and OneBusAway module names, `Client`/`AsyncClient`, `<PREFIX>_API_KEY`, the exception names, auto-paging, the wrappers, `with_options` and `extra_*`. F22's text is corrected | 428, 432. Met: [M5a proof](m5a-proof-v1.md) |
| F22-4 | The emitted script and `pyproject.toml` text is Rye with no edition and uv under `python.2025-11-20` (Rye is not installed or seeded, so the text is asserted, not run) | 429. Met: [M5a proof](m5a-proof-v1.md) |
| F22-5 | pyright 1.1.399 strict and mypy 1.17 report 0 errors on every fixture SDK and on the Anthropic-spec SDK | 427. Met (merged `0a32fea8`, after the pyright and nox seeds): [M5a proof](m5a-proof-v1.md), [M5 proof](m5-proof-v1.md) |
| F23-1 | 0 fail on v1 and v2, at Go 1.22 (the seeded toolchain) and 1.27.3 | 463–465. Met: [M5b proof](m5b-proof-v1.md) |
| F23-2 | A checklist retargeted from lithic-go and openai-go (unpinned, or Castiron) to hypeman-go and anthropic-go (v2), and OneBusAway and knock (v1) | 469, 471. Met: [M5b proof](m5b-proof-v1.md) |
| F23-4 | `go vet ./...` and `go build ./...` clean, and `gofmt -l` empty, on every fixture SDK on both surfaces | 468. Met: [M5b proof](m5b-proof-v1.md) |
| F23-5 | `Go/ModulePathConflict` names both keys | 443. Met: [M5b proof](m5b-proof-v1.md) |
| F20-4 | An edition-overlay unit test builds the `client-core` Go SDK under each of the four Go editions and asserts no default timeout is set; `timeouts/f12-acceptance-6` runs unchanged for Go (its per-method timeout fires, and `cards.retrieve` survives and sends no `x-stainless-timeout`). The "only a stainlex edition adds it" half is re-owned (decision 5) | 470. Met: [M5b proof](m5b-proof-v1.md) |
| M5c | Every row of §3.3 is built, or re-owned on its F-page with a reason. The Cloudflare benchmark and TS parity gate are unchanged except for the measured 492 delta. Met 2026-11-14: [M5c proof](m5c-proof-v1.md) | 490–517 |
| M5 gate | `pnpm check` green on Windows; `check:matrix` recorded; `verify-wiki` and `check-phase-gate`; one manual ubuntu CI run, asked first; the proof and names pages | 520. [M5 proof](m5-proof-v1.md); the CI run is deferred to the M7 close |

F21-3/4, F22-3/4 and F23-3 (output parity) are M7a, unchanged.

---

## 5. Re-owned (no source, so not guessed)

These go to "phase 3, re-check on new evidence" (D103 item 4), unless the named evidence task finds them. The
diagnostic stays.
- **Python:**
  - `use_eager_iterables`;
  - the idempotency-header *configuration shape* (the behaviour is the contract);
  - offset and page-number page *names* beyond the configured-scheme rule;
  - webhooks and WebSockets, unless task 400 finds them (environments are written; 400 confirms their exact shape).
- **Go:**
  - WebSockets, webhooks, environments beyond `WithEnvironment<Name>` and OAuth shape, unless task 440 finds them;
  - v1 SSE streaming;
  - `code_style: v2_migration`;
  - the six `NotYetHonoured` options of §3.2;
  - NDJSON bodies (M4 W4);
  - path-parameter escaping;
  - the digit-leading enum rule.
- **M5c:** whatever task 490 cannot source.

---

## 6. Decisions for the controller

| # | Decision | Options | Recommendation | Cost if wrong |
|---|---|---|---|---|
| 1 | Writability rule (§3.0.1) | (a) behaviour from the contract, shape from evidence; (b) evidence for both | **(a)**. Under (b), environments, idempotency, OAuth, `on_event` and the offset and page-number pages collapse into refusals, and the `client-core`, `streaming`, `streaming-handlers`, `pagination` and `auth-oauth` fixtures (over 60 scenarios) are lost per target | A Stainless Go or Python SDK that ignores a configured feature shows up as M7 adoption drift. That is one edition-gated divergence per item |
| 2 | Admission rule (§3.0.2) | (a) the three-clause rule; (b) the literal identity rule only | **(a)**. It is the same standard as ON-1, applied evenly | A private construct is written to the contract instead of mirrored, which never changes public surface |
| 3 | Go v1 vintage and admissibility | (a) O, with K→O identity and O=H same-vintage identity; (b) also require lithic-go identity first | **(a)**. The diffs show v1's public runtime is identical K=O; lithic-go only corroborates | If lithic-go shows another vintage at that date, one runtime file is re-diffed. No gate is affected |
| 4 | Go Retry-After uncapped | (a) a declared F20 divergence. `IDivergence` gains optional `routes` and `timeoutMs` (task 401): the Go entry of `f12-acceptance-3` scripts `retry-after: 61`, expects a gap of at least 61 s, and raises its timeout to 90 s, because the runner kills a driver at 60 s (`scenarioTimeoutMs`); (b) cap it at 60 s as a bug | **(a)**, under P2 and F20 rule 2: the README is silent, so it is not a bug | About 1 minute per Go surface run, plus a small schema change. Under (b), an adopted SDK silently stops honouring long waits |
| 5 | F20 acceptance 4's second half | (a) re-own "only a stainlex edition adds 60 s" to F3 (phase 3); (b) mint a stainlex Go edition now | **(a)**. No stainlex edition naming scheme exists, and minting one is an F3 design | The criterion stays half-open until phase 3 |
| 6 | Per-target exceptions | (a) inline `targetExceptions` with an owner, plus `Conformance/ExceptionNowPasses`; (b) a separate ledger per target | **(a)**, beside `divergences`: one source per scenario | A schema change, plus moving the entries |
| 7 | Go v2 default `go` directive | (a) F23's 1.22, proven by the 1.22 matrix run; (b) 1.24.0 as H shows | **(a)**. H's 1.24.0 sits beside custom `lib/` dependencies, and the vendored fork exists so that `omitzero` works below 1.24. If 1.22 fails to build, v2 defaults to the lowest version that passes, with a dated F23 note | One `go.mod` line, under `Adoption/PublicSurfaceDrift` for a migrated SDK; `go_language_version` overrides it |
| 8 | Package-file ownership | (a) language files in each target, neutral files in artefacts; (b) everything in artefacts | **(a)**. It keeps `artefacts` free of per-language branches (the M4 goal) | Moving two services |
| 9 | Toolchain seeds | (a) per-ABI wheels, seeded uv Pythons, mypy and `golang.org/toolchain` modules; (b) system installs | **(a)**. Offline and pinned (P3, D97); no new network reads at build | A larger seed: about 300 MB per platform |
| 10 | Lock files | (a) not emitted, `bootstrap` resolves them; (b) emit them | **(a)**. Resolving needs the network, and locks are not public surface | An adopted repo keeps its own lock (F37 `keep_files`) |
| 11 | `encoding/json` fork | (a) vendor Go 1.24.0's source, BSD licence shipped, with fresh shims; (b) require Go 1.24+ and use the stdlib | **(a)**. The shims carry behaviour the stdlib lacks (sentinel null, skip-compaction) | Re-vendoring if a later H-vintage SDK shows a newer fork base |
| 12 | Names (suggest-and-confirm) | as written | `targetExceptions`, `notApplicable`, `notWritten`, `prepareCommands`, `runVariants`, `buildVariants`, `fixtureProgram`, `Go/ModulePathConflict`, `Go/ConflictingSurfaceOptions`, `Conformance/ExceptionNowPasses`, `GoSourceRenderer`, `readmeSectionPlan`, `m5c-method-scope-design-v1.md` | Renames |

---

## 7. Plan shape and estimate

Tasks are numbered 400–439 (M5a), 440–489 (M5b) and 490–529 (M5c). The table, sizes and dependencies are in
[appendix](m5-design-appendix-v1.md) §A. That is 34 Python, 33 Go and 18 TypeScript tasks, plus a reserved pool of
10 for task 490's build rows and the close. It is below the phase plan's "about 130", because the M4 seams and skeletons took the shared work.

**Order.**
- M5a first builds 401–404 (the conformance growth and seeds), which M5b reuses.
- M5b begins with 440–444 in parallel, then v2 (445–452), then v1 (453–455).
- M5c runs alongside from day one.

**Estimate:**
- M5a, about 55 agent-hours;
- M5b, about 58 agent-hours;
- M5c, about 38 agent-hours, including the pool.

The total is **about 150 agent-hours**, or 45–55 wall-clock hours with three lanes and at most four heavy agents.
