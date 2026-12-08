---
title: Stack decisions v5
version: 5
status: S16 added 2026-12-04 (D106) — adds the baseline test-suite seeds to stack decisions v4
---

# Stack decisions v5

These are the technology choices for **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration. Version 5 records the offline seeds that let the M7 parity proof run
the baseline SDKs' own test suites ([D106](../06-decisions/decision-log-phase-2.md)).

**Changes from [v4](stack-decisions-v4.md):**
- S1–S4 and S6–S8 are unchanged and carried by reference from [v2](stack-decisions-v2.md). S9–S12 are unchanged and
  carried by reference from [v3](stack-decisions-v3.md). S5 and S13–S15 are unchanged and carried by reference from
  v4. Nothing is copied here, so nothing can drift.
- S16 is new: the baseline test-suite seeds. They are no dependency of stainlex. They are what a baseline's own test
  command installs from, offline.

| # | Layer | Choice |
|---|---|---|
| S1–S4, S6–S8 | As in [v2](stack-decisions-v2.md) | Unchanged |
| S9–S12 | As in [v3](stack-decisions-v3.md) | Unchanged |
| S5, S13–S15 | As in [v4](stack-decisions-v4.md) | Unchanged |
| S16 | Baseline test-suite seeds | **The TypeScript baselines' jest toolchain at their pinned lockfiles' versions, in pnpm's store** (`pnpm seed:baseline-tests`). **The anthropic-sdk-python suite's `docstring-parser` 0.17.0 and `inline-snapshot` 0.32.5**, with that package's dependencies, in the wheelhouse (`pnpm seed:python`). **The Go baselines' modules at their pinned `go.sum`**, in the Go module cache (`pnpm seed:go`). |

---

## Why S16

- **Where the versions come from.** Every version is one a pinned file names. No version is the newest in range.
  - **TypeScript.** Each TS parity baseline's `reference.json` pins its lockfile and `jest.config.ts` at the
    baseline's own commit:
    - `yarn.lock` for anthropic 0.85.0 and isaacus;
    - `pnpm-lock.yaml` for hypeman and grid.

    The lockfiles resolve:
    - `@swc/core` 1.4.16, `@swc/jest` 0.2.36, `jest` 29.7.0, `@types/jest` 29.5.11, `@types/node` 20.19.11 (anthropic's
      `yarn.lock` also resolves `@types/node@*` to 20.10.5), `typescript` 5.8.3, `ts-node` 10.7.0, `tsconfig-paths`
      4.2.0, `tslib` 2.8.1 and `iconv-lite` 0.6.3;
    - `ts-jest` 29.4.6 (hypeman, grid) or 29.1.1 (anthropic);
    - for hypeman, also `dockerode` 4.0.10, `tar-stream` 3.1.8, `ws` 8.18.3, `@types/dockerode` 4.0.1,
      `@types/tar-stream` 3.1.4 and `@types/ws` 8.18.1.
  - **Python.** The versions and hashes are anthropic-sdk-python's `uv.lock` at 40155da, which is pinned. Its
    `requirements-dev.lock` names inline-snapshot 0.31.1 and rich 14.2.0. `uv.lock` is used because it carries the
    hashes.
- **What is left out.** The seed installs a pruned `package.json` in a scratch directory outside the repository:
  - the baseline's runtime dependencies;
  - the devDependencies the jest toolchain needs (`tools/seeds/typescript-baseline-tests.json`);
  - the `@types` package of each runtime dependency.

  Linters, formatters, `publint`, `@arethetypeswrong/cli` and the `tsc-multi` GitHub tarball are not installed.
  - anthropic 0.85.0 pins no `package.json`, so the manifest gives its specifiers. Each one is a key of its pinned
    `yarn.lock`. That they are the repository's own is UNCONFIRMED.
  - Its manifest also carries `minimatch: ^9.0.5` from the published 0.85.0 `package.json` (`pnpm.overrides`).
  - Its tests also import `zod`, `@modelcontextprotocol/sdk` and `deep-object-diff`. These are seeded at the locked
    versions under the D106 amendment: 1.24.2 for the MCP SDK, 1.1.9 for deep-object-diff, and 4.1.11 and 4.1.13
    for zod.
- **How pnpm keeps the pinned versions.**
  - A pnpm lockfile is copied as it is. pnpm keeps each version the lockfile names for a specifier that did not
    change.
  - A `yarn.lock` goes through `pnpm import`.
  - Either way the seed resolves first, writing only the lockfile (`pnpm install --lockfile-only`, or the import).
    It then compares every resolved `name@version` with the pinned lockfile and refuses if any floated, before
    anything is fetched into the store. Only after that does it install, `--frozen-lockfile`.
- **The scratch install follows the workspace's rules.** It copies the supply-chain block of `pnpm-workspace.yaml`
  (`minimumReleaseAge`, `trustPolicy`, `trustPolicyExclude`, `blockExoticSubdeps`).
  - The baseline's `pnpm.overrides` move into the scratch workspace file, where pnpm 11 reads its settings. Whether pnpm 11 still reads the `package.json` field is UNCONFIRMED.
  - The install script of `@swc/core` is denied (`allowBuilds: false`) and every install runs with
    `--ignore-scripts`. swc's native binding comes as optional platform packages (`@swc/core-<platform>`).
  - `supportedArchitectures` adds Linux x64 glibc to the current machine, so a Windows seed also holds the binary CI's
    Linux runner loads.
