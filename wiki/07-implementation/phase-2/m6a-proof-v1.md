---
title: M6a proof (v1) — the public surface and breaking-change detection (F41)
version: 1
status: written 2026-11-12 by the controller (M6 task 549); pending the user's review
milestone: M6
---

# M6a proof

This page closes M6a, the public-surface and breaking-change lane of [M6](m6-design-v1.md), as task 549 of the
[M6a plan](m6-surface-plan-v1.md) asks: the checks, the tasks and what stays open. The design page reached its page
budget, so the proof is its own page.

## The tasks

Every M6a task, 530 to 548, is built, reviewed and merged on `p2-integration`:

| Task | What it built |
|---|---|
| 530, 531 | The `Breaking/*` diagnostics in F4; the observed breaking-change workflow shapes |
| 532–534 | `@stainlex/surface`, the neutral surface model, `@stainlex/repo` read-only git, the TypeScript reader |
| 535 | The generic surface diff and rename pairing; aliases listed once under an owner path |
| 536 | The breaking classifier and the TypeScript rules ([ON-29](../../06-decisions/overnight-decisions-2026-11-10.md)) |
| 537, 538 | The Python reader (stdlib `ast`, uv CPython 3.13.5, [ON-31](../../06-decisions/overnight-decisions-2026-11-11.md)) and its rules |
| 539, 540 | The Go reader (`go/ast`, go1.27.3) and its rules ([ON-34](../../06-decisions/overnight-decisions-2026-11-10.md)) |
| 541 | The baseline compile check, per language |
| 542 | The SDK-model diff, naming the config key responsible |
| 543 | Acknowledging a break by its surface symbol; result schema v3 |
| 544 | `stainlex diff --breaking` ([ON-38](../../06-decisions/overnight-decisions-2026-11-11.md): it runs where the spec and config live) |
| 545 | The generated detect-breaking-changes workflow |
| 546, 547 | F41 acceptance on TypeScript; the Python and Go reference pairs |
| 548 | The F41, output-parity and F42 wiki updates |

## The checks, 2026-11-12

Run on `p2-integration` at `c9ab6870`, in a worktree pinned to that commit:

- **`pnpm check`**: harness, lint, typecheck and build pass. The unit and e2e run gave 4296 passed, 10 failed of
  4306. One failure was real: the R29 owners spec rejected the `F22 (M5)` owner the Python skeleton added, because its
  pattern allowed only `M3` or a phase. It is fixed in `a57cd9ca`, which accepts every milestone from M3 on. The other
  nine (the child-process kill and Prism launch specs, the repo hooks spec, two Go reader goldens) pass when run on
  their own: they are timing-sensitive under load on this Windows machine, the class parked for M4 task 327.
- **`python tools/verify-wiki.py`**: PASS.
- **The parity gate from 535**: 94 passed, 1 skipped; the regenerated `surface-differences.json` is byte-identical to
  the committed one.

## What stays open

F41 stays `in-progress` (task 548): acceptance 3 (the release PR bump) belongs to F38 in M6b; the preview PR comment
to F40 and F43; the compile checks for the phase-4 languages to F24–F28. The Python and Go baseline compile checks run
only with `STAINLEX_E2E_TOOLCHAINS=1` until pyright is installed for the golden interpreter (the user's decision) and
the Go module cache is seeded (M5b). The writer cases of task 547 wait for the Python and Go writers to ship (M5a,
M5b).
