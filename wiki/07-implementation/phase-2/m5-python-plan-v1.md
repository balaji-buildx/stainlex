---
title: M5 Python plan (v1) — M5 constraints, the conformance growth and tasks 400–416
version: 1
status: written 2026-11-10 from the accepted M5 design (ON-16)
milestone: M5
---

# M5 Python plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section below or on
> the [tasks 2 page](m5-python-plan-tasks-2-v1.md). A brief is self-contained: read the global constraints on this page,
> then your task, then only the pages your task names. The [M5 design](m5-design-v1.md) and its
> [appendix](m5-design-appendix-v1.md) are background, not required reading.

**Goal.** Grow the Python walking skeleton of **stainlex** into the full F22 target: the fresh-written runtime of the
OneBusAway python v1.31.0 vintage, the writer services, package files, scripts, generated tests, README and `api.md`,
and a conformance driver that passes the F20 suite with the sync and the async client. This page also carries the
conformance growth (per-target exceptions, the driver port v2, the seeds) that the Go lane reuses. Stainlex is the
open-source SDK generator with the full functionality of Stainless and native `stainless.yml` migration.

**Spec.** [M5 design](m5-design-v1.md) and [appendix](m5-design-appendix-v1.md), accepted as ON-16
(`wiki/06-decisions/overnight-decisions-2026-11-10.md`). Branch: `p2-integration`. Sibling plans:
[Go](m5-go-plan-v1.md) and [TypeScript carry-over](m5-typescript-plan-v1.md).

**Entry state.** On `p2-integration` from M4: `ToolchainKind`/`IToolchain`/`ToolchainService`, the check and
conformance runners through `IToolchain`, `ILanguageProfile` (with `toScalarLiteral`), `IPythonTargetModel`,
`IGoTargetModel`, `IGoOptionsModel`, `IConfiguredTargetModel`, the ruff WASM 0.17.3 adapter (format plus
self-applied I001 edits, ON-2), `test/support/gofmt-check.mts`, `pnpm seed:python` and `pnpm seed:go`. Landing with
M4 tasks 325–328: `packages/targets/python` and `packages/targets/go` (v2) passing `client/f10-acceptance-1-a`, the
neutral profile members (ON-7), `ToolchainKind.builtBinary` (ON-11), and `check:matrix`. A brief that
names "the file task 325 created" means the file as it landed; extend it, never add a parallel one.

## Global constraints (all of M5)

- **Code limits.** Production files ≤ 300 counted lines (artefacts ≤ 350), functions ≤ 60, complexity ≤ 8. Test
  `describe` blocks ≤ 400 lines, test files ≤ 800 counted lines. Measure with
  `npx eslint --no-warn-ignored --rule '{"max-lines":["error",{"max":1,"skipBlankLines":true,"skipComments":true}]}' <file>`.
- **Code style.** No `eslint-disable`, no `any`, no inline object types. `I`-prefixed interfaces in `interfaces/`.
  Typed exceptions. Detailed JSDoc on new methods. A new diagnostic code goes into F4's table
  (`wiki/02-spec/f04-diagnostics.md`) and into `packages/diagnostics/src/constants/stainlex-diagnostics.constant.ts`
  (never the Stainless file), with `node tools/generate-diagnostic-catalogue.mjs` re-run, before any code uses it.
- **Never invent a Stainless key, default, diagnostic or output shape.** Cite `wiki/03-stainless-reference/`
  (`python-output-observed-v1.md`, `-v1-2.md`, `go-output-observed-v1.md`, and the M5 evidence pages) and label the rest
  UNCONFIRMED. Paraphrase sources, never copy them.
- **Provenance rule, with the runtime tier.** A file counts as evidence under D103 item 2 as amended by ON-1 and design
  §3.0.2: (a) identical in two independent SDKs; (b) a vintage change also seen between another independent pair;
  (c) called or imported from a bannered file, which admits names and signatures only. Anything else is single-source:
  public shape refused, private code written to the F20 contract.
