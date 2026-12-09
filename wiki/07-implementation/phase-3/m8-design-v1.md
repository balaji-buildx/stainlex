---
title: M8 design (v1) — evidence and seams
version: 1
status: draft 2026-12-09, awaiting the user's approval
milestone: M8
---

# M8 design

This page describes what milestone M8 of **stainlex** must deliver. Stainlex is the open-source SDK generator with
the full functionality of Stainless and native `stainless.yml` migration. M8 is the first milestone of phase 3
([phase 3 plan](../phase-3-plan-v1.md) §3). It produces the evidence and the seams that M9 (the MCP server, F31) and
M10 (the CLI target, F30) build on. M11 (F47) needs no upstream evidence and runs beside M8.

No F31 or F30 feature is built here beyond two walking skeletons. The observed-page checklists, the exact seam
signatures (their single canonical copy) and the renumber's file list are on the
[M8 design appendix](m8-design-appendix-v1.md). The tasks are on
the [M8 evidence plan](m8-evidence-plan-v1.md) and [tasks 2](m8-evidence-plan-tasks-2-v1.md).

This design rests on the code at `origin/main` `62180c5b`, read file by file on 2026-12-09, and on the two drafts it
feeds: the [M9 MCP design](m9-mcp-design-v1.md) and the [M10 CLI design](m10-cli-design-v1.md). Where those drafts
proposed a shape, M8 adopted it unless the code said otherwise; §6 row 12 lists every change, and both now cite §B.

---

## 1. Decisions already taken

- **D129** (the user, 2026-12-09): F30 and F31 come before the Studio and the language server. The renumber itself
  and the carry-over table are proposed; M8 lands them (task 713).
- **D130** (the user): F47 is added, so the feature count is 47 (task 714).
- **D131** (proposed): F31 owns a minimal local docs index, `packages/docs-index`, on which F45 later builds.
- **D97:** pinned read-only fetches by SHA are allowed. Builds and tests read no network.
- **D103 item 2:** the phase 2 provenance rule ([phase 2 plan](../phase-2-plan-v1.md) Appendix A). §3.2 extends it.
- **The publish ruling** (the user, in the M8 brief): the generated `packages/mcp-server` follows isaacus. It is an
  `extra-files` entry of the root release-please package. `ReleaseConfigService` stays single-package.
- **Process:** at most 8 agents, vitest `--maxWorkers=2`, no push, no PR, no paid CI run without the user's say-so.

---

## 2. Goals and non-goals

**Goals.**
1. Re-check build vs buy for MCP-from-OpenAPI and CLI-from-OpenAPI generators; record the outcome as a D-number.
2. Pin at least three Stainless-generated MCP references and at least three CLI references, each file classified by
   provenance. Fewer than three for a target means stop and ask.
3. Write `mcp-server-output-observed-v1.md` and `cli-output-observed-v1.md`, answering every question on the
   appendix §A checklists, each claim cited to file, line and SHA.
4. Settle every conflict in the phase plan §1.7, every UNCONFIRMED item on F30, F31, `mcp.md` and `cli.md` that the
   pins can settle, and every unknown key in the five real MCP or CLI configs.
5. Land the seams M9 and M10 build on: the SDK model, the config interfaces, the TypeScript sub-package layout, the
   release and npm seams, Deno as a toolchain with offline seeds, the docs index, the Go naming subpath and its
   placement exception, the CLI target scaffold, the two driver protocols and the widened hosted-name guard.
6. Renumber the phases (D129) and count 47 features (D130), behind the key-ownership and phase-gate checks.
7. Two walking skeletons: a `packages/mcp-server` listing two tools over stdio, and a CLI running one command
   against the scripted server through the CLI driver.

**Non-goals.** Every F31 behaviour beyond the skeleton (M9); every F30 behaviour beyond the skeleton (M10); F47
(M11); parity (M12); any CI run (733 prepares, never triggers); any change to TypeScript, Python or Go output when
`mcp_server` and `targets.cli` are absent.

---

## 3. Workstreams

### 3.1 8a — build vs buy (task 700)

Re-score open MCP-from-OpenAPI and CLI-from-OpenAPI generators against the three triggers on
[build vs buy](../../06-decisions/build-vs-buy.md) and M4's fourth (a `stainless.yml` importer with adoption). Each
source gets a retrieval date and an archive link. The outcome is a D-number the controller assigns. Expected: no
trigger fires, because no candidate reads `stainless.yml` or reproduces the observed shape; the task records it
either way.

