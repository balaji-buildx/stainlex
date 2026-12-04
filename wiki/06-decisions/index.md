---
title: Decisions
---

# Decisions

This folder records what has been decided about **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration, and how each open question was resolved.

| Page | What it covers |
|---|---|
| [Build vs buy](build-vs-buy.md) | Forge, stainful, Scalar, Speakeasy, Fern, liblab, APIMatic, oagen and OpenAPI Generator compared against what a migrating Stainless customer needs, why stainlex is built standalone, and what would change that. |
| [Decision log](decision-log.md) | D1–D18. The founding decisions are location, TypeScript implementation, v1 targets, Studio in v1, `stainless.yml` superset, no paywalls, self-hosted with no telemetry, and standalone rather than built on Forge. Then the answers to Q1–Q10: Apache-2.0, working title, Prism, hybrid target writers, an optional LLM plugin, a Postgres-backed Studio, surface parity, the schema capture, the divergence policy, and confirmed provisional choices. |
| [Decision log — phase 1](decision-log-phase-1.md) | D19–D42: phase 1 inputs (Node 24, the stack, the git repo, fixtures), plain-word vocabulary, lenient required keys, Warnings for unknown-effect keys, `ws` as a peer dependency, Prettier and MD5 hashes, the confirmed names with per-task commits, a real-SDK parity check from M0, Anthropic 0.85.0 as the parity reference, `info.version` as a Warning, and the M1 scope (D29–D42). |
| [Decision log — phase 1, M2](decision-log-phase-1-m2.md) | D60–D96: the M2 design's rulings and the M2a batch. M2 as three stacked milestones, Anthropic 0.85.0 as the runtime reference, the base class first as a typed code template with value slots, WebSockets in M2b, the proof gate (conformance plus the compile case), D2-a in M2c, neutral scenario names, fixture dependencies, and the branch base. Then the M2a answers (D79–D84): the 15 register entries, a null query value sent as `key=`, F12 contract 4 kept, the user-owned items, the builder's calls, and four parallel lanes. D85: M2 closed and signed off. D86: the M3 design approved. D87–D96 (signed off 2026-11-10): CI ubuntu-only and manual, per-run fixture isolation, the parity classification, `surface.check-2-diff` must-pass, the F4 patch and CLI schema 2, per-endpoint auth headers, two refusals re-owned, deeper redaction, "built" per M74, and phase 1 closed, with the generated TypeScript SDK floor at Node 20. |
| [Decision log — phase 2](decision-log-phase-2.md) | D97–D103 and D105–D107: phase 2 may pin new sources by commit SHA, Go installed locally, both Go surfaces built, every phase 1 carry-over item in phase 2 gated on evidence, the phase 2 plan approved with four milestones (M4–M7), the build vs buy re-check (D102, D8 stands), the M4 design approved (D103), the Go v2 conformance floor set to the evidence ceiling (D105), one online seed of the baseline test toolchains (D106), and the fixtures refused by later-phase keys re-owned to phase 3 (D107). |
| [Overnight decisions, 2026-11-10](overnight-decisions-2026-11-10.md) | The decisions the controller took overnight while building phase 2 on the user's delegation (ON-1 onward), each with why, cost if wrong and reversal, for the user's morning review; and the names awaiting confirmation. |
| [Overnight decisions, part 2](overnight-decisions-2026-11-11.md) | The overnight rulings from ON-35 onward, continued when the first page reached its budget; same format, for the user's morning review. |
| [Overnight decisions, part 3](overnight-decisions-2026-11-13.md) | The overnight rulings from ON-59 onward, continued when part 2 reached its budget; same format, for the user's review. |
| [Overnight rulings digest](overnight-rulings-digest-v1.md) | One table row per overnight ruling, ON-1 to ON-66: a one-line summary, the area, the cost if wrong and any dated correction, with the rulings that changed scope, moved work to phase 3, set gate thresholds or chose between Stainless sources listed first. |
| [Open questions](open-questions.md) | None open. The trail of how Q1–Q10 were resolved on 2026-10-28, and where new questions go. |
