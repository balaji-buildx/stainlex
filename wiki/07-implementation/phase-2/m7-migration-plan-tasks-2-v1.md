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
[compatibility mode](../../04-migration/compatibility-mode.md) §1, rules 1–5: config order `stainlex.yml`,
`stainless.yml`, then exactly one `*.stainless.yml`; spec order `openapi.yml`, `openapi.json`; two candidates at one
rung → `Migration/AmbiguousConfigFile` (Fatal) naming both; the workspace `project` recorded; the matched rule named.
**Consumes:** `ConfigDiscoveryStep`, `workspaceFileNames` (unchanged). **Produces:** one `ConfigDiscoveryStep` member
per new rule, and the matched step on the discovery result.

**Tests** (`workspace-discovery.service.spec.ts`): `it('prefers stainlex.yml over stainless.yml')`; `it('raises one
Migration/AmbiguousConfigFile for two *.stainless.yml files')`; `it('prefers openapi.yml over openapi.json')`;
`it('keeps the three existing steps')`. Commit: `feat(config): discovery rules 1-5 of compatibility mode`.
**Depends on:** 603.
**Ruling (2026-11-12, controller, R18):** the `prefers stainlex.yml over stainless.yml` test is dropped. F2, compatibility
mode §1, key-mapping and R18 make `stainlex.yml` beside `stainless.yml` a Fatal `Migration/AmbiguousConfigFile`, and the
existing test for it stays. Task 611 adds the per-rule steps (`currentDirectoryStainlexYml`, `currentDirectoryStainlessYml`,
`currentDirectoryPerProjectConfig`) and `discoveryStep` on `IWorkspace` instead. The old `currentDirectoryFallback` step is
split into those three, so the brief's `keeps the three existing steps` test is stale and now covers `--config` and the
workspace `stainless_config` only.

### Task 612: key and extension classification (M)
Every config key and `x-stainless-*` extension gets exactly one `MigrationKeyStatus` (`honoured`, `honouredLocal`,
`renamed`, `unsupported`, `undocumented`, `notYetHonoured`) and its owning feature. No new table. Effective editions
from `EditionService` (missing means oldest, no cascade). **Consumes:** `KeyOwnershipRegistryService`,
`honoured-keys.constant.ts`, `UnhonouredKeyReportService`, F8's extension catalogue. **Produces:**
`MigrationClassificationService`, `IClassifiedKey`, `MigrationKeyStatus` (names proposed).

**Tests** (`migration-classification.service.spec.ts`): `it('classifies targets.node as renamed to
targets.typescript')`; `it('classifies an unknown key as undocumented with Config/UndocumentedKey')`; `it('classifies a
known unbuilt key as notYetHonoured with Config/NotYetHonoured')`; `it('classifies every key of the pet-store config
once')`. Commit: `feat(migrate): classify every key and extension`. **Depends on:** 611.

### Task 613: report writers and the command (M)
Markdown, or JSON with `--format json`, in compatibility mode §6's six sections, ordered by severity, file, line and
code; `--out <dir>` writes both; `ExitCode.failed` on any unsuppressed Error or Fatal. `apps/cli` registers `migrate`
and removes it from `later-phase-commands.constant.ts`; the JSON joins `apps/cli/src/schemas/`. **Produces:**
`MigrationReportService`, `IMigrationReport`, `migrate-result.schema.ts`.

**Tests:** `cli-program.service.spec.ts` `it('no longer lists migrate as a later-phase command')`;
`migration-report.service.spec.ts` `it('writes byte-identical reports on two runs')`, `it('validates the JSON against
the schema')`, `it('exits 1 on an unsuppressed error and 0 once it is ignored')`. Commit: `feat(migrate): the migrate
report and command`. **Depends on:** 612.

### Task 614: `migrate --write` (S)
Only the two opt-in rewrites, as `ConfigFixPatchService` patches: the `$schema` comment and `targets.node` →
`targets.typescript`. **Consumes:** `ConfigFixPatchService`.

**Tests** (`migration-write.spec.ts`): `it('applies both rewrites and changes no other byte')`; `it('leaves a config
needing neither at the same SHA-256')`. Commit: `feat(migrate): migrate --write`. **Depends on:** 613.