### 3.2 8b — pinned evidence (tasks 701–705)

**Evidence method.**
1. **Find** (spikes 701, 702). Candidates come from the five real configs, the pinned SDK list and a read-only
   GitHub code search. The search is a carve-out from agent-brain rule 3 (§6 row 1): the query, the date and the
   result count are recorded, and nothing found is used until it is pinned.
2. **Pin** (703, 704). Each kept candidate gets `test/reference/<fixture>/reference.json`, fetched by
   `pnpm reference:fetch` through `test/reference/reference-fetcher.ts`: a tree listing at the commit, the include
   regexes, and a SHA-256 per file. The cache stays git-ignored. Downloaded files are untrusted and never executed.
3. **Classify.** Every pinned file gets a provenance class in the fixture's row on
   [reference SDKs](../../03-stainless-reference/reference-sdks-v1.md): `banner`, `runtime-tier`, `hand-written` or
   `unknown`. Only the first two count.
4. **Observe** (706–709). Claims are cited as `repo path:line@sha7`, paraphrased, never pasted. Five citations per
   page are re-checked at random against the cache and listed in the task report.
5. **Settle** (710, 711). Spec pages get dated notes; versioned pages are never rewritten.

**Reference selection criteria.** A candidate is kept only when all of these hold:
- it is public, and its tree at the pinned commit contains the subpackage (`packages/mcp-server/`) or the CLI layout
  (`cmd/<binary>/`, `pkg/cmd/`, `.goreleaser.yml`);
- its files pass the provenance rule below;
- the release predates any switch away from Stainless's generator (Castiron, for OpenAI since 2026-08-12, never
  counts; [raw 06 §20](../../99-method/raw/06-spec-targets-workflow-research.md) records Lithic's own pipeline);
- **it was not produced by a self-hosted or forked generator.** open-mrp's own config says it generates with
  "sdk-gen forks, not stainlessManaged" (`test/fixtures/config/real/open-mrp-api/stainless.yml:31-36`), so open-mrp
  output is at best a surface-only reference, never a shape source;
