---
title: M7 design notes (v1) — dated results recorded against the M7 design
version: 1
status: notes
milestone: M7
---

# M7 design notes

This page holds dated results that belong with the [M7 design](m7-design-v1.md). The design page is at its
~400-line budget, so they are recorded here, including the M7 proof (task 657). Stainlex is the open-source SDK generator with the full functionality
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

## Proof (task 657), 2026-12-08

Task 657 maps every row of the [M7 design](m7-design-v1.md) §4 and every M7b close bullet to its evidence. Results
come from the **local full gate at `566c6af6`** (typecheck, lint, `verify-wiki` and build pass; unit 617 files, 7456
passed and 3 skipped; `pnpm test:parity` 22 files, 206 passed and 1 skipped). Two later merges were checked on their
affected specs: `87354f02` (38 of 38, plus the hypeman-go parity spec, 7 passed) and task 652 (`vitest run tools`,
127 passed). Nothing was re-run at this page's base, `413d8850`. Parity counts are read from
`test/parity/{typescript,python,go}-parity-expectations.ts`, unchanged since `566c6af6`, and written
`[check 1, check 2, check 3]`; `m7-parity.spec.ts` holds each one.

### §4 rows

| Criterion | Evidence | Result |
|---|---|---|
| F9 acceptance 1: Petstore, 0 Errors, twice byte-identical; Swagger 2 through `OAS/Swagger2Upgraded` | `f09-acceptance-1`, `packages/core/src/services/init.acceptance.spec.ts` (`466ae2b0`, task 610) | **Met** ([F9](../../02-spec/f09-config-bootstrap.md) `built`). `init` writes TypeScript only (`initTargets`, F9 notes of 2026-12-05 and 2026-12-06) |
| F9 acceptance 2, 3, 4 | `f09-acceptance-2` to `-4`, same file and commit | **Met** |
| F46 acceptance 1 | `f46-acceptance-1`, `packages/migrate/src/services/migrate.acceptance.spec.ts` (`2751474c`, `c7c5c0bb`), over the 21 configs of `test/fixtures/config/real/index.json` | **Met** |
| F46 acceptance 2: the custom-code interdiff | `f46-acceptance-2`, `adopt.acceptance.spec.ts` (task 628, `f0f19fdd`, merged `5a72869e`); `m7-regeneration.spec.ts` "loses 0 custom lines over 10 regenerations" (task 641 `cedee0d4`; lumaai `7517a510`, `39f9e82a`, merged `6539ad2a`; hypeman-go `94afb1c8`, merged `566c6af6`) | **Met** on scripted repos and on hypeman-ts, lumaai-python and hypeman-go, each on a *constructed* layout with *synthetic* patches (D119) |
| F46 acceptance 3: zero public-API test failures, tier A | `m7-parity.spec.ts` (tasks 633 `f34400c6`, 634 `70d2e960`, 635 `97f09e78`, fix rounds 636–639) | **Not met overall**: no tier A fixture is at 0 on all three checks (D121). Closed for F22 on lumaai (D109) and for F23 on checks 1 and 2 (D108); the rest is open on [F46](../../02-spec/f46-stainless-migration.md), owner phase 3. Tier B measured, not claimed |
| F46 acceptance 4: the release continues from the manifest | `f46-acceptance-4` (task 628); `m7-release-continuation.spec.ts` (task 642 `06bfa012`, merged `36802762`); lumaai `3da98bb0` (merged `b1d876c3`); hypeman-go (`263bd77a`) | **Met** on hypeman-ts, lumaai-python and hypeman-go (D118); onebusaway-python not applicable |
| F46 acceptance 5: no hosted reference in workflows | `f46-acceptance-5`, `adopt.acceptance.spec.ts` (tasks 625 `3908c972` and 628) | **Met** |
| F21 acceptance 4 | hypeman-ts `[0, 73, 1]`: check 1 passes; 73 check 2 rows (D124); check 3's one row, the baseline's mock tests sending no request (D108) | **Not met. Phase 3** (F21 entry): the wire-equality part by D108, the check 2 rows by D124 |
| F22 acceptance 3 | lumaai-python `6360134a` adopted (`c1a4a027`, merged `e05a2e37`), `[0, 10, 0]` | **Met by ruling (D109)**: checks 1 and 3 pass, the 10 check 2 rows a measured runtime-version difference, phase 3 re-check |
| F23 acceptance 3 | hypeman-go 0.21.0 `[0, 0, 1]` (Go round 4d, `bc89c9e0` to `ef012e5b`, under D113) | **Met on checks 1 and 2 (D108)**. The wire-equality part (check 3, an empty baseline recording) is **phase 3** (F23 entry) |
| Success metric M4 | The qualifying counts below | **Not met (D121)**, owner phase 3 |
| Success metric M5 | `m7-regeneration.spec.ts` | **Met on one fixture per language** (D119): 10 of 10, 0 custom lines lost, patch 09's one conflict a PR on each. Constructed layouts and synthetic patches; Python and Go take the pinned-shape patch 07 variant. Picks land unvetted as `Repo/MergeVetAlreadyFailing` (D125, phase 3) |
| Success criterion 7, against the fakes | `m6-success-criterion-7.e2e.spec.ts` (task 597); `m7-releases-flow.e2e.spec.ts` (task 644 `973c249a`, merged `979ee4da`; Go leg `ea74c9e9`, merged `566c6af6`) | **Met against the fakes**: hypeman-ts to npm 0.3.0, lumaai-python to PyPI 1.19.0, hypeman-go `v0.22.0` through the Go proxy fake by `go mod download`; "sends no request beyond localhost" |
| repo-adoption §8 | "raises Adoption/ForeignGenerator once" (castiron markers, no network read) and `f46-acceptance-4` in `adopt.acceptance.spec.ts`; "never plans a major without a ! commit" in `m7-release-continuation.spec.ts` | **Met on scripted repos.** The "Lithic baseline" bullet is re-owned (task 601, appendix §E) |