### Task 615: `migrate --check-export` and the scripted-repo builder (M)
Appendix §B exactly, with `--repo <path>` repeatable: X1, X2, X6, X7, X12 missing → `Migration/ExportIncomplete`
(Error); X3, X5 → the same at Warning; X4, X8–X11 listed as **manual**, never claimed; X7 runs `git cherry <integrated>
generated` and also raises `Adoption/GeneratedNotIntegrated` on any `+`. **Consumes:** `GitRepositoryService` (adds the
`@stainlex/repo` dependency; M6 task 533 has none of its own). **Produces:** `ExportCheckService`, and test support
`test/support/stainless-repo-builder.mts` (bot-authored `generated`, cherry-picked `next`, tags, release-please files;
name proposed), which task 628 extends.

**Tests** (`export-check.service.spec.ts`): one `it('raises X<n> at <severity>')` per checked item, each raising
exactly one diagnostic; `it('passes a complete export with five manual lines')`. Commit: `feat(migrate): migrate
--check-export`. **Depends on:** 613, M6 533.

### Task 616: F46 acceptance 1 (M)
`packages/migrate/src/services/migrate.acceptance.spec.ts`, `it('f46-acceptance-1')`: iterate every directory in
`test/fixtures/config/real/` and **assert the count equals the number task 600 recorded** (17 before it), never a
literal 17; each report's classified count equals its key count; every all-documented config builds with 0 Errors.
Commit: `test(migrate): F46 acceptance 1 over the real configs`. **Depends on:** 613, 600.

---

## L3 — `stainlex adopt <repo>`

Every git operation runs in `.stainlex/adopt/<repo-name>/` through M6's `GitRepositoryService`; the user's clone is
never written. Services live in `packages/migrate/src/services/adoption-*.service.ts`; each report proposes its names.
**Produces** throughout: `IAdoptionRun` (the step results that the report renders).

### Task 617: layout detection and refusals (M)
Pick `AdoptionLayoutVariant` (`plain`, `hashesPresent`, `partlyMigrated`, `neverLinked`, `stlc`) from repo adoption §1's
signals. `.castiron.stats.yml` or `castiron/*` / `codegen/castiron/*` → `Adoption/ForeignGenerator` (Fatal); no
`generated` or integrated branch → `Adoption/NotStainlessLayout` (Fatal). stlc snapshots are a C0 cross-check line.
`apps/cli` registers `adopt` and removes it from `later-phase-commands.constant.ts`. **Produces:**
`AdoptionLayoutService`, `AdoptionLayoutVariant`.

**Tests:** `cli-program.service.spec.ts` `it('no longer lists adopt as a later-phase command')`;
`adoption-layout.service.spec.ts` `it('detects the <variant> layout')` ×5; `it('refuses a castiron repo with no network
read')` (the fetch stub records 0 calls). Commit: `feat(migrate): adopt layout detection`. **Depends on:** 603, 615.

### Task 618: preconditions 1–4 (M)
1. `--frozen-at` required; a `stainless-app[bot]` commit after it on any branch → `Adoption/StainlessBotActive`. The
   App write-access check prints as runbook section D's manual step.
2. `git cherry` with a `+` → `Adoption/GeneratedNotIntegrated`.
3. The ladder (619).
4. A dirty tree or an integrated tip not containing the mirror's tip → exit 2, naming the branch.

**Consumes:** the hosted constant **imported** from `@stainlex/repo` (this task adds the dependency).

*Note 2026-11-10 (task 602, [interface delta](m7-interface-delta-v1.md)):* M6 task 585 creates the constant
(`hostedStainlessIdentifiers`), so this task also **depends on M6 585**. **Produces:**
`AdoptionPreconditionService`.

**Tests:** `adoption-precondition.service.spec.ts` `it('raises StainlessBotActive one second after --frozen-at, not
before')`, `it('refuses a dirty tree with exit 2 naming the branch')`; `tools/harness.spec.ts` `it('finds exactly one
hosted-identifiers file, under packages/repo')`. Commit: `feat(migrate): adopt preconditions`. **Depends on:** 617.