- each target's set spans at least two organisations;
- a pairable config (its MD5 equal to the SDK's `config_hash`) is preferred, never required.

**Starting candidates** (the spikes confirm or reject each):
- **MCP:** isaacus-typescript re-pinned at a commit whose tree holds `packages/mcp-server/` (today's `3c85fd30` pin
  lists it only as a release extra-file); grid-js-sdk re-pinned likewise; stainless-api-typescript, Stainless's own
  SDK (raw 06 source STLTS, "MCP baseline"); inboundemail's TypeScript SDK if public. open-mrp: surface only.
- **CLI:** stainless-api-cli, the reference repo the CLI docs name ([cli.md](../../03-stainless-reference/targets/cli.md)),
  mixed with hand-written commands (raw 06 STLCLI). **It is preferred:** grid's CLI cannot build, because grid's Go
  SDK has `production_repo: null` and no module path, so `requireModuleIdentity` refuses it; stainless-v0 pairs
  with `stl` (`binary_name: stl`, `go_sdk_version: v0.30.0`). The others come from 702's search.

**The provenance rule, extended for phase 3.** Appendix A of the phase 2 plan applies unchanged. Three additions:
- **TypeScript under `packages/mcp-server/`** counts by the banner, or by the runtime tier: identical across two
  independent same-vintage MCP references.
- **Go under `cmd/` and `pkg/cmd/`** counts by the banner, or by the runtime tier across two CLI references.
  stainless-api-cli's hand-written commands never count; a line counts only if `git log -S` shows it arrived in a
  `stainless-app[bot]` codegen commit.
- **Generator vintage is recorded per reference** (the newest file date in its `.stats.yml` era), because the MCP
  server changed from one tool per endpoint to two tools at a date that is UNCONFIRMED ([mcp.md](../../03-stainless-reference/targets/mcp.md)).
  A pre-switch reference may answer layout and release questions, never tool questions.

The rule goes onto the phase 3 plan as a dated appendix by task 711.

**The include widening.** `include` is per-fixture JSON (regexes over repo paths), so the widening is data in 703
and 704, not code:
- MCP fixtures add `^packages/mcp-server/` (everything under it, including `cloudflare-worker/`, the MCPB manifest
  and the tests), plus `^Dockerfile$`, `^[.]dockerignore$`, `^bin/docker-tags$`, `^scripts/publish-packages[.]ts$`
  and every `^[.]github/workflows/[^/]+[.]yml$`;
- CLI fixtures add `^cmd/`, `^pkg/cmd/`, `^internal/`, `^scripts/`, `^man/`, `^completions?/`, `^[.]goreleaser[.]ya?ml$`,
  `^go[.]mod$`, `^go[.]sum$`, `^[.]stats[.]yml$`, `^README[.]md$` and the workflows.
- **Phase 2 pins stay byte-identical.** Re-pins are new fixture directories (`isaacus-typescript-<sha8>`), because
  `isaacus-typescript-3c85fd30` is consumed by seven files (`release-reference.spec-support.ts`, `changelog-writer.service.spec.ts`, the parity helpers
  `adoption-regeneration-fixtures.ts`, `fixture-matrix.ts`, `typescript-parity-expectations.ts`,
  `typescript-parity-inputs.ts`, and `tools/seed-baseline-tests.spec.ts`), some of which read its `files` list.
- **Task 705 is conditional.** It changes `reference-fetcher.ts` only if a pin is refused: a truncated tree listing,
  a file the fetcher mishandles (binary assets such as an MCPB icon), or a Windows-illegal path. Otherwise it closes
  with a spec proving the widened regexes pin a synthetic tree and touch no existing fixture.

**Already observed, from the phase 2 isaacus pin** (`is-ts`, `3c85fd30`, hashes verified in phase 2). These shape
the seams now; 706–707 re-check them on the newer pins.
- `packages/mcp-server` is a standalone package: the root `package.json` has no `workspaces` field, and the
  subpackage has its own `yarn.lock` (`release-please-config.json:66@3c85fd3`).
- `scripts/build` builds every `packages/*` directory with its own install after the root build
  (`scripts/build:53-58@3c85fd3`). The loop is observed in this one pin only. It is absent from hypeman-ts `22f83f9d`, whose release config lists no
  subpackage; grid-js-sdk `f876a478` lacks it too, but that pin filters out `packages/` and its release config, so
  whether grid had a subpackage there is unknown. 706 settles the loop's trigger.
- One `publish-npm.yml` publishes `.` and `packages/mcp-server` through `scripts/publish-packages.ts`
  (`publish-npm.yml:34-41@3c85fd3`), which runs `bin/publish-npm` per released path (`publish-packages.ts:60`), and
  then uploads `packages/mcp-server/<name>.mcpb` to the release (`publish-npm.yml:45-48`). The job holds
  `contents: write` (`:19-20`).

### 3.3 8c — observed pages, unknown keys, conflicts, stack (tasks 706–712)

- **706, 707:** `wiki/03-stainless-reference/mcp-server-output-observed-v1.md`, in two parts. **708, 709:**
  `cli-output-observed-v1.md`, in two parts. What each must answer is the appendix §A checklist. An unanswered
  question stays on the page as UNCONFIRMED with the reason, never silently dropped.
- **710:** lint the five real configs offline and list every `Config/UndocumentedKey`. Known so far:
  `enable_all_resources` in four MCP configs, and `targets.go.options.experimental_path_param_encoding` in
  stainless-v0 (the schema has only `path_param_encoding`). Each gets a verdict: honoured with a cited effect, or
  accepted as a Warning with no effect and recorded UNCONFIRMED (phase plan §10 row 17).
- **711:** dated notes on F30, F31, `mcp.md` and `cli.md` settle the phase plan §1.7 conflicts (MCP flag names,
  `--socket`, `--tools`, the port; method-level `jsonl`; `--format-error` versus `--transform-error`; formula versus
  cask; the hosted sandbox default) and each UNCONFIRMED item the pins answer. It appends the provenance rule.
- **712:** `stack-decisions-v6.md` (created by 712) adds S17 onwards: Deno, `@modelcontextprotocol/sdk`, the
  Deno worker library, the static-analysis parser and docs-search library if upstream uses them, and the Go CLI and
  TUI libraries. Each version is the one the pins use, or, where they differ, the newest pinned one that is at least
  seven days old. M8 task 712 pins `@modelcontextprotocol/sdk` once in `stack-decisions-v6.md`, for both the
  generated MCP server and `apps/cli` (M11); until 712 merges, M11 uses 1.24.2, the version the phase 2 log approves
  as a seeded test import.

### 3.4 8d — seams (tasks 713–730)

**The renumber and the count (713, 714).** D129's table, applied in one commit per concern, behind
`check-phase-gate.py` and the key-ownership check. The file list is appendix §C. The count: `tools/verify-wiki.py`
checks F1–F47; `README.md`, `tools/generate-exports.py` and the agent brain say 47. `CLAUDE.md` already says 47.

**The F39 publish-key audit (715).** `targets.cli.publish.*` and `targets.typescript.options.mcp_server.publish.docker*`
are F39's (phase 2, built) in `key-ownership.constant.ts`, and none is in `honoured-keys.constant.ts`. The task lints
stainless-v0 and grid offline, records each key's diagnostic tier, and fixes any key that passes silently (P1). The
message must name the phase that will honour the key, not F39's phase 2 (§6 row 7).

**Deno (716, 717).**
- `ToolchainKind.deno`, resolved like `go`: `STAINLEX_TOOLCHAIN_DENO`, else `PATH`; a miss is the existing
  `Toolchain/NotFound` (owner F20) with an install hint.
- 716 verifies the pinned Deno's defaults on Windows and records them: what `run` grants with no flags, whether the
  remote-import allow-list is open by default, and what `--no-remote`, `--no-npm` and `--cached-only` close. The
  existing launch arguments grant `--allow-env` with no list (`runtime-launch-arguments.constant.ts:36`); that is
  the runtime matrix's, unchanged, and M9's sandbox gets its own list.
- 717 seeds the pinned Deno binary and its module cache offline, with a CI cache key, and proves the Windows path.
  The CI matrix's unpinned `setup-deno` (`ci.yml:315-316`) gets the pinned version (733).

**Seeds (718, 719).** 718 seeds the generated MCP server's npm dependencies (from 706, pinned by 712) into pnpm's
store, like `tools/seed-baseline-tests.mjs`. 719 seeds the Go CLI libraries into the Go module cache, like
`tools/seed-go-modules.mjs` (`tools/seeds/go-modules.txt`). Each prints a cache key and fails offline with the seed
command named.

**The SDK model and config (720–722).** Additive only: `ISdkModel` gains `typescriptTarget` and `cliTarget`;
`IMethodModel` gains `mcpExposure` and `cli`; `IResourceModel` gains `mcpExposure`. The existing TypeScript options
stay on `IClientModel` (moving them is churn and risks byte drift). The config interfaces gain the typed keys the
schema already validates. A key absent from config stays absent, except defaults with a source (`enable_code_tool`
and `enable_docs_tool` true and `cli.enabled` true, [SCH]). Signatures: appendix §B.1–B.2. 720 adds
`typescriptTarget` and 721 adds `cliTarget`; each lets `pnpm typecheck` find every `ISdkModel` literal and updates
each with a `null`, which is why 720 is size L.

**The TypeScript sub-package (723).** Evidence-shaped, after 706: the MCP package is a standalone directory under
`packages/`, with its own manifest and lockfile, and the generated `scripts/build-all` gains the `packages/*` loop
only when a subpackage is written; `sdkBuildAllScript` (`sdk-build-script.constant.ts`) already says the loop belongs
there. If 706's evidence places it elsewhere, 706 wins. No `packages:` list is added to `pnpm-workspace.yaml` unless 706 shows a pnpm SDK doing so.
This corrects the M9 draft's assumption. The gate: every existing TypeScript fixture builds byte-identical.

**Release and the second npm publish (724).**
- `ITargetPackageModel` gains `directory` (`.` for the root). The MCP package is a second `typescript` entry with the
  npm registry. `NpmRegistryPublisher` publishes every npm package of the model, not the first (today
  `findNpmPublishing` uses `find`), in the observed one-workflow shape.
- When the model has an MCP package, the publish job holds `contents: write` for the MCPB upload; today it is
  hard-coded `contents: read`.
- **No stainlex code writes `release-please-config.json`;** F38 reads the repository's. So the seam is: the release PR
  bumps `packages/mcp-server/package.json` through the existing JSON extra-file updater; a listed file stainlex does
  not write (isaacus's `packages/mcp-server/yarn.lock` on a pnpm SDK) raises the existing `Release/ExtraFileMissing`;
  and a test pins `ReleaseConfigService` single-package.
- `mcp_server.publish.release.{branch, prerelease}` cannot differ from the SDK's, because there is one release
  package. A differing value raises the existing `Config/KeyNotApplicable` (Warning) naming the SDK's value.
- `mcp_server.publish.github.release_assets` needs no model field: the release publication already reads
  `targets.*.publish.github.release_assets`; M9 extends that reader to the MCP path.

**The docs index (725).** `packages/docs-index` (`@stainlex/docs-index`) builds one record per method from the SDK
model, through the target's `ILanguageProfile` for the signature. A target may import only `sdk-model` and
`writer-kit`, so the TypeScript target never imports it: core builds the index as a new `ArtefactKind.docsIndex`,
listed in the TypeScript profile's `artefactSupport.writtenArtefacts`, and writes it into the MCP package only when
the docs tool is on. Records leave out methods with `mcpExposure.isExposed` false. Signatures: appendix §B.3.

**The Go naming subpath and the placement exception (726).** `@stainlex/target-go/naming` is a new `exports` subpath
of target-go holding exactly the names in the M10 draft §2.2. `tools/check-file-placement.mjs` matches today by
package name (`specifier.split('/').slice(0, 2)`); it gains a specifier-level allowance for that one subpath, from
`packages/targets/cli/src/` only. `@stainlex/target-go` itself stays forbidden to every target, and the rule that
`artefacts` imports no target is unchanged.

**The CLI scaffold (727).** `packages/targets/cli` (`@stainlex/target-cli`) with a `preview` `CliWriter`, a language
profile, `runtime/` and `conformance/`, registered in `createTargetModules`, and its two shipped trees added to
`apps/action/tools/ship-assets.mjs`. A preview writer leaves `shippedTargets` unchanged, so `targets.cli` keys stay a
Warning that skips (a pinned test). `target-dependencies.constant.ts` already requires `go`.

**The driver protocols (728, 729).** Both keep `input.json` in and `report.json` out
(`child-process.driver-runner.ts`) and the existing report schema.
- **728, the CLI driver.** The harness writes one SDK per fixture today. `IConformanceDriver` gains optional
  `dependencyTargets`: the harness writes each named target beside the driver's own, under that target's driver's
  `sdkDirectoryName`, with that driver's `fixtureOverlayDefault`. The CLI writer emits a command map (the call target
  to command path and flags); the driver, a Go program built as a `builtBinary` like the Go driver, runs the built
  CLI per call. The CLI's `v2` build variant has empty options; the harness builds each dependency with that
  dependency driver's variant of the same name (Go's `v2`, `{ enable_v2: true }`). Exit codes and the flag form wait
  on 708 (UNCONFIRMED until then; fallback: a non-zero exit with JSON on stderr). Every `CallMode` maps to a command form or to N/A, recorded through the existing scenario-side
  `targetExceptions` with kind `notApplicable`, owner F30 and a reason. The scenarios are 13 contract rows over 122
  files.
