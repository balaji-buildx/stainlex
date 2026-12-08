---
title: M4 evidence plan, tasks 2 (v1) — tasks 312–330, the seams lane and the close
version: 1
status: approved with the design 2026-11-10 (D103)
milestone: M4
---

# M4 evidence plan, tasks 2

This page continues the [M4 evidence plan](m4-evidence-plan-v1.md) for **stainlex**, the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration. The global constraints and review
focus are on the main page and apply to every task here. The seams are in the [M4 design](m4-design-v1.md) §3.5–3.6.

## Seams lane

### Task 312: spike, ruff WASM (S)
In a throwaway spec (not a production file), load `@astral-sh/ruff-wasm-nodejs`, pinned to the exact version
(0.17.4, or the newest exact version on the day; record it).

Settle each of these, and report the results:
1. `Workspace.format` with the Stainless ruff settings from R6: `line-length` 120 and `docstring-code-format`.
2. Whether the settings accept `line-ending = "lf"`.
3. Whether `check` can apply fixes, the import sorting (`I` rules) in particular.
4. That the same input gives identical bytes on Windows, here, and on Linux. Linux is proved in task 328's CI run, so
   record the Windows bytes' SHA-256 for that comparison.

Add the dependency to the package that will own the adapter, `packages/targets/python`. If that package does not
exist yet, use a root dev dependency, and move it in task 325.

The outcome decides task 321: format only, or format plus fix. If fixes are unavailable, task 325's writer emits
imports already in isort order. Commit: `chore: the ruff WASM spike (M4 task 312)`.

### Task 313: toolchains (M)
- `packages/writer-kit/src/enums/toolchain-kind.enum.ts`: `ToolchainKind` = `nodePackage`, `python`, `uv`, `go`.
- `IToolCommand` (`packages/writer-kit/src/interfaces/i-tool-command.ts`) gains `toolchain: ToolchainKind`. Every
  existing TS command is `nodePackage`, so its behaviour is unchanged.
- The port `packages/writer-kit/src/ports/toolchain.port.ts`: `IToolchain`, with
  `resolve(kind: ToolchainKind): string`, which returns an absolute executable path.
- The core adapter `packages/core/src/services/toolchain.service.ts` resolves as follows:
  - `nodePackage` → `process.execPath`;
  - `python`, `uv` and `go` → `STAINLEX_TOOLCHAIN_PYTHON`, `_UV` or `_GO` if set, else the first match on `PATH`
    (`.exe` on win32).
  - A missing executable throws the typed `ToolchainNotFoundException`, which surfaces as the new diagnostic
    **`Toolchain/NotFound`** (Error, owner F20).
  - The diagnostic's message names the tool and an install hint: uv from astral.sh, Go from go.dev, and Python via
    `uv python install`.
- Add the code to `stainlex-diagnostics.constant.ts` and regenerate the catalogue **first**.
- Unit specs:
  - each kind resolves;
  - the environment variable wins over `PATH`;
  - a missing tool gives the diagnostic, never a raw `ENOENT`.

Commit: `feat(core): toolchain resolution and Toolchain/NotFound`.

### Task 314: the check runner through `IToolchain` (S)
`packages/core/src/services/check-command-runner.service.ts`:
- a `nodePackage` command keeps `resolveInstalledPath`;
- every other kind runs `toolchain.resolve(kind)` with the command's args directly.

Specs:
- the existing TS checks pass unchanged;
- a `python` command runs the resolved executable, using a stubbed toolchain;
- a missing toolchain gives `Toolchain/NotFound`.

Commit: `refactor(core): run check commands through IToolchain`.

### Task 315: conformance through `IToolchain` (M)
- `IConformanceDriver` (`conformance-driver.port.ts`): `compileCommand` and `runCommand(directory)` return an
  `IToolCommand` with a `toolchain`.
- `conformance-runner.service.ts`:
  - resolves the compile and run executables through `IToolchain`;
  - keeps `--runtime` (the matrix) for `nodePackage` drivers only;
  - the type-root arguments (`listTypeRootArgs`) move into the TS driver
    (`packages/targets/typescript/src/services/typescript.conformance-driver.ts`), as part of its compile command.
- Specs:
  - the TS conformance e2e, unchanged;
  - the runtime matrix spec, unchanged;
  - a stub `python` driver whose run command resolves through the toolchain.

Commit: `refactor(core): conformance drivers run through IToolchain`.

### Task 316: the language profile port (M)
`packages/writer-kit/src/ports/language-profile.port.ts`: `ILanguageProfile` has `target`, plus the members the
artefacts services use today from the TS target:
- the example call and literal rendering (from `TypeScriptNamingService` and `LiteralTypeService`, as used in
  `readme-example-call.service.ts`);
- the snippet naming (`readme-snippet.service.ts`);
- the written-streaming lookup (`findWrittenStreaming`, `readme-streaming-upload-section.service.ts`);
- the api-md lines (`api-md-file.service.ts`, `api-md-method-line.service.ts`);
- the file header (`FileHeaderService`).

