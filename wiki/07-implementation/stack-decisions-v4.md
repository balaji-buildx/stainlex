---
title: Stack decisions v4
version: 4
status: S5 amended and S13–S15 settled after M6 (2026-11-28, task 598) — adds the repo-workflow stack to stack decisions v3
---

# Stack decisions v4

These are the technology choices for **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration. Version 4 records what the M6 repo workflow
([M6 design](phase-2/m6-design-v1.md), [M6 repo plan](phase-2/m6-repo-plan-v1.md)) settled: the release engine
(S5, amended), the parser behind the AST merge, the registry fakes, and the action's bundler.

**Changes from [v3](stack-decisions-v3.md):**
- S1–S4 and S6–S8 are unchanged and carried by reference from [v2](stack-decisions-v2.md). S9–S12 are unchanged and
  carried by reference from [v3](stack-decisions-v3.md). Nothing is copied here, so nothing can drift.
- S5 is amended: stainlex keeps release-please's file shapes and conventions but does not depend on release-please.
- S13–S15 are new: web-tree-sitter and its grammars, the in-process registry fakes, and esbuild for the action bundle.
- Every new version below is an exact pin. A bump is a deliberate, diffable event, as for S8 and S10.

| # | Layer | Choice |
|---|---|---|
| S1–S4, S6–S8 | As in [v2](stack-decisions-v2.md) | Unchanged |
| S5 | Release automation in SDK repos | **Amended.** release-please's config, manifest, `extra-files`, branch, title and changelog shapes, written by `@stainlex/release`; **no release-please dependency** |
| S9–S12 | As in [v3](stack-decisions-v3.md) | Unchanged |
| S13 | AST merge parser | **web-tree-sitter 0.27.1** (exact), with **tree-sitter-typescript 0.23.2**, **tree-sitter-python 0.25.0** and **tree-sitter-go 0.25.0**, WASM only |
| S14 | Registry fakes for publish tests | **In-process fakes** for npm, PyPI and the Go module proxy; no new dependency |
| S15 | Bundler for `apps/action` | **esbuild 0.28.2** (exact), a `devDependency` of `apps/action` |

---

## Why each one

- **S5, release-please, amended.** v1 and v2 chose release-please because Stainless-generated repositories already hold
  `release-please-config.json` and `.release-please-manifest.json`, and carrying that state across keeps repo
  adoption unchanged ([repo adoption](../04-migration/repo-adoption.md)). That reason stands; the engine does not.
  - **What is kept.** The files and conventions in [release and publish workflows observed](../03-stainless-reference/release-workflow-observed-v1.md):
    the config and manifest (key order, indentation and trailing newline preserved, so a read then write is
    byte-identical), the `extra-files` rewrite, the `release-please--branches--<branch>--*` branch names, the
    `release: <version>` title, the PR header, and the `CHANGELOG.md` section layout.
  - **What is stainlex's own.** The version rules, the changelog writer, the release PR, the tag and forge release, and
    the action's `release` mode, all in `@stainlex/release` and `apps/action` ([F38](../02-spec/f38-versioning-and-release.md)).
    The action's release workflow keeps the release PR current; stainlex emits no release-please workflow.
  - **Why release-please is not a dependency.** Spike 553 (ON-36, approved in ON-68) installed `release-please@17.11.2`,
    and the install fails under the workspace `trustPolicy` with `ERR_PNPM_TRUST_DOWNGRADE` for
    `@octokit/endpoint@9.0.6` (a 9.x backport published after 10.x gained provenance; there may be more behind it).
    The ruling was to leave `trustPolicy` as it is and drop the dependency. The spike also showed the library's
    versioning and changelog code runs offline, which is why its source is still the reference.
  - **How the source is used.** It is read, not installed: the updaters and rules are pinned at release-please
    commit `ea20bc26` (ON-43), and each rule cites its file there. The changelog oracle is the pinned release
    histories of the reference SDKs alone, so there is no second, live oracle; task 573 records that as the limit.
    Where the pinned source does not settle a behaviour, the page that owns it labels the choice UNCONFIRMED.
