---
title: Release 0.1 tasks (v1): tasks 1100-1180, the npm CLI and the monitor image
version: 1
status: draft awaiting the maintainer's rulings on "Decisions for the maintainer" (2026-12-13)
milestone: release 0.1
---

# Release 0.1 tasks

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section below, on
> [tasks 2](release-0.1-tasks-2-v1.md) (R2 setup, R3 tarball tests, R4 image), [tasks 3](release-0.1-tasks-3-v1.md)
> (R5 workflow, R6/R7 docs and trust) or [tasks 4](release-0.1-tasks-4-v1.md) (the website lane, the R8 launch
> runbook, the acceptance coverage table). Read the [release 0.1 plan](release-0.1-plan-v1.md) once: its decisions R-1 to R-21
> and stages R0-R8 are the spec, and a brief never restates or changes them.

**Goal.** Ship `@stainlex/cli` 0.1.0 to npm as one bundled package and the monitor as a signed amd64 image on GHCR, with
`stainlex monitor setup` for Deno, a release workflow with provenance, and the docs and website moved off "build from
source". Stainlex is the open-source SDK generator with the full functionality of Stainless and native `stainless.yml`
migration.

**Spec.** The [release 0.1 plan](release-0.1-plan-v1.md) (R-1 to R-21, R0-R8); [F39](../../02-spec/f39-publishing.md)
for the npm rules (first publish by hand, idempotent publish); [F48](../../02-spec/f48-stainlex-monitor.md) for the
monitor. A ruling against a recommendation under "Decisions for the maintainer" changes the named briefs before
dispatch. The branch is the release integration branch the controller names, from `main` `67372afc`; lanes stack on it
in `C:/AtoaWorkspace/stainlex/worktrees/release-lane-*`, checked free first. Website tasks run in
`C:/AtoaWorkspace/stainlex/website` from its `origin/main`.

## Global constraints

- **Every M13 and M16 global constraint holds** ([M13 plan](../phase-3/m13-monitor-plan-v1.md) and
  [M16 plan](../phase-3/m16-serverless-runners-plan-v1.md) "Global constraints"): code limits (300 counted lines a file,
  60 a function, complexity 8), code style (`I`-prefixed interfaces in `interfaces/`, enums, typed `DomainException`s,
  detailed JSDoc, no `any`, no inline object types, no `eslint-disable`), placement, ports not globals, diagnostics
  first in F4, wiki and commit rules. This list adds to them.
- **The roadmap binds.** R-1 one bundled package; R-2 Deno only through `monitor setup`; R-3 `0.1.0` on `latest`; R-4
  GHCR `ghcr.io/balaji-buildx/stainlex-monitor`; R-5 no obfuscation; R-8 Prism bundled, else the `SCARF_ANALYTICS`
  guard; R-9 release-please; R-10 provenance, SBOM, cosign and `SHA256SUMS`; R-11 Linux CI plus Windows pre-push;
  R-12 amd64 only; R-13 freshness healthcheck; R-14 the `matchesSchema` line and the six logos; R-15 draft Release
  first, published last; R-16 `feat` → minor, `fix` → patch before 1.0; R-17 the GHCR image public at launch; R-18
  a full frozen `deno.lock` and `DENO_NO_UPDATE_CHECK=1`; R-19 the locked-down one-time first-publish token; R-20 the
  trusted-publisher window confirmed first; R-21 `monitor setup --platform linux-x64`.
- **P1.** A new option, variable or platform is honoured or refused with a named diagnostic, never ignored:
  `monitor setup` refuses an unpinned platform (`Monitor/DenoPlatformUnsupported`).
- **P3 determinism.** Two bundle builds write the same bytes; the installed CLI writes output byte-identical to the
  repository build for the determinism fixtures (`node tools/compare-determinism.mjs`, exit 0). Tasks that touch the
  pipeline (1101, 1102, 1104) run `node tools/hash-build-output.mjs --out determinism --os before` on the parent and
  `--os after` on theirs, then the compare, recorded in the report.