- **729, the MCP driver.** The runner finds a driver by `target` (`conformance-runner.service.ts:380-386`) and
  `typescript` is taken, so the MCP driver is keyed `mcp`. `IConformanceDriver` gains optional `buildTarget`: the
  config target the fixture overlay writes and builds (`typescript`), defaulting to `target`. Its one build variant
  sets `mcp_server: true`. The driver is a Node MCP client that starts the built server, turns each SDK call into one
  code-tool script, and writes the existing report.
- Both protocol types live in `@stainlex/writer-kit` beside `IConformanceNameMap`; each driver template re-declares
  them, checked by a mirrored-types spec, as the TypeScript driver does today. Signatures: appendix §B.4.

**The hosted-name guard (730).** In `--sdk-output` mode only, `tools/check-no-hosted-stainless.mjs` also bans
`stainless.com` (covering `api.stainless.com` and `vscode.stainless.com`) and `stlmcp.com`. Source scanning is
unchanged, because repo source cites `stainless.com` in JSDoc. A value the user's own config supplies, such as
stainless-v0's Homebrew `homepage: https://stainless.com`, is not generator coupling: §6 row 2.

### 3.5 8e — skeletons, CI, timing, close (tasks 731–737)

- **731:** with `mcp_server: true` on the basic fixture, the TypeScript target writes a minimal
  `packages/mcp-server` that installs offline from 718's seed and lists exactly two tools over stdio to the 729
  driver. The tool names are 706's (`execute` and `search_docs` per raw 06 §11, until then). No code runs yet.
