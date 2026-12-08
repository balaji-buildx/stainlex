---
title: M7 close plan (v1) — tasks 629–660, the parity proof, the handover, the M7b close of phase 2, and the self-review
version: 1
status: accepted with the design 2026-11-10 (ON-12, ON-13; approval delegated to the controller overnight)
milestone: M7
---

# M7 close plan

This page finishes the [M7 migration plan](m7-migration-plan-v1.md) for **stainlex**, the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration. It holds the parity proof and the
handover (tasks 629–646; [M7 design](m7-design-v1.md) §3.4–3.5, [appendix](m7-design-appendix-v1.md) §A), the M7b
close of phase 2 (design §4, "The M7b close") and the plan's self-review. The global constraints on the main
page apply. Two standing limits govern this page:
- **No paid CI run, push or PR without the user's say-so.** Delegated design approval does not cover it (design §4).
  Every item that needs the CI run closes as **"ready, awaiting say-so"** until the user runs or approves it.
- **ON-12.** Fixture shortfalls are reported in the proof (task 657), not treated as a stop.

## L4 — the parity proof

### Task 629: Python and Go sections of the Anthropic derived config (M)
Add `targets.python` and `targets.go` to the derived config in `test/parity/anthropic-0.85.0/`. Every value cites the
published SDK at its pin (anthropic-sdk-python v0.90.0 `40155dac`, anthropic-sdk-go v1.31.0 `80df704e`) as
`path:line@sha7` in a comment; an uncitable key is left out and listed. **Consumes:** the M5 target option models
(`IPythonTargetModel`, `IGoTargetModel`).

**Tests** (`parity.spec.ts`): `it('loads the derived config with no undocumented key')`; `it('keeps the M3 TS
surface-differences.json byte-identical')`. Commit: `test(parity): Python and Go sections of the Anthropic derived
config`. **Depends on:** M5 writers.

### Task 630: wire recording for Python and Go baselines (L)
Move `test/parity/recording-proxy.ts` and `test/parity/wire-runner.ts` behind `@stainlex/migrate`, because adopt's
step 4 needs wire checks in product code. A baseline's pytest and `go test` suites run twice through the proxy against
the mock, through `IToolchain`. Normalisation is exactly output parity §5. **Consumes:** `IToolchain`, the mock server.
**Produces:** `WireRecordingService`, `WireComparisonService` (names proposed); `test/parity` re-imports them.

**Tests** (`wire-recording.service.spec.ts`): `it('keeps the TS parity wire results byte-identical after the move')`;
`it('records a scripted Python baseline identically twice')`; `it('records a scripted Go baseline identically twice')`;
`it('reports a changed header as one wire difference')`. Commit: `feat(migrate): wire recording for Python and Go
baselines`. **Depends on:** M5, M6 541.

### Task 631: the per-fixture parity runner (M)
For a fixture and a baseline (R0, the release tag; G0 where public): check 1 (M6's compile check, then the old tests
on the mock), check 2 (`ISurfaceReader` diff), check 3 (task 630). Each failing item → `Parity/PublicSurfaceChanged`
(Error); a missing baseline → `Parity/BaselineMissing`. Writes `parity-result.json` per fixture. **Consumes:** the
baseline compile check, `ISurfaceReader`, the wire services. **Produces:** `ParityRunnerService`, implementing task
621's `IParityCheck`, registered in `migrate.module.ts`; `IParityResult`.

**Tests** (`parity-runner.service.spec.ts`): `it('raises one PublicSurfaceChanged and a check 1 failure for a removed
method')`; `it('raises BaselineMissing for an absent tag')`; `it('implements IParityCheck for adopt')`. Commit:
`feat(migrate): the parity runner`. **Depends on:** 630, M6.

**Note, 2026-11-28 (controller ruling, task 631 fix round 1).** The first test raises two
`Parity/PublicSurfaceChanged`, one for the check 1 compile failure and one for the check 2 removal. That is correct:
each failing item raises one. The test is now named `it('raises one PublicSurfaceChanged per failing item, check 1
and check 2, for a removed method')`. The original text above is kept.