- **P8, no telemetry.** Network is used only by `monitor setup`, which prints every URL first and sends nothing;
  every Deno child process (the sandbox, setup) runs with `DENO_NO_UPDATE_CHECK=1` (R-18);
  `@scarf/scarf` never reaches a user; no hosted-Stainless name in the tarball outside the detection constant
  (decision D-10).
- **No secrets.** No token in a file, workflow, log or tarball. Publishing uses OIDC; the one-time first-publish token
  (R-19) lives only in the protected `npm-first-publish` Environment and is revoked at R8 1175. The tarball check
  (1107) scans for secret patterns.
- **No real publish in a test.** No spec or implementer runs `npm publish` against the public registry, `docker push`,
  `cosign sign` or a release workflow. Specs use the F39 fake registry (`test/support/fake-npm-registry.mts`),
  `--dry-run`, and `LoopbackOnlyHttpRequester` with `NodeScriptedServer`.
- **Local fakes only; the network rule.** Builds and specs read no network. The only network is (a) the seed commands
  (`pnpm seed:deno`, `pnpm seed:release-install`, 1120) by pinned version and hash; (b) spikes 1110 and 1140, if the
  maintainer approves decision D-14; (c) `docker build` and the release workflow on GitHub.
- **Windows and Linux.** Every spec passes on both. The tarball spec runs on Windows through the pre-push gate and on
  Linux in CI (R-11). Paths through `node:path`; product code never runs a shell; bash only in workflows and the image.
- **No new runtime dependency.** The published package's dependencies are packages already in `pnpm-lock.yaml`, at its
  resolved versions. The release workflow's actions are pinned by full commit SHA, looked up at implementation time from
  each action's release, with the version as a comment, as `ci.yml` does. Never invent a SHA.
- **Never invent a tool fact.** A registry, GHCR, cosign or release-please behaviour cites raw 13 (spike 1140) or is
  written UNCONFIRMED in the file, as `release-action.yml` does.
- **Every task leaves the repository green**: `pnpm check` passes at its commit, `python tools/verify-wiki.py` too for
  wiki edits. Implementers run the affected specs, ESLint on changed files and one `pnpm typecheck`; the controller
  runs the full gate.
- **Commits.** One local commit per task with the exact message given, no trailers; never `--no-verify`, never
  `git stash`; only the controller pushes, on the maintainer's say-so.

## Review focus

Each failure mode is pinned by a named test; a reviewer checks the test exists and fails without the fix.
1. **An asset or writable path works in the checkout and fails installed.** `it('ships every asset path the CLI
   reads')` (1104); `it('writes conformance builds under the cache directory, never the package')` (1102);
   `release-tarball` `it('writes a GitHub workflow and an aws-lambda bundle')` (1123).
2. **The installed CLI's output drifts from the repository build.** `it('builds the TypeScript fixture byte-identical
   to the repository build')` (1122); `it('writes the same bundle bytes twice')` (1104).
3. **Two version sources disagree, or a spec breaks at the bump.** `it('reports stainlexVersion as the generator
   version')` (1101); `it('keeps the manifest version equal to stainlexVersion')` (1145).
4. **A network call or analytics reaches the user's path or a spec.** `it('never installs @scarf/scarf')` (1106);
   `it('fetches nothing when Deno is already set up')` (1114); `it('installs the tarball with npm into an empty project,
   offline')` (1122).
5. **Something other than the audited tarball is published, or a tampered Deno is trusted.** `it('packs the tarball
   once and hands the same file to every later job')` and `it('gives each job only the permissions it needs')` (1141);
   `it('refuses a download whose sha256 differs and writes no marker')` and `it('runs deno cache against the frozen
   pinned lock')` (1114).

## Decisions for the maintainer

Found in the code; the roadmap does not settle them. Each brief is written to the recommendation. Rows the maintainer
ruled on 2026-12-13 say so and name the roadmap decision (R-15 to R-21) that now binds.

