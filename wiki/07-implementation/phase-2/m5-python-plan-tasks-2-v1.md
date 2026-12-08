---
title: M5 Python plan, tasks 2 (v1) — tasks 417–433, the finder, package files, driver and the F22 gates
version: 1
status: written 2026-11-10 from the accepted M5 design (ON-16)
milestone: M5
---

# M5 Python plan, tasks 2

This page continues the [M5 Python plan](m5-python-plan-v1.md) for **stainlex**, the open-source SDK generator with
the full functionality of Stainless and native `stainless.yml` migration. The global constraints and review focus on
the main page apply to every task here.

## Task index

| Task | Size | What | Depends on |
|---|---|---|---|
| 417 | M | `PythonUnwritableShapeFinder`; the `Python/*` codes with documented triggers | 409–411 |
| 418 | S | The ruff pipeline over a whole SDK | M4 321 |
| 419 | M | Package files; no lock files | 411 |
| 420 | M | Scripts and the CI file | 419 |
| 421 | L | Generated tests | 410, 411 |
| 422 | M | README and `api.md` through the profile | 423 |
| 423 | M | Profile growth, TypeScript byte-identical | M4 317–319, 325 |
| 424 | L | The Python conformance driver | 402, 411 |
| 425 | M | Gate: conformance green on 3.14 × Pydantic v2, sync and async (`f22-acceptance-1`, leg 1) | 405–424 |
| 426 | M | Gate: `check:matrix` 3.9 and 3.14 × Pydantic v1 and v2 (`f22-acceptance-1`, matrix) | 404, 425 |
| 427 | M | Gate: pyright strict and mypy (`f22-acceptance-5`) | 425 |
| 428 | M | Gate: the structural checklist (`f22-acceptance-2`) | 425 |
| 429 | S | Gate: Rye or uv (`f22-acceptance-4`) | 419, 420 |
| 430 | S | Options honoured; `Config/NotYetHonoured` for `use_eager_iterables` | 411 |
| 431 | M | e2e: the generated pytest suite against Prism | 421 |
| 432 | S | Wiki: the F22 corrections and the F4 rows | 425–431 |
| 433 | S | The M5a lane proof | 432 |

---

## Writer completion

### Task 417: the unwritable-shape finder (M)
- **Dated 2026-11-14 (controller, from task 455).** Core raises no target warnings when the target has any refused shape (`target-build.service.ts:106`); a Note such as `Go/NameNotAllowed` or `Python/NameNotAllowed` always comes with one, so lift that gate for Notes when adding the severity channel.
- **Dated 2026-11-13 (controller, after the Task 408 review).** `Python/NameNotAllowed` must reach the collector as a Note: add an optional `severity` to writer-kit `ITargetWarning`, make core `TargetFindingMapperService` use `warning.severity ?? DiagnosticSeverity.warning` (with a mapper spec), call `PythonNamingService.findNameNote(definition.name, definition.specPointer)` per written model in the inspection, and refuse a model named `False`/`None`/`True` (its rename rule is UNCONFIRMED).
*Depends on:* 409–411.
- `packages/targets/python/src/services/python-unwritable-shape-finder.service.ts` (`PythonUnwritableShapeFinder`)
  replaces the skeleton's `PythonSkeletonScopeService` and deletes `skeleton-scope-rules.constant.ts` and the
  `outsideSkeleton` uses for Python. It refuses, as `Unsupported/NotYetWritten`, only what M5a does not write: the
  re-owned items of design §5 (and webhooks or WebSockets if 416 refused them).
- Raise the Stainless codes whose trigger the diagnostics catalogue documents
  (`wiki/03-stainless-reference/diagnostics-catalogue.md`): `Python/RequestParamShadowsDefault` (Error: a param shadows a
  request option and is renamed; the renaming rule is UNCONFIRMED, so the build refuses instead of guessing a name) and
  `Python/NameNotAllowed` (Note). The other `Python/*` codes stay unraised and are listed on F22 by task 432.
