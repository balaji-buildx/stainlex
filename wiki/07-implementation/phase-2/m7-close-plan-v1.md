---
title: M7 close plan (v1) — tasks 650–660, the M7b close of phase 2, and the self-review
version: 1
status: accepted with the design 2026-11-10 (ON-12, ON-13; approval delegated to the controller overnight)
milestone: M7
---

# M7 close plan

This page finishes the [M7 migration plan](m7-migration-plan-v1.md) for **stainlex**, the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration. It holds the M7b close of phase 2
([M7 design](m7-design-v1.md) §4, "The M7b close") and the plan's self-review. The global constraints on the main
page apply. Two standing limits govern this page:
- **No paid CI run, push or PR without the user's say-so.** Delegated design approval does not cover it (design §4).
  Every item that needs the CI run closes as **"ready, awaiting say-so"** until the user runs or approves it.
- **ON-12.** Fixture shortfalls are reported in the proof (task 657), not treated as a stop.

## M7b — close

### Task 650: the phase gate (M)
1. **Extend `tools/check-phase-gate.py`** so a page of phase N that is not `built` must carry an
   `open_in_later_phase` list whose owners all name phase N+1 or later (today only `phase: 1` pages are checked, and
   any owner of phase 2 or later passes). Add the rule to the docstring. Self-test cases, run by `--self-test`:
   - a `phase: 2` `in-progress` page with owner `phase 3` passes;
   - the same page with owner `phase 2` fails with "names no owner of phase 3 or later";
   - a `phase: 2` `specified` page fails with "SPECIFIED  phase 2 page is still specified";
   - the existing phase 1 cases keep their results.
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

**Gate:** `python tools/check-phase-gate.py` and `--self-test` exit 0; `python tools/verify-wiki.py` passes. Commit:
`docs(wiki): the phase 2 gate and the phase 3 re-owned entries`. **Depends on:** 646.

### Task 651: runtime matrices (M)
Run `pnpm check:matrix` (M4 task 327) on Windows and record each cell's result with the exact tool versions:
- TS: Node 20 and 22, Deno, Bun;
- Python: the lowest and highest declared version × Pydantic v1 and v2;
- Go: the declared directive version and the latest pinned (1.27.3) × the v1 and v2 surfaces.

Write the table into the proof section draft (task 657); raw output to `.superpowers/sdd/m7/runtime-matrix.txt`
(git-ignored). A failing cell is a fix row or an owned gap (owner, reason), never left blank. Commit (if code changes):
`fix: runtime matrix findings (M7)`. **Depends on:** M5.

### Task 652: CI preparation (S)
`.github/workflows/ci.yml`, still `workflow_dispatch` only and ubuntu only (D87):
- the e2e shards include the M7 acceptance specs (`f09-acceptance-*`, `f46-acceptance-*`, criterion 7) in the TS,
  Python and Go jobs;
- `tools/hash-build-output.mjs`'s `listFixtures()` gains the Python and Go fixtures (each written by its M5 writer) and
  one `init` output fixture: the config `stainlex init` writes for `test/fixtures/openapi/petstore-swagger2/openapi3.yaml`,
  built. The `determinism` job uploads `determinism-Linux` as today.

**Tests:** `tools/harness.spec.ts` asserts `listFixtures()` holds at least one fixture per target and the `init`
fixture, in a fixed order. The local Windows manifest is written now: `node tools/hash-build-output.mjs --out
determinism --os Windows`, and two local runs compare identical. **Do not trigger a run.** Commit: `ci: the M7 jobs
and the three-target determinism manifest`. **Depends on:** 651.

### Task 653: two-OS byte identity (S)
After task 654's run: `gh run download <run-id> -n determinism-Linux`, then
`node tools/compare-determinism.mjs determinism-Linux.json determinism/determinism-Windows.json`. **Pass:** "are
identical", covering TS, Python, Go and the `init` output. A divergence is a writer bug, fixed in the writer, never by
excluding a file. Until 654 has run, this task's status is **"ready, awaiting say-so"**, with the Windows manifest's
SHA-256 recorded. Commit: `docs(wiki): two-OS determinism for three targets`. **Depends on:** 654.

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
  `check-phase-gate.py` pass.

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
| Design §6 decisions 1–10 (ON-13) | 632 (1), 620 and 626 (2), 641 (3, 4), 605 (5), 603 (6), 654 (7), 643 (8), 603 and 601 (9), 608 (10) |
| Consumed interfaces confirmed against M5 and M6 | 602 |

**Placeholders and consistency.** No task says "TBD". Every name not fixed by ON-13 or the M6 design is marked
"proposed" and collected by task 656. The M6 names are used exactly; the three resolutions (G1 trailers, the shared
invariant service, `Release/UnsupportedOption`) are on the main page.