Derive the exact member list from those imports, and name each member by what it does. The TS target implements it
in `packages/targets/typescript/src/services/typescript.language-profile.ts`. `ITargetWriter` gains
`readonly languageProfile: ILanguageProfile`. Specs: the TS profile returns what the services computed before, on two
fixtures. Commit: `feat(writer-kit): the ILanguageProfile port and the TS profile`.

### Task 317: the readme services take the profile (M)
`readme-example-call`, `readme-snippet` and `readme-streaming-upload-section` (under `packages/artefacts/src/services/`)
take `ILanguageProfile` in place of the TS imports. Their specs keep their assertions, built through the profile. The
TS e2e README output is byte-unchanged. Commit: `refactor(artefacts): the readme services take ILanguageProfile`.

### Task 318: api-md and the module (M)
- `api-md-file.service.ts`, `api-md-method-line.service.ts`, `artefacts.module.ts` and
  `typescript-package-files.service.ts` take the profile, or are fed by the target.
- `typescript-package-files.service.ts` moves into `packages/targets/typescript` if it is TS-only. Check its callers
  first.
- `sdk-pipeline.spec-support.ts` and the 17 artefacts specs that import TS code by relative path move their TS
  construction into TS-side test support (`packages/targets/typescript/src/test-support/`).
- Remove `@stainlex/target-typescript` from `packages/artefacts/package.json`.
- `tools/check-file-placement.mjs` gains the rule that `artefacts` imports no target package. A spec proves it rejects
  such an import.
- Gates:
  - the TS e2e and the determinism manifest are byte-unchanged (compare with `tools/hash-build-output.mjs` before and
    after);
  - the parity suite is unchanged.

Commit: `refactor(artefacts): no dependency on the TypeScript target`.

### Task 319: target build and check (S)
`packages/core/src/services/target-build.service.ts` (about line 302) and `target-check.service.ts` (about lines 96
and 132) drop `target === typescript` branches. README, `api.md` and package files are produced for every writer
through its profile and its own `write`. Specs: TS behaviour unchanged; a stub second writer gets a README. Commit:
`refactor(core): build and check every target alike`.

### Task 320: per-target option models (M)
- `packages/sdk-model/src/interfaces/`: `IPythonTargetModel` and `IGoTargetModel` extend `ITargetPackageModel`. They
  carry the F22 and F23 `stainless_keys` options as typed fields: Python's `options.*` and `client_settings.python.*`;
  Go's `options.*`.
- The model builder fills them from config, and a key absent from config stays absent (no invented defaults). Defaults
  that tasks 307 and 311 settled are applied, with a citation in the JSDoc.
- `querySettings` gets a per-target default map, filled only from settled evidence: Python repeat and brackets (task
  307), Go config-driven (no default).
- Specs:
  - each option key flows from config to the model;
  - an unknown key still reports;
  - TS is unchanged.

Commit: `feat(sdk-model): Python and Go target option models`.

### Task 321: the ruff formatter adapter (S)
`packages/targets/python/src/services/ruff.formatter.ts` implements `IFormatter` with the pinned WASM:
- the Stainless settings and `line-ending` lf;
- input normalised to LF;
- fix step or not, from task 312.

Specs:
- idempotent: formatting twice gives the same bytes;
- CRLF in gives LF out;
- a syntax error gives a typed `FormatterFailedException` naming the file.

Commit: `feat(target-python): the ruff formatter`.

### Task 322: the gofmt check helper (S)
Test support, `test/support/gofmt-check.mts`: run the pinned `gofmt -s -l` (through `IToolchain`, kind `go`) over a
written tree, and return the files it would change. It is used by task 326's specs and the Go e2e, and never at
build time (D103 item 3). Spec: a mis-indented Go file is listed, and a canonical one is not. Commit:
`test(support): the gofmt check`.

### Task 323: the guard allow-list (S)
`tools/check-no-hosted-stainless.mjs` admits exactly one source path,
`packages/*/src/constants/hosted-stainless-identifiers.constant.ts`, matched as one file name. Output scanning is
unchanged. Specs (in `tools/harness.spec.ts` or a sibling):
- the allowed file passes;
- the same identifier in any other file fails;
- a second file with the allowed name in a different package fails.

The constant file itself is not created in M4. Commit: `chore(tools): an allow-list for detect-only hosted
identifiers`.

### Task 324: the offline seeds (M)
Mirror `tools/seed-sdk-store.mjs` (its plan, command, cache key and miss hint).
- **`tools/seed-python-wheelhouse.mjs`:**
  - downloads, with pip through uv's Python, the skeleton's and the test harness's wheels (httpx, pydantic v2 and v1,
    anyio, distro, sniffio, typing-extensions, pytest, respx if task 305 shows it) into `.cache/wheelhouse/`;
  - the installs then run `uv pip install --offline --no-index -f .cache/wheelhouse`.
- **`tools/seed-go-modules.mjs`:**
  - runs `go mod download` for the skeleton's `go.mod` into a repo-local `GOMODCACHE` (`.cache/gomod/`);
  - then uses `GOPROXY=file:///<abs>/.cache/gomod/cache/download`, `GOSUMDB=off` and `GOFLAGS=-mod=mod`;
  - verifies the Windows `file:///C:/…` form here, which R2 lists as UNCONFIRMED.