- **732:** with `targets.cli` on the basic fixture, the preview CLI writer emits one command for one method; the 728
  driver runs it against the scripted server and passes one `await` scenario offline, Go from the seeded module cache.
- **733:** CI prepared, not run: pinned `setup-deno`, the Deno and Go CLI seed caches, the MCP and CLI skeleton e2e in
  an existing shard.
- **734:** the pre-push hook and `check:matrix` timed before and after; anything that adds more than 10 % to
  `pnpm check` moves to `check:matrix`.
- **735–737:** the names page, the proof page and the close.

---

## 4. New diagnostics

**None.** Every condition M8 reports already has a code:

| Condition | Code (existing) | Owner |
|---|---|---|
| Deno not found | `Toolchain/NotFound` | F20 |
| `targets.cli` with no `go` | `Config/TargetDependencyMissing` | F20 |
| `mcp_server.publish.release` differs from the SDK's | `Config/KeyNotApplicable` | F6 |
| A listed extra-file stainlex does not write | `Release/ExtraFileMissing` | F38 |
| `enable_all_resources` and other unknown keys, until 710 | `Config/UndocumentedKey` | F2 |
| F30 and F31 keys not yet honoured | `Config/NotYetHonoured` | F2 |

`MCP/NoToolsEnabled` and `CLI/Unsupported{MethodType,Cookie,ContentType}` are already in the Stainless catalogue,
for M9 and M10. A new code found necessary during M8 goes into F4 and `stainlex-diagnostics.constant.ts`, with the
catalogue regenerated, before any code raises it; a Stainless-prefixed code needs a cited source.