- **Status on 2026-12-04.**
  - **The trust exception.** The trust policy refused `undici-types@6.21.0`, and the user exempted it for the seed's
    scratch install only. It is the manifest's `trustPolicyExclude` (D106 amendment).
  - **Seeded.** anthropic, isaacus and hypeman are seeded, with `@swc/core-linux-x64-gnu` 1.4.16 beside the
    Windows binary.
  - **Not seeded: grid.** pnpm refuses its pinned lockfile's `tsc-multi@1.1.9` entry
    (`ERR_PNPM_MISSING_TARBALL_INTEGRITY`: a GitHub tarball with no integrity field). This happens even though the
    pruned manifest does not install it. That needs the user's call. grid is re-owned to phase 3 (D107).
- **Go.** The Go module cache (`pnpm seed:go`, `.cache/gomod`) also holds the modules the three Go parity baselines'
  own tests build with: hypeman-go, OneBusAway Go and anthropic-sdk-go (D106 amendment).
  - The versions come only from each baseline's pinned `go.mod` and `go.sum`. `go mod download` runs in a scratch copy
    of the pinned tree, so every module is checked against that `go.sum`.
  - The key adds those files' pinned hashes.
  - Offline, a baseline builds with the seed's own environment, `GOENV=off` and `GOTOOLCHAIN=local`. That
    environment is the file-URL `GOPROXY`, `GOSUMDB=off`, `GOFLAGS=-mod=mod` and `GOWORK=off`.
  - Verified on 2026-12-04 with a dead HTTP proxy:
    - `go mod download` and `go test -run '^$' ./...` pass for all three baselines;
    - `go vet ./...` passes for hypeman-go and anthropic-sdk-go;
    - OneBusAway's `go vet` reports its own test file's repeated `json:"-"` tags
      (`internal/apijson/json_test.go:116`, `:121`). That is a vet finding in the baseline, not a missing module.
- **nox (Python type-check gate).** The wheelhouse also holds `nox` 2025.11.12 and its dependencies (D106 amendment,
  2026-12-05), so `noxfile.py` is type-checked with nox installed, as the pins do.
  - The versions are lumaai-python's pinned `requirements-dev.lock` (`6360134a`, pinned with
    `pnpm reference:fetch lumaai-python-6360134a`): argcomplete 3.6.3, colorlog 6.10.1, dependency-groups 1.3.1,
    humanize 4.13.0, virtualenv 20.35.4, distlib 0.4.0, filelock 3.19.1 and platformdirs 4.4.0.
  - The hashes come from PyPI's JSON metadata, one lookup per seeded package at that exact version, plus two unused lookups (attrs 25.4.0 and
    packaging 25.0). Each seeded wheel is a pure-Python wheel,
    and `--require-hashes` checks every download against it.
  - attrs 26.1.0, tomli 2.5.0, packaging 25.0 and typing-extensions 4.15.0 stay as pinned: they satisfy nox's and
    virtualenv's requirements. importlib-metadata and zipp are not added, since nothing seeded requires them.
- **How a suite installs offline.** `planBaselineTestInstall(root, baseline, scratch, true)` writes the same three
  files into an empty scratch directory outside the repository. It then resolves and installs:
  - yarn baselines: `pnpm import` with `pnpm_config_offline=true` in its environment, because `pnpm import` takes no
    `--offline` flag;
  - pnpm baselines: `pnpm install --lockfile-only --ignore-scripts --offline`;
  - every baseline: `pnpm install --frozen-lockfile --ignore-scripts --offline`.
  - pnpm's store and metadata cache are the ones the environment names (`pnpm_config_store_dir`,
    `pnpm_config_cache_dir`), as for the SDK seed.
  - A miss names the fetch command and `pnpm seed:baseline-tests` (`baselineMissHint`).
- **Cache keys.**
  - The TypeScript seed's key is `buildBaselineSeedKey`. It hashes the manifest, each baseline's lockfile and
    `package.json` pins, and the runner's OS and architecture.
  - The wheelhouse key changes with its pin list, as before, so CI re-seeds it.
  - The parity-sources and reference caches are keyed by the `reference.json` files that gained the new pins, so
    they re-fetch.
  - **Note, 2026-12-05 (M7, the TypeScript suite route).** CI now restores the TypeScript seed:
    `setup-toolchains` with `baseline-tests: 'true'`, which the parity job uses, caches pnpm's store and metadata
    cache in their own directories (`.cache/pnpm-baseline-tests/`, apart from the workspace store `setup-node`
    caches) under `baseline-tests-<buildBaselineSeedKey>`, and runs `pnpm seed:baseline-tests` on a miss. The
    key now covers the seeded baselines only: a manifest entry marked `unseededBaselines` (grid, D107) is skipped by the seed
    and the key, so a miss no longer fails on grid's refused lockfile.