- **S13, web-tree-sitter and the grammars.** The AST merge ([F37](../02-spec/f37-custom-code-preservation.md), tasks 560
  to 563) needs a parser that reads TypeScript, Python and Go with positions and an `ERROR` node, and that a user can
  install with no native build. Spike 552 (merged `309d0807`, spike commit `6db2a6fd`) passed.
  - **Versions.** web-tree-sitter 0.27.1 was the newest release at least two weeks old (0.27.2 was inside the seven-day
    `minimumReleaseAge`). It accepts grammar ABI 13 to 15; the three grammars are ABI 14 (TypeScript) and 15 (Python,
    Go), asserted by the spike. A grammar bump must stay inside 13 to 15.
  - **Licences.** web-tree-sitter, the three grammars and the transitive `tree-sitter-javascript` are MIT.
  - **WASM only.** The grammars ship `.wasm` files in their npm tarballs. Each grammar package also has a native
    install script (`node-gyp-build`); `pnpm-workspace.yaml` sets `allowBuilds` to `false` for the four, the same
    restrictive shape as `@scarf/scarf`, and the `tree-sitter` native peer is optional and not installed. Without
    those entries `pnpm install` exits non-zero (`ERR_PNPM_IGNORED_BUILDS`).
  - **Where it lives.** `packages/repo/package.json` pins them. The merge loads the WASM from disk, never the
    network ([P8](../01-principles/principles.md)). The published action ships `web-tree-sitter.wasm` beside
    `dist/main.mjs` and the grammar files under `dist/tree/merge-grammars/` (task 596).
  - **Offsets.** web-tree-sitter reports UTF-16 code-unit offsets, the indices of a JavaScript string, which the
    TypeScript grammar wiring relies on (task 561).
  - **Fallback that was not needed.** A grammar that failed would have been dropped and its language sent straight to
    the conflict PR. None failed.
- **S14, the registry fakes.** Publishing tests ([F39](../02-spec/f39-publishing.md)) run against local fakes, because
  nothing may reach a real registry in a test. Spike 554 (merged `918202ce`) showed three in-process servers satisfy the
  real clients, and task 583 built them in `test/support`.
  - **npm.** A packument GET, a publish PUT and the dist-tag routes satisfy npm 11.19.1's `publish`, `dist-tag add` and
    `view dist-tags`. A repeated version is refused with 403.
  - **PyPI.** A multipart `POST /legacy/` and a PEP 503 `/simple/<project>/` page satisfy uv 0.8.3 `publish`; the wheel
    must be a valid zip because uv reads its metadata. A repeated file name is refused with 400.
  - **Go.** A module proxy tree built from a git tag (`list`, `.info`, `.mod`, `.zip` under `@v/`) satisfies `go get` and
    `go run` on Go 1.27.3 with `GOSUMDB=off`, `GOFLAGS=-mod=mod` and `GOTOOLCHAIN=local`. The spike served it by
    `file://`; task 583 serves it over loopback HTTP so the requests are recorded.
  - **Verdaccio was rejected.** A scratch install of verdaccio 6.11.1 fails the same `trustPolicy`
    (`ERR_PNPM_TRUST_DOWNGRADE` for `pino@9.14.0`, via `@verdaccio/logger@8.1.7`). The fakes need no dependency, and
    they can fail on demand, which a real registry cannot.
- **S15, esbuild.** The action runs from a checkout with no `node_modules`, so `apps/action` bundles to
  `dist/main.mjs` (task 585). esbuild was already in the lockfile, the offline store and `allowBuilds` (as Vite's
  bundler); the user approved it as an exact `devDependency` of `apps/action` on 2026-11-14 (ON-68, after ON-36 held
  tasks 585 to 592). The bundle step is `apps/action/tools/bundle-action.mjs`, and the bundle is deterministic. The
  alternative considered, `pnpm deploy --prod`, was not confirmed.

---

## What the action ships, and what a runner installs

Not a stack choice, but it follows from S13 and S15, so it is recorded here once. The check toolchain a TypeScript SDK
needs (`typescript`, `jest`, `ts-jest`, the `@types` packages, `ws`, `standardwebhooks`, Prism) is not in the bundle.
The action installs it from `dist/check-toolchain/`, a `package.json` and a `package-lock.json` derived offline from
`pnpm-lock.yaml`, with `npm ci --ignore-scripts`, atomically (task 596). That a runner image has npm and can reach the
npm registry is UNCONFIRMED.