---

## 5. Acceptance — the M8 gate

| Gate line | Proof | Task |
|---|---|---|
| Build vs buy re-scored, outcome recorded | Dated section on build vs buy; a D-number | 700 |
| ≥3 MCP and ≥3 CLI references pinned, provenance-classified | `pnpm reference:fetch` verifies every hash; reference SDKs page rows | 703, 704 |
| Phase 2 pins unchanged | `git diff` on `test/reference/*/reference.json` of phase 2 is empty | 703–705 |
| Both observed pages answer every §A question or say why not | Self-check table on each page; five re-checked citations each | 706–709 |
| No open conflict; every settleable UNCONFIRMED settled | Dated notes on F30, F31, `mcp.md`, `cli.md`; 710's verdicts | 710, 711 |
| Stack v6 pins and seeds offline | `pnpm seed:deno`, `seed:mcp`, `seed:go-cli` then an offline install | 712, 717–719 |
| Renumber consistent | `check-phase-gate.py` (default and `--self-test`), key-ownership check, `verify-wiki` (F1–F47) | 713, 714 |
| No F30 or F31 publish key passes silently | 715's tier table; a spec per key family | 715 |
| Model and config seams | `ISdkModel` builds with and without the options; all existing fixtures byte-identical | 720–722 |
| Single-package TypeScript output byte-identical | Determinism manifest compare before and after | 723 |
| Release and second publish | isaacus extra-file bump; two-package workflow; `Release/ExtraFileMissing` | 724 |
| Docs index deterministic | Same bytes across two runs; excluded methods absent | 725 |
| Naming subpath only | Placement spec: subpath allowed from `targets/cli` only; root package refused | 726 |
| `targets.cli` stays a Warning | Unhonoured-key spec with the preview writer registered | 727 |
| Driver protocols | Mirrored-types specs; dependency-target staging; `mcp` keying | 728, 729 |
| Guard bans the hosts in output | Guard spec; every fixture SDK clean | 730 |
| Skeletons green offline | Two e2e specs | 731, 732 |
| `pnpm check` green on Windows | The controller's full gate | 737 |
| Names page, proof page, sign-off draft | The user signs | 735–737 |

---

## 6. Decisions for the controller