- **Runtime files follow the observed shape at the pinned SHAs.** Reproduced vintages: Python O `b90fe1f`, Go v1 O
  `f279718`, Go v2 H `8dd4897`. Every runtime file is **written fresh** (G20, never copied) and starts with a comment
  naming its evidence as `repo path:line@sha7` and its admission clause. The runtime provenance manifest (review
  focus 5) lists every emitted runtime file.
- **No lock files are emitted** (design decision 10): no `requirements.lock`, `requirements-dev.lock`, `uv.lock` or
  `go.sum`. `scripts/bootstrap` resolves them on the user's machine.
- **The Go writer emits gofmt-canonical source.** No formatter runs at build time. Every spec that writes a Go tree
  asserts `gofmtCheck` (`test/support/gofmt-check.mts`) returns `[]`.
- **Network.** Reads happen only in tasks 400, 404, 440, 465 and 490, pinned by SHA or hash, through
  `pnpm reference:fetch` or the seed tools. Builds and tests read no network. Downloaded files are untrusted: their own
  directory, never executed.
- **Toolchains.** Python and Go specs run on the seeded offline caches (`.cache/wheelhouse/`, the file `GOPROXY`). A
  missing seed fails with the seed command named, never with a network fallback.
- **Gates per code task.** The affected specs with `--maxWorkers=2`, eslint on the changed files, and the repo-wide
  **`pnpm typecheck`** (specs included; ON-14). The controller runs the full gates.
- **Wiki edits.** Spec pages get dated appends. Never hand-edit `wiki/_exports/` or `wiki/99-method/raw/`. After a wiki
  change, run `python tools/verify-wiki.py` and `python tools/generate-exports.py`.
- **Commits.** Local, one per task, no trailers. Never `--no-verify`, never `git stash`. Only the controller pushes,
  and only on the user's say-so. New names beyond design decision 12 are proposed in the task report.

## Review focus

1. **No loosening.** A `targetExceptions` entry whose scenario passes for its target fails the run with
   `Conformance/ExceptionNowPasses` (task 401, test `exception-now-passes fails the run`).
2. **Fixture isolation.** A fixture whose scenarios carry `notWritten` for a target carries an exception for that
   target on every scenario, so a refusal cannot take an unrelated scenario with it (task 401, test
   `fixture-isolation audit rejects a mixed fixture`).
3. **TypeScript is byte-unchanged** by the driver port v2 and the profile growth: the TS conformance e2e passes
   120/120 and the `tools/hash-build-output.mjs` manifest of the TS e2e and fixture SDKs is identical before and after
   (tasks 402 and 423).
4. **Go output is gofmt-canonical** on every fixture SDK on both surfaces, with no formatter run (tasks 441 and 468).
5. **Every emitted runtime file is admitted.** A runtime file the writer emits that is missing from its target's
   provenance manifest (path, citation, clause a/b/c or `contract`) fails `runtime-provenance.spec.ts` (tasks 405
   and 445).

---

## Task index (M5a)

| Task | Size | What | Depends on |
|---|---|---|---|
| 400 | M | Evidence: lithic-python, `git log -S` reads; `python-output-observed-v1-3.md` | M4 311 |
| 401 | M | Runner extraction; `targetExceptions`, five outcomes, divergence selection, isolation audit | M4 close |
| 402 | M | Driver port v2: `prepareCommands`, `runVariants`, `buildVariants`, the fixture overlay | 401 |
| 403 | S | Exception data: the four browser scenarios `notApplicable` for `python` and `go` | 401 |
| 404 | M | Seeds: cp39 and cp314 wheels, uv-managed CPython 3.9 and 3.14, mypy 1.17 | M4 324 |
| 405 | M | Runtime 1: `_types`, `_compat`, `_utils/*`, `_qs`, `_files`; the provenance manifest | 325 |
| 406 | L | Runtime 2: `_base_client` | 405 |
| 407 | M | Runtime 3: `_models`, `_response`, the `_streaming` template, `_decoders/jsonl` | 406, 400 |
| 408 | M | `PythonNamingService` | 325 |
| 409 | L | Models and params | 408 |
| 410 | L | Resources | 409 |
| 411 | M | `_client`, `_exceptions`, `__init__`, `_version`, `_resource`, `_constants` | 410 |
| 412 | M | `pagination.py` per scheme | 406, 409 |
| 413 | M | Uploads and bodies | 410 |
| 414 | M | Auth | 411 |
| 415 | M | The F12, F16 and F18 runtime rows | 411 |
| 416 | M | Webhooks and WebSockets, built or refused by 400 | 400, 411 |
| 417–433 | | On [tasks 2](m5-python-plan-tasks-2-v1.md) | |