- Each tool:
  - prints a cache key (a hash of its pinned input list);
  - on a miss, fails offline with the seed command named.
- Specs:
  - plan and key computation are pure;
  - an offline miss gives the hint;
  - no network call is made outside the seed command.
- Add `pnpm seed:python` and `pnpm seed:go`.

Commit: `feat(tools): offline seeds for Python wheels and Go modules`.

### Task 325: the Python walking skeleton (L)
- New package `packages/targets/python`, mirroring `packages/targets/typescript`'s layout: the module factory,
  `src/services/`, `runtime/` and `conformance/`.
- It implements:
  - `ITargetWriter` (`target: 'python'`, `reservedTypeNames` from Python keywords);
  - `ILanguageProfile`;
  - `IConformanceDriver`, whose driver is a Python script reading `input.json` and writing `report.json` per the
    existing protocol.
- The writer emits a minimal client that can run conformance scenario `client/f10-acceptance-1`:
  - `pyproject.toml`;
  - `src/<pkg>/__init__.py`, `_client.py`, and the smallest runtime slice from R6 (httpx, pydantic);
  - the generated-file banner from task 305;
  - formatting by task 321.
- Register it in `packages/core/src/core.module.ts` (`writers`, `drivers`). This flips `Config/NotYetHonoured` for
  `targets.python` keys the skeleton writes. Every other Python key still reports.
- Specs:
  - the writer's output for the `basic` fixture is snapshot-stable and deterministic across two runs;
  - the e2e `stainlex conformance --target python` passes `client/f10-acceptance-1` offline (seeded wheelhouse,
    uv-managed Python);
  - a TS-only config's output is unchanged.

Commit: `feat(target-python): the walking skeleton`.

### Task 326: the Go walking skeleton (L)
- New package `packages/targets/go`, in the same shape, with the **v2 surface** only.
- It implements `ITargetWriter` (`target: 'go'`), `ILanguageProfile` and `IConformanceDriver`. The driver is a
  `main.go`, compiled with the resolved `go`, reading `input.json` and writing `report.json`.
- The writer emits a minimal client for `client/f10-acceptance-1`:
  - `go.mod`, with the module path rule from task 307;
  - `client.go`, `option/`, and the smallest fixed-runtime slice from R7 (`internal/requestconfig`, apijson or
    respjson as needed);
  - **gofmt-canonical source**, checked by task 322, with no formatter run.
- Register it in `core.module.ts`. The specs mirror task 325, with the gofmt check reporting zero files. The e2e runs
  offline from the seeded `GOPROXY`.

Commit: `feat(target-go): the walking skeleton (v2)`.

### Task 327: the hook and `check:matrix` (S)
- `pnpm check` gains the Python and Go skeleton e2e (one Python version, Pydantic v2, Go 1.27.3).
- A missing toolchain fails with `Toolchain/NotFound` and its install hint (D103 item 10). A spec runs the check
  step with an empty `PATH` stub to prove it.
- `pnpm check:matrix` runs the lowest and highest Python × Pydantic v1 and v2, and the Go directive version plus
  1.27.3. It is not part of the hook.
- `.husky/pre-push` is unchanged: it calls `pnpm check`.
- Document both in `wiki/07-implementation/conventions/` (where the gates are listed).

Commit: `chore: the Python and Go checks in pnpm check; check:matrix`.

### Task 328: CI (M)
`.github/workflows/ci.yml`:
- pinned `astral-sh/setup-uv` v10.3.3 (`68559e99cc807c1eb7e9238fd43a15bba460eec2`) and `actions/setup-go` v7.0.0
  (`b7ad1dad31e06c5925ef5d2fc7ad053ef454303e`). Re-verify both SHAs with `gh api` before use;
- seed caches keyed by task 324's keys;
- a `python-go` e2e shard;
- the Linux SHA-256 of task 312's ruff bytes compared with the Windows value as a step;
- still `workflow_dispatch` only, ubuntu only (D87).

Do **not** trigger a run: task 330 asks the user. Commit: `ci: Python and Go jobs (M4)`.

---

## Close

### Task 329: pending work and the spec index (S)
In `wiki/05-roadmap/pending-work.md`, add a phase 2 section:
- every M5 build row from task 308, by lane;
- the "phase 3, re-check on new evidence" items;
- the M4 rows ticked.

In `wiki/02-spec/index.md`, add a dated M4 note with no status flips: F22 and F23 stay `in-progress` or `specified`
as the gate script requires. Commit: `docs(wiki): pending work and the spec index after M4`.

### Task 330: M4 proof (M, controller)
- The controller runs `pnpm check` (full, Windows), `verify-wiki`, `check-phase-gate`, and the TS determinism
  compare (before and after the inversion).
- It asks the user before one manual CI run, then records the minutes it added and the run's cost against D103 item 6.
- It writes the proof section on the [M4 design](m4-design-v1.md), mapping each §4 gate line to evidence.
- It writes `m4-names-to-confirm-v1.md` and the sign-off draft (D104).

Commit: `docs(wiki): the M4 proof`.
