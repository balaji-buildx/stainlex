---
title: M7 migration plan, tasks 2 (v1) — tasks 611–628, `stainlex migrate` and `stainlex adopt`
version: 1
status: accepted with the design 2026-11-10 (ON-12, ON-13; approval delegated to the controller overnight)
milestone: M7
---

# M7 migration plan, tasks 2

This page continues the [M7 migration plan](m7-migration-plan-v1.md) for **stainlex**, the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration. The global constraints, the review
focus and the consumed M6 interfaces are on the main page and apply to every task here. The design is the
[M7 design](m7-design-v1.md) §3.2–3.3 and its [appendix](m7-design-appendix-v1.md) §B–§D.

## L2 — `stainlex migrate`

### Task 611: discovery gaps (M)
Close the gaps in `packages/config/src/services/workspace-discovery.service.ts` against
[compatibility mode](../../04-migration/compatibility-mode.md) §1, rules 1–5:
- config order `stainlex.yml`, `stainless.yml`, then exactly one `*.stainless.yml`; spec order `openapi.yml`,
  `openapi.json`;
- two candidates at one rung raise `Migration/AmbiguousConfigFile` (Fatal), naming both;
- the workspace file's `project` is recorded;
- `ConfigDiscoveryStep` (`packages/config/src/enums/config-discovery-step.enum.ts`) gains one member per new rule, and
  the result names the step that matched. `workspaceFileNames` is unchanged.

**Tests** (`workspace-discovery.service.spec.ts`): `stainlex.yml` beside `stainless.yml` picks `stainlex.yml`; `a.stainless.yml`
plus `b.stainless.yml` gives exactly one `Migration/AmbiguousConfigFile`; `openapi.yml` wins over `openapi.json`; the
three existing steps keep their results. Commit: `feat(config): discovery rules 1-5 of compatibility mode`.
**Depends on:** 603.

### Task 612: key and extension classification (M)
`packages/migrate/src/services/migration-classification.service.ts` (name proposed). Every config key and every
`x-stainless-*` extension gets exactly one status of `MigrationKeyStatus` (`honoured`, `honouredLocal`, `renamed`,
`unsupported`, `undocumented`, `notYetHonoured`) and its owning feature. Sources, reused unchanged:
`KeyOwnershipRegistryService`, `packages/config/src/constants/honoured-keys.constant.ts`,
`UnhonouredKeyReportService` and F8's extension catalogue. No new table. Effective editions come from `EditionService`
(missing means oldest, no cascade).

**Tests:** `targets.node` → `renamed` (to `targets.typescript`); an unknown key → `undocumented` with
`Config/UndocumentedKey`; a known key not yet built → `notYetHonoured` with `Config/NotYetHonoured`; the status count
equals the key count for `stainless-docs-platform-pet-store`. Commit: `feat(migrate): classify every key and extension`.
**Depends on:** 611.

### Task 613: the report writers and the command (M)
- Markdown, or JSON with `--format json`, in compatibility mode §6's six sections, ordered by severity, file, line and
  code. `--out <dir>` writes both files. Non-zero exit (`ExitCode.failed`) on any unsuppressed Error or Fatal.
- The report names the discovery rule that matched (task 611).
- `apps/cli`: register `migrate`; remove it from `later-phase-commands.constant.ts`. `cli-program.service.spec.ts`
  asserts the list no longer holds `migrate`. The JSON joins the CLI result schema (`apps/cli/src/schemas/`).

**Tests:** two runs give byte-identical Markdown and JSON; the JSON validates against the schema; a config with one
unsuppressed Error exits 1; the same with an F4 ignore entry exits 0. Commit: `feat(migrate): the migrate report and
command`. **Depends on:** 612.

### Task 614: `migrate --write` (S)
Only compatibility mode's two opt-in rewrites, as `ConfigFixPatchService` patches: the `$schema` comment, and
`targets.node` → `targets.typescript`. Nothing else is ever written.

**Tests:** a config needing both gets both and no other byte changes (diff of the rest is empty); a config needing
neither is unchanged (same SHA-256). Commit: `feat(migrate): migrate --write`. **Depends on:** 613.

### Task 615: `migrate --check-export` (M)
`packages/migrate/src/services/export-check.service.ts` (name proposed) with `--repo <path>`, repeatable. Implements
appendix §B exactly:
- X1, X2, X6, X7, X12 missing → `Migration/ExportIncomplete` (Error); X3, X5 → the same code at Warning;
- X4 and X8–X11 are listed as **manual** and never claimed;
- X7 runs `git cherry <integrated> generated` through `GitRepositoryService` and also raises
  `Adoption/GeneratedNotIntegrated` (Fatal) on any `+` line.

**Tests** on scripted local repos (fixture builder from task 628, landed early as test support): one test per item,
each raising exactly one diagnostic at its severity; a complete export gives 0 Errors and five manual lines. Commit:
`feat(migrate): migrate --check-export`. **Depends on:** 613, M6 task 533.

