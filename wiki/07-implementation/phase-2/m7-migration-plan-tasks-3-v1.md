---
title: M7 migration plan, tasks 3 (v1) — tasks 629–646, the parity proof and the handover
version: 1
status: accepted with the design 2026-11-10 (ON-12, ON-13; approval delegated to the controller overnight)
milestone: M7
---

# M7 migration plan, tasks 3

This page continues the [M7 migration plan](m7-migration-plan-v1.md) for **stainlex**, the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration. The global constraints, the review
focus and the consumed M6 interfaces are on the main page. The design is the [M7 design](m7-design-v1.md) §3.4–3.5
and the fixture matrix in its [appendix](m7-design-appendix-v1.md) §A.

**ON-12 applies throughout.** Where a language has fewer than three qualifying fixtures, or no TS tier A pin exists,
the task records the shortfall in its report and the proof (task 657) and continues. Nothing here stops the build.

## L4 — the parity proof

### Task 629: Python and Go target sections for the Anthropic derived config (M)
Add `targets.python` and `targets.go` to the derived config in `test/parity/anthropic-0.85.0/` (or its M4
successor). Every value cites the published SDK at its pin (anthropic-sdk-python v0.90.0 `40155dac`,
anthropic-sdk-go v1.31.0 `80df704e`) as `path:line@sha7` in a comment. No value without a citation; an uncited key is
left out and listed.

**Tests:** the config loads with 0 `Config/UndocumentedKey`; the M3 TS parity result is byte-unchanged. Commit:
`test(parity): Python and Go sections of the Anthropic derived config`. **Depends on:** M5 writers.

### Task 630: wire recording for Python and Go baselines (L)
Move `test/parity/recording-proxy.ts` and `test/parity/wire-runner.ts` behind `@stainlex/migrate` services
(`WireRecordingService`, `WireComparisonService`; names proposed), because adopt's step 4 needs them in product code.
The baseline's Python tests (pytest) and Go tests (`go test`) run twice through the proxy against the mock, through
`IToolchain`. Normalisation is exactly output parity §5.

**Tests:** the TS parity wire results are byte-identical after the move; a scripted Python and a Go baseline each give
a recording equal across two runs; a changed header is reported as one wire difference. Commit:
`feat(migrate): wire recording for Python and Go baselines`. **Depends on:** M5, M6 541.

### Task 631: the per-fixture parity runner (M)
`packages/migrate/src/services/parity-runner.service.ts`: for a fixture and a baseline (R0, the release tag; G0 where
public), run check 1 (M6's compile check, then the old tests on the mock), check 2 (`ISurfaceReader` diff) and check 3
(task 630). Each failing item raises `Parity/PublicSurfaceChanged` (Error); a missing baseline `Parity/BaselineMissing`.
Writes `parity-result.json` per fixture.

**Tests:** a scripted baseline with one removed method gives 1 `Parity/PublicSurfaceChanged` in check 2 and a failing
test in check 1; an absent tag gives `Parity/BaselineMissing`. Commit: `feat(migrate): the parity runner`.
**Depends on:** 630, M6.

### Task 632: the fixture matrix and the tier C probe (S)
`test/parity/fixture-matrix.ts` exports a typed constant (`IParityFixture` in `test/parity/interfaces/`, `FixtureTier`
enum `A`–`D` in `test/parity/enums/`) holding appendix §A as updated by task 600: tier, checks, adopt, regenerations
source, branches public or constructed, counts toward ≥3. Committed **before** any verdict.

The tier C pairing probe: stainlex's endpoint count and `api.md` resource and method set must equal R0's. A failure
demotes the fixture (recorded in `demotions` with the reason) before any check runs.

**Tests:** tier C rows have `wireCheck: false` (D103 item 1); every tier B row has `countsOn: 'check1'` and
`label: 'derived config'`; the probe on a scripted mismatch demotes. Commit: `test(parity): the M7 fixture matrix`.
**Depends on:** 600.

### Task 633: TS parity proof (L)
Run task 631 on anthropic TS 0.85.0 (tier B, measured) and every new TS pin from task 600. Tier A: checks 1–3 at 0
failures, or a fix row for tasks 636–639. Tier B: check 1 at 0 failures counts, checks 2–3 recorded as measurements.
Results in `test/parity/results/typescript/` (git-ignored) and summarised in the report. Count qualifying TS fixtures;
fewer than three is recorded (ON-12). F21 acceptance 4 needs one **adopted** tier A TS fixture; with none from task 600,
it stays open with owner "phase 3, re-check on new evidence".

Commit: `test(parity): the TS parity proof`. **Depends on:** 631, 632.

### Task 634: Python parity proof (L)
As 633 for anthropic-sdk-python (B), isaacus-python (A), OneBusAway python (C: checks 1–2 only, after the probe) and
the new Python pins. F22 acceptance 3 closes on adopted isaacus-python passing checks 1–3. Commit:
`test(parity): the Python parity proof`. **Depends on:** 631, 632, 629.

### Task 635: Go parity proof (L)
As 633 for anthropic-sdk-go (B), hypeman-go (A), OneBusAway go (C: checks 1–2) and the new Go pins. F23 acceptance 3
closes on adopted hypeman-go passing checks 1–3. Commit: `test(parity): the Go parity proof`. **Depends on:** 631,
632, 629.

**The fix-round template (636–639; four budgeted, two expected).** A round takes the open fix rows of 633–635 and
fixes each by output parity §7's ladder, in order: a stainlex bug; a config fix (tier B only; a real config is never
edited); a shim through config; a shim through custom code; never a forced major. Every fix has a failing test first.
Gate: the touched fixture's checks re-run at 0 failures for that row, and no other fixture's `parity-result.json`
regresses.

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
Run the rule set of `test/parity/anthropic-0.85.0/surface-classification.ts` (`api-md-name-without-component`,
`undeclared-component-*`, `auth-headers` and the others) over every TS tier A pin with its real config. **Pass:** each
config-input rule matches 0 rows; a matching rule becomes a fix row. Python and Go Anthropic derived-config rows are
counted, not claimed.