### Task 619: the input pinning ladder (L)
Rungs 1–5 of design §3.3 step 2, a pure function of (repo, flags): rung 2 raw-byte MD5s pin or raise
`Adoption/InputHashMismatch`, the `openapi_spec_url` SHA-256 reported only; rung 3 `configured_endpoints`; rung 4 (stlc,
`--config-repo`) the single config commit in the window, date-paired, `Adoption/InputsUnpinned` until suppressed with a
`reason`; rung 5 the exported transformed spec; no candidate, or rungs 1 and 3 only on a hash-less repo →
`InputsUnpinned`. **Produces:** `AdoptionInputPinningService`, `IRungResult`.

**Tests** (`adoption-input-pinning.service.spec.ts`): `it('pins isaacus-python at rung 2 (config 9040e735…)')`;
`it('raises InputHashMismatch on a one-byte config change')`; `it('pins hypeman although its URL SHA-256 differs')`;
`it('raises InputsUnpinned for two config commits in the window')`; `it('gives an identical rung trace twice')`.
Commit: `feat(migrate): the adopt input pinning ladder`. **Depends on:** 618.

### Task 620: scratch clone and T1 (M)
- **Dated 2026-11-14 (controller, from the task 619 report).** Two hand-offs from 619. (1) Rung 4 with no `--spec`/`--config`: measure the config-repo commit as its own candidate inside the scratch clone, building its config and spec and counting as rung 3 does, instead of failing. (2) Move 619's in-place read-only git reads on the user's repo into the scratch clone.
Clone into `.stainlex/adopt/<repo-name>/` (refusing if it exists), build at S and C, and write the manifest version
into the release-managed paths (repo adoption §4). **Consumes:** the build pipeline, `GitRepositoryService`.
**Produces:** `AdoptionWorkspaceService`.

**Tests** (`adoption-workspace.service.spec.ts`): `it('leaves the source repo refs and status unchanged')`;
`it('rolls back before --push by deleting the scratch directory')`. Commit: `feat(migrate): adopt scratch clone and
regeneration`. **Depends on:** 619.

### Task 621: drift classification (L)
D = diff(G0, T1), in order: (1) public surface via `ISurfaceReader` on G0 and T1 → `Adoption/PublicSurfaceDrift`
naming the symbol and key; (2) scaffolding by path; (3) cosmetic (formatter plus comment removal); (4) internal,
accepted only if parity checks 1–3 pass. In doubt, public; a wire difference is public. **Resolution:** check (4) goes
through a port this task defines, `IParityCheck` (`packages/migrate/src/ports/parity-check.port.ts`; name proposed),
stubbed in this task's tests and implemented by task 631, so L3 does not wait for M5. **Consumes:** `ISurfaceReader`,
`IPublicSurface` (adds `@stainlex/surface`). **Produces:** `AdoptionDriftService`, `DriftClass`, `IParityCheck`.

**Tests** (`adoption-drift.service.spec.ts`): `it('raises PublicSurfaceDrift for an added method')`; `it('classes a
reordered import as cosmetic')`; `it('classes scripts/test as scaffolding')`; `it('classes an internal hunk public when
the stub reports a wire difference')`. Commit: `feat(migrate): adopt drift classification`. **Depends on:** 620, M6
532–540.

### Task 622: G1 and integration (M)
G1: one commit on `generated`, parent G0, tree T1, author `--bot-identity`, message
`chore(internal): adopt stainlex generator` with a body (version, rung trace, drift summary) and the three trailers.
D reaches `next` through M6's merge chain; a conflict opens **one** adoption conflict PR; N1 carries
`Stainlex-Generated-Commit: <G1 sha>`. **Consumes:** the merge chain, `IReviewRequestHost`. **Produces:**
`AdoptionIntegrationService`.

**Tests** (`adoption-integration.service.spec.ts`): `it('makes G1 a child of G0')`; `it('writes the three trailers with
the MD5s of S and C')`; `it('opens exactly one conflict PR on the scripted API')`. Commit: `feat(migrate): adopt G1 and
integration`. **Depends on:** 621, M6 558–564.

### Task 623: invariant and rollback (M)
`Adoption/CustomCodeChanged` (Fatal) unless diff(N0, N1) = D (bar conflict-PR hunks; new here) **and** the C0/C1
interdiff is empty through M6's invariant service. Rollback per appendix §C (three paths), never a force-push.
**Consumes:** the invariant service. **Produces:** `AdoptionInvariantService`, `AdoptionRollbackService`.