| # | Question | Recommendation |
|---|---|---|
| D-1 | R1.2 asks for "one asset-root resolver". `apps/action/tools/ship-assets.mjs`'s `createAssetTreePlugin` already rewrites each workspace module's `import.meta.url` to its copy under `dist/tree/`, so every `../../` path works bundled with no package change | **Reuse the plugin** (1103, 1104); the bundle and the checkout share it by construction. A resolver module would touch about 14 modules for the same result |
| D-2 | `apps/cli/package.json` holds `workspace:*` dependencies and the tsc build `dist/main.js` that e2e and `hash-build-output.mjs` run | **Publish from a generated staging directory**, `apps/cli/release/` (git-ignored), with its own `package.json`; the workspace manifest stays `private`. Bin `dist/stainlex.mjs` |
| D-3 | R1.5's pinned list misses packages `stainlex build` resolves from its own install: `ts-jest`, `@types/jest`, `@types/node`, `@types/ws`, `ws`, `standardwebhooks` (the action's `checkToolchainPackages`). Prettier runs in-process and bundles; ruff and tree-sitter WASM ship as side assets in the action | **Dependencies = `checkToolchainPackages`** (minus Prism once bundled) at their `pnpm-lock.yaml` versions; TypeScript also serves as an external library; ruff and tree-sitter ship as side assets, as the action does |
| D-4 | Exact top-level pins still let transitive versions float | **Ship `npm-shrinkwrap.json`**, built from `pnpm-lock.yaml` by the action's existing `buildToolchainProject` (1105) and listed in `files` (npm's always-included list does not name it), so npm users install the tested tree; the README says pnpm and yarn ignore it |
| D-5 | R1.4 says the version is "stamped into the bundle at build time"; the CLI also runs unbundled (`dist/main.js`, specs) | **A source constant** `stainlexVersion` in `@stainlex/core`, kept by release-please's `extra-files` marker; main stays `0.0.0` until the first release PR bumps it to `0.1.0`. The bump rule is **ruled: R-16** (`bump-minor-pre-major` only). release-please's own `version.txt` and manifest are bookkeeping that product code never reads; 1145 asserts both equal the constant |
| D-6 | Setup and conformance need a writable root; today's DENO_DIR default is cwd-relative `.cache/deno-dir` | **`STAINLEX_CACHE_DIR`**, else `%LOCALAPPDATA%\stainlex` (Windows), `~/Library/Caches/stainlex` (macOS), `$XDG_CACHE_HOME/stainlex` or `~/.cache/stainlex` (others). DENO_DIR defaults to `<cache>/deno-dir`; conformance builds go to `<cache>/conformance/.fixtures`; e2e sets the variable to scratch |
| D-7 | R2 calls the libraries "URLs and sha256 values"; they are `npm:` specifiers with sha512 integrity that `deno cache` fetches from the npm registry. R3 needs both downloads served locally | **Two download settings**: `STAINLEX_DENO_RELEASE_URL` (the Deno release base) and `NPM_CONFIG_REGISTRY` passed to `deno cache`, documented as mirror settings. Every package's integrity is **ruled: R-18** (a full frozen `deno.lock` in the pins), so a mirror cannot swap a tarball |
| D-8 | `monitor bundle --target aws-lambda` with scripts needs a Linux Deno; setup fetches the host's | **Ruled: R-21.** Task 1116 adds `monitor setup --platform linux-x64` |
| D-9 | R-13 says "state file fresh"; the daemon writes state only after a run, so an hourly check leaves it an hour old | **A health file** `<state dir>/daemon-health.json` (`writtenAt`, `staleAfter`) written every pass (passes are at most 60 s apart) and before each run; `staleAfter` = now + min(2 x shortest schedule, 5 min), plus the run's worst case before a run. The image's `HEALTHCHECK` runs `docker/monitor/healthcheck.mjs`; no new CLI command |
| D-10 | R7 runs the hosted-name guard on the tarball, but the bundle inlines `packages/repo/src/constants/hosted-stainless-identifiers.constant.ts`, which adopt and migrate need | **Scan every tarball file but `dist/stainlex.mjs` with `--sdk-output`; in the bundle, allow each identifier only as often as that constant contributes** (1107) |
| D-11 | R4 lists a sha-checked `deno` stage and a `seed` stage running `monitor setup`, which already downloads and checks Deno. The build context becomes `docker/monitor/` | **One seed stage**; remove the root `.dockerignore`; `compose.example.yml` pulls `:0.1` |
| D-12 | R-14 names the CLI line; the same garble is in `monitor explain` (its summary and evidence, quoted in the blog) and the HTML report. JUnit and Slack already special-case it | **Fix the CLI, explain and HTML**, through one text function shared by the plain-text renderers (1150) |
| D-13 | `npm publish --provenance` needs a cloud CI runner (npm's provenance docs), so a by-hand first publish from a laptop cannot carry provenance, against R-10 "full for 0.1.0" | **Ruled: R-19 and R-20.** The first publish runs in `release.yml` with a granular token scoped to the `@stainlex` org, "Bypass 2FA" on, 1-day expiry, held only by the protected `npm-first-publish` Environment (required reviewer), used only by the npm job and revoked at once (1174-1175). Whether an org-scoped token covers a package created later, and whether a trusted publisher lapses after about 2 days without an OIDC publish, are for 1140 |
| D-14 | Spikes 1110 (observe Deno's download redirects and `deno cache` against a local registry) and 1140 (read the tool docs) need read-only network | **Approve both**, recorded with URLs and dates, as S-10 was for M16 |
| D-15 | Who creates the GitHub Release, and when it becomes public | **Ruled: R-15.** release-please creates the plain `v0.1.0` tag and a **draft** Release with the changelog (`draft: true`, `force-tag-creation: true`, `include-component-in-tag: false`); `release.yml` attaches the tarball and `SHA256SUMS` and un-drafts it only after the npm and image jobs succeed (1144) |
| D-16 | `SECURITY.md` needs a private channel | **GitHub private vulnerability reporting**, enabled when the repo goes public; no personal address |
| D-17 | R1's "stated size budget" has no number | **Measure in 1107**; budget = measured x 1.25, rounded up to the MB, as a constant beside the check |

## Task index

| Task | Stage | Size | What |
|---|---|---|---|
| R0.1-R0.5 | R0 | — | Maintainer prerequisites (below) |
| 1100 | R1 spike | S | Does Prism 5.16.0 bundle with esbuild and run? |
| 1101 | R1 | M | One version constant, `stainlexVersion` |
| 1102 | R1 | M | The cache directory; conformance builds leave the package |
| 1103 | R1 | S | `ship-assets.mjs` shared by the action and the CLI |
| 1104 | R1 | M | The CLI bundle, `dist/stainlex.mjs` and its assets |
| 1105 | R1 | M | The publish manifest and `npm-shrinkwrap.json` |
| 1106 | R1 | M | Prism bundled (or the `SCARF_ANALYTICS` fallback) |
| 1107 | R1 | M | `pnpm pack:cli`: the tarball, its budget and its scans |
| 1108 | R1 | S | The npm README, `apps/cli/README.md` |
| 1110-1116 | R2 | — | `stainlex monitor setup`, `--platform` ([tasks 2](release-0.1-tasks-2-v1.md)) |
| 1120-1123 | R3 | — | The tarball install spec ([tasks 2](release-0.1-tasks-2-v1.md)) |
| 1130-1134 | R4 | — | The monitor image ([tasks 2](release-0.1-tasks-2-v1.md)) |
| 1140-1145 | R5 | — | Release workflow and changelog ([tasks 3](release-0.1-tasks-3-v1.md)) |
| 1150-1156 | R6/R7 | — | The R-14 fix, docs, names, trust, the gate ([tasks 3](release-0.1-tasks-3-v1.md)) |
| 1160-1164 | website | — | The website lane ([tasks 4](release-0.1-tasks-4-v1.md)) |
| 1170-1180 | R8 | — | The launch runbook ([tasks 4](release-0.1-tasks-4-v1.md)) |

**Order and lanes.**
- **Start at once, no R1 dependency** (one side lane, serialised by the controller): 1100, 1101, 1102, 1108; 1110,
  1111, 1112; 1130, 1131; 1140; 1150, 1153; the website lane's 1160 and 1161 (prepared, not deployed).
- **R1, the critical path:** 1101 and 1102 → 1103 → 1104 → 1105 → 1106 (also after 1100) → 1107.
- **After 1107, three lanes**, one worktree each:
  - **Setup and tarball (R2 → R3):** 1113 (after 1102) → 1114 → 1115 → 1116 → 1120 → 1121 → 1122 → 1123.
  - **Image (R4):** 1132 (after 1115 and 1131) → 1133 → 1134. R4 depends on R2's `monitor setup`, so this lane
    starts its Dockerfile only once 1115 has merged; 1130 and 1131 run earlier in the side lane.
  - **Workflow and docs (R5, R6/R7):** 1141 → 1142 → 1143 (after 1134) → 1144 → 1145; 1151, 1152 (after 1115),
    1154 (after the names ruling), 1155.
- **Close:** 1156 after every repository task; then the website lane's 1162-1164 and the R8 runbook.
- **Merge hot spots.** `ci.yml` (1123's shard, 1141's `workflow_call`): 1123 first, since 1141 depends on it. `EnvService` (1102, then 1113).
  `monitor-command.service.ts` (1115 only). The F4 table (1112 only).

**Estimate.** 27-39 agent hours for 43 tasks plus the runbook. The roadmap's "about 25" counted stages' parts; these
are right-sized, each with its own test cycle.

---

## R0. Prerequisites (maintainer checklist)

- [x] **R0.1 The name.** Done 2026-12-14: USPTO and EUIPO clean, India not searched (D140). Run the quick trademark search (USPTO, EUIPO, the Indian IP office) and send the result; the
  controller records D140 in the [phase 3 decision log](../../06-decisions/decision-log-phase-3.md), closing D10 (R-7).
  Blocks only on a conflict.
- [ ] **R0.2 The repo goes public** on publishing day (R8 1171), not before.
- [x] **R0.3 The npm org** (done 2026-12-14: a second owner added and recovery codes saved offline) `stainlex`: add a second owner or record 2FA recovery codes offline.
- [ ] **R0.4 GHCR:** nothing to set up before launch; `release.yml` uses `GITHUB_TOKEN` with `packages: write`, and
  the package is made public at R8 1176 (R-17).
- [ ] **R0.6 The protected Environment.** Created 2026-12-14 without a reviewer (a private repo on the free plan refuses one); add the maintainer as required reviewer at 1171, before 1174. Create the GitHub Environment `npm-first-publish` with the maintainer as
  required reviewer and no secret yet (R-19; the token is added at R8 1174).
- [x] **R0.5 Rule the open decisions above** (2026-12-14: D-1 to D-17 and the spike network accepted as built and gated by 1156) (those not marked ruled), and approve or refuse D-14's network for spikes 1110 and 1140.

## R1. One bundled CLI package (1100-1108)

### Task 1100: spike, Prism bundles (S)
- **Question.** Does `@stoplight/prism-cli` 5.16.0 (`dist/index.js`) bundle with esbuild 0.28.2 (`platform: node`,
  `format: cjs`, `target: node24`) into one file that serves `mock` for the basic conformance fixture's spec, and does
  the bundle contain or require `@scarf/scarf`?
- **Do.** A throwaway script under `.cache/spike-1100/` (never committed): bundle, start it with `node` on a loopback
  port against `packages/conformance/fixtures/basic/`'s spec, request
  one path, and list dynamic `require`s esbuild left unresolved (pino transports, yargs command dirs).
- **Pass.** It answers the request and the metafile has no `@scarf/scarf` input; record the bundle's size.
- **Fallback.** R-8's fallback: Prism stays an exact-pinned dependency and `PrismMockServer` spawns it with
  `SCARF_ANALYTICS=false` (1106's fallback branch).
- **Files.** A dated note on [F35](../../02-spec/f35-tests-and-mock-server-status.md) with the command and outcome.
  **Commit:** `docs(wiki): Prism bundled with esbuild, observed (R1)`. **Depends on:** —. **Produces:** 1106's branch.

### Task 1101: one version constant (M)
- **Files.** `packages/core/src/constants/stainlex-version.constant.ts` (create): `export const stainlexVersion =
  '0.0.0'; // x-release-please-version`; `packages/core/src/index.ts` (export); `packages/core/src/core.module.ts`
  (`generatorVersion: stainlexVersion`; `readGeneratorVersion` and any import it orphans removed);
  `apps/action/tools/ship-assets.mjs` (`packages/core/package.json` leaves `shippedWorkspacePaths`) and
  `apps/action/src/services/bundle-action.spec.ts` (its shipped list); the four
  `test/fixtures/runscope/*/expected/runscope-import-report.md` (`stainlex __STAINLEX_VERSION__`, the slot name
  `monitor init` already fills) and the spec support that compares them (`runscope-import-pipeline.spec-support.ts`,
  `test/e2e/f48-acceptance.e2e.spec.ts`), substituting `stainlexVersion`; every spec passing `generatorVersion:
  '0.0.0'` (`grep -rn "generatorVersion: '0.0.0'"`: `test/e2e/f48-acceptance-3.e2e.spec.ts`,
  `f48-acceptance-7.e2e.spec.ts`, `m6-f37-sdk-repository.ts`,
  `monitor.module.spec.ts`, `runscope-import-real-shapes.spec.ts`, `runscope-import-runs.spec.ts`,
  `python-client-sent-headers.spec.ts`, `cli-program.monitor-import/-run/-serve.spec.ts`) imports `stainlexVersion`.
- **Behaviour.** `--version`, the generated headers, the monitor user agent, the import report and `monitor init`'s
  `npx --yes @stainlex/cli@<version>` all read the constant; output bytes unchanged while it is `0.0.0`.
- **Tests.** `it('reports stainlexVersion as the generator version')` (`core.module.spec.ts`); the moved assertions;
  the determinism compare. **Do:** set the constant to `0.1.0` locally, run `pnpm test` and the `rest` e2e shard, fix
  what fails, restore `0.0.0`; list the fixes in the report.
- **Commit:** `refactor(core): one version constant for the CLI, the headers and the monitor (R1)`.
  **Depends on:** —. **Produces:** `stainlexVersion` for 1105, 1145.

### Task 1102: the cache directory; conformance builds leave the package (M)
- **Files.** `packages/core/src/services/env.service.ts`: `resolveCacheDirectory(): string` (D-6; reads
  `STAINLEX_CACHE_DIR`, `LOCALAPPDATA`, `XDG_CACHE_HOME`; `os.homedir()` and `process.platform` for the defaults);
  `apps/cli/src/main.ts` (passes `conformanceDirectories` with `builtFixturesDirectory: join(cache, 'conformance',
  '.fixtures')` to `createStainlexCore`); `test/e2e/e2e-support.ts` (`runCli`, `runJson`, `runBin` set
  `STAINLEX_CACHE_DIR` to the suite's scratch); `test/e2e/m2a-conformance.e2e.spec.ts` and `m4-python-skeleton` (read
  the built fixtures there); the `packages/conformance/.fixtures` lines of `conformance-paths.constant.ts` keep the
  default for in-process callers.
- **Behaviour.** No CLI command writes under its own package; a second conformance run reuses the cache as the shared
  directory did (D78).
- **Tests.** `it('resolves STAINLEX_CACHE_DIR before the platform default')`, `it('uses LOCALAPPDATA on win32 and
  XDG_CACHE_HOME else ~/.cache on linux')` (`env.service.spec.ts`); `it('writes conformance builds under the cache
  directory, never the package')` (`cli-program.conformance.spec.ts`); the m2a and m4 e2e files.
- **Commit:** `feat(core): a cache directory for writable state, and conformance builds in it (R1)`.
  **Depends on:** —. **Produces:** `resolveCacheDirectory` for 1113, 1114.

### Task 1103: `ship-assets.mjs` shared (S)
- **Files.** `apps/action/tools/ship-assets.mjs` moved to `tools/lib/ship-assets.mjs` (`git mv`); its
  `copyWorkspaceAssets(repositoryRoot, outDirectory, workspacePaths: readonly string[])` takes the list;
  `apps/action/tools/bundle-action.mjs` passes `actionWorkspacePaths` (today's list, renamed); `bundle-action.spec.ts`
  imports the new path.
- **Behaviour.** The action's `dist/` is byte-identical to before.
- **Tests.** The `bundle-action.spec.ts` suite unchanged in its assertions; `it('ships only the paths it is given')`
  (`tools/ship-assets.spec.ts`, a temp tree).
- **Commit:** `refactor(action): share the asset shipping with the CLI bundle (R1)`. **Depends on:** 1101.

### Task 1104: the CLI bundle (M)
- **Files.** `apps/cli/src/constants/release-package.constant.ts` (create; `releasePackageName = '@stainlex/cli'`,
  `releaseBinName`, `releaseDependencyNames`: D-3's names, the one list the bundle's externals and 1105's manifest
  both read); `apps/cli/tools/bundle-cli.mjs` (create; exports `buildCliBundle(outDirectory: string, externals:
  readonly string[]): Promise<void>`, called with `releaseDependencyNames`, with `bundle-cli.d.mts`): esbuild per R1.1 (`src/main.ts` →
  `<out>/dist/stainlex.mjs`, `conditions: ['source']`, banner `#!/usr/bin/env node` then the action's CommonJS shim,
  `createAssetTreePlugin`), then `copySideAssets`, `copyGrammarFiles` and `copyWorkspaceAssets` with
  `cliWorkspacePaths` = the action's list plus `packages/monitor/sandbox`, `packages/monitor/templates`,
  `packages/monitor-runners/dist/runtime`; `apps/cli/package.json` (`"bundle": "node tools/bundle-cli.mjs"`, dev
  `esbuild` `0.28.2`); `eslint.config.mjs` (`apps/cli/tools/*.mjs` beside the action's entry); `.gitignore`
  (`apps/cli/release/`).
- **Behaviour.** Requires `pnpm build` first (the runners' `dist/runtime`); a missing asset fails the build.
- **Tests.** `apps/cli/src/services/bundle-cli.spec.ts`: `it('writes one dist/stainlex.mjs with a node shebang')`;
  `it('ships every asset path the CLI reads')` (the shim, the four templates, both runtimes, the target runtimes and
  conformance templates, the readers, the WASM files); `it('runs --version and monitor init --target github from the
  bundle')` (in place, against a temp directory); `it('writes the same bundle bytes twice')`.
- **Commit:** `feat(cli): bundle the CLI into one stainlex.mjs with its assets (R1)`. **Depends on:** 1103.
  **Produces:** `buildCliBundle` for 1107.

### Task 1105: the publish manifest and shrinkwrap (M)
- **Files.** `apps/cli/tools/release-manifest.mjs` (create; exports `buildReleaseManifest(repositoryRoot: string):
  IReleaseManifest`, the interface `{ packageJson, shrinkwrap }` in `release-manifest.d.mts`): R1.6's fields with `version: stainlexVersion`, `bin: { stainlex:
  './dist/stainlex.mjs' }`, `engines.node: '>=24.18'`, `repository`/`homepage`/`bugs` on
  `github.com/balaji-buildx/stainlex` (exact case, as provenance requires), `files: ['dist/', 'LICENSE',
  'LICENSE-EXCEPTION', 'README.md', 'npm-shrinkwrap.json']`, `publishConfig.provenance: true`; `dependencies` from
  `releaseDependencyNames` (1104); `apps/action/tools/toolchain-lockfile.mjs` (`buildToolchainProject(repositoryRoot,
  options: IToolchainProjectOptions)`, options `name`, `version`, `isPrivate`, `packageNames`, typed in
  `toolchain-lockfile.d.mts` with the `IToolchainProject` return; the action passes today's name, `0.0.0`, private and
  `checkToolchainPackages`); `release-package.constant.ts` (keywords).
- **Tests.** `apps/cli/src/services/release-manifest.spec.ts`: `it('takes the version from stainlexVersion')`;
  `it('pins each dependency to the version pnpm-lock.yaml resolves')`; `it('names no workspace package')`;
  `it('lists only dist, the licences, the README and the shrinkwrap in files')`; `it('roots the shrinkwrap at
  @stainlex/cli and stainlexVersion')`; `it('writes a shrinkwrap that resolves every dependency to its locked
  integrity')`; the action's toolchain spec unchanged.
- **Commit:** `feat(cli): the @stainlex/cli publish manifest and shrinkwrap (R1)`. **Depends on:** 1101, 1104.

### Task 1106: Prism bundled, or the guard (M)
- **Files (1100 passed).** `apps/cli/tools/bundle-cli.mjs` (a second entry: Prism to `dist/prism/prism.cjs`);
  `packages/mock-server/src/services/prism.mock-server.ts` (`resolvePrismBin` tries the shipped copy first, on
  `resolveGrammarWasmPath`'s pattern in `tree-sitter.merge-grammar.ts`); `release-manifest.mjs` drops Prism.
- **Files (fallback).** `prism.mock-server.ts` (the launch environment gains `SCARF_ANALYTICS: 'false'`);
  `apps/cli/README.md` (the note).
- **Tests.** `it('never installs @scarf/scarf')` (the shrinkwrap has no `node_modules/@scarf/scarf`; fallback branch:
  `it('starts Prism with SCARF_ANALYTICS=false')`); `it('starts Prism from the shipped copy when the bundle has one')`;
  `packages/core/src/services/prism-launch.acceptance.spec.ts` unchanged.
- **Commit:** `feat(mock-server): bundle Prism so its analytics never install (R1)`. **Depends on:** 1100, 1105.

### Task 1107: `pnpm pack:cli` and its checks (M)
- **Files.** `apps/cli/tools/pack-cli.mjs` (create; exports `packCli(outDirectory: string): Promise<IPackedCli>`,
  `IPackedCli` in `pack-cli.d.mts`: `tarballPath`, `packageDirectory`, `sizeBytes`, `integrity`): bundle, manifest,
  shrinkwrap, `LICENSE`, `LICENSE-EXCEPTION`, `README.md` into `apps/cli/release/`, then `npm pack` there;
  `apps/cli/tools/tarball-checks.mjs` (`checkTarball(tarballPath): readonly string[]`, the problems): the size budget
  (D-17, `cliTarballBudgetBytes`), no `src/`, `*.spec.*`, `.cache`, `.fixtures`, `.env*`, test fixtures outside the
  shipped set, the secret patterns of `tools/check-no-hosted-stainless.mjs`'s family plus `npm_`, `ghp_`, `AKIA`,
  `xox[bp]-`, `hooks.slack.com/services/`, and D-10's hosted-name rule; root `package.json` (`"pack:cli"`).
- **Tests.** `apps/cli/src/services/pack-cli.spec.ts`: `it('packs one tarball under the size budget')`; `it('packs no
  src, spec, cache or fixture-build file')`; `it('finds no secret pattern in the tarball')`; `it('finds hosted-Stainless
  names only where the detection constant puts them')`; `it('packs npm-shrinkwrap.json')`; `it('passes npm publish
  --dry-run against the fake registry')`; `it('fails on a planted secret')` (a fixture tarball). UNCONFIRMED: that
  `--dry-run` with `publishConfig.provenance: true` passes off CI; fallback: the spec's dry run adds
  `--provenance=false`, and 1173's dry run on GitHub covers provenance.
- **Commit:** `feat(cli): pack the release tarball and check it (R1)`. **Depends on:** 1106. **Produces:** the tarball
  every later stage uses.

### Task 1108: the npm README (S)
- **Files.** `apps/cli/README.md` (create): absolute `https://github.com/balaji-buildx/stainlex` links; install
  (`npm i -g @stainlex/cli`, `npx @stainlex/cli`), Node 24.18+; the five commands (`init`, `lint`, `build`, `migrate`,
  `adopt`); the monitor quick start (`monitor import runscope`, `generate`, `run`, `init --target github`; 1115 adds
  `setup`); the image; that npm installs the shipped `npm-shrinkwrap.json` while pnpm and yarn ignore it; the licence
  and the generated-output exception; no telemetry.
- **Tests.** `it('links only absolute URLs')`, `it('names only commands the CLI registers')`
  (`apps/cli/src/services/cli-readme.spec.ts`, against `CliProgramService`'s command list).
- **Commit:** `docs(cli): the npm README (R1)`. **Depends on:** —.
