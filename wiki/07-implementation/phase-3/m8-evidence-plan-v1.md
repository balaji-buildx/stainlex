---
title: M8 evidence plan (v1) — tasks 700–719, evidence and the first seams
version: 1
status: draft 2026-12-09, awaiting the user's approval
milestone: M8
---

# M8 evidence plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section below or on
> [tasks 2](m8-evidence-plan-tasks-2-v1.md). Read the [M8 design](m8-design-v1.md) once for context; the observed-page
> checklists, the canonical seam signatures and the renumber list are on the [design appendix](m8-design-appendix-v1.md).

**Goal.** Give phase 3 of **stainlex** its evidence and its seams: pinned Stainless MCP and CLI references,
observed-output pages, every conflict settled, the phase renumber, Deno and the library seeds, the model and config
seams, the docs index, the CLI scaffold, two driver protocols and two walking skeletons. Stainlex is the
open-source SDK generator with the full functionality of Stainless and native `stainless.yml` migration.

**Spec.** [M8 design](m8-design-v1.md) and its [appendix](m8-design-appendix-v1.md). The branch is `p3-integration`,
from `origin/main` at `62180c5b`. Lanes stack on it in `C:/AtoaWorkspace/stainlex/worktrees/lane-*`; check a lane is
free first, and never reuse lane-h.

## Global constraints

- **Code limits.** Production files ≤ 300 counted lines, functions ≤ 60 lines and 15 statements, complexity ≤ 8,
  cognitive ≤ 10; tests ≤ 800 lines. `runtime/` and `conformance/` templates are exempt.
- **Code style.** No `eslint-disable`, no `any`, no inline object types, no `unknown` in new signatures.
  `I`-prefixed interfaces, one per file in `interfaces/`. Typed exceptions. Detailed JSDoc on new methods.
  Interface names are exactly appendix §B's; a new name goes on the names page (735).
- **Diagnostics.** M8 adds none (design §4). A code found necessary goes into F4 and
  `stainlex-diagnostics.constant.ts`, with the catalogue regenerated (`tools/generate-diagnostic-catalogue.mjs`),
  before any code raises it.
- **Never invent Stainless behaviour.** Cite `wiki/03-stainless-reference/` or `wiki/99-method/raw/`, or write
  UNCONFIRMED and name the task that settles it. Only files passing the provenance rule (design §3.2) count.
  Paraphrase; never paste a Stainless file. Short identifiers are fine.
- **Network.** Only tasks 700–704 and the seed commands of 717–719 read the network: 701 and 702 by recorded
  read-only GitHub search (design §6 row 1), the rest by SHA through `pnpm reference:fetch` or a pinned seed (D97).
  Builds and tests read none. Downloaded files sit in their own cache directory and are never executed.