| # | Decision | Options | Recommendation | Cost if wrong |
|---|---|---|---|---|
| 1 | **The user's:** network for 701/702 | (a) read-only `gh search code`/`gh api` queries, recorded, kept items pinned; (b) no search, only the known candidates | **(a)**; agent-brain rule 3 gets a dated carve-out | (b) may miss the third CLI reference and stop the lane |
| 2 | **The user's:** guard against user-supplied values | (a) `--config <file>`: a host inside a string the config supplies passes; (b) exempt named fixtures; (c) ban outright and amend nothing | **(a)**; F31 acceptance 5 gets a dated note that values copied from the config are the user's | (c) fails stainless-v0's own CLI build |
| 3 | **The user's:** where the docs index is built | (a) core, as `ArtefactKind.docsIndex`; (b) record types in `sdk-model`, built in the model; (c) a placement exception for the TS target | **(a)**: no rule bent, the target stays model-only | (b) puts F31 detail into every model |
| 4 | **The user's:** the MCP driver's identity | (a) driver `mcp`, `buildTarget: typescript`, variant `mcp_server: true`; (b) a TypeScript build variant of the TS driver | **(a)**, as the M9 draft proposes | (b) mixes SDK and MCP results in one report |
| 5 | Re-pins | New fixture directories; or widen phase 2 pins in place | **New directories** | Five phase 2 consumers would see new files |
| 6 | Sub-package shape | Standalone package plus the build loop (isaacus); a pnpm `packages:` list | **Standalone**, unless 706 shows a pnpm SDK | One install path in `scripts/build-all` |
| 7 | Phase named for F39-owned F30/F31 publish keys | Move them to F30/F31 front-matter; keep F39 with a per-key phase | **Move to F30 and F31**, F39's page cross-links | A message naming the wrong phase |
| 8 | "phase 3" owners on phase 1–2 pages (about 40 entries) | Rewrite the front-matter tokens to phase 4; dated note only | **Rewrite the tokens** (machine-read), plus one dated note per page; D115's Deno row stays 3 | The gate reads phase 3 work that phase 3 will not do |
| 9 | CLI driver language | Go `builtBinary`; Node script | **Go**: Go is already required, and it matches the Go driver | A second toolchain in the driver |
| 10 | Unknown keys with no source (710) | Warning, no effect; Error | **Warning, no effect, UNCONFIRMED** (phase plan §10 row 17) | A silently ignored key with an effect |
| 11 | Names | §6 row 12 and the names page (735) | Suggest-and-confirm | Renames before M9/M10 import |

**12. Changes to the M9 and M10 drafts' proposed shapes.**
- `IMcpCodePermissionsModel.isHttpGetAllowed` is `boolean | null`: F31's "neither allow option set" rule needs to
  know whether `allow_http_gets` was set.
- `IMcpServerModel` drops `releaseAssets` (the release publication already reads `release_assets`).
- `IMethodCliModel.enabled` becomes `isEnabled` (the `is…` boolean convention M9 follows and `IMethodModel` uses).
- `IResourceModel.mcpExposure` is `IMcpResourceExposureModel` (`isExposed`, `tags`); the method's
  `IMcpExposureModel` extends it.
- M9's "`packages:` list in `pnpm-workspace.yaml`" is replaced by the standalone shape (row 6).
- M10's `dependencyTargets` and M9's `mcp` keying are adopted; `buildTarget` is added to make the `mcp` key work,
  because the fixture overlay writes `targets.<driver.target>`.

---

## 7. Plan shape and estimate

Tasks **700–737**, with 738–739 spare for splits, on the [M8 evidence plan](m8-evidence-plan-v1.md) (700–719) and
[tasks 2](m8-evidence-plan-tasks-2-v1.md) (720–737).

**Lanes.** Evidence (700–712, wiki and pins) and seams (713–730, code) run in two worktrees from `p3-integration`.
The seams that do not wait on evidence start at once: 713–716, 720–722, 724–730. 717–719 wait on 712; 723 waits on
706; 731 waits on 718, 723, 725, 729; 732 waits on 719, 727, 728. M11 runs beside both.

**Estimate: 25–40 agent hours**, calibrated on M4's 12–20 hours for 31 tasks: M8 has 38 tasks, two of them L-sized
evidence pages and one L-sized model task with test-support churn.

**Risks.** Too few CLI references (the floor stops the lane). Deno on Windows offline (716 proves it first). The
renumber's reach (one task, behind two checks). A pinned MCP reference that predates the two-tool design (vintage is
recorded; such a pin answers layout questions only).
