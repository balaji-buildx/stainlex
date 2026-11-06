---
title: M2c TypeScript plan tasks (v1) — tasks 135–140, names and self-review
version: 1
status: draft — approved by controller under the user's overnight delegation (2026-11-06)
milestone: M2c
---

# M2c TypeScript plan tasks (v1): tasks 135–140, names and self-review

These are task bodies 135–140 of the [M2c TypeScript plan v1](m2c-typescript-plan-v1.md): the compile case
at zero and the close of M2 (design §4.4 step 5, §4.5 M2c row, §9). The names to confirm and the
self-review follow. The path shorthand and the per-task steps are as on [part 1](m2c-typescript-plan-tasks-v1.md).

---

## Lane 0: the compile case and the close of M2

### Task 135: The compile case at zero errors, promoted (D64, D76; Gate TS-1, TS-14)

**Files.** Whatever the last measurement (tasks 101, 110) still lists against an M2c owner, each fix with
its own test. Known candidates: runtime `internal/builtin-types.ts` (AN's path; `Fetch`, `RequestInfo`,
`RequestInit`, `Response` type aliases), if CP1 left it out; the `path` request option in
`internal/request-options.ts` if the generated SDK lacks it. Test `test/parity/enums/milestone.enum.ts`
(`m2c`, declared between `m2b` and `m2`, because `milestoneOrder` is `Object.values(Milestone)`; TS-14) and `cases.ts`: `compile.real-api-resources-tests` gets `dueAt: Milestone.m2c` and
`parity-milestone.ts` `currentMilestone = Milestone.m2c`, unless an earlier M2c task did so.

**Pinned.** Zero errors, the two TS-1 exclusions named in the output, no adaptation. An error owned by an
M2b feature is reported to the controller, not patched here. An error no task owns is a new finding for
the controller, with the TypeScript code and file.

- [ ] **Step 1: Write the failing tests:** one per remaining owned error class (for example `the runtime
  exports Fetch from internal/builtin-types`), and the case itself.
- [ ] **Steps 2–4.** `pnpm test:parity`: the case passes; tally unchanged at 44 passed, 3 skipped (task
  101's +5 on the M2b close's 39 / 3): the compile case moves from expected failure to must-pass, and an
  expected failure already counts. The owned-error tests sit beside their runtime files, not in `test/parity/`.
- [ ] **Step 5:** Commit `test(parity): the Anthropic tests/api-resources compile with zero errors`.

### Task 136: F21, F34, F35 status notes and the spec index

**Files.** Wiki: dated "M2c status" notes on [F21](../../02-spec/f21-typescript.md),
[F34](../../02-spec/f34-readme-and-repo-scaffolding.md) and [F35](../../02-spec/f35-tests-and-mock-server.md)
(what is built, each acceptance with its test or scenario id, each UNCONFIRMED ruling with its TS-*n*, the
kinds re-owned to phase 2); the [spec index](../../02-spec/index.md) tracker rows for F21, F34, F35 (and F20
from M2b, checked); F6 and F7 notes from tasks 115 and 116 checked.

- [ ] **Step 1:** Make each note as a dated append; never rewrite earlier notes.
- [ ] **Step 2:** `python tools/verify-wiki.py` PASS.
- [ ] **Step 3:** Commit `docs(wiki): M2c status notes for F21, F34 and F35`.

### Task 137: The whole-M2 proof run (design §9, D64; Gate TS-14)

**Files.** E2E `test/e2e/m2-typescript-target.e2e.spec.ts` gains `every M2c acceptance passes`: it lists
`f21-acceptance-1, -2, -5, -6`, `f34-acceptance-1..6` and `f35-acceptance-1..5`, and fails naming each id it
misses. `test/parity/parity-milestone.ts`: `currentMilestone = Milestone.m2`. Wiki: the proof record in the
parity plan §13 and on the [M2 design](m2-design-v1.md) as a dated "M2 proof" append.