- **No real publish, no real PR, no real registry** in any test; fakes and the scripted server only.
- **Byte-identical when off.** No task changes TypeScript, Python or Go output for a config without `mcp_server` and
  `targets.cli`. The determinism manifest (`tools/hash-build-output.mjs`) is compared before and after 720–725:
  `pnpm build` and `node tools/hash-build-output.mjs --out determinism --os before` on the task's parent commit, the
  same with `--os after` on the task's commit, then `node tools/compare-determinism.mjs
  determinism/determinism-before.json determinism/determinism-after.json` (exit 0; 1 on any divergence). The
  commands and the result go in the task ledger.
- **Wiki.** Dated notes on spec pages; never rewrite a versioned page; never touch `wiki/_exports/` by hand or
  `wiki/99-method/raw/`. Run `python tools/verify-wiki.py` and `python tools/generate-exports.py` after a wiki change.
  Indexes are the controller's.
- **Tests.** vitest `--maxWorkers=2`. Implementers run the affected specs, eslint on changed files and one
  typecheck; the controller runs the full gate. Go runs with `PATH="/c/Program Files/Go/bin:$PATH" GOPROXY=off`.
- **Commits.** One local commit per task, the exact message given, no trailers, never `--no-verify`, never
  `git stash`. Only the controller pushes, on the user's say-so.

## Review focus

1. **A phase 2 pin changes.** Re-pins are new fixture directories; `git diff` of the phase 2 `reference.json`
   files is empty (703's gate step `git diff --exit-code` on them, recorded in the report).
2. **A forked or Castiron file is cited as Stainless.** Every observed claim's pin has a provenance class
   (704 `it('classifies every pinned file')`; 706–709 self-check tables).
3. **Output drifts when the options are off.** 720, 722, 723 and 725 each run the determinism compare (global
   constraints: `hash-build-output.mjs` before and after, `compare-determinism.mjs` exits 0), recorded in the ledger.
4. **The placement exception leaks.** Only `@stainlex/target-go/naming`, only from `packages/targets/cli/src/`
   (726 `it('refuses @stainlex/target-go from targets/cli')`, `it('refuses the naming subpath from targets/python')`).
5. **`targets.cli` starts passing silently.** With the preview writer registered, its keys stay a Warning that
   skips (727 `it('keeps targets.cli at the Warning tier with a preview writer')`).
6. **Deno reaches the network or the disk offline.** 717 `it('fails offline with the seed command named')`; 716
   records the pinned defaults.
7. **The guard misses a host, or flags repo source.** 730 `it('fails sdk output naming stlmcp.com')`,
   `it('does not scan repo source for stainless.com')`.

---

## Task index

| Task | Lane | Size | What |
|---|---|---|---|
| 700 | wiki | S | Build vs buy re-check (MCP and CLI generators) |
| 701 | spike | S | MCP reference candidates |
| 702 | spike | S | CLI reference candidates |
| 703 | evidence | M | Pin the MCP references |
| 704 | evidence | M | Pin the CLI references; the reference SDKs page rows |
| 705 | code | S | Fetcher changes, only if a pin is refused |
| 706 | wiki | L | MCP observed, part 1: layout, dependencies, tools, Deno, docs index |
| 707 | wiki | M | MCP observed, part 2: flags, transports, OAuth, Worker, MCPB, Docker, release |
| 708 | wiki | L | CLI observed, part 1: layout, library, command tree, flags, input |
| 709 | wiki | M | CLI observed, part 2: formats, pager, explore, completion, man, goreleaser, cask |
| 710 | spike | S | Unknown keys in the five configs (`enable_all_resources`, …) |
| 711 | wiki | M | Settle the conflicts and UNCONFIRMED items; the provenance appendix |
| 712 | wiki | S | Stack decisions v6 |
| 713 | code+wiki | M | The phase renumber (D129) |
| 714 | code+wiki | S | The feature count, 47 |
| 715 | code | S | Audit of the F39-owned F30/F31 publish keys (P1) |
| 716 | code | S | `ToolchainKind.deno`; the pinned Deno's defaults |
| 717 | code | M | Deno offline seed and CI key |
| 718 | code | M | MCP server npm dependencies seed |
| 719 | code | S | Go CLI libraries seed |
| 720 | code | L | `ITypeScriptTargetModel`, `IMcpServerModel`, MCP config interfaces |
| 721 | code | M | `ICliTargetModel`, CLI config interfaces |
| 722 | code | M | Method and resource MCP and CLI exposure |
| 723 | code | M | The TypeScript sub-package layout (byte-identical when off) |
| 724 | code | M | Release extra-files and the second npm publish |
| 725 | code | M | `packages/docs-index` |
| 726 | code | M | `@stainlex/target-go/naming` and its placement exception |
| 727 | code | M | `packages/targets/cli` scaffold, registered as preview |
| 728 | code | L | CLI driver protocol; dependency targets in the harness |
| 729 | code | M | MCP driver protocol; `buildTarget` and the `mcp` key |
| 730 | code | S | Hosted-name guard hosts in `--sdk-output` |
| 731 | code | L | MCP walking skeleton |
| 732 | code | L | CLI walking skeleton |
| 733 | code | S | CI prepared (not run) |
| 734 | code | S | Pre-push and `check:matrix` timing |
| 735 | wiki | S | M8 names page |
| 736 | wiki | M | M8 proof page |
| 737 | close | M | The controller's gates; sign-off draft |
| 738–739 | — | — | Spare, for splits |

**Order.** The evidence lane runs 700, then 701 and 702 in parallel, then 703 and 704 (705 only if one is refused),
then 706–709 (two agents: MCP and CLI), then 710–712. The seams lane starts at once with 713, 714, 715, 716, 720,
721, 722, 724, 726 and 730, in that order where they share files (720 → 721 → 722 share the model builder); 725
follows 722; 727 follows 721 and 726; 728 follows 727 and 708; 729 follows 720. 717–719 wait on 712; 723 waits on 706. The
skeletons wait on their seams: 731 on 718, 723, 725, 729, 730; 732 on 719, 727, 728. 733–737 close. M11 runs beside.

---

## Evidence lane

### Task 700: build vs buy re-check (S)
- **Files.** `wiki/06-decisions/build-vs-buy.md`: a dated 2026-12 section; the v1 text unchanged.
- **Behaviour.** Re-score open MCP-from-OpenAPI and CLI-from-OpenAPI generators against the three triggers and M4's
  fourth. Each row: licence, last commit, adoption, whether it reads `stainless.yml`, and whether it reproduces the
  two-tool or the `<binary> <resource> <method>` shape. Sources dated, with archive links. Record the outcome for a
  D-number the controller assigns.
- **Tests.** `python tools/verify-wiki.py` passes.
- **Commit:** `docs(wiki): the phase 3 build vs buy re-check (MCP and CLI)`.
- **Depends on:** —. **Consumes:** the build vs buy page. **Produces:** the outcome text for the D-entry.

### Task 701: spike, MCP reference candidates (S)
- **Question.** Which public, Stainless-generated TypeScript SDKs hold `packages/mcp-server/` at a pinnable commit,
  and of which vintage?
- **Do.** Check the starting list (design §3.2): isaacus-typescript, grid-js-sdk, stainless-api-typescript,
  inboundemail's SDK, open-mrp's SDK (surface only). Then run read-only `gh search code` for the banner text and
  `packages/mcp-server/package.json` paths, and `gh api` tree listings. Record every query, its date and result
  count. For each candidate: repo, commit SHA, the file that proves the subpackage, the banner, the release date,
  the `.stats.yml` `config_hash` and a matching real config if any, two-tool or per-endpoint.
- **Pass.** At least three candidates from at least two organisations pass the selection criteria.
- **Fallback.** Fewer than three: stop and report to the controller, who asks the user (the floor).
- **Files.** The spike report only, in the task ledger. **Commit:** none.
- **Depends on:** 700. **Consumes:** the five real configs, the pinned SDK list. **Produces:** the MCP pin list for 703.

### Task 702: spike, CLI reference candidates (S)
- **Question.** Which public, Stainless-generated Go CLIs hold `cmd/<binary>/`, `pkg/cmd/` and `.goreleaser.yml`?
- **Do.** Start with stainless-api-cli, the preferred reference (it pairs with stainless-v0's `stl` config; grid's CLI
  cannot build: grid's Go SDK has no module path, so `requireModuleIdentity` refuses it). Search read-only as 701,
  for the banner in `pkg/cmd/*.go` and for `.goreleaser.yml` beside `cmd/`. For stainless-api-cli, classify its files: banner,
  hand-written (no banner, human commits), or line-level by `git log -S`. Record as 701.
- **Pass.** At least three candidates, at least two organisations, each with a non-empty `banner` set.
- **Fallback.** Fewer than three: stop and ask, as 701.
- **Files.** The spike report. **Commit:** none. **Depends on:** 700. **Consumes:** stainless-v0's config, raw 06 STLCLI.
  **Produces:** the CLI pin list for 704.

### Task 703: pin the MCP references (M)
- **Files.** `test/reference/<repo>-<sha8>/reference.json` per kept candidate (new directories; design §6 row 5),
  with the design §3.2 MCP include regexes plus the SDK's own (`^src/`, `^package[.]json$`, `^scripts/`, …);
  a config fixture under `test/fixtures/config/real/` with `source.json` where an MD5 match exists.
- **Behaviour.** `pnpm reference:fetch <fixture>` lists the tree once and pins every kept file by SHA-256. Record
  each config's MD5 against the SDK's `config_hash`.
- **Tests.** No new offline spec: `test/reference/reference-fetcher.spec.ts` uses fakes, so the pinned-file hash
  check is the `pnpm reference:fetch` run itself, its result (files pinned, hashes verified) recorded in the report; a
  gate step, `git diff --exit-code` on the phase 2 `reference.json` files, recorded likewise; F2 acceptance 1
  (`packages/config/src/services/real-config.acceptance.spec.ts`) still passes on the enlarged corpus.
- **Commit:** `test(reference): pin the phase 3 MCP server references`.
- **Depends on:** 701. **Consumes:** `test/reference/reference-fetcher.ts`, `IReferenceFixture`. **Produces:** the
  MCP pins for 706, 707.

### Task 704: pin the CLI references (M)
- **Files.** As 703, with the CLI include regexes; `wiki/03-stainless-reference/reference-sdks-v1.md`: a dated
  phase 3 section with a row per new MCP and CLI pin (role, vintage, pairing evidence, provenance counts per class),
  the rejections and their reasons, and the search queries from 701 and 702.
- **Tests.** The fetch run's hash check, recorded as 703; `it('classifies every pinned file')` (each file in the
  page's class table); the phase 2 diff check as 703.
- **Commit:** `test(reference): pin the phase 3 CLI references; the reference SDKs page`.
- **Depends on:** 702, 703. **Consumes:** the fetcher, 702's list. **Produces:** the CLI pins for 708, 709; the
  reference SDKs rows.

### Task 705: fetcher changes, only if a pin is refused (S)
- **Files.** `test/reference/reference-fetcher.ts` and its spec, only if needed.
- **Behaviour.** If 703 or 704 hit a refusal (a truncated listing, a binary file mishandled, a Windows-illegal path),
  fix the cause in the fetcher. Otherwise add only the spec.
- **Tests.** `it('pins a tree under packages/mcp-server/, cmd/ and pkg/cmd/ with the widened include')`;
  `it('refuses a truncated listing by name')` (exists or added); one test per fixed cause.
- **Commit:** `test(reference): widened includes for phase 3 pins` (or `fix(reference): <cause>`).
- **Depends on:** 703, 704 (raised during them). **Consumes:** the refusal. **Produces:** nothing beyond the pins.

### Task 706: MCP observed, part 1 (L)
- **Files.** `wiki/03-stainless-reference/mcp-server-output-observed-v1.md` (create; split to `-2-v1.md` at 400
  lines).
- **Behaviour.** Answer appendix §A.1 questions 1–15 from the 703 pins plus the phase 2 isaacus pin (design §3.2's
  observed facts re-checked). Each answer cites `repo path:line@sha7`; drift rows name agreeing and differing pins;
  vintage per pin. End with the self-check table. Re-check five citations at random against the cache; list them.
- **Tests.** `python tools/verify-wiki.py`.
- **Commit:** `docs(wiki): MCP server observed output, part 1`.
- **Depends on:** 703. **Consumes:** the 703 pins, the isaacus pin, §A.1. **Produces:** the inputs of 711, 712, 718, 723, 725 (index path), 729 (tool names), 731.

### Task 707: MCP observed, part 2 (M)
- **Files.** The same page (or its `-2-v1.md`).
- **Behaviour.** Answer appendix §A.2 questions 1–9, as 706.
- **Tests.** `python tools/verify-wiki.py`. **Commit:** `docs(wiki): MCP server observed output, part 2`.
- **Depends on:** 706. **Consumes:** the 703 pins, §A.2. **Produces:** the inputs of 711, and of 724's workflow shape check.

### Task 708: CLI observed, part 1 (L)
- **Files.** `wiki/03-stainless-reference/cli-output-observed-v1.md` (create).
- **Behaviour.** Answer appendix §A.3 questions 1–10 from the 704 pins. Hand-written stainless-api-cli files are
  listed and never cited as generator output.
- **Tests.** `python tools/verify-wiki.py`. **Commit:** `docs(wiki): CLI observed output, part 1`.
- **Depends on:** 704. **Consumes:** the 704 pins, §A.3. **Produces:** the inputs of 711, 712, 719, 728 (flag form, exit codes), 732.

### Task 709: CLI observed, part 2 (M)
- **Files.** The same page.
- **Behaviour.** Answer appendix §A.4 questions 1–11.
- **Tests.** `python tools/verify-wiki.py`. **Commit:** `docs(wiki): CLI observed output, part 2`.
- **Depends on:** 708. **Consumes:** the 704 pins, §A.4. **Produces:** the inputs of 711 and of 728's call-mode table.

### Task 710: spike, unknown keys in the five configs (S)
- **Question.** Which keys in the five real MCP or CLI configs (inboundemail, isaacus, grid, open-mrp, stainless-v0)
  are unknown to the schema, and does any source state their effect?
- **Do.** Run `stainlex lint` offline on each; list every `Config/UndocumentedKey` with its location. Expect
  `enable_all_resources` (four configs) and `targets.go.options.experimental_path_param_encoding` (stainless-v0).
  Search the 703 and 704 pins and the raw notes for each key.
- **Pass.** Each key has a verdict with a citation, or "no source".
- **Fallback.** No source: a Warning with no effect, recorded UNCONFIRMED on F31 or F23 (design §6 row 10), and a
  row added to `undocumented-effect-keys.constant.ts` only if a source shows the key exists.
- **Files.** Dated notes on `wiki/02-spec/f31-mcp-server.md` and `f23-go.md`; the constant only per the fallback.
- **Tests.** `it('reports enable_all_resources as <verdict> on the isaacus config')` in
  `unhonoured-key-report.service.spec.ts` or the schema spec, matching the verdict.
- **Commit:** `docs(wiki): verdicts on the unknown keys in the real MCP and CLI configs`.
- **Depends on:** 706, 708. **Consumes:** `stainlex lint`, the pins. **Produces:** M9's `enable_all_resources` input (M9 design §2).

### Task 711: settle conflicts and UNCONFIRMED items (M)
- **Files.** Dated notes on `wiki/02-spec/f30-cli-target.md`, `f31-mcp-server.md`,
  `wiki/03-stainless-reference/targets/mcp.md`, `targets/cli.md`; a dated appendix on
  `wiki/07-implementation/phase-3-plan-v1.md` holding design §3.2's provenance additions.
- **Behaviour.** For each phase plan §1.7 conflict and each UNCONFIRMED item on the four pages: the settled answer
  with the observed-page citation, or "still open" with the reason and the owning M9/M10 row.
- **Tests.** `python tools/verify-wiki.py`; `python tools/check-phase-gate.py`.
- **Commit:** `docs(wiki): settle the MCP and CLI conflicts from the observed output`.
- **Depends on:** 706–710. **Consumes:** the observed pages, 710's verdicts. **Produces:** M9 §5 and M10 §5 settlements.

### Task 712: stack decisions v6 (S)
- **Files.** `wiki/07-implementation/stack-decisions-v6.md` (create; v5 untouched).
- **Behaviour.** Rows S1–S16 by reference to v2–v5; S17 onwards: Deno (version, pinned from 706's evidence or the
  newest at least seven days old); `@modelcontextprotocol/sdk`; the Deno worker library; the static-analysis parser
  and the docs-search library if upstream uses them; the Go CLI framework, YAML, GJSON and TUI libraries (708, 709);
  each with licence and source. M8 task 712 pins `@modelcontextprotocol/sdk` once in `stack-decisions-v6.md`, for
  both the generated MCP server and `apps/cli` (M11); until 712 merges, M11 uses 1.24.2, the version the phase 2 log
  approves as a seeded test import. If 712 pins a version other than 1.24.2 and 840 has merged, 712 also bumps the
  exact pin in `apps/cli/package.json` and the lockfile.
- **Tests.** `python tools/verify-wiki.py`. **Commit:** `docs(wiki): stack decisions v6 (S17 onwards)`.
- **Depends on:** 706, 708, 709. **Consumes:** the observed pages, v5. **Produces:** the versions 717–719 seed; the
  `@modelcontextprotocol/sdk` pin M11 task 840 reads.

---

## First seams

- **Dated 2026-12-10 (D132, D136).** The monitor milestone runs first and builds this: see [M13 monitor plan](m13-monitor-plan-v1.md). If its task has merged when M8 starts, this task only checks the pin and extends it to the phase 3 needs; otherwise it runs as written.

### Task 713: the phase renumber (M)
- **Files.** Exactly appendix §C's list.
- **Behaviour.** One commit. Front-matter phases and index rows change together; the key-ownership constant is
  regenerated; owners `phase 3` → `phase 4` except D115's row; dated notes, never rewrites, on prose.
- **Tests.** `python tools/check-phase-gate.py` and `--self-test`; the key-ownership check;
  `it('targets.kotlin raises Config/NotYetHonoured warning naming F25 and phase 5')` (renamed from phase 4); in
  `apps/cli/src/services/cli-program.service.spec.ts`, the existing `it('answers a later-phase command with "lands
  in phase N" and exit 2')` (around line 468) expects `phase 4 (F43)`; the Go and Python owner-text specs (§C).
- **Commit:** `chore: renumber the phases for D129 (MCP and CLI are phase 3)`.
- **Depends on:** —. **Consumes:** D129, appendix §C, `tools/generate-key-ownership.mjs`. **Produces:** F30 and F31 at phase 3, so their messages name it.

### Task 714: the feature count, 47 (S)
- **Files.** `tools/verify-wiki.py:116`, `README.md:72`, `tools/generate-exports.py:60`,
  `agent-brain/memories/project/project-phase-status.md`, and the exports regenerated.
- **Tests.** `python tools/verify-wiki.py` reports no gap over F1–F47; `tools/verify-wiki.spec.ts` gains
  `it('checks F1 to F47 for gaps')`.
- **Commit:** `chore: count 47 features (D130)`. **Depends on:** 713. **Consumes:** D130. **Produces:** the F1–F47
  check.

### Task 715: audit of the F39-owned publish keys (S)
- **Files.** `packages/config/src/services/unhonoured-key-report.service.spec.ts`; front-matter per design §6 row 7.
- **Behaviour.** Lint stainless-v0 and grid offline. Table each `targets.cli.publish.*` and
  `mcp_server.publish.docker*` key: its code, severity and the phase the message names. Fix any key that passes
  silently or names phase 2, by moving its ownership per row 7 and regenerating key-ownership.
- **Tests.** `it('reports targets.cli.publish.homebrew.tap_repo and names phase 3')`;
  `it('reports mcp_server.publish.docker on a shipped typescript target')`.
- **Commit:** `fix(config): F30 and F31 publish keys report their own phase`. **Depends on:** 713. **Consumes:** the
  unhonoured-key report, key ownership. **Produces:** the tier table for M9 and M10.

### Task 716: `ToolchainKind.deno` (S)
- **Files.** `packages/writer-kit/src/enums/toolchain-kind.enum.ts` (`deno = 'deno'`);
  `packages/core/src/constants/external-toolchains.constant.ts`: a `deno` entry in the
  `IExternalToolchain` shape `{ tool, executableNames, environmentVariable, installHint }`, here
  `{ tool: 'Deno', executableNames: ['deno'], environmentVariable: 'STAINLEX_TOOLCHAIN_DENO', installHint }`, the
  hint pointing at Deno's official install page; `toolchain.service.ts` only if the kind needs a branch.
- **Prerequisite.** Deno is already installed on the implementer's machine (the brief does not install it); step 1
  records `deno --version` and its path in the ledger, and stops if it is missing.
- **Behaviour.** Resolved like `go`. Then, with the installed Deno, record on the task report and in a dated note on
  F31: what `deno run` grants with no flags, whether remote imports are allowed by default, and what `--no-remote`,
  `--no-npm` and `--cached-only` close. The runtime matrix's launch arguments are unchanged.
- **Tests.** `it('resolves deno from STAINLEX_TOOLCHAIN_DENO before PATH')`;
  `it('reports Toolchain/NotFound for a missing deno with its install hint')`.
- **Commit:** `feat(core): Deno as a toolchain`. **Depends on:** —. **Consumes:** `IToolchain`,
  `ToolchainService`. **Produces:** `ToolchainKind.deno` (§B.5); the recorded Deno defaults for M9 §4.4.

- **Dated 2026-12-10 (D132, D136).** The monitor milestone runs first and builds this: see [M13 monitor plan](m13-monitor-plan-v1.md). If its task has merged when M8 starts, this task only checks the pin and extends it to the phase 3 needs; otherwise it runs as written.

### Task 717: Deno offline seed and CI key (M)
- **Files.** `tools/seed-deno.mjs`, `tools/seed-deno.d.mts`, `tools/seeds/deno.json` (version, per-platform
  SHA-256); `tools/check-toolchains.mjs` (the Deno row); `package.json` `seed:deno`; spec in
  `tools/seed-offline-caches.spec.ts`.
- **Behaviour.** Download the 712-pinned Deno once per platform into `.cache/deno/`, verify its hash, set
  `DENO_DIR` to a repo-local cache, print the cache key. Offline miss: fail naming `pnpm seed:deno`. Prove the
  Windows path.
- **Tests.** `it('computes the deno cache key from the pinned version')`;
  `it('fails offline with the seed command named')`; `it('refuses a binary whose hash differs')`.
- **Commit:** `feat(tools): an offline Deno seed`. **Depends on:** 712, 716. **Consumes:** S17's Deno pin.
  **Produces:** `pnpm seed:deno` and its printed cache key (for 733); a seeded `DENO_DIR`.

- **Dated 2026-12-10 (D132, D136).** The monitor milestone runs first and builds this: see [M13 monitor plan](m13-monitor-plan-v1.md). If its task has merged when M8 starts, this task only checks the pin and extends it to the phase 3 needs; otherwise it runs as written.

### Task 718: MCP server npm dependencies seed (M)
- **Files.** `tools/seeds/mcp-server-dependencies.json`; `tools/seed-baseline-tests.mjs` extended, or a sibling if
  it would pass 300 lines; `package.json` `seed:mcp`.
- **Behaviour.** Seed 706's dependency set at 712's versions into pnpm's store, as the baseline seed does, so a
  generated `packages/mcp-server` installs offline.
- **Tests.** `it('plans the MCP dependency set from the seed list')`; `it('fails offline with the seed command
  named')`. **Commit:** `feat(tools): seed the MCP server dependencies`. **Depends on:** 712.
  **Consumes:** 706's dependency list, v6. **Produces:** `pnpm seed:mcp` and its cache key (for 733).

### Task 719: Go CLI libraries seed (S)
- **Files.** `tools/seeds/go-modules.txt` (the 712 libraries added); `tools/seed-go-modules.mjs` only if the list
  format needs it.
- **Tests.** `it('includes the CLI libraries in the Go seed plan')`. **Commit:** `feat(tools): seed the Go CLI
  libraries`. **Depends on:** 712. **Consumes:** v6's Go libraries. **Produces:** the Go seed plan with them, under
  `pnpm seed:go`'s existing cache key (for 733).

The briefs for 720–737 and the self-review are on [tasks 2](m8-evidence-plan-tasks-2-v1.md).
