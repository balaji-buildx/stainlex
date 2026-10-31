---
title: Phase 1 task plans
---

# Phase 1 task plans

This folder holds the task-level implementation plans for phase 1 of **stainlex**, the open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration. The
milestone-level plan is [phase 1 plan v1](../phase-1-plan-v1.md). Each milestone gets its own versioned
task plan once the one before it has proved its seams.

| Page | What it covers |
|---|---|
| [M0 foundations plan v1](m0-foundations-plan-v1.md) | Tasks 1–5: workspace and gates (Amethyst's budget and supply chain), `@stainlex/diagnostics`, config discovery and validation with the key-ownership registry, the editions registry, and single-file OpenAPI ingest. |
| [M1 design v1](m1-design-v1.md) | What M1 must deliver: F1–F8 to full acceptance, the TypeScript owners pulled forward from M2, no silent gaps, and the Atoa API building end to end; decisions D29–D42. Approved. |
| [Real-SDK parity gate plan v1](parity-gate-plan-v1.md) | A parity check against the Anthropic TypeScript SDK 0.85.0, built at M0 and grown each milestone: a case manifest tagged by milestone, named spec adaptations that milestones remove, and the goals for M0–M3. Approved (D26–D28). |
| [M0 rulings v1](m0-rulings-v1.md) | Every ruling made while executing M0 (R1–R28 for tasks 1–5, G1–G53 for tasks 6–11 and the final review), each with its cost if wrong. Pages cite them by ID. |
| [M0 generation plan v1](m0-generation-plan-v1.md) | Tasks 6–11: the SDK model, writer kit with atomic output, the TypeScript writer and its runtime files, artefacts, generated tests with Prism, and the core, CLI and M0 end-to-end test. |

M0 has been executed. Each plan above keeps its v1 text and ends with an **Errata (M0 execution,
2026-10-29)** section recording what the build changed:
[foundations errata](m0-foundations-plan-v1.md#errata-m0-execution-2026-10-29),
[generation errata](m0-generation-plan-v1.md#errata-m0-execution-2026-10-29) and the
[phase 1 plan errata](../phase-1-plan-v1.md#errata-m0-execution-2026-10-29).
