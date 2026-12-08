---
title: M7 design notes (v1) — dated results recorded against the M7 design
version: 1
status: notes
milestone: M7
---

# M7 design notes

This page holds dated results that belong with the [M7 design](m7-design-v1.md). The design page is at its
~400-line budget, so they are recorded here. Stainlex is the open-source SDK generator with the full functionality
of Stainless and native `stainless.yml` migration.

---

## Runtime matrix (task 651), 2026-12-08

Task 651 of the [M7 close plan](m7-close-plan-v1.md) records the TypeScript, Python and Go runtime matrices on
Windows (Windows 11, x64) at `2f748c7a`, the p2-integration tip. The proof section draft (task 657) did not exist
yet, so the table is recorded here for it to take.

**How each part ran.**
- **Python and Go.** `pnpm check:matrix` (M4 task 327) ran offline, with `GOPROXY=off` and the seeded caches. It
  exited 0. Each Go cell runs the gate of its own surface only, so its other surface's 2 tests are skipped.
- **TypeScript.** `check:matrix` has no TypeScript cells. The TypeScript matrix is `f21-acceptance-1` in
  `m2-typescript-target.e2e.spec.ts` (M2c task 120), which was run on its own at the same commit. It now runs 122
  scenarios per runtime, where task 499 ran 120.
- The raw output of both runs is in `.superpowers/sdd/m7/runtime-matrix.txt`, which is git-ignored.

**Tool versions.** uv 0.10.2. Python 3.9.25 and 3.14.3: the conformance driver's venv is made with
`UV_PYTHON_INSTALL_DIR=.cache/uv-python` and `UV_PYTHON_PREFERENCE=only-managed`, and those are the only 3.9 and 3.14
seeded there. Pydantic 2.12.5 (with pydantic-core 2.41.5) and 1.10.26, the only version of each major in the seeded
`.cache/wheelhouse`. Go 1.27.3 on `PATH`, and Go 1.22.12 through its
seeded `golang.org/toolchain` module (`v0.0.1-go1.22.12.windows-amd64`). Node 24.22.2 ran the TypeScript matrix
and was its gating runtime; Node 22.23.4 and 20.19.5 came from nvm-windows.

| Language | Cell | Tool versions | Result | Disposition |
|---|---|---|---|---|
| TypeScript | Node 24 (gating) | Node 24.22.2 | **pass**, 122 of 122 | none |
| TypeScript | Node 22 | Node 22.23.4 | **pass**, 122 of 122 | none |
| TypeScript | Node 20 (the D96 floor) | Node 20.19.5 | 120 of 122 | The 2 failing rows are `f14-websocket-browser-exchange` and `-reconnect`. Node 20 has no global `WebSocket`. They are the floor ([D115](../../06-decisions/decision-log-phase-2-close.md)) |
| TypeScript | Deno | not installed | not run | Owned gap. [D115](../../06-decisions/decision-log-phase-2-close.md) accepts task 499's local run, Deno 2.9.8 at 119 of 120, as the Deno matrix run. Its `f14-websocket-browser-reconnect` row is owned by **phase 3** |
| TypeScript | Bun | not installed | not run | Owned gap. Proposed owner: **phase 3**, for the user to confirm (D115 does not cover Bun). Bun has only ever run in CI run 4: Bun 1.4.4, 120 of 120, under the old Node 18 floor (D115). No Bun run on the Node 20 floor is recorded |
| Python | 3.9 × Pydantic v2 | Python 3.9.25, Pydantic 2.12.5 | **pass**, `f22-acceptance-1`, 3 of 3 tests | none |
| Python | 3.9 × Pydantic v1 | Python 3.9.25, Pydantic 1.10.26 | **pass**, 3 of 3 tests | none |
| Python | 3.14 × Pydantic v2 | Python 3.14.3, Pydantic 2.12.5 | **pass**, 3 of 3 tests | none |
| Python | 3.14 × Pydantic v1 | — | skip | The cell is declared skipped: Pydantic v1 does not support Python 3.14, and the reference SDK's `scripts/test` skips it too ([M5 design](m5-design-v1.md) §3.0.4, item 4) |
| Go | 1.22.12 × v1 | Go 1.22.12 | **pass**, `f23-acceptance-1` v1 gate, 2 of 2 tests | none |
| Go | 1.22.12 × v2 | Go 1.22.12 | **pass**, v2 gate, 2 of 2 tests | none |
| Go | 1.27.3 × v1 | Go 1.27.3 | **pass**, v1 gate, 2 of 2 tests | none |
| Go | 1.27.3 × v2 | Go 1.27.3 | **pass**, v2 gate, 2 of 2 tests | none |

- **No fix rows.** No cell failed apart from the ones these rulings already settle, so no code changed.
- **Bun's owner is proposed, not ruled.** D115 does not cover Bun. Phase 3 is proposed as its owner, because the cell
  needs a Bun install, which needs the user's say-so. Bun on the Node 20 floor is also the open item in the
  [F21 status](../../02-spec/f21-typescript-status.md) note of task 499.

---

## Two-OS byte identity (task 653), 2026-12-08

Task 653 of the [M7 close plan](m7-close-plan-v1.md) compares the Windows manifest with the ubuntu CI artefact through
`tools/compare-determinism.mjs`. Its pass is "are identical" over TypeScript, Python, Go and the `init` output.

**Two-OS comparison: not run (CI stopped by the user, 2026-12-08).** No Linux manifest exists. The CI run that would
have uploaded `determinism-Linux` (run 48092809076 on `c60e7b67`) was cancelled by the user before its build-and-unit
and e2e stages, and so before the `determinism` job, finished. The user decided to stop CI and rely on the local
gates. This is recorded as not run, never as passed.

**What did run: the Windows manifest, twice.**
- Task 652 (`0fffc45d`, merged `19e6a54f`) wrote `determinism/determinism-Windows.json` with
  `node tools/hash-build-output.mjs --out determinism --os Windows` in worktree lane-i. It is generated, so it is not
  committed.
- It holds **36 fixtures**, in the order `listDeterminismFixtures` (`test/support/determinism-fixtures.mts`) gives:
  `acme/m0`, `acme/m1`, `readme`, `endpoints-30` and 29 `conformance/*` fixtures (TypeScript), `determinism/python`,
  `determinism/go`, and `init/petstore-swagger2` (the F9 output: `stainlex init` on the Petstore `openapi3.yaml`, then
  a build).
- Two local runs compared identical through `compare-determinism.mjs`. SHA-256 of the manifest:
  `35b34f2550db3a9790c353dd46397ceb5b7253239ce6819724d09731672d6984` (re-read 2026-12-08).
- Python and Go are each hashed from one small fixture, not from the conformance fixtures (task 652's note).

**Owner of the two-OS run:** the next CI run, in phase 3 or whenever the user runs CI. It downloads
`determinism-Linux` (`gh run download <run-id> -n determinism-Linux`) and runs
`node tools/compare-determinism.mjs determinism-Linux.json determinism/determinism-Windows.json`. A divergence is a
writer bug, fixed in the writer, never by leaving a file out.

---

## Related

- [M7 design v1](m7-design-v1.md), [M7 close plan v1](m7-close-plan-v1.md)
- [Decision log — phase 2, close](../../06-decisions/decision-log-phase-2-close.md) (D115)
- [F21 TypeScript status](../../02-spec/f21-typescript-status.md)