**Parity counts at `566c6af6`.**
- TypeScript: hypeman-ts `[0, 73, 1]` (A); anthropic-ts `[39, 1960, 0]` (B, check 1 phase 3 by D111); isaacus-ts
  refused, 5 `Config/NotYetHonoured`; grid refused, 48 (D107).
- Python: lumaai `[0, 10, 0]` (A); onebusaway-python `[0, 0, 0]` (C); anthropic-py `[48, 1102, 0]` (B); isaacus-py
  refused, 4; honcho refused, 13 (D107).
- Go: hypeman-go `[0, 0, 1]` (A); onebusaway-go `[0, 7, 0]` (C, D120); anthropic-go refused, **81**
  `Unsupported/NotYetWritten`. D112's text says 91, the count when it was decided; round 4d's D113 then left out the
  stream event models its derived config never reaches (`go-parity-expectations.ts` JSDoc), so 81 is current.

**The fixture shortfall (ON-12).** Quoted from [parity report v2](parity-report-v2.md) §4: "TypeScript | 3 (hypeman-ts,
isaacus, grid) | **0** | 3"; "Python | 3 (isaacus, honcho, lumaai) | **0** (lumaai closes F22 acceptance 3 by D109's
ruling, not by zero) | 3"; "Go | 1 (hypeman-go) | **0** | Fixtures 2 short (**ON-12**: no other Go SDK reaches both
hashes; knock is tier D)". The counts are as D121 restates them at `566c6af6`. So the success-metric claims that stay
partial are: **M4** not met; **M5** met on one fixture per language, not on three; **M6** (determinism) shown on one OS
only (two-OS section above).

### M7b close bullets

