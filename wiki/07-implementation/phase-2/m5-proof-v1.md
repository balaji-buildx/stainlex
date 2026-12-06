---
title: M5 proof (v1) — the M5 close
version: 1
status: written 2026-12-06 by task 520-G; pending the user's review
milestone: M5
---

# M5 proof

This page closes [M5](m5-design-v1.md), the targets milestone, as task 520 of the
[M5 TypeScript plan](m5-typescript-plan-v1.md) asks. It maps each row of design §4 to its test and its result, from
the three lane proofs ([M5a](m5a-proof-v1.md), task 433; [M5b](m5b-proof-v1.md), task 472; [M5c](m5c-proof-v1.md),
task 517) and the two promotions (520-P for Python, 520-G for Go). The design page is at its 400-line budget, so the
proof is its own page, as the lane proofs are, and §4 links here.

**Result: every lane row of §4 is met, and both writers are shipped. The M5 gate is met, on the subset of `pnpm check`
listed below, except for the one manual ubuntu CI run, which the user has deferred to the M7 close; M5 is not closed until that run, and the controller records
the D-number.** F21-3/4, F22-3 and F23-3 (output parity) are M7's, as the design says.

Sources: the lane proofs, the controller ledgers (`.superpowers/sdd/m5-typescript-plan-v1/`,
`m5-python-plan-tasks-2-v1/`, `m5-go-plan-tasks-2-v1/`) and the specs named below. Commits are on `p2-integration`
unless named otherwise. Reruns are 2026-12-06 on branch `p2-520g` (base `2abed955`, the task 472 tip on integration
`2061e0cf`), Windows, Node 24, Go 1.27.3 on `PATH`, `GOPROXY=off`.

## The §4 rows