### Task 616: F46 acceptance 1 (M)
`packages/migrate/src/services/migrate.acceptance.spec.ts`, test `f46-acceptance-1`:
- iterate every directory in `test/fixtures/config/real/`; **assert the count equals the number task 600 recorded**
  (17 before task 600), never a hard-coded 17;
- each report lists every key with a status and owner (key count = classified count);
- every config whose keys are all documented builds with `stainlex build` at 0 Errors.

Commit: `test(migrate): F46 acceptance 1 over the real configs`. **Depends on:** 613, 600.

---

## L3 — `stainlex adopt <repo>`

Every git operation runs in the scratch clone `.stainlex/adopt/<repo-name>/` through M6's `GitRepositoryService`.
The user's clone is never written. Services live in `packages/migrate/src/services/adoption-*.service.ts` (names
proposed in each report).

### Task 617: layout detection and refusals (M)
- Read repo adoption §1's signals and pick `AdoptionLayoutVariant`: `plain`, `hashesPresent`, `partlyMigrated`,
  `neverLinked`, `stlc` (appendix §C).
- Refuse with `Adoption/ForeignGenerator` (Fatal) on `.castiron.stats.yml` or `castiron/*` / `codegen/castiron/*`
  branches, and with `Adoption/NotStainlessLayout` (Fatal) with no `generated` or no integrated branch.
- stlc snapshots are read as a C0 cross-check report line only.
- `apps/cli`: register `adopt`; remove it from `later-phase-commands.constant.ts`, asserted in
  `cli-program.service.spec.ts`.

**Tests:** one scripted repo per variant gives that variant; the `.castiron.stats.yml` repo refuses with no network
read (the fetch stub records 0 calls). Commit: `feat(migrate): adopt layout detection`. **Depends on:** 603, M6 566.