| Bullet | Evidence | Result |
|---|---|---|
| The phase gate | `python tools/check-phase-gate.py --closing 2` (task 650 `89ac490b`, merged `23163e5e`) | **PASS** (re-run 2026-12-08), after D114–D126 |
| `pnpm check` green on Windows | The local full gate at `566c6af6` (above) | **Passed locally** |
| `check:matrix` records the runtime matrices | [Runtime matrix](#runtime-matrix-task-651-2026-12-08) above (task 651 `f33c197e`, `7e83cb19`, merged `b5882dea`) | **Recorded.** Deno and Bun not installed locally: Deno by D115; Bun's owner is *proposed* phase 3, not ruled. **CI runtime-matrix job: success (run 48092809076)** |
| One manual ubuntu CI run, green | Run 48091521680 failed in stage 1 (lint out of memory, one formatting slip), fixed in `c60e7b67`. Run 48092809076 (`c60e7b67`) passed lint, formatting, typecheck and the runtime matrix; its Parity job failed before any test ran (D126); the user cancelled it before build-and-unit and e2e finished | **Not met.** CI stopped by the user (2026-12-08), who relies on the local gates. Parity counts as passed on the local run (D126) |
| Two-OS byte identity, three targets and the F9 output | Two-OS section above (task 652 `0fffc45d`) | **Not run (CI stopped by the user, 2026-12-08).** Windows: 36 fixtures identical over two runs, SHA-256 `35b34f25…6984`. Owner: the next CI run |
| Parity report v2, names page, proof, sign-off D-number | [Parity report v2](parity-report-v2.md) (`5198331e`, merged `278ca72b`); [names page](phase-2-names-to-confirm-v1.md) (`6de0b052`, merged `5b273813`); this section; D127 draft | **Written.** The sign-off is a draft for the user |

### Re-owned to phase 3

Each `owner: phase 3` entry the gate reads, by F-page (task 650 and the close decisions):
- [F7](../../02-spec/f07-models-and-naming.md): `batch-params-type-reuse`; `X`/`XParam`; `param_model` and
  `force_params_generation`. [F8](../../02-spec/f08-openapi-extensions.md): `x-stainless-param: false`.
- [F11](../../02-spec/f11-authentication.md): an `http` scheme's `Authorization` as a client-managed header;
  `disable_base64` on a non-basic scheme. [F13](../../02-spec/f13-pagination.md): `continue_on_empty_items`.
- [F14](../../02-spec/f14-streaming-and-websockets.md): `webSocketPathParameter`; the upgrade 401 replay; the four
  `streamingMethodShape` refusals. [F15](../../02-spec/f15-file-uploads.md): a file inside a declared model; Go NDJSON.
- [F19](../../02-spec/f19-serialisation-and-presence.md): path, header and cookie parameters and `+json`.
- [F20](../../02-spec/f20-target-contract.md): acceptance 4, second half (D114).
- [F21](../../02-spec/f21-typescript.md): acceptance 1's Deno reconnect row (D115); acceptance 4 (D108, D124);
  `nullable-model-alias`; `resource-namespace-omits-model`.
- [F22](../../02-spec/f22-python.md): webhook and WebSocket config and naming; `unwrap` and `verify_signature`; server
  variables and OAuth client credentials; `use_eager_iterables` and the README organisation files; lumaai's 10 check 2
  rows (D109); `deprecated: true` and a scalar header parameter (D116).
- [F23](../../02-spec/f23-go.md): webhooks and WebSockets, client option `default` or
  `server_variable`, `omit_stainless_headers`, v1 SSE and JSON Lines; `code_style` and three options; NDJSON,
  path escaping and digit-leading enums; a scalar header parameter; acceptance 3's wire part (D108); `deprecated: true`
  (D116).
- [F34](../../02-spec/f34-readme-and-repo-scaffolding.md): `readme.example_types`.
- [F37](../../02-spec/f37-custom-code-preservation.md): acceptance 4 (ON-59); the config-branch build reaching a later
  `merge` (D123); acceptance 1 to 5 on Python and Go (D117). [F38](../../02-spec/f38-versioning-and-release.md):
  acceptance 1 to 5 on Python and Go (D117).
- [F40](../../02-spec/f40-preview-builds-and-ci.md): the config-branch `merge` (D123); acceptance 1 to 5 on Python and
  Go (D117).
- [F46](../../02-spec/f46-stainless-migration.md): acceptance 3's wire part and F21 acceptance 4 (D108); the D107
  fixtures; acceptance 3 on the Go fixtures and the tier B baselines (D111, D112, D120, D124).

Re-owned by a decision with no F-page entry of its own: success metric M4 (D121); the 7 Anthropic-only config-input
rules (D122); the G2 environment-only parent (D125); CI's parity spec fetch (D126). Proposed, not ruled: Bun on the
Node 20 floor. Owned by later features, not phase 3: F39 (F24–F31, F33), F40's Studio links and F41's results view
(F43), F41's compile check for Java, Kotlin, Ruby, PHP and C# (F24–F28).

---

## Related

- [M7 design v1](m7-design-v1.md), [M7 close plan v1](m7-close-plan-v1.md)
- [Decision log — phase 2, close](../../06-decisions/decision-log-phase-2-close.md) (D115)
- [F21 TypeScript status](../../02-spec/f21-typescript-status.md)
