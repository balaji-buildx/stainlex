---
title: Decision log — phase 2
count: 5
date: 2026-11-10
---

# Decision log — phase 2

These are the decisions about **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration, taken for phase 2: Python, Go and migration. They continue
the numbering of [decision log — phase 1, M2](decision-log-phase-1-m2.md), which ends at D96 (phase 1 closed).

- **D97–D100** are the user's answers to the four questions asked while planning phase 2 (2026-11-10).
- **D101** approves the [phase 2 plan](../07-implementation/phase-2-plan-v1.md).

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