- Tests: a param named `timeout` gives `Python/RequestParamShadowsDefault`; a model named `None` gives the Note; no
  fixture SDK of `packages/conformance/fixtures/` except those 416 refused is refused.

Commit: `feat(target-python): the unwritable-shape finder and the Python codes`.

### Task 418: the ruff pipeline (S)
*Depends on:* M4 321.
Run the adapter task 321 landed over the whole written SDK: format, `check` with I001, apply the edits, format again
(ON-2). Tests (`ruff.formatter.spec.ts`):
- `idempotent`: the pipeline on its own output is a no-op;
- `I001 applied`: an unsorted import block comes out sorted;
- `no unused import`: ruff `check --select F401` over every fixture SDK reports 0 (the writer emits none; only I001 is
  fixed, ON-2);
- `cross-OS bytes`: the SHA-256 of the `client-core` SDK's `_client.py` is recorded for task 520's ubuntu comparison.

Commit: `feat(target-python): the ruff pipeline over the SDK`.

### Task 419: package files (M)
*Depends on:* 411.
Grow the file task 325 created (`package-file.service.ts`) into the Python package-file writer (design decision 8):
- `pyproject.toml`: hatchling 1.26.3; `requires-python` from `python_version_range`, default `>= 3.9` (I and O), with
  classifiers 3.9–3.14; `license_classifier`; the `aiohttp` extra (`aiohttp`, `httpx_aiohttp>=0.1.9`) and the
  websockets and webhooks extras only when 416 writes them; tool sections (topic 2): ruff line length 120, pyright
  strict 1.1.399, mypy 1.17;
- the Rye form or the uv form: `use_uv` when set, else the edition (`python.2025-10-08` Rye, `python.2025-11-20` uv;
  `edition-registry.constant.ts`);
- `.python-version`, `Brewfile`, `noxfile.py`, as O writes them (topic 2 and 13, cited per file);
- **no lock files**: `requirements.lock`, `requirements-dev.lock`, `uv.lock` are never in the output.

Tests: `requires-python` default `>= 3.9`; `python_version_range: '>=3.10'` flows; the extras; `no lock file in any
fixture SDK`. Commit: `feat(target-python): package files`.

### Task 420: scripts and CI (M)
*Depends on:* 419.
`python-scripts.service.ts`: `scripts/bootstrap` (resolves locks, Rye or uv), `format`, `lint`, `mock`, `test`,
`scripts/utils/ruffen-docs.py`; `.github/workflows/ci.yml` with no hosted step.
- `mock` runs **Steady `@stdy/cli@0.22.1`** with validator flags from the query settings (`O scripts/mock:35@b90fe1f`;
  D103 item 8);
- `test` loops Python versions × Pydantic majors, skipping Pydantic v1 on 3.14 (`A scripts/test:67-69@40155da`);
- every script carries the file header (`buildFileHeaderBlock` with `#`).
- Tests: `scripts/mock` names `@stdy/cli@0.22.1`; `ci.yml` and every script pass `tools/check-no-hosted-stainless.mjs`
  output scanning (no `stainless-sdks`, `pkg.stainless.com`, `STAINLESS_API_KEY`).

Commit: `feat(target-python): scripts and the CI file`.

### Task 421: generated tests (L)
*Depends on:* 410, 411.
`python-test-file.service.ts`: `tests/api_resources/**` (four tests per method: plain, with all params, raw response,
streaming response; plus `test_path_params_<m>` when there are path params; the async class adds an `aiohttp`
id), `tests/conftest.py` (the `client`/`async_client` fixtures, `TEST_API_BASE_URL`), `tests/utils.py`, and a fresh
`tests/test_client.py` covering topic 12's list. Example values come from F35's value rules. Tests: snapshot on
`client-core`; the path-param test exists only for a method with path params. Commit:
`feat(target-python): generated tests`.