### Task 618: preconditions 1–4 (M)
1. `--frozen-at <ISO time>` required; any `stainless-app[bot]` commit (identity from `@stainlex/repo`'s constant)
   after it, on any branch → `Adoption/StainlessBotActive` (Error). The App write-access check prints as runbook
   section D's manual step.
2. `git cherry` with a `+` → `Adoption/GeneratedNotIntegrated` (Fatal).
3. The ladder (task 619).
4. A dirty tree or an integrated tip not containing the mirror's tip (`git merge-base --is-ancestor`) → exit 2,
   naming the branch.

**Tests:** a bot commit one second after `--frozen-at` raises; one second before does not; each refusal names its
branch. Commit: `feat(migrate): adopt preconditions`. **Depends on:** 617.

### Task 619: the input pinning ladder (L)
`adoption-input-pinning.service.ts` implements rungs 1–5 of design §3.3 step 2 as a pure function of (repo, flags):
- rung 2: raw-byte MD5 of each candidate against `config_hash`/`openapi_spec_hash`; match pins, mismatch →
  `Adoption/InputHashMismatch`; the `openapi_spec_url` SHA-256 is reported, never a gate;
- rung 3: `configured_endpoints` equals stainlex's count, else `InputHashMismatch`;
- rung 4 (stlc, `--config-repo`): the last config-repo commit at or before G0's committer time changing
  `stainless_config` or `openapi_spec`; exactly one such commit between the previous generated commit and G0, else
  `Adoption/InputsUnpinned`; date-paired results keep `InputsUnpinned` (Error) until suppressed with a `reason`;
- rung 5: the exported transformed spec equals stainlex's transform semantically, else `InputHashMismatch`;
- no candidate, or rungs 1 and 3 only on a hash-less repo → `Adoption/InputsUnpinned`.

**Tests:** isaacus-python's pinned MD5s pin at rung 2 (config `9040e735…`); a one-byte config change mismatches;
hypeman's URL SHA-256 differs and still pins; two config commits in the window give `InputsUnpinned`; the same inputs
twice give an identical rung trace. Commit: `feat(migrate): the adopt input pinning ladder`. **Depends on:** 618.

### Task 620: scratch clone and T1 (M)
Clone into `.stainlex/adopt/<repo-name>/` (refusing if it exists), run `stainlex build` at the pinned S and C into a
scratch worktree, and write the manifest version into the release-managed paths (repo adoption §4). The user's clone's
`git status --porcelain` and every ref SHA are unchanged afterwards.

**Tests:** refs and status of the source repo before and after are equal; deleting the scratch directory is the whole
rollback before `--push`. Commit: `feat(migrate): adopt scratch clone and regeneration`. **Depends on:** 619.

### Task 621: drift classification (L)
D = diff(G0, T1), classified in order: (1) public surface through `ISurfaceReader` on G0 and T1, any breaking or
additive symbol → `Adoption/PublicSurfaceDrift` (Error) naming the symbol and the producing key; (2) scaffolding by
path (workflows, `scripts/`, `.stats.yml`, mock wiring); (3) cosmetic: identical after the pinned formatter and comment
removal; (4) internal: accepted only if parity checks 1–3 pass on G0 against T1 (task 631). A wire difference is
public. In doubt, public.

**Tests:** an added method → `PublicSurfaceDrift`; a reordered import → cosmetic; a changed `scripts/test` → scaffolding;
an internal hunk whose wire recording differs → public. Commit: `feat(migrate): adopt drift classification`.
**Depends on:** 620, M6 532–540.

### Task 622: G1 and integration (M)
- G1: one commit on `generated`, parent G0, tree T1, author `--bot-identity`, message
  `chore(internal): adopt stainlex generator` with a body (version, rung trace, drift summary) and the trailers
  `Stainlex-Generator`, `Stainlex-Spec-Hash`, `Stainlex-Config-Hash`.
- D reaches `next` through M6's merge chain (cherry-pick, AST merge, conflict PR). A conflict opens **one** adoption
  conflict PR. N1 carries `Stainlex-Generated-Commit: <G1 sha>`.

**Tests:** `git rev-parse G1^` equals G0; the three trailers parse with the MD5s of S and C; a forced conflict opens
exactly one PR on the scripted API. Commit: `feat(migrate): adopt G1 and integration`. **Depends on:** 621, M6 558–564.

### Task 623: invariant and rollback (M)
Both checks hold or `Adoption/CustomCodeChanged` (Fatal): diff(N0, N1) = D except conflict-PR hunks (new here); and the
C0/C1 interdiff is empty, through M6's invariant service (task 559), release-managed paths excluded. Rollback per
appendix §C: before push, delete the clone; after push, a revert commit on `generated` (tree G0,
`chore(internal): revert stainlex adoption`, fast-forward) and the PR closed; after merge, a revert PR plus the same
commit. Never a force-push.

**Tests:** one injected custom-line change raises; each of the three rollback paths restores `generated`'s tree to
G0's SHA; no git argument list contains `--force`, `--force-with-lease` or a `+` refspec. Commit:
`feat(migrate): adopt invariant and rollback`. **Depends on:** 622, M6 559.

### Task 624: release state (M)
Read `.release-please-manifest.json` and `release-please-config.json` verbatim through `@stainlex/release`. An
unimplemented field raises `Release/UnsupportedOption` (Error). An open release PR older than 60 days raises
`Adoption/StaleReleasePr` (Warning); repo adoption §5's open-PR table applies as written.

**Tests:** a release PR opened 61 days before the clock (`IClock`) warns, 59 does not; an unknown config field gives
`Release/UnsupportedOption`. Commit: `feat(migrate): adopt release state`. **Depends on:** 620, M6 571–577.

### Task 625: workflows and hosted references (M)
- Generated workflows change only through G1.
- A file outside the generated tree naming any identifier from `@stainlex/repo`'s hosted constant raises
  `Adoption/HostedReferenceInCustomCode` (Error), naming file and line.
- The acceptance 5 scan runs `node tools/check-no-hosted-stainless.mjs --sdk-output --root <N1>/.github`.

**Tests:** a custom `.github/workflows/sync.yml` with `STAINLESS_API_KEY` raises once; a `CHANGELOG.md` mention is not
scanned; the scan on a clean N1 exits 0. Commit: `feat(migrate): adopt workflow scan`. **Depends on:** 620.

### Task 626: `--push` (M)
Through `IGitHost` and `GitRepositoryService`: G1 to `generated` as a fast-forward push; N1 to `stainlex/adopt` with a
PR into the integrated branch (`IReviewRequestHost`). Refused while any unsuppressed Error remains, exit 1.

**Tests** (bare remote with `receive.denyNonFastForwards`, scripted GitHub API): `generated`'s remote tip equals G1;
the API recorded exactly one PR create, head `stainlex/adopt`; with one Error, 0 pushes and 0 API calls. Commit:
`feat(migrate): adopt --push`. **Depends on:** 623.

### Task 627: reports (S)
Markdown and JSON (appendix §C): variant, preconditions, rung trace, drift counts by class with public items, the
invariant result, release state and open PRs, and H1–H12 each marked *done by adopt*, *verified* or *manual*.

**Tests:** byte-identical across two runs; every H-row present exactly once. Commit: `feat(migrate): adopt reports`.
**Depends on:** 623–625.

### Task 628: adopt acceptance on scripted repos (L)
`test/support/stainless-repo-builder.mts` (name proposed): bot-authored `generated`, cherry-picked `next`,
release-please files. `packages/migrate/src/services/adopt.acceptance.spec.ts`:
- `f46-acceptance-2`: `git diff generated..next` after adoption equals the pre-adoption custom diff, line for line;
- `f46-acceptance-4`: the next release PR on the scripted API continues from the manifest version (`1.4.0` →
  `1.4.1` for a `fix`), never a major;
- `f46-acceptance-5`: the `.github` scan finds nothing;
- each of the nine `Adoption/*` codes (appendix §D) raised once by its own scenario, at its severity;
- the `.castiron.stats.yml` refusal, the stale release PR, all three rollback paths, and one push to the fake.

Commit: `test(migrate): adopt acceptance on scripted repos`. **Depends on:** 626, 627.