The M3 1021 rows' owner becomes "closed: no real config exists; measured instead on the real-config fixtures" in the
[M3 parity report](../phase-1/m3-parity-report-v1.md) as a dated note. **With no TS tier A pin** (ON-12): the rows stay
open with owner "phase 3, re-check on new evidence", the note says so, and the build continues. Commit:
`test(parity): the config-input rules on real configs`. **Depends on:** 600, 633.

### Task 641: adopt plus 10 regenerations (L)
On every adoption fixture (tier A, tier C, any new pin), run `adopt`, then 10 regenerations through `build --integrate`.
- **Regenerations:** hypeman-go uses the first 10 real revisions of `test/reference/hypeman-go/regenerations.json`
  (task 600), labelled *real*. Others use `test/fixtures/adoption/spec-patches/` (ten committed patches, labelled
  *synthetic*: add an endpoint, an optional query parameter, an optional body field, a response field, an enum member,
  a new referenced schema, an optional header; change an operation description and a property description; mark an
  operation deprecated).
- **Custom code:** real C0 where non-empty (hypeman's `lib/`); else `test/fixtures/adoption/custom-code-overlay/<lang>/`
  (one `lib/` file, one generated-line edit, one README edit), labelled *synthetic*.
- **Layout:** constructed where branches are not public (ON-13 item 3), labelled.

**Assertions:** 0 custom lines lost after each regeneration (M5); every conflict is a PR; a build immediately after
adoption with unchanged inputs commits nothing (M6's trailer no-op). Commit: `test(parity): adopt and 10 regenerations
per adoption fixture`. **Depends on:** 628, 600.

### Task 642: release continuation (M)
On every adopted fixture, the next release PR (scripted API) continues from `.release-please-manifest.json`'s version
with the correct bump; none is a major unless a `!` commit exists (F46 acceptance 4, F38 acceptance 3). Commit:
`test(parity): release continuation on adopted fixtures`. **Depends on:** 641.

### Task 643: the D15 measurement (S)
From 641's runs, count conflicted files per class (README sections, `lib/` or `src/lib`, `examples/`, scripts, the
rest) per fixture. Observational (ON-13 item 8). Written to `test/parity/results/d15-conflicts.json` (git-ignored) and
the table into parity report v2 (task 655). An empty or inconclusive table is recorded as such. Commit:
`test(parity): the D15 conflict measurement`. **Depends on:** 641.

### Task 644: success criterion 7 against the fakes (L)
On one adopted fixture per registry (npm: a TS fixture; PyPI: isaacus-python; Go: hypeman-go): a spec change, the
action in `build` mode, `generated` then `next`, the release PR and its merge on the scripted API, then the fixture's
generated publish workflow steps run by M6's harness against the npm fake, the PyPI fake and the file `GOPROXY`.
**Assertions:** each fake serves the new version (`npm view` equivalent on the fake; the PEP 503 index lists the
file; `go list -m <module>@<version>` resolves); only the fixture's own workflows and secrets are used; no request
leaves localhost. With no TS adopted fixture, the npm leg runs on M6's TS dry-run fixture (task 597), labelled.
Commit: `test(e2e): success criterion 7 against the fakes`. **Depends on:** 642, M6 583, 591, 597.

## Handover and wiki

### Task 645: publishing-handover verification (S)
The adoption report's hosted-services section (task 627): H5 *verified* by comparing trusted-publisher workflow file
names before and after; H12 *done by adopt*; H1, H8–H11 *manual*. Publish workflow names are read from the repo,
never assumed. Update [runbook](../../04-migration/runbook.md) sections D and E with the `adopt` commands and the manual
App check, as dated appends. **Tests:** a renamed `publish-pypi.yml` flips H5 to a failure line. Commit:
`feat(migrate): publishing-handover lines in the adoption report`. **Depends on:** 627.

### Task 646: wiki updates (M)
Dated appends:
- [repo adoption](../../04-migration/repo-adoption.md): rung 4 (stlc, date-paired, reasoned suppression), the
  scratch clone, the G1 fast-forward deviation (ON-13 item 2), the G1 trailers;
- [output parity](../../04-migration/output-parity.md) §8: which criteria passed, on which fixtures;
- F9 and F46 status notes (`built`, or `in-progress` with `open_in_later_phase` entries);
- [compatibility mode](../../04-migration/compatibility-mode.md): the discovery steps as built.

`python tools/check-phase-gate.py` passes. Commit: `docs(wiki): migration pages after M7a`. **Depends on:** 641.
