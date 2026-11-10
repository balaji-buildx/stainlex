---
title: Decision log — phase 2
count: 7
date: 2026-11-10
---

# Decision log — phase 2

These are the decisions about **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration, taken for phase 2: Python, Go and migration. They continue
the numbering of [decision log — phase 1, M2](decision-log-phase-1-m2.md), which ends at D96 (phase 1 closed).

- **D97–D100** are the user's answers to the four questions asked while planning phase 2 (2026-11-10).
- **D101** approves the [phase 2 plan](../07-implementation/phase-2-plan-v1.md).
- **D102** records the phase 2 build vs buy re-check, and **D103** approves the [M4 design](../07-implementation/phase-2/m4-design-v1.md).

---

### D97 — Phase 2 may pin new sources, read-only, by commit SHA

Decided by the user on 2026-11-10. It lifts M3's "no new network reads" rule for phase 2's evidence work.
- Published Stainless-generated Python and Go SDKs, their specs and any public `stainless.yml` may be fetched and pinned
  by commit SHA, read-only, the way Anthropic TS 0.85.0 was ([D27](decision-log-phase-1.md)).
- The fetch is an M4 task. Builds and tests still read no network: their dependencies come from seeded caches.
- Why: without pinned Python and Go references, F22 and F23 parity can only be asserted, never measured
  ([build order](../05-roadmap/build-order.md), reference fixtures come first).

### D98 — Go is installed locally

Decided by the user on 2026-11-10.
- Go is installed on the development machine, as Node was through nvm in M3. The local pre-push check then covers Go.
- CI gains a Go job, still on ubuntu and run by hand only ([D87](decision-log-phase-1-m2.md)).

### D99 — Both Go surfaces are built in phase 2

Decided by the user on 2026-11-10.
- [F23](../02-spec/f23-go.md) builds both Stainless Go surfaces: v1 (lithic-go style, `param.Field[T]`) and v2
  (openai-go style, `param.Opt[T]`, `OfX` unions).
- Why: an adopted SDK on v1 must regenerate as v1 without breaking its users. The cost is about 1.6× the Go work,
  reduced by building a shared core first, then v2, then v1.

### D100 — Every phase 1 carry-over item is in phase 2, gated on evidence

Decided by the user on 2026-11-10.
- Every item phase 1 moved to phase 2 gets a task.
- An item blocked on a missing Stainless source first gets an evidence task in M4. If no source turns up, it is re-owned
  with a reason on its F-page and never guessed.

### D101 — The phase 2 plan is approved, with four milestones

Approved by the user on 2026-11-10: [phase 2 plan v1](../07-implementation/phase-2-plan-v1.md).
- The milestones are M4 (evidence and seams), M5 (targets), M6 (workflow), and M7 (migration, parity proof and close).
  Each has one design, one proof and one sign-off. Lanes run in parallel inside a milestone.
- The user asked for fewer milestones than the six (M5 to M10) first proposed, so lanes replace separate milestones.
- The integration branch is `p2-integration`, cut from `origin/main` at `479fd2f7`. Task numbers continue from 300.
- Nothing is coded until each milestone's design is approved. M4 comes first.

### D102 — Build vs buy re-checked at the start of phase 2: D8 stands

Recorded 2026-11-10, from the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.1 (recon R3).
- None of the three triggers fires: stainful has no adoption and is dormant; Forge reads no `stainless.yml` and ships
  no SDK; Stainless is not open-sourced.
- The [build vs buy](build-vs-buy.md) page is corrected in M4:
  - stainful now emits TypeScript too;
  - Speakeasy's generator is open source under AGPL-3.0 (a reference-only watch item);
  - Ferrule is new;
  - Fern and liblab were acquired by Postman;
  - a fourth trigger is added: a vendor ships a `stainless.yml` importer with repo adoption.
- Re-check again at the start of phase 3.

### D103 — The M4 design is approved

Approved by the user on 2026-11-10, with every proposed decision as written ([M4 design](../07-implementation/phase-2/m4-design-v1.md) §6):
1. **Fixtures.** Seven reference fixtures: the anthropic Python and Go releases that share the TypeScript parity
   spec, isaacus, OneBusAway, hypeman-go and knock-go. openai-python v2.54.0 is a surface-only reference.
2. **Provenance.** A file counts as Stainless evidence only by the generated-file banner (Python, TS), the fixed-runtime
   rule (Go), or a codegen commit for a single line. Castiron output never counts.
3. **Formatters.** Ruff is bundled as pinned WASM. The Go writer emits gofmt-canonical source, checked by the pinned
   gofmt.
4. **Unsourced items** are owned by "phase 3, re-check on new evidence", and their diagnostics stay.
5. **Method names** are scoped per resource, amending D38, with its own mini-design in M5c.
6. **CI.** Python and Go jobs join the manual run. If a run costs more than about $1.50, the full matrices run only
   locally.
7. **Vintage.** stainlex reproduces the newest observed Stainless vintage for the newest edition, and an older vintage
   only where a pinned SDK shows it.
8. **Mock server.** Generated `scripts/mock` uses the vintage's mock server (Steady for current output). stainlex's own
   tests keep Prism.
9. **Names** as proposed: `IToolchain`, `ToolchainKind`, `ILanguageProfile`, `Toolchain/NotFound`,
   `reference-sdks-v1.md`, the two seed tools, `hosted-stainless-identifiers.constant.ts`, `check:matrix`,
   `test/reference/`.
10. **Toolchains are required.** `pnpm check` and the pre-push hook need uv, Python and Go, and fail with
    `Toolchain/NotFound` and an install hint.