### Task 423: profile growth (M)
*Depends on:* M4 317–319, 325.
`packages/writer-kit/src/ports/language-profile.port.ts` (design §3.0.5, ON-7). Task 325 added optional rendering
members (in its working tree: `codeFenceLanguage`, `renderClientConstruction`, `renderEnvironmentRead`,
`renderParamsObject`, `renderIteration`). **Keep the names 325 landed** (the design's `fenceLanguage`,
`renderParamsValue` and `renderEnvRead` are the same members), make them required, and add only:
- `readmeSectionPlan: readonly ReadmeSectionKind[]` (the ordered section kinds; enum in writer-kit);
- an async form of `renderIteration` (sync, async, auto-paging);
- `renderApiMdTypes(models)` and `renderApiMdMethodLine(method, resource)`.

TypeScript implements every member in `typescript.language-profile.ts`. Tests: the TS profile returns what the
artefacts computed before on two fixtures; review focus 3 (TS README, `api.md` and e2e bytes unchanged). Commit:
`feat(writer-kit): the profile's rendering members`.

### Task 422: README and `api.md` (M)
*Depends on:* 423.
The Python profile implements 423's members: README sections from O's headings (topic 14; pagination, uploads and
nested params only when they apply); `api.md` in the Python form (a `Types:` fenced import, then the `Methods:`
`<code>` lines). Rendered by `packages/artefacts`, never by the target. Tests: section order on `client-core` equals
O's; no pagination section on `basic`; an `api.md` method line. Commit: `feat(target-python): README and api.md
through the profile`.

---

## Driver and gates

### Task 424: the Python conformance driver (L)
- **Dated 2026-11-14 (controller, from task 437 review).** `consumeStream` must also iterate a `JSONLDecoder` (sync) and an `AsyncJSONLDecoder` (`async for`), not only `Stream`/`AsyncStream`: `streaming`'s `batches.results` and `streaming-default`'s `batches.export` return the decoder (`f14-jsonl`, `f14-jsonl-unconfigured`).
- **Dated 2026-11-14 (controller, from task 415).** Python divergences, as task 462 did for Go: `escapeHatches/f18-acceptance-4`, `f18-log-query-api-key` and `f18-log-oauth-token-request` use a `log_level` option and TypeScript log wording; `retries/f12-acceptance-5` expects the `stainless-node-retry-` prefix, where Python sends `stainless-python-retry-`. Add `python` divergences (all Python editions) with cited Python evidence, never an exception to pass. The driver maps a status-less `APIError` to `errorClass: api` (ON-62, done in 415 if merged).
*Depends on:* 402, 411.
`packages/targets/python/conformance/driver.py` (task 325's) and `python.conformance-driver.ts`:
- `runVariants: ['sync', 'async']`: `Client` or `AsyncClient`, with `async for` and `asyncio` throughout;
- `prepareCommands`: `uv venv --python 3.14` with `UV_PYTHON_INSTALL_DIR=<repo>/.cache/uv-python`, then
  `uv pip install --offline --no-index -f <repo>/.cache/wheelhouse ./sdk` (absolute paths, through 402's `env` and
  args; the command runs in the fixture root);
- reads `input.json`, walks `target` by the profile's name map, calls with keyword arguments;
- the modes (appendix §C.1): `await` (a call, or a webhook unwrap), `consumeStream`, `iterateAll`, `pages`
  (`get_next_page`), `withResponse` (`with_raw_response`), `concurrent` (threads or `gather`), `abortAfterMs`
  (a cancelled task, or a closed client for sync), `downloadToFile` (`with_streaming_response`, `iter_bytes`);
- errors map to kinds through the exception classes of topic 9 (`APIConnectionError`, `APITimeoutError`,
  `APIStatusError` subclasses); webhook signing per the scenario.
- Tests: the stub-free unit spec writes the driver for `client-core`; `client/f10-acceptance-1-a` passes on both
  variants. Commit: `feat(target-python): the conformance driver`.

### Task 425: gate, conformance green (M)
- **Dated 2026-11-14 (controller, from tasks 434 and 435).** One refused shape refuses a whole fixture for Python, so `pagination` (7 of 13 scenarios on written schemes) and `client-core`/`client-quiet` (server variables, option defaults) would list about 45 scenarios `notWritten`. Ruling: 425 may split a shared fixture along shape lines, moving the scenarios that need a refused shape into a sibling fixture, provided every scenario keeps its id and route data and the TS conformance e2e (120 pass) and the Go loader specs are unchanged. The scenarios left refused are listed `notWritten` with their F22 reason (ON-65).
- **Dated 2026-11-14 (controller, from task 424's review).** `errors/f16-acceptance-4` is `notApplicable` for Python `sync`: the sync client has no cancellation surface, so the driver's closed client ends as `APIConnectionError` after retries (`O _base_client.py:1026-1039@b90fe1f`), and the abort kind is not reachable (F20 rule 5). Add a `runVariant` field to `ITargetException`, beside `buildVariant`, with its conformance-schema step in the style of task 401, and declare the exception for `sync` only; `async` reports `abort`. The driver keeps the closed-client mechanism. The `sync` `notApplicable` count then rises by one.
*Depends on:* 405–424, 434–438 (ON-65), and the task 404 seeds.
`test/e2e/m5-python-conformance.e2e.spec.ts`, test **`f22-acceptance-1 (3.14, Pydantic v2)`**: `stainlex conformance
--target python` on 3.14 × Pydantic v2, offline. Per variant (`sync`, `async`): **0 fail**; `pass + divergence` ≥
**101**; `notApplicable` = 4; `notWritten` ≤ 15 (11 webhooks + 4 WebSocket, each listed). Fix the runtime or writer
for each failure; never add an exception to pass. The exceptions and `exceptedRows` are copied to the lane proof.
Commit: `test(e2e): Python conformance green on 3.14`.

### Task 426: gate, the runtime matrix (M)
*Depends on:* 404, 425.
Add the Python legs to `check:matrix` (task 327's script): 3.9 and 3.14 × Pydantic v2 and v1, v1 skipped on 3.14. The
leg reaches the driver's prepare commands as two environment variables (propose names, e.g.
`STAINLEX_PYTHON_VERSION`, `STAINLEX_PYDANTIC_MAJOR`; v1 installs `pydantic<2` from the cp39 wheels). Test **`f22-
acceptance-1 (matrix)`**: each of the three legs has 0 fail and the same exception list as 425. Record the matrix
table (leg, pass, divergence, notApplicable, notWritten, minutes) for F22. Commit: `chore: the Python runtime matrix`.

### Task 427: gate, type checks (M)
*Depends on:* 425.
Test **`f22-acceptance-5`** (`test/e2e/m5-python-typecheck.e2e.spec.ts`): pyright 1.1.399 strict and mypy 1.17 report
**0 errors** on every fixture SDK that builds for Python, and on the Anthropic-spec SDK (the pinned spec of
`test/reference/anthropic-sdk-python-0.90.0/reference.json` with the derived config of
`test/parity/anthropic-0.85.0/stainless.yml` and a `targets.python` overlay. The pairing is verified: the same spec
SHA-256 `04225437…` and the same `config_hash` as the TS 0.85.0 pin (`reference-sdks-v1.md`). Shapes it refuses are
listed, not guessed). Commit: `test(e2e): pyright and mypy clean on the Python SDKs`.

### Task 428: gate, the structural checklist (M)
*Depends on:* 425.
Test **`f22-acceptance-2`** (`packages/targets/python/src/services/python-surface.acceptance.spec.ts`), retargeted
from lithic-python (unpinned) to the pinned fixtures (design §4): build the isaacus and OneBusAway configs
(`test/fixtures/config/real/isaacus-dev-openapi`, `OneBusAway-sdk-config`) and the Anthropic-spec SDK, and assert
against anthropic v0.90.0, isaacus and OneBusAway: the `src/<pkg>/` module names; `Client` and `AsyncClient` (plus the
named client) reading `<PREFIX>_API_KEY`; the exception class names of topic 9; auto-paging iteration;
`.with_raw_response`/`.with_streaming_response`; `with_options`; the `extra_headers`/`extra_query`/`extra_body`/
`timeout` keyword arguments. Commit: `test(target-python): the F22 structural checklist`.

### Task 429: gate, Rye or uv (S)
*Depends on:* 419, 420.
Test **`f22-acceptance-4`** (`python-package-files.acceptance.spec.ts`), on the emitted text only (Rye is not seeded):
no `edition` and no `use_uv` gives the Rye form of `scripts/bootstrap` and `pyproject.toml`; `edition:
python.2025-11-20` gives the uv form; `use_uv: true` under `python.2025-10-08` gives uv. Commit: `test(target-python):
F22 acceptance 4 on the emitted scripts`.

### Task 430: options (S)
*Depends on:* 411.
Flip `Config/NotYetHonoured` off for the honoured keys (design §3.1): `package_name`, `project_name`, `use_uv`,
`python_version_range`, `license_classifier`, `default_http_limits.*`, both extra names when their feature is
written, `readme.example_requests.python.raw_streaming_response`. `use_eager_iterables` raises
`Config/NotYetHonoured` (Error when set). Regenerate `node tools/generate-key-ownership.mjs`. Test: each honoured key
changes output; `use_eager_iterables: true` reports. Commit: `feat(config): the Python keys stainlex honours`.

### Task 431: e2e, the generated tests (M)
*Depends on:* 421.
`test/e2e/m5-python-generated-tests.e2e.spec.ts`: run the generated pytest suite of `client-core` and `pagination` on
3.14 against stainlex's Prism through `TEST_API_BASE_URL`, offline. Steady is never run. Assert 0 failures; skips
only those F35 documents. Commit: `test(e2e): the generated Python tests against Prism`.

---

## Wiki and proof

### Task 432: F22 corrections (S)
- **Dated 2026-11-13 (controller, after the Task 409 review).** 432 also owns the model and params docstrings: record the observed docstring layout from A/I/O with citations, then write them, retiring the `BehaviourNotWritten` warning task 409 added for them (the M5 gate needs it gone).
*Depends on:* 425–431.
Dated F22 section: the checklist retargeted (acceptance 2 text corrected to the pinned fixtures), the defaults, the
query default (comma and brackets with no setting, design §3.0.3), the `Resource` suffix, Steady in `scripts/mock`,
mypy required, the unraised `Python/*` codes, the re-owned items (§5) with owners, the floor met. F4 rows for any code
added. Commit: `docs(wiki): F22 after the M5a build`.

### Task 433: M5a lane proof (S)
*Depends on:* 432.
A dated "M5a proof" section on [M5 design](m5-design-v1.md): each F22 acceptance line with its test name and result,
the exception list, `exceptedRows`, the matrix table, and the names to confirm. Commit: `docs(wiki): the M5a proof`.

---

## Self-review (M5a)

| Design acceptance line | Task |
|---|---|
| F22-1 (0 fail, sync and async, 3.9 and 3.14 × Pydantic v2 and v1, v1 skipped on 3.14) | 425, 426 |
| F22-2 (checklist retargeted to anthropic v0.90.0, isaacus and OneBusAway; F22 text corrected) | 428, 432 |
| F22-4 (Rye with no edition, uv under `python.2025-11-20`; text asserted) | 429 |
| F22-5 (pyright 1.1.399 strict, mypy 1.17, 0 errors; fixtures and the Anthropic-spec SDK) | 427 |
| Floors (Python ≥ 101 per variant) | 425 |
| §3.0.5 profile growth, TS byte-identical | 423, 422 |
| §3.1 editions and options; `use_eager_iterables` | 419, 430 |
| §3.4 reused codes (`Python/*` with triggers) | 417 |
| Decision 10, no lock files | 419 |
| e2e through `TEST_API_BASE_URL`, Steady not run | 420, 431 |