| §4 row | Test (file, name) | Result |
|---|---|---|
| F22-1: 0 fail, sync and async, on 3.9 and 3.14 × Pydantic v2 and v1 | `test/e2e/m5-python-conformance.e2e.spec.ts`, `f22-acceptance-1 (matrix, <leg>)` | Met ([M5a proof](m5a-proof-v1.md), tasks 425, 426). 122 results per variant since `f19-query-and-body` joined; rerun on every leg by `pnpm check:matrix`, [below](#the-m5-gate-commands) |
| F22-2: the retargeted structural checklist | `python-surface.acceptance.spec.ts`, describe `F22 acceptance 2: the structural checklist against the pinned Python SDKs` | Met (M5a proof, tasks 428, 481, 432); in the unit run below |
| F22-4: Rye with no edition, uv under `python.2025-11-20`, text asserted | `python-package-files.acceptance.spec.ts`, the three `f22-acceptance-4` cases | Met (M5a proof, task 429); in the unit run below |
| F22-5: pyright 1.1.399 strict and mypy 1.17, 0 errors | `test/e2e/m5-python-typecheck.e2e.spec.ts` (70 cases) | Met: 70 of 70 on both Pythons after the D106 pyright seed and the nox seed (M5a proof's dated note); merged `0a32fea8`. Not rerun here (958 s) |
| F23-1: 0 fail on v1 and v2, at Go 1.22 and 1.27.3 | `test/e2e/m5-go-conformance.e2e.spec.ts`, `f23-acceptance-1 (v2, 1.27.3)` and `(v1, 1.27.3)`; Go 1.22.12 through `m5-go-checks.e2e.spec.ts`, `f23-acceptance-1 (matrix)` | Met ([M5b proof](m5b-proof-v1.md), tasks 463–465, 468), at the evidence ceiling (D105): v2 44 pass, 14 divergence; v1 31 and 11; 0 fail. `pnpm check:matrix` now runs it per surface, [below](#the-m5-gate-commands) |
| F23-2: the retargeted checklist (hypeman-go, anthropic-go; OneBusAway, knock) | `go-surface.acceptance.spec.ts`, describe `F23 acceptance 2: the structural checklists against the pinned Go SDKs` | Met on H (v2) and O (v1) (tasks 469, 471); anthropic-go is phase 3 (D112), knock is not built (no pinned spec) |
| F23-4: `go vet`, `go build`, `gofmt -l` clean, both surfaces | `m5-go-checks.e2e.spec.ts`, `f23-acceptance-4: <fixture> <surface> …` | Met: 18 SDKs (task 468) |
| F23-5: `Go/ModulePathConflict` names both keys | `module-path.service.spec.ts`, `f23-acceptance-5: …` | Met (task 443); in the unit run below |
| F20-4: no default timeout under the four Go editions; `f12-acceptance-6` runs for Go | `go-edition.acceptance.spec.ts`, `f20-acceptance-4 (go editions)`; `f12-acceptance-6` inside the Go gates | Met (task 470); the "only a stainlex edition adds it" half is re-owned to F3 (decision 5) |
| M5c: every §3.3 row built or re-owned; benchmark and TS parity unchanged except 492 | the [M5c proof](m5c-proof-v1.md) | Met 2026-11-14 (task 517, `241fde34`) |
| M5 gate | the commands [below](#the-m5-gate-commands) | Met on the subset run below, except the ubuntu CI run, deferred by the user to the M7 close |

F21-3/4, F22-3 and F23-3 (output parity) are M7's. F22-3 closed on lumaai-python (D109); F23-3 is task 639's.

## The promotions (520-P and 520-G)

Design §4's gate line is the last step of M5: once the M5a and M5b gates passed, each writer's `releaseState` moved
from `preview` to `shipped` (ruling ON-22), so `stainlex build`, `lint`, `watch` and the action write it.

- **520-P, Python (2026-12-05).** Ruling of 2026-12-05 on task 520: Python first, because its gates had passed and
  Go's lane proof had not. `PythonWriter.releaseState` is `shipped` (`06760100`, merged `df059148`); F39 acceptance 2
  and 5 run against a real Python build, success criterion 7's Python case and F41's Python writer cases run, and
  `adopt` writes a Python T1. `init` stays TypeScript only through the allow-list `initTargets` (520-P-init, merged
  `479dd08e`: 12 Petstore Errors remain from shapes no pinned Python SDK shows, owner F22).
- **520-G, Go (2026-12-06, this task).** Task 472 met the M5b gate, so `GoWriter.releaseState` is `shipped`.
  - `target-build.wiring.ts` types the writer list as the port, so the `shippedWriters` filter stays a real check with
    no registered writer in preview. `preview-target.acceptance.spec.ts` now asserts a TypeScript-and-Go config writes
    both, with no `Config/NotYetHonoured` for Go.
  - Success criterion 7's Go case (`m6-success-criterion-7.e2e.spec.ts`) and F41's two Go writer cases
    (`m6-f41-readers.e2e.spec.ts`) lift their `skipIf` by themselves; results [below](#the-m5-gate-commands).
  - `init` stays TypeScript only: the Petstore with a Go target measured 15 `Unsupported/NotYetWritten` Errors on v1
    and 21 on v2, and `init` would have to invent a module path (F9 note of 2026-12-06).
  - `tools/check-matrix.mjs`'s Go cells ran the M4 skeleton and set `STAINLEX_MATRIX_GO_SURFACE`, which nothing read
    (P1). They now run `m5-go-conformance.e2e.spec.ts`, which reads the variable and runs only that surface's gate.

## The M5 gate commands

`pnpm check` was not run as one command. Its parts, and the rest of the gate, were run on `p2-520g` (`7b3cac2b`):

| Command | Result |
|---|---|
| `pnpm harness`, `eslint .`, `pnpm typecheck`, `pnpm build` | Pass |
| `vitest --project unit --project unit-process` (`pnpm test`) | 7533 passed, 3 skipped, 1 failed: `ci-e2e-shards` caught a throwaway probe spec, since deleted; `tools/` specs then 123 of 123 |
| e2e, the specs this task touches | `m7-releases-flow` 4/4 (the Go leg a stand-in); `m6-success-criterion-7` 3/3, Go included; `m6-f41-readers` 10 passed, 2 skipped (the pyright and Go module cache baseline checks, not release-state gated); `m6-f39-publishing` 5/5; `m5-go-conformance` 4/4; `m5-go-generated-tests` 6/6; `m5-go-checks` 60/60. The rest of `pnpm test:e2e` was not run |
| `test:parity` | Full run: 164 passed, 17 skipped; hypeman-ts refused in `m7-parity` and `config-input-rules` (the config's `go` target had no output path once Go shipped). With `--target typescript` in the TS parity run: `m7-parity` TypeScript 5/5, `config-input-rules` 18/18. No count moved |
| `python tools/verify-wiki.py`, `python tools/check-phase-gate.py`, `python tools/generate-exports.py` | Pass, pass, run |
| One manual ubuntu CI run | Not run: deferred by the user to the M7 close |

`pnpm check:matrix`, recorded verbatim (Python cells 3 tests each; each Go cell runs its surface's 2 gate tests and skips the other surface's 2):

```text
PASS  Python 3.9 × Pydantic v2
PASS  Python 3.9 × Pydantic v1
PASS  Python 3.14 × Pydantic v2
SKIP  Python 3.14 × Pydantic v1: Pydantic v1 does not support Python 3.14.
PASS  Go 1.22.12 × v1
PASS  Go 1.22.12 × v2
PASS  Go 1.27.3 × v1
PASS  Go 1.27.3 × v2
```

## Names to confirm

Every M5 name awaiting the user is on [M5 names to confirm](m5-names-to-confirm-v1.md): the M5 rows moved from the
[phase 2 page](names-to-confirm-v1.md), the plan's own list checked against the tree, and the names the reports since
2026-11-14 proposed (tasks 464-P, 466, 467 and 520-P).

## What stays open

- **The ubuntu CI run** (`workflow_dispatch`, with the ruff bytes SHA of task 418 compared there) is not run: the user
  defers it to the M7 close. Until it runs, the M5 gate is not fully met, and the controller records the D-number then.
- **The full Go leg of task 644.** `test/e2e/m7-releases-flow.e2e.spec.ts`'s Go leg stays the labelled stand-in. A
  probe on 2026-12-06 took hypeman-go's constructed layout through `adopt` (exit 0), the `build` mode, the release PR
  (`release: 0.21.1`), its merge and the tag `v0.21.1`, once it bridged three things task 641's suite does not do for
  Go: a source root other than `src/`, a Go path string (`path := "health"`) as the overlay's anchor, and G0's version
  in `internal/version.go`. Owner: a follow-up task (F46) that generalises those, measures the 10 regenerations and
  adds hypeman-go to `adoptionRegenerationFixtures` ([F46 note](../../02-spec/f46-stainless-migration.md)).
- **`ITargetInspection.unemittedConstants` stays optional.** The task 498 ruling made it required at the M5 close once
  the Python and Go writers return it; neither does yet (only core reads it), so it stays optional. Owner: F22 and F23,
  once a pin shows how each target emits `constants.package`.
- **`init` writes TypeScript only** (Python and Go are left off `initTargets`; F9 notes of 2026-12-05 and 2026-12-06).
- **F37 to F40 acceptance on Python and Go histories**: every scenario runs TypeScript; owner, a follow-up task after
  520-P and 520-G (the F-pages' `open_in_later_phase` rows).
- **The F41 baseline compile check on Go** is still skipped on this machine (`Go module cache, M5b seed`), as it was
  before 520-G; the Python one waits on pyright (M5a). Neither is gated on the release state.
- **From the lane proofs, unchanged:** F23-3, F22-3 and F21-3/4 are M7's; anthropic-go is phase 3 (D112), knock-go is
  not built; the Go runtime packages' own `_test.go` files are phase 3; the M5c open names and the ON-30 question
  ([M5c proof](m5c-proof-v1.md#what-stays-open)).