### Task 632: the fixture matrix and the tier C probe (S)
`test/parity/fixture-matrix.ts`, a typed constant of appendix §A as updated by task 600, committed **before** any
verdict. The tier C probe: stainlex's endpoint count and `api.md` resource and method set equal R0's, else the fixture
is demoted (recorded with its reason) before any check runs. **Produces:** `IParityFixture`
(`test/parity/interfaces/i-parity-fixture.ts`), `FixtureTier` (`test/parity/enums/fixture-tier.enum.ts`).

**Tests** (`fixture-matrix.spec.ts`): `it('gives every tier C row no wire check')` (D103 item 1); `it('labels every
tier B row derived config, counting on check 1 only')`; `it('demotes a scripted probe mismatch')`. Commit:
`test(parity): the M7 fixture matrix`. **Depends on:** 600.

### Task 633: TS parity proof (L)
Task 631 on anthropic TS 0.85.0 (tier B) and every new TS pin. Tier A: checks 1–3 at 0 failures, or a fix row. Tier B:
check 1 at 0 counts; checks 2–3 are measurements. Results in `test/parity/results/typescript/` (git-ignored). Count
the qualifying TS fixtures; under three is recorded (ON-12). F21 acceptance 4 needs one **adopted** tier A TS fixture;
with none, it is owned by "phase 3, re-check on new evidence" (entry added in 650). **Tests:**
`m7-parity.spec.ts` `it('typescript: <fixture>')`, one per fixture. Commit: `test(parity): the TS parity proof`.
**Depends on:** 631, 632.

### Task 634: Python parity proof (L)
As 633 for anthropic-sdk-python (B), isaacus-python (A), OneBusAway python (C: checks 1–2, after the probe) and the new
Python pins; `it('python: <fixture>')`. F22 acceptance 3 closes on adopted isaacus-python passing checks 1–3. Commit:
`test(parity): the Python parity proof`. **Depends on:** 631, 632, 629.

### Task 635: Go parity proof (L)
As 633 for anthropic-sdk-go (B), hypeman-go (A), OneBusAway go (C: checks 1–2) and the new Go pins;
`it('go: <fixture>')`. F23 acceptance 3 closes on adopted hypeman-go passing checks 1–3. Commit: `test(parity): the Go
parity proof`. **Depends on:** 631, 632, 629.

**The fix-round template (636–639; four budgeted, two expected).** A round takes the open fix rows of 633–635 and
fixes each by output parity §7's ladder, in order: a stainlex bug; a config fix (tier B only; a real config is never
edited); a shim through config; a shim through custom code; never a forced major. Every fix starts with a failing
`it()` named for its row. Gate: the touched fixture's checks re-run at 0 failures for that row, and no other fixture's
`parity-result.json` regresses.

### Task 636: fix round 1 (L)
The template, on every open row. Commit: `fix: parity round 1 (M7)`. **Depends on:** 633–635.

### Task 637: fix round 2 (L)
The template, on the rows round 1 left. Commit: `fix: parity round 2 (M7)`. **Depends on:** 636.

### Task 638: fix round 3 (L, only if rows remain)
The template. Commit: `fix: parity round 3 (M7)`. **Depends on:** 637.

### Task 639: fix round 4 (L, only if rows remain)
The template. Rows left after it are listed in the proof with an owner and a reason, never dropped. Commit:
`fix: parity round 4 (M7)`. **Depends on:** 638.

### Task 640: the config-input rules re-measured (M)
Run the rules of `test/parity/anthropic-0.85.0/surface-classification.ts` (`api-md-name-without-component`,
`undeclared-component-*`, `auth-headers` and the others) over every TS tier A pin with its real config. **Pass:** each
config-input rule matches 0 rows; a matching rule becomes a fix row. Python and Go Anthropic rows are counted, not
claimed. A dated note on the [M3 parity report](../phase-1/m3-parity-report-v1.md) re-owns the 1021 rows to "closed: no
real config exists; measured instead on the real-config fixtures". **With no TS tier A pin** (ON-12): the rows stay
open, owned by "phase 3, re-check on new evidence", and the note says so. **Tests:** `it('matches 0 rows for
<rule> on <fixture>')` per rule and pin. Commit: `test(parity): the config-input rules on real configs`.
**Depends on:** 600, 633.