**Tests:** `it('raises CustomCodeChanged for one injected custom-line change')`; `it('restores G0's tree on
generated by <path>')` ×3; `it('builds no --force, --force-with-lease or + refspec')`. Commit: `feat(migrate): adopt
invariant and rollback`. **Depends on:** 622, M6 559.

### Task 624: release state (M)
Read the manifest and `release-please-config.json` verbatim; an unimplemented field → `Release/UnsupportedOption`; an
open release PR older than 60 days → `Adoption/StaleReleasePr` (Warning); repo adoption §5's open-PR table as written.
**Consumes:** `@stainlex/release` (adds the dependency), `IClock`. **Produces:** `AdoptionReleaseStateService`.

**Tests** (`adoption-release-state.service.spec.ts`): `it('warns for a release PR 61 days old and not 59')`;
`it('raises Release/UnsupportedOption for an unknown field')`. Commit: `feat(migrate): adopt release state`.
**Depends on:** 620, M6 571–577.

### Task 625: workflows and hosted references (M)
Generated workflows change only through G1. A file outside the generated tree naming a hosted identifier →
`Adoption/HostedReferenceInCustomCode`, with file and line. The acceptance 5 scan runs
`node tools/check-no-hosted-stainless.mjs --sdk-output --root <N1>/.github`. **Consumes:** the hosted constant.
*Note 2026-11-10 (task 602):* the constant is created by M6 task 585; this task depends on it.
**Produces:** `AdoptionWorkflowScanService`.

**Tests** (`adoption-workflow-scan.service.spec.ts`): `it('raises once for STAINLESS_API_KEY in a custom workflow')`;
`it('does not scan CHANGELOG.md')`; `it('passes a clean N1')`. Commit: `feat(migrate): adopt workflow scan`.
**Depends on:** 620.

### Task 626: `--push` (M)
G1 to `generated` as a fast-forward; N1 to `stainlex/adopt` with a PR into the integrated branch. Refused, exit 1,
while an unsuppressed Error remains. **Consumes:** `IGitHost`, `GitRepositoryService`. **Produces:**
`AdoptionPushService`.

**Tests** (bare remote with `receive.denyNonFastForwards`, scripted API): `it('fast-forwards generated to G1')`;
`it('opens one PR with head stainlex/adopt')`; `it('pushes nothing and calls no API with one error')`. Commit:
`feat(migrate): adopt --push`. **Depends on:** 623.

### Task 627: reports (S)
- **Dated 2026-11-14 (coordinator ruling on task 621).** Drift is classified per file (`IClassifiedDriftPath`), not per hunk: a reordered import splits into hunks that are each not cosmetic. The report's "hunk counts by class" (appendix §C) therefore come from the file classes, each hunk of a file counted in its file's class.
- **Dated 2026-11-14 (coordinator ruling on task 621, fix round 1).** Public drift is counted from `IAdoptionDrift.surfaceChanges` and `parityDifferences`, not from `paths` alone. A file holding an added method is classed `internal` unless parity then reports a difference, because surface changes are not mapped onto paths.
Markdown and JSON per appendix §C, including H1–H12 each *done by adopt*, *verified* or *manual*. **Produces:**
`AdoptionReportService`, `adopt-result.schema.ts`.

**Tests:** `it('writes byte-identical reports on two runs')`; `it('lists every H-row once')`. Commit: `feat(migrate):
adopt reports`. **Depends on:** 623–625.

### Task 628: adopt acceptance on scripted repos (L)
Extends task 615's builder. `packages/migrate/src/services/adopt.acceptance.spec.ts`, with the real `IParityCheck` from
631:
- `it('f46-acceptance-2')`: `git diff generated..next` after adoption equals the pre-adoption custom diff, line for line;
- `it('f46-acceptance-4')`: the next release PR continues from the manifest (`1.4.0` → `1.4.1` for a `fix`);
- `it('f46-acceptance-5')`: the `.github` scan finds nothing;
- `it('raises <code> once')` for each of the nine `Adoption/*` codes (appendix §D), at its severity;
- the castiron refusal, the stale release PR, the three rollback paths, one push to the fake.

Commit: `test(migrate): adopt acceptance on scripted repos`. **Depends on:** 626, 627, 631.