**Pinned (the gate, D64).**
1. **Conformance.** `stainlex conformance --target typescript` exits 0 on Node 24 with every F20 contract
   row covered (F20 acceptance 1, M2b's coverage audit), run through the real CLI with `--format json`,
   the report kept in the record. Task 120's matrix result is attached: Node 22 and Bun if installed;
   Node 18, Deno and any absent runtime recorded as gaps (D72, TS-13).
2. **The Anthropic compile case** passes (task 135), **and every other M2 parity case** passes with
   `currentMilestone` at `m2` (parity §5): every case due at `m2a`, `m2b`, `m2c` or `m2`. `adaptations`
   is empty. `needsRealConfig` cases stay skipped.
3. The M1 e2e, M2a and M2b e2e entries, and `pnpm check` are green.

- [ ] **Step 1: Write the failing test** (it fails until every lane's acceptance exists).
- [ ] **Step 2:** Run the CLI conformance, `pnpm test:e2e`, `pnpm test:parity` and `pnpm check`. A failing
  behaviour goes back to its owning task; this task fixes wiring only.
- [ ] **Step 3:** Record the tally as a delta from the M2b close (39 / 3 → **44 passed, 3 skipped**:
  task 101's +5) and the conformance report summary.
  `python tools/verify-wiki.py` PASS.
- [ ] **Step 4:** Commit `test(e2e): the M2 proof: conformance, the compile case and every M2 parity case`.

### Task 138: The benchmark, reported against ≤ 9 (design §4.4, §9; controller-run)

**Gate:** controller-run when ≥ 9 GB RAM is free (the per-milestone benchmark run is approved; reconciled
2026-11-06, R6). If less is free, the controller waits and does not shrink the run.

**Files.** [M1b benchmark](m1b-benchmark-v1.md): a dated "M2c re-run" section.

**Pinned.** `pnpm benchmark`, serial, under the 6 GiB heap cap, with the generated tests passing against
Prism. The record: the pruned count against ≤ 9 of 3,645 (reported, not gated, D64), by remaining kind and
owner; the expected residue is the 5 NDJSON request bodies (M2-Q22) and the 4 methods on the undefined
`pages_upload_token`; the median build time, peak RSS, and the test count with the new unit tests. Above
the bound, each cause with its owner and milestone. No code changes.

- [ ] **Step 1:** Run and record. **Step 2:** `python tools/verify-wiki.py` PASS.
- [ ] **Step 3:** Commit `docs(wiki): record the M2c benchmark re-run`.

### Task 139: Pending work, errata, parity amendments, `_exports`

**Files.**
- [Pending work](../../05-roadmap/pending-work.md) §2: confirm each row CP6 names is ticked with its commit;
  every row left names an owner outside M2. §0: the `_exports` row.
- [Phase 1 plan](../phase-1-plan-v1.md): a dated errata append, M2 done (D60, D64), the TS-4 re-owned kinds
  and TS-1's two excluded files.
- [Parity gate plan](parity-gate-plan-v1.md) §13: the final M2 tally and the cases promoted in M2c.
- `wiki/_exports/`: regenerated with `python tools/generate-exports.py` (never hand-edited).

- [ ] **Step 1:** Make each edit as a dated append or tick. **Step 2:** `python tools/verify-wiki.py` PASS.
- [ ] **Step 3:** Commit `docs(wiki): close M2 trackers, errata and exports`.

### Task 140: M2 sign-off records (stop at the user's approval)

**Files.** Wiki: an M2c names page `m2c-names-to-confirm-v1.md` from this plan's table (added to the
phase-1 `index.md`), and a draft "M2 closed" entry for the controller to number in the
[M2 decision log](../../06-decisions/decision-log-phase-1-m2.md) after the user approves. The status line
of `CLAUDE.md` and [wiki/README](../../README.md) move from M0 to "M2 built on `m2c-typescript`" only after
that approval. No PR is opened and nothing is pushed without the user's say-so (D74).

- [ ] **Step 1:** Write the names page and the draft entry; stop and hand the controller the proof record
  (tasks 137, 138) for the user.
- [ ] **Step 2 (after approval):** the status lines, the decision-log number. `python tools/verify-wiki.py`
  PASS. Commit `docs(wiki): M2 signed off`.

---

## Names to confirm

Names are suggest-and-confirm; none is used until confirmed.

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| Parity | `ICompileCase`, `ICompileOutcome`, `compile-runner.ts`, `compile.stainless.yml`, `reference.json` `testsCommit` and `testFiles` | 101 | `compile-case.ts` |
| Milestone | `Milestone.m2c = 'M2c'` | 135 | — |
| Service (TS) | `TestValueListService` (`test-value-list.service.ts`) | 102 | `TestValueCollectionService` |
| Service (config) | `TargetAliasService` (if split out) | 103 | inline in `ConfigValidationService` |
| Artefacts | `PackageJsonService`, `sdk-build-script.constant.ts`, `sdk-postprocess-script.constant.ts`, `scripts/utils/postprocess-files.cjs` | 105 | — |
| Artefacts | `MigrationFileService` | 106 | a method of `OrganisationFilesService` |
| Model | `IModelDefinition.wireUse`, `ModelWireUse` (`request`, `response`, `both`) | 108 | `isRequestUsed` and `isResponseUsed` |
| Naming | `TypeScriptNamingService.toParamVariantName`; `ParamsDeclarationService` | 109 | `toRequestVariantName` |
| Owner string | `F21 (phase 2)`, `F7 (phase 2)` | 116 | `(M3)` |
| Model | `IClientModel.browser`, `IBrowserModel { state, message, headers }` | 117 | — |
| Slot | `browserGuard` (design §5.1) | 117 | — |
| Format | `IScenarioClient.browserLike`; fixture `browser` | 117 | `browserGlobals` |
| Model | `IMethodModel.skipTestReason`, `ISdkModel.testSettings`, `ITestSettingsModel.isMockTestDisabled` | 121 | — |
| Service (TS) | `EndpointTestSkipService` (if split out) | 121 | — |
| Model | `IClientOptionModel.isRequiredInTests` | 122 | — |
| Model | `IParameterModel.example`, `IPropertyModel.example`, `IParameterModel.description` | 123, 114 | — |
| Runtime tests | `runtime/tests/` templates; `ClientCoreTestSlot` (`testClientImport`, `testClientOptions`, `testEnvironmentVariables`); `ClientCoreTestFileService` | 125 | `test-templates/` |
| Fixture | `endpoints-30`, `readme` | 127, 132 | — |
| Model | `ISdkModel.readme`, `IReadmeModel`; `IReadmeExampleModel.{slot, responseProperty, assignTo, fileParam, filePath, exampleProperties}` | 128 | — |
| Artefacts | `ApiMdFileService`, `OrganisationFilesService`, `ReadmeSectionService`; `tests/readme/<n>.ts` | 129, 131–133 | `RepoDocumentsService` |
| E2E | `test/e2e/m2-typescript-target.e2e.spec.ts` (design §4.5) | 103 | one per feature |
| Wiki | `m2c-names-to-confirm-v1.md` | 140 | — |

## Self-review

**Coverage of design §4.4.**
- Step 1 (F21): `targets.node` (103), browser guard (117), root exports (118), refused kinds (111–113, 116),
  descriptions (114), dual output (105), matrix (120, on M2b task 84's runner), `MIGRATION.md` (106), `open`/`ping`/`close` (119),
  the compile case first (101) and at zero (135), D2-a (108–110).
- Step 2 (F35): the split first (102), unit tests after F18 (125, 126), keys (121, 122), examples (123),
  `unsatisfiableComposition` (124), P12-c (122), the 30-endpoint fixture (127).
- Step 3 (F34): `api.md` (129), README last (132, 133), `LICENSE` and `file_header` (130), scripts and CI
  (107), organisation documents (131), `noPackageName` (104, M2-Q34).
- Step 4: F7 `namingOverride` and `emptyUnion` (116), F6 parameter `deprecated` (115), `_exports` (139).
- Step 5: the proof (137), status (136), errata (139), sign-off (140), benchmark (138).

**Acceptance.** F21: 1 (120), 2 (105), 5 (103), 6 (117); 3 and 4 are M3. F34: 1–6 (134). F35: 1–5 (127).
`every M2c acceptance passes` (137).

**Appendix D.** The F34 attribution row (128). TS-7 amends F35; TS-6 changes F4's catalogue (133).

**Benchmark bound.** The ≤ 9 bound needs F21's 76 (111: 66, 113: 6, 112: 4) and F35's 6 (124); the 30
pattern methods were M2a foundation task 8's. Where task 100 finds no CF form for a body class or
`tag_category`, task 138 reports those methods against their phase 2 owner.

**Type consistency.** `ClientBaseTemplateService.fillTemplate<TSlot>` serves three slot sets (client base, query,
client-core tests). `IParameterModel` gains `description` (114), `example` (123) and a filled `deprecation`
(115) in one lane order. TS-2 replaces protocol task 51's form for both-sided declared models only; one-sided
models and inline types keep it, so the M1 surface cases are unchanged.

**Not in M2c.** `enable_treeshaking` (M2-Q28), F21 acceptance 3 and 4 (M3), the TypeScript form of a
deprecated parameter (UNCONFIRMED), the kinds TS-4 re-owns, and NDJSON request bodies (M2-Q22).