### Task 641: adopt plus 10 regenerations (L)
On every adoption fixture (tier A, tier C, any new pin): `adopt`, then 10 regenerations through `build --integrate`.
- **Regenerations:** hypeman-go uses the first 10 revisions of `test/reference/hypeman-go/regenerations.json`, labelled
  *real*; others use `test/fixtures/adoption/spec-patches/` (ten committed patches, labelled *synthetic*: add an
  endpoint, an optional query parameter, an optional body field, a response field, an enum member, a referenced
  schema, an optional header; change an operation and a property description; deprecate an operation).
- **Custom code:** real C0 where non-empty (hypeman's `lib/`); else `test/fixtures/adoption/custom-code-overlay/<lang>/`
  (one `lib/` file, one generated-line edit, one README edit), labelled *synthetic*.
- **Layout:** constructed where branches are not public (ON-13 item 3), labelled.

**Consumes:** `adopt`, M6's `build --integrate` and invariant service. **Tests** (`m7-regeneration.spec.ts`, per
fixture): `it('loses 0 custom lines over 10 regenerations')`; `it('opens a PR for every conflict')`; `it('commits
nothing on an unchanged rebuild after adoption')` (M6's trailer no-op). Commit: `test(parity): adopt and 10
regenerations per adoption fixture`. **Depends on:** 628, 600.

### Task 642: release continuation (M)
On every adopted fixture, the next release PR on the scripted API continues from `.release-please-manifest.json` with
the right bump, never a major without a `!` commit (F46 acceptance 4, F38 acceptance 3). **Consumes:**
`@stainlex/release`. **Tests:** `it('continues <fixture> from its manifest version')`. Commit: `test(parity): release
continuation on adopted fixtures`. **Depends on:** 641.

### Task 643: the D15 measurement (S)
From 641's runs, count conflicted files per class (README sections, `lib/` or `src/lib`, `examples/`, scripts, the
rest) per fixture; observational (ON-13 item 8). **Produces:** `test/parity/results/d15-conflicts.json` (git-ignored)
and the table for parity report v2; empty or inconclusive is recorded as such. **Tests:** `it('classes each conflicted
path into exactly one class')`. Commit: `test(parity): the D15 conflict measurement`. **Depends on:** 641.

### Task 644: success criterion 7 against the fakes (L)
On one adopted fixture per registry (npm: a TS fixture; PyPI: isaacus-python; Go: hypeman-go): a spec change, the
action in `build` mode, `generated` then `next`, the release PR and its merge on the scripted API, then the fixture's
generated publish steps run by M6's harness against the npm fake, the PyPI fake and the file `GOPROXY`. With no TS
adopted fixture, the npm leg uses M6's TS dry-run fixture (task 597), labelled. **Consumes:** `apps/action`,
`IRegistryPublisher`, the fakes. **Tests** (`test/e2e/m7-releases-flow.e2e.spec.ts`): `it('npm fake serves the new
version')`; `it('PyPI index lists the new file')`; `it('GOPROXY resolves <module>@<version>')`; `it('sends no request
beyond localhost')`. Commit: `test(e2e): success criterion 7 against the fakes`. **Depends on:** 642, M6 583, 591, 597.

## Handover and wiki

### Task 645: publishing-handover verification (S)
The adoption report's hosted-services section: H5 *verified* by comparing trusted-publisher workflow file names before
and after; H12 *done by adopt*; H1, H8–H11 *manual*. Publish workflow names are read from the repo. Dated appends to
[runbook](../../04-migration/runbook.md) sections D and E with the `adopt` commands and the manual App check.
**Consumes:** `AdoptionReportService`. **Tests:** `it('fails H5 when publish-pypi.yml is renamed')`. Commit:
`feat(migrate): publishing-handover lines in the adoption report`. **Depends on:** 627.

### Task 646: wiki updates (M)
Dated appends: [repo adoption](../../04-migration/repo-adoption.md) (rung 4, the scratch clone, the G1 fast-forward
deviation of ON-13 item 2, the G1 trailers); [output parity](../../04-migration/output-parity.md) §8 (criteria passed,
on which fixtures); F9 and F46 status notes (`built`, or `in-progress` with `open_in_later_phase` owned by phase 3);
[compatibility mode](../../04-migration/compatibility-mode.md) (the discovery steps as built). `python
tools/check-phase-gate.py` passes. Commit: `docs(wiki): migration pages after M7a`. **Depends on:** 641.

---

## M7b — close

### Task 650: the phase gate (M)
1. **Extend `tools/check-phase-gate.py` with `--closing <N>`** (default 1, today's behaviour). Today only `phase: 1`
   pages are checked, and any owner of phase 2 or later passes, so F21 (phase 1, `in-progress`, acceptance 4 owned by
   "F46, phase 2") would still pass at the phase 2 close. Under `--closing N`: every page of phase ≤ N that is not
   `built` needs an `open_in_later_phase` list; every owner token must be `phase M` with M > N, or an `F<n>` whose
   page's phase is > N; a page of phase ≤ N still `specified` fails. Add the rule to the docstring. **Self-test
   cases** (run by `--self-test`), each a named case in `self_test()`:
   - `"closing 2, phase 2 page owned by phase 3"` passes;
   - `"closing 2, phase 2 page owned by phase 2"` fails with "names no owner of phase 3 or later";
   - `"closing 2, F21-shaped page owned by F46, phase 2"` fails (F46 is phase 2);
   - `"closing 2, phase 2 page specified"` fails with "SPECIFIED";
   - every existing case keeps its result with the default `--closing 1`.
2. **Add the phase 3 entries.** For every item re-owned to "phase 3, re-check on new evidence" (the M4 task 308 notes
   on F7, F8, F11, F13, F14, F15, F19, F21, F34 and F37, and any M7 re-owning, such as the stlc snapshot meaning on
   F46 and F21 acceptance 4 if task 633 found no adopted TS tier A fixture), add a front-matter entry to the owning
   F-page, in exactly this shape (single-line scalars; a block scalar or a wrapped line fails the parser):

   ```yaml
   open_in_later_phase:
     - criterion: <the item, one line>
       owner: phase 3
       reason: re-check on new evidence (<source note, date>)
   ```

   Where the page already has the list, append to it. The task report maps each re-owned note to its entry, one row
   each; a note with no entry is a failure.
3. **Every phase 2 F-page status.** F9, F22, F23, F37–F41 and F46: each is `built`, or `in-progress` with its open
   items owned by phase 3. `wiki/02-spec/index.md` rows match, with a dated M7 close note.
4. **Pending work.** `wiki/05-roadmap/pending-work.md`: the phase 2 rows ticked or re-owned; a phase 3 section lists
   every phase 3 entry from step 2.

**Gate:** `python tools/check-phase-gate.py --closing 2` and `--self-test` exit 0; `python tools/verify-wiki.py`
passes. **Produces:** the `--closing` option; the phase 3 entries. Commit:
`docs(wiki): the phase 2 gate and the phase 3 re-owned entries`. **Depends on:** 646.

### Task 651: runtime matrices (M)
Run `pnpm check:matrix` (M4 task 327) on Windows and record each cell's result with the exact tool versions:
- TS: Node 20 and 22, Deno, Bun;
- Python: the lowest and highest declared version × Pydantic v1 and v2;
- Go: the declared directive version and the latest pinned (1.27.3) × the v1 and v2 surfaces.

Write the table into the proof section draft (task 657); raw output to `.superpowers/sdd/m7/runtime-matrix.txt`
(git-ignored). A failing cell is a fix row (with a failing `it()` first) or an owned gap (owner, reason), never left
blank. **Consumes:** `pnpm check:matrix`, `IToolchain`. **Produces:** the matrix table. Commit (if code changes):
`fix: runtime matrix findings (M7)`. **Depends on:** M5.

### Task 652: CI preparation (S)
`.github/workflows/ci.yml`, still `workflow_dispatch` only and ubuntu only (D87):
- the e2e shards include the M7 acceptance specs (`f09-acceptance-*`, `f46-acceptance-*`, criterion 7) in the TS,
  Python and Go jobs;
- `tools/hash-build-output.mjs`'s `listFixtures()` gains the Python and Go fixtures (each written by its M5 writer) and
  one `init` output fixture: the config `stainlex init` writes for `test/fixtures/openapi/petstore-swagger2/openapi3.yaml`,
  built. The `determinism` job uploads `determinism-Linux` as today.

**Tests** (`tools/harness.spec.ts`): `it('lists a TypeScript, a Python, a Go and the init fixture in a fixed
order')`. The local Windows manifest is written now: `node tools/hash-build-output.mjs --out
determinism --os Windows`, and two local runs compare identical. **Do not trigger a run.** Commit: `ci: the M7 jobs
and the three-target determinism manifest`. **Depends on:** 651.

### Task 653: two-OS byte identity (S)
After task 654's run: `gh run download <run-id> -n determinism-Linux`, then
`node tools/compare-determinism.mjs determinism-Linux.json determinism/determinism-Windows.json`. **Pass:** "are
identical", covering TS, Python, Go and the `init` output. A divergence is a writer bug, fixed in the writer, never by
excluding a file. Until 654 has run, this task's status is **"ready, awaiting say-so"**, with the Windows manifest's
SHA-256 recorded. **Consumes:** `tools/hash-build-output.mjs`, `tools/compare-determinism.mjs`. **Produces:** the
two-OS line of the proof. Commit: `docs(wiki): two-OS determinism for three targets`. **Depends on:** 654.

### Task 654: the one manual CI run (S; awaits the user's say-so)
**Prepare, then stop.**
1. Confirm `pnpm check` is green on Windows and tasks 650–652 are committed.
2. Write the request for the user: the branch and SHA to push, the command (`gh workflow run ci.yml --ref <branch>`),
   the expected jobs, the estimate (≤ $1.50, D103 item 6; ON-13 item 7), and the one allowed retry if the failure is
   infrastructure.
3. Set this task, 653 and the CI line of the proof to **"ready, awaiting say-so"**, and end the task.

**On the user's say-so only:** push as instructed, run, record the run id, the minutes and the cost, and download the
artefact for 653. No commit of its own. **Depends on:** 652.

### Task 655: parity report v2 (M)
`wiki/07-implementation/phase-2/parity-report-v2.md`, listed in the folder index:
- per fixture and per check: tier, result, label (*derived config*, *real*, *synthetic*, *constructed*), the fix rows
  and the round that closed them;
- the demotions from the tier C probe, with reasons;
- qualifying counts per language against "≥3" and the **shortfall** where one exists (ON-12);
- the 1021 config-input rows' outcome (task 640);
- the D15 table (task 643) with its note to F34 and F37, or "inconclusive";
- the M5 regeneration results and the release continuation.

The [M3 parity report](../phase-1/m3-parity-report-v1.md) gets a dated pointer to v2; its text is not edited. Commit:
`docs(wiki): parity report v2`. **Depends on:** 640, 643.

### Task 656: the phase 2 names page (S)
`wiki/07-implementation/phase-2/phase-2-names-to-confirm-v1.md`, listed in the folder index. Every name proposed in an
M4–M7 task report and not yet confirmed (the overnight list's "names awaiting the user", ON-13 item 9, and every
"name proposed" in this plan), each with one or two alternatives and the tradeoff, for the user to pick. Commit:
`docs(wiki): the phase 2 names to confirm`. **Depends on:** 655.

### Task 657: the proof section (M)
A dated "Proof" section on the [M7 design](m7-design-v1.md), mapping every §4 row and every M7b close bullet to its
evidence: the test name, the commit, the result. It also holds:
- the runtime matrix table (651);
- the CI and two-OS lines, each "passed (run <id>)" or **"ready, awaiting say-so"**;
- the fixture shortfall per language, quoted from the report (ON-12), and which success-metric claims stay partial;
- every item re-owned to phase 3, linked to its F-page entry (650).

Commit: `docs(wiki): the M7 proof`. **Depends on:** 650, 655.

### Task 658: the sign-off draft (S)
Add a draft entry to [phase 2 decision log](../../06-decisions/decision-log-phase-2.md) under the next free D-number:
"Phase 2 closed (draft, awaiting the user's signature)". It cites the M4–M7 proofs, the overnight entries ON-1 to
ON-14 to confirm or overturn, the shortfall, and any "ready, awaiting say-so" item. The user signs; the controller
never marks it signed. Commit: `docs(wiki): the phase 2 sign-off draft`. **Depends on:** 657.

### Task 660: close (S)
- [Overnight decisions](../../06-decisions/overnight-decisions-2026-11-10.md): a dated section listing each ON-n
  still open for the user, carried forward; none is moved into the decision log until the user confirms it.
- [phase 2 plan](../phase-2-plan-v1.md): a dated status note ("built; sign-off pending").
- This folder's index and `wiki/06-decisions/` index updated; `verify-wiki.py`, `generate-exports.py` and
  `check-phase-gate.py --closing 2` pass.

Commit: `docs(wiki): close M7 and phase 2 (sign-off pending)`. **Depends on:** 658.

---

## Self-review

Every acceptance line of the [M7 design](m7-design-v1.md) §4 and its M7b close, mapped to tasks.

| Design acceptance line | Tasks |
|---|---|
| F9 acceptance 1: Petstore builds with 0 Errors; twice byte-identical; Swagger 2 via `OAS/Swagger2Upgraded` | 604–609, 610 |
| F9 acceptance 2 (`accounts` list, retrieve, create, model); 3 (`cursor`); 4 (no overwrite) | 605, 606, 607, 609, 610 |
| F46 acceptance 1, over every real config | 611–613, 616 (count from 600) |
| F46 acceptance 2: the custom-code interdiff | 622, 623, 628, 641 |
| F46 acceptance 3: zero public-API test failures, tier A and new tier A pins; tier B measured | 631–635, 636–639 |
| F46 acceptance 4: release continues from the manifest | 624, 628, 642 |
| F46 acceptance 5: no hosted reference in workflows | 601, 625, 628 |
| F21 acceptance 4; F22 and F23 acceptance 3 (one adopted tier A per language) | 633 (TS, depends on 600), 634, 635, 641 |
| Success metric M4: ≥3 per language, check 1 at 0, or the shortfall reported (ON-12) | 600, 632–635, 655, 657 |
| Success metric M5: 10 regenerations, 0 lines lost, every conflict a PR | 641 |
| Success criterion 7, against the fakes | 644 |
| repo-adoption §8: foreign generator refused; next release not a major; Lithic re-owned | 617, 628, 642, 601 |
| M7b: phase gate (`check-phase-gate`, every phase 2 F-page, pending work) | 650 |
| M7b: `pnpm check` green on Windows; `check:matrix` recorded | 651, 654 (step 1) |
| M7b: one manual ubuntu CI run, TS, Python and Go jobs | 652, 654 ("ready, awaiting say-so") |
| M7b: two-OS byte identity, three targets and the F9 output | 652, 653 |
| M7b: parity report v2, names page, proof, sign-off D-number | 655, 656, 657, 658 |
| Design §3.6: the two proposed codes, F4 first | 601 |
| Design §5 / appendix §E: the five re-owned items | 601 (Lithic), 640 (1021 rows), 600 and 650 (stlc snapshot), 619 (URL SHA-256 information only), 618 (App write access, manual) |
| Design §6 decisions 1–10 (ON-13) | 632 (1), 620 and 626 (2), 641 (3, 4), 605 (5), 618 (6), 654 (7), 643 (8), 603 and 601 (9), 608 (10) |
| Consumed interfaces confirmed against M5 and M6 | 602 |

**Placeholders and consistency.** No task says "TBD". Every name not fixed by ON-13 or the M6 design is marked
"proposed" and collected by task 656. The M6 names are used exactly; the three resolutions (G1 trailers, the shared
invariant service, `Release/UnsupportedOption`) are on the main page.