**Order.** 401 → 402 → 403 first (the Go lane waits on 401 and 402). 404, 405–408 and 400 run in parallel with them.
Then 409–416 in dependency order, then tasks 2. Every Python writer task deletes from the skeleton's
`skeleton-scope-rules.constant.ts` the rules for the shapes it now writes, and adds a spec that the shape is no longer
refused; task 417 retires what is left.

---

## Shared foundations

### Task 400: Python evidence (M)
*Depends on:* M4 311.
- Pin lithic-python (pre-stlc, bannered; the last release before 2026-08-12), surface only, as
  `test/reference/lithic-python-<version>/reference.json` with the fetcher of M4 task 302. Record the SHA.
- Read it with the openai-python v2.53.0 (`5e36cd3`, ON-10) read of M4 task 311 for: environments (the
  `environment=` argument and the `ENVIRONMENTS` map), webhooks (names, the `standardwebhooks` extra), WebSockets and
  OAuth client credentials. Apply the provenance rule per file and say which clause admits it.
- `git log -S` on A's `_streaming.py` event dispatch and on `_decoders/jsonl.py` (anthropic-sdk-python `40155da`):
  record whether each is codegen (a bot commit) or hand-written.
- Output: `wiki/03-stainless-reference/python-output-observed-v1-3.md` (listed in that folder's `index.md`), and a
  dated F22 note naming what 407 and 416 build and what stays "phase 3, re-check on new evidence".
- No code. Commit: `docs(wiki): Python observed output part 3 (M5 evidence)`.

### Task 401: per-target exceptions and divergence selection (M)
*Depends on:* M4 close.
**Step 1, extraction (no behaviour change).** `packages/core/src/services/conformance-runner.service.ts` measures 299
counted lines (2026-11-10). Move fixture preparation (`prepareFixture`, `writeDriver`, `compileDriver`,
`describeBuildFailure`, `describeCompileFailure`) into `packages/core/src/services/conformance-fixture.service.ts`.
Every existing runner spec passes unchanged.

**Step 2, the schema.**
- F4 first: `Conformance/ExceptionNowPasses`, Error, stainlex-only, owner F20 (design §3.4).
- `packages/conformance/src/interfaces/i-target-exception.ts`: `ITargetException {target, kind, owner, reason}` plus
  an optional `buildVariant` (absent = every build variant; Go's v1-only refusals need it, see the
  [Go plan](m5-go-plan-v1.md) correction 4) and an optional `runVariant` (absent = every run variant; added by task 425
  for Python sync-only `errors/f16-acceptance-4`; refused on `notWritten`), with `TargetExceptionKind` (`notApplicable`, `notWritten`) in
  `enums/target-exception-kind.enum.ts`.
- `IScenario` gains `targetExceptions: ITargetException[]`; `scenario.schema.ts` adds it to the closed scenario
  object (optional, default `[]` in the loader).
- `IDivergence` (`target`, `editions`, `expect`) gains optional `routes: IScriptedRoute[]` and `timeoutMs: number`;
  `divergenceSchema` (a `closedObject`) adds both.
- `ScenarioOutcomeKind` (`pass`, `fail`, `divergence`, `notApplicable`, `notWritten`) replaces
  `IScenarioResult.isPassed` with `outcome`. Update every reader of `isPassed`.

**Step 3, the run.**
- `ScenarioRunService.assertNoDivergence` is replaced by **divergence selection**: a divergence applies when its
  `target` is the run target and the fixture config (with its overlay) sets an edition of that target listed in
  `editions`. The edition registry (`packages/config/src/constants/edition-registry.constant.ts`) has no per-target
  default, so when the fixture sets no edition (none of the 20 does), a divergence applies only when its `editions`
  lists **every** registered edition of that target. Its `routes` replace the scenario's, its `timeoutMs`
  replaces `scenarioTimeoutMs` (60 000), and its `expect` is compared. A pass reports `divergence`.
- `notApplicable`: the scenario is not run; its fixture is not built for that target only when **every** selected
  scenario on it is `notApplicable` (the `websocket` fixture mixes both kinds).
- `notWritten`: the fixture is built; a refused build (`Unsupported/NotYetWritten`) reports `notWritten`; a build
  that succeeds and passes reports `fail` with `Conformance/ExceptionNowPasses`; a build that succeeds and fails
  reports `fail`.
- **Uncovered rows.** A contract row whose every scenario is excepted for the target is reported in a new
  `IConformanceReport.exceptedRows`, not in `uncoveredRows`; `isFailing` stays false for it. The lane proof lists it.
- **Isolation audit** (loader): for each fixture and target, if any scenario carries `notWritten`, every scenario of
  that fixture carries an exception for that target (either kind). Else `ScenarioInvalidException` naming the fixture,
  the target and the first scenario without one.

**Tests** (`scenario-run.service.spec.ts`, `conformance-runner.service.spec.ts`, `scenario-loader.service.spec.ts`):
- `divergence selected by target and edition`: a `go` divergence with `editions: [go.2025-10-08]` and route override
  runs its routes and expect;
- `divergence timeoutMs overrides 60000`: a stub driver sleeping 61 s passes under `timeoutMs: 90000`;
- `exception-now-passes fails the run`: a `notWritten` scenario whose stub build succeeds and passes gives `fail` and
  the diagnostic;
- `notApplicable is not built`: the stub writer is never called;
- `excepted row is not uncovered`: a row held only by `notWritten` scenarios is in `exceptedRows`, `isFailing` false;
- `fixture-isolation audit rejects a mixed fixture` (per target and build variant);
- `buildVariant exception applies to that variant only`;
- the TS conformance e2e is unchanged (120 pass).

Commit: `feat(conformance): per-target exceptions, five outcomes and divergence selection`.

### Task 402: driver port v2 (M)
*Depends on:* 401.
- `IConformanceDriver` (`packages/writer-kit/src/ports/conformance-driver.port.ts`):
  - `compileCommand(resolveInstalledPath): IToolCommand | null` becomes
    `prepareCommands(resolveInstalledPath): readonly IToolCommand[]`, run in order once per fixture build;
  - `readonly runVariants: readonly string[]` (`['default']` for TS);
  - `readonly buildVariants: readonly IConformanceBuildVariant[]`, each `{name, targetOptions}`
    (`packages/writer-kit/src/interfaces/i-conformance-build-variant.ts`); TS has one, `default` with `{}`;
  - `runCommand(directory, runVariant)`.
- **The run executable.** A run command may name a program its prepare step built, through
  **`ToolchainKind.builtBinary`**, which task 326 adds (ON-11). Do not add a second member: the design's
  `fixtureProgram` is this member. If 326 lands it under another name, use that name and report it.
- **Environment.** `IToolCommand` (`{command, toolchain, args}`) gains an optional typed
  `env: readonly IToolEnvironmentVariable[]` (`{name, value}`, new file
  `packages/writer-kit/src/interfaces/i-tool-environment-variable.ts`; name to confirm), merged over the parent
  environment by the check and conformance runners. The Python and Go drivers need it (`UV_PYTHON_INSTALL_DIR`,
  `GOPROXY`, `GOSUMDB`, `GOFLAGS`, `GOTOOLCHAIN`, the matrix variables). Cache paths in it are **absolute** repo-root
  paths, because prepare commands run in the fixture root.
- **The fixture overlay** (`conformance-fixture.service.ts`): before building, inject
  `targets.<t>: {package_name: acme}` plus the build variant's `targetOptions` (design §3.0.4 item 1). Built fixtures
  go to `.fixtures/<target>-<buildVariant>/<fixture>/`.
- The runner replays each scenario once per run variant, each on a fresh scripted-server session; result ids gain the
  suffix `@<buildVariant>/<runVariant>` only when a driver has more than one of either.
- Migrate `typescript.conformance-driver.ts` with no output change.
- Tests: `prepare commands run in order` (stub, two commands); `env reaches the command` (a stub echoes a variable); `one result per run variant` (stub, `sync`/`async`);
  `two build variants build twice` (stub, `v1`/`v2`, overlay `{enable_v2: true}` visible in the built config);
  review focus 3: TS conformance e2e 120/120 and the hash manifest unchanged.

Commit: `feat(writer-kit): conformance driver port v2 (prepare, run and build variants)`.

### Task 403: browser exceptions (S)
*Depends on:* 401.
Add `targetExceptions` of kind `notApplicable`, owner F21, reason "browser-only", for `python` and `go`, to:
`client/f21-acceptance-6`, `client/f21-browser-dangerous-allow`, `streaming/f14-websocket-browser-exchange`,
`streaming/f14-websocket-browser-reconnect`. Test: the loader reads all four; the isolation audit passes on
`websocket` once 416/459 add their entries. Commit: `test(conformance): browser scenarios are notApplicable for
Python and Go`.

### Task 404: Python seeds (M)
*Depends on:* M4 324.
Extend `tools/seed-python-wheelhouse.mjs`:
- cp39 and cp314 wheels (pydantic-core is compiled) for pydantic v2 and v1, httpx, anyio, distro, sniffio,
  typing-extensions, `aiohttp` and `httpx_aiohttp>=0.1.9` (the generated extra, `A pyproject.toml:42@40155da`), pytest, pytest-asyncio, respx,
  and **mypy 1.17** (required: design decision 9; amend S11 in `stack-decisions-v3.md` with a dated note);
- uv-managed CPython 3.9 and 3.14 into the repo-local `UV_PYTHON_INSTALL_DIR` (`.cache/uv-python/`);
- the cache key includes platform and ABI. A miss fails offline naming `pnpm seed:python`.

- **Added by task 416:** `standardwebhooks >= 1.0.1, < 2` and its transitive wheels, so the generated webhook tests can use
  real `whsec_` keys (the hashes need an online run; [notes](../../02-spec/f22-python-webhooks.md)).

Tests (`tools/seed-offline-caches.spec.ts`): the plan lists both ABIs and both interpreters; the key changes with
platform; an offline miss names the command. Commit: `feat(tools): per-ABI Python wheels, seeded interpreters and
mypy`.

---

## Runtime

Runtime files go under the runtime directory task 325 created (`packages/targets/python/runtime/`), with the design's
placeholders `_stainlex_pkg`, `StainlexClient` and `StainlexError`, renamed per SDK by the file task 325 created
(`runtime-files.service.ts`). Each runtime task adds pytest files under `runtime/tests/`, run in the seeded 3.14
venv by `packages/targets/python/src/services/python-runtime.process.spec.ts`, and keeps the runtime clean under
pyright 1.1.399 strict.

### Task 405: runtime 1 and the provenance manifest (M)
*Depends on:* 325.
- `_types.py`: `NotGiven`/`not_given`/`NOT_GIVEN`, `Omit`/`omit`, the request option types (O, topic 5).
- `_compat.py`: Pydantic v1 and v2 shims (topic 5).
- `_utils/*`: the twelve modules of topic 1, plus `_path` (`path_template`, A and O).
- `_qs.py`: `Querystring` with class defaults `array_format="repeat"`, `nested_format="brackets"`
  (`O _qs.py:26-27@b90fe1f`), all four array formats including `indices` (A and O).
- `_files.py`: file inputs, `deepcopy_with_paths` (O only: private, written to O's shape, never wired to an option).
- `packages/targets/python/src/constants/python-runtime-provenance.constant.ts`: one entry per runtime file
  `{path, citation, clause}` (`a`, `b`, `c` or `contract`).
- Tests: `runtime-provenance.spec.ts` (review focus 5: every emitted runtime file has an entry, and every entry's
  file exists); pytest `test_qs.py` (`a=1&a=2` repeat, `a=1,2` comma, `a[]=1&a[]=2` brackets, `a[0]=1&a[1]=2`
  indices; nested `a[b]=1`); `test_utils.py` for `path_template` escaping.

Commit: `feat(target-python): runtime 1 (types, compat, utils, qs, files)`.

### Task 406: runtime 2, the base client (L)
*Depends on:* 405.
`_base_client.py` (topic 4; I and O agree, `I :771`, `O :775`):
- retries: `max_retries` 2; delay `min(0.5 * 2**n, 8.0) * (1 - 0.25 * random())`; `retry-after-ms`, then
  `retry-after` (seconds or HTTP date), used when above 0 and up to 60 s; retry on timeout, transport error,
  `x-should-retry: true`, 408, 409, 429 and 5xx; `x-should-retry: false` stops; `max_retries + 1` attempts;
- headers (topic 4, `_build_headers`): the six cached platform headers (`X-Stainless-Lang: python`, package
  version, OS, architecture, runtime, runtime version; `O _base_client.py:2059-2066@b90fe1f`), `User-Agent`
  `<Client>/Python <version>`, `x-stainless-retry-count` and `x-stainless-read-timeout` (`O :450-457`); no
  `x-stainless-timeout` (A only);
- request building, the page bases `BasePage`/`BaseSyncPage`/`BaseAsyncPage` and `AsyncPaginator`;
- the httpx sync and async clients and the aiohttp client (`DefaultAioHttpClient`) as O exposes them;
- the idempotency slot: `_idempotency_header` `None` by default; a key generated once per non-GET call.
- Tests: pytest `test_retries.py` (delays within the band for n = 0..3 with a seeded random; 61 s `retry-after` falls
  back to backoff; 3 attempts on 2 retries), `test_headers.py`.

Commit: `feat(target-python): runtime 2 (the base client)`.

### Task 407: runtime 3 (M)
- **Dated 2026-11-13 (controller, from task 406).** Restore from O what 406 deferred because it needs `_response`/`_streaming`: `_default_stream_cls` and `_make_sse_decoder` (`:474-475`); `_maybe_override_cast_to` and `_should_stream_response_body` (`:615-633`); `_process_response_data` with `validate_type`, `construct_type` and `APIResponseValidationError` (`:635-657`); `_process_response` (`:1099-1151`, `:1683-1735`), replacing 406's interim `_parse_response`; the `stream`/`stream_cls` overloads and `BaseClient`'s second type parameter; `_strip_raw_response_header` (`_models.py:920-926`) and its call in `_info_to_options`; `RAW_RESPONSE_HEADER` and `OVERRIDE_CAST_TO_HEADER` in `_constants.py`.
*Depends on:* 406, 400.
- `_models.py` (`BaseModel`, `construct`, `to_dict`/`to_json`, `DiscriminatorDetails`, `EagerIterable` private and
  unwired) and `_compat` use, both Pydantic majors;
- `_response.py`: `APIResponse`, `AsyncAPIResponse`, the raw and streaming wrappers (I and O, not A's
  `_legacy_response`);
- `runtime/templates/_streaming.py`: the stock loop (`I :50-62`) plus an `on_event` slot rendered to the F14 contract
  from `streaming.on_event` (first match wins; `done`, `error` with `error_property`, `break`, `continue`, `yield`);
- `_decoders/jsonl.py` (rule (c); emitted only when a JSONL method is written).
- Per 400: if A's dispatch is codegen, record it on F22; the slot stays contract-written either way.
- Tests: pytest `test_models.py` (unknown fields kept, both Pydantic majors), `test_streaming.py` (the six handler
  kinds on the `streaming-handlers` fixture's rules).

Commit: `feat(target-python): runtime 3 (models, response, streaming, jsonl)`.

---

## Writer services

### Task 408: Python naming (M)
*Depends on:* 325.
`packages/targets/python/src/services/python-naming.service.ts` (`PythonNamingService`): snake-case members and
modules, PascalCase types, the `Resource` suffix on resource classes (I and O), D46 `reservedTypeNames`, Python
keywords and builtins (the skeleton's `python-keywords.constant.ts`), `Python/NameNotAllowed` (Note) where the
diagnostics page documents its trigger. The profile's naming members (`toMemberName`, `toArgumentName`,
`toClientOptionName`, `toTypeName`, `toPageAliasName`) delegate to it. Tests: `CardsResource`/`AsyncCardsResource`;
`class` → `class_`; a keyword-named model gets the documented note. Commit:
`feat(target-python): the Python naming service`.

### Task 409: models and params (L)
*Depends on:* 408.
`model-file.service.ts`, `params-file.service.ts`, `types-index.service.ts` (appendix §C.1): Pydantic models with
`FieldInfo(alias=…)`, `Optional`, `Literal`, `TypeAlias`, discriminated unions; `TypedDict(total=False)`, `Required`,
`PropertyInfo`, the `*_param.py` twins, the streaming split (base, `…NonStreaming`, `…Streaming`, union;
`A types/completion_create_params.py:26-136@40155da`); `types/shared`, `types/__init__.py`. Tests (snapshot on the
`serialisation` and `pagination` fixtures): an aliased field; a required param key; the four-part streaming split.
Commit: `feat(target-python): models and params`.

### Task 410: resources (L)
*Depends on:* 409.
`resource-file.service.ts` (the file task 325 created) and `resource-wrapper.service.ts`: sync and async classes,
method shape (topic 6), path guards (`if not card_id: raise ValueError`), `path_template`, the three `stream`
`@overload`s with `@required_args`, `with_raw_response`/`with_streaming_response` wrappers, `resources/__init__.py`.
Tests: snapshot of `cards.py` on `client-core`; the overload trio on `streaming`; an empty path parameter raises
before sending. Commit: `feat(target-python): resources`.

### Task 411: client and package modules (M)
- **Dated 2026-11-13 (controller, from task 406).** Keep the `_strict_response_validation` argument, `distro`, the `aiohttp` extra and `DEFAULT_CONNECTION_LIMITS`; make the limits configurable through `default_http_limits`; write the timeout as `timeout=60` as O does (the default `x-stainless-read-timeout` is `60.0` today, O sends `60`); add O's package-root re-exports `DEFAULT_TIMEOUT`, `DEFAULT_MAX_RETRIES`, `DEFAULT_CONNECTION_LIMITS`, `DefaultHttpxClient`, `DefaultAsyncHttpxClient`, `DefaultAioHttpClient` (`O __init__.py:22,39,78-83`).
*Depends on:* 410.
`client-file.service.ts` (task 325's) and `exceptions-file.service.ts`: `_client.py`, `_exceptions.py`, `__init__.py`,
`_version.py`, `_resource.py`, `_constants.py`:
- `<PREFIX>_API_KEY` and the other env vars; `<PREFIX>_BASE_URL`; environments from the `environment=` idiom (F22);
- the `qs` property: `Querystring(array_format="comma", nested_format="brackets")` when no `query_settings` is set
  (`I _client.py:140@12b6674`), else the configured format;
- `copy`/`with_options`; the `extra_*` arguments;
- `_constants.py`: timeout 60 s, connect 5 s, `max_connections` 100, `max_keepalive_connections` 20
  (`I _constants.py:6-11@12b6674`), overridden by `client_settings.python.default_http_limits.*`.
- Tests: f10 snapshot; `default_http_limits` flows to `_constants.py`; comma default; `with_options` returns a copy.

Commit: `feat(target-python): the client, exceptions and package modules`.

### Task 412: pagination (M)
*Depends on:* 406, 409.
`pagination-file.service.ts`: one `SyncX`/`AsyncX` pair per configured scheme, named by the scheme's configured name;
`_get_api_list`. Tests on `pagination`: cursor, offset, page-number and `f13-backward` shapes generate; a scheme with
no evidence of name beyond the configured-scheme rule keeps that rule. Commit: `feat(target-python): pagination`.

### Task 413: uploads and bodies (M)
*Depends on:* 410.
`upload-body.service.ts`: multipart paths, JSON parts for `encoding.contentType`, raw `content=`, NDJSON raw bytes
(no content type set, F15 note), binary and text responses. Tests on `uploads` and `uploads-repeat`. Commit:
`feat(target-python): uploads and request bodies`.

### Task 414: auth (M)
*Depends on:* 411.
Bearer, header, query and basic in `client-file.service.ts`; `_validate_headers`; OAuth client credentials written to
the F11 contract (decision 1). Tests on `auth`, `auth-legacy`, `auth-oauth`: the token request once, the 401 replay
once. Commit: `feat(target-python): authentication`.

### Task 415: F12, F16 and F18 runtime rows (M)
- **Dated 2026-11-13 (controller, from task 407; ON-62).** Also apply `on_event` rules (`data_starts_with`, fallthrough) to a JSON Lines stream per F14 contract 6; the Python conformance driver maps a status-less `APIError` to `errorClass: api`.
*Depends on:* 411.
Idempotency per config (key stable across retries; header name from config); per-call `timeout`;
`<PREFIX>_LOG` (`debug`, `info`) and `<PREFIX>_CUSTOM_HEADERS`; the platform, retry-count and read-timeout headers;
credentials redacted as `'***'` in logs. Tests on `client-core`, `client-quiet`, `basic`. Commit:
`feat(target-python): idempotency, timeouts, logging and platform headers`.

### Task 416: webhooks and WebSockets (M)
*Depends on:* 400, 411.
By task 400's verdicts:
- **Built:** the shape 400 admits (openai-python v2.53.0 `webhooks.unwrap`/`verify_signature(tolerance=300)`;
  *Corrected 2026-11-13 ([ON-49](../../06-decisions/overnight-decisions-2026-11-11.md)): 416 follows lithic-python 0.130.0 instead — `standardwebhooks` behind the extra, no `tolerance`, untyped `unwrap`, `parse`/`parse_unsafe`; an unset extra name raises `Config/NotYetHonoured` (phase 3).*
  `connect(...)`), with the extra name from `standardwebhooks_extra_name`/`websockets_extra_name`.
- **Refused:** `Unsupported/NotYetWritten` (owner "phase 3, re-check on new evidence"), and `notWritten` entries for
  `python` on all 11 `webhooks/*` scenarios and on `streaming/f14-acceptance-5`, `f14-websocket-exchange`,
  `f14-websocket-no-reconnect-1000` and `f14-websocket-header-key`.
- Tests: the refusal names the feature; the isolation audit passes. Commit:
  `feat(target-python): webhooks and WebSockets (or their refusal)`.

---

## Self-review (this page)

| Design line | Task |
|---|---|
| §3.0.1 writability; §3.0.2 admission; review focus 5 | constraints, 405, 400 |
| §3.0.3 query default (comma and brackets with no setting) | 405, 411 |
| §3.0.4 items 1–3, fixture isolation, decision 4's runner limit, decision 6 | 401, 402, 403 |
| §3.0.6 seeds (decision 9) | 404 |
| §3.1 runtime table | 405, 406, 407 |
| §3.1 writer services (appendix §C.1) | 408–416; tasks 2 for the rest |
| §5 Python re-owned items | 400, 416, 430 |
