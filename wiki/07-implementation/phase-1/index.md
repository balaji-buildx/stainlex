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
| [M1a config plan v1](m1a-config-plan-v1.md) | Tasks 1–6 of M1a: the complete diagnostic catalogue, discovery findings as located diagnostics, the published config schema, real and every-key configs, `diagnostics.ignored`, and the full edition registry with generator pinning. Approved (D52); amended by the pre-flight rulings. |
| [M1a spec plan v1](m1a-spec-plan-v1.md) | Tasks 7–13 of M1a: multi-file and multi-root specs, Swagger 2, remote refs behind `--allow-remote-refs`, unsupported constructs, the transform engine, and Stainless's worked transform examples. Approved (D52); amended by the pre-flight rulings. |
| [M1a model plan v1](m1a-model-plan-v1.md) | Tasks 14–24 of M1a: the extension catalogue, enums, unions and naming with both normalizers, the full resource tree, config-versus-spec conflicts, the M1 CLI commands, no silent gaps, and the `ISdkModel` review. Approved (D52); amended by the pre-flight rulings. |
| [ISdkModel review v1](sdk-model-review-v1.md) | The SDK model at the end of M1a, for review before M1b: every field with its source key or extension and its consumer, and open questions on the model's shape. Its names to confirm are on the page below. Awaiting review. |
| [M1a names to confirm v1](m1a-names-to-confirm-v1.md) | Every name the M1a model plan proposed (diagnostic codes, CLI shape, services, interfaces, fields), grouped by task, for one confirmation pass with the `ISdkModel` review. Awaiting review. |
| [M1b proof plan v1](m1b-proof-plan-v1.md) | Task 25, which runs first in M1b (the D38 research: Q11–Q15 and every M1b unknown), and tasks 45–48: the M1 parity cases, the Atoa check outside the repository, the large-spec benchmark, and the M1b end-to-end test and wiki close. Approved (D52); amended by the pre-flight rulings. |
| [M1b types plan v1](m1b-types-plan-v1.md) | Tasks 26–36 of M1b: enums and unions as TypeScript unions, `allOf` compositions and params models (D55), index signatures, models under sub-resources, the per-target naming hook, naming overrides and the array suffix, deprecation and target inclusion on every placement, and the last model keys. Approved (D52); amended by the pre-flight rulings. |
| [M1b types plan appendix v1](m1b-types-appendix-v1.md) | The types plan's names to confirm and its D38 research follow-ups, kept apart for the page budget. Approved (D52); amended by the pre-flight rulings. |
| [M1b methods plan v1](m1b-methods-plan-v1.md) | Tasks 37–44 of M1b: parameters from several locations, query `style` and deepObject, presence extensions, whole bodies, `$ref`s outside `components`, authentication, pagination and spec-respecting test values. Approved (D52); amended by the pre-flight rulings. |
| [M1b large-spec benchmark v1](m1b-benchmark-v1.md) | Task 47: `lint` on a config derived from Cloudflare's published OpenAPI spec (BSD-3-Clause, pinned, never committed) and `build` on the pruned config; method, licence, counts and provisional numbers. |
| [M1b pre-flight rulings v1](m1b-preflight-rulings-v1.md) | R1–R35: the rulings from the conflict scan run before M1b coding, against the plans, D43–D55 and the code after the M1a fix wave. They override plan text and the Task 25 errata. |
| [M1b names to confirm v1](m1b-names-to-confirm-v1.md) | Every name M1b introduced, by package, with the final fix wave's additions and renames; the UNCONFIRMED register of M1b's choices; and the decisions waiting on the user. Drawn from the M1b final review so nothing depends on the SDD ledgers. Awaiting review. |
| [M2 design v1](m2-design-v1.md) | What M2 must deliver, as three stacked milestones: M2a runtime foundation (base-class convergence, F20 minimal harness, F10–F13, F16, F18, F19), M2b new capabilities (F14 with WebSockets, F15, F17, F20 completion) and M2c the complete TypeScript target (F21, F34, F35); evidence plan, spec amendments, sizes and the proof options. Approved 2026-11-06 (D60–D78). |
| [M2 design appendix v1](m2-design-appendix-v1.md) | The M2 decision register (M2-Q1–Q46; Q1–Q12 and Q29 decided as D64–D76), names to confirm, per-feature work, spec amendments, template slots, line-cap splits and overlaps. Approved 2026-11-06. |
| [M2a foundation plan v1](m2a-foundation-plan-v1.md) | Tasks 1–4 of M2a (steps 0–1): the AN evidence rows and the design's page amendments, the line-cap splits; the cross-plan rulings and the **M2a execution order** for tasks 1–58. Draft, awaiting approval. |
| [M2a foundation plan tasks v1](m2a-foundation-plan-tasks-v1.md) | Tasks 5–9: each shared service built once (M17), Prism through the one process service (G47-I6), the scalar `allOf` path parameter, the pattern walk, and skip and deprecation where the 60 Errors sit (D73). Draft, awaiting approval. |
| [M2a harness plan v1](m2a-harness-plan-v1.md) | Tasks 10–19 (step 2a), the minimal F20 harness: the scenario format, its later extensions and the M2a fixture list. Draft, awaiting approval. |
| [M2a harness plan tasks v1](m2a-harness-plan-tasks-v1.md) | Tasks 10–14: the package and loader, the scripted server and its failure actions, the request-log comparison, and the driver port with the TS driver's `await` mode. Draft, awaiting approval. |
| [M2a harness plan tasks 2 v1](m2a-harness-plan-tasks-2-v1.md) | Tasks 15–19: the other driver modes, the emitted TS driver, the scenario runner, core's `runConformance`, and the `basic` fixture with the smoke scenario. Draft, awaiting approval. |
| [M2a harness plan notes v1](m2a-harness-plan-notes-v1.md) | The harness plan's dated appends, moved there for the page budget (2026-11-07): the M2b task 63–65 format extensions and fixtures, and the M2a client task 27 amendment. Later tasks add their extension rows here. Draft, awaiting approval. |
| [M2a client plan v1](m2a-client-plan-v1.md) | Tasks 20–34 (steps 2b, 3, 4, 5, 7): the base-class template and the one M2a slot table, then F10, F12, F16 and F18. Draft, awaiting approval. |
| [M2a client plan tasks v1](m2a-client-plan-tasks-v1.md) | Tasks 20–25: runtime helpers, the slot engine, the template with the real `APIPromise`, F18-a, and F10 keys and environments. Draft, awaiting approval. |
| [M2a client plan tasks 2 v1](m2a-client-plan-tasks-2-v1.md) | Tasks 26–34: F10 headers and transports, F12, F16 and the rest of F18; the client plan's names to confirm. Draft, awaiting approval. |
| [M2a protocol plan v1](m2a-protocol-plan-v1.md) | Tasks 40–58 (steps 6, 8, 9, 10): F11, F19, F13 and the M2a close; tasks 40–41 on this page. Draft, awaiting approval. |
| [M2a protocol plan tasks v1](m2a-protocol-plan-tasks-v1.md) | Tasks 42–49: per-endpoint security, the OAuth2 token manager, the F11 scenarios, query formats and header parameters. Draft, awaiting approval. |
| [M2a protocol plan tasks 2 v1](m2a-protocol-plan-tasks-2-v1.md) | Tasks 50–58: the refused-kind rulings, `readOnly` in shared models, the F19 and F13 scenarios, and the M2a close with the final parity tally. Draft, awaiting approval. |
| [M2a names to confirm v1](m2a-names-to-confirm-v1.md) | The 30 name rows the four M2a plans propose, deduplicated, with plan and task and alternatives. Confirmed 2026-11-06: all names accepted as listed. |
| [M2b capabilities plan v1](m2b-capabilities-plan-v1.md) | Tasks 60–88: F15 uploads, F14 SSE/JSONL and WebSockets, F17 webhooks and the F20 completion (`stainlex conformance`, row audit, runtime-matrix runner); constraints, register entries, MB-1–MB-17, cross-plan assumptions, execution order. Draft, approved by the controller under the user's overnight delegation. |
| [M2b capabilities plan tasks v1](m2b-capabilities-plan-tasks-v1.md) | Tasks 60–66: step 0 (evidence, splits, the conformance devDependencies) and the harness's M2b extensions. Draft. |
| [M2b capabilities plan tasks 2 v1](m2b-capabilities-plan-tasks-2-v1.md) | Tasks 67–74: F15 model, runtime, writer and scenarios; F14 SSE/JSONL model, runtime, writer and scenarios. Draft. |
| [M2b capabilities plan tasks 3 v1](m2b-capabilities-plan-tasks-3-v1.md) | Tasks 75–88: F14 WebSockets, F17 webhooks, F20 skip, CLI, matrix and acceptance, the M2b close; M2b names to confirm. Draft. |
| [M2c TypeScript plan v1](m2c-typescript-plan-v1.md) | Tasks 100–140: F21, F35 and F34 and the M2 close; constraints, register entries, TS-1–TS-14 (TS-2 changes D79's M2-Q40), cross-plan assumptions, execution order. Draft, approved by the controller under the user's overnight delegation. |
| [M2c TypeScript plan tasks v1](m2c-typescript-plan-tasks-v1.md) | Tasks 100–110: M2c evidence, the Anthropic compile case, the `test-value` split, config and dual output, `MIGRATION.md`, scripts and CI, D2-a. Draft. |
| [M2c TypeScript plan tasks 2 v1](m2c-typescript-plan-tasks-2-v1.md) | Tasks 111–120: method shapes from Cloudflare evidence, descriptions, `deprecated`, re-owned kinds, the browser guard, root exports, `open`/`ping`/`close` tests, the matrix re-run. Draft. |
| [M2c TypeScript plan tasks 3 v1](m2c-typescript-plan-tasks-3-v1.md) | Tasks 121–134: F35 keys, test values, client-core unit tests and the 30-endpoint fixture; F34 README model, `api.md`, licence, documents, README sections and acceptance. Draft. |
| [M2c TypeScript plan tasks 4 v1](m2c-typescript-plan-tasks-4-v1.md) | Tasks 135–140: the compile case at zero, status notes, the whole-M2 proof, benchmark, records and sign-off; M2c names to confirm and self-review. Draft. |
| [M2c names to confirm v1](m2c-names-to-confirm-v1.md) | The names the M2c plan proposed and the names its implementation and fix rounds added, with task and alternatives. Confirmed 2026-11-08: all names accepted, two chosen from options. |
| [M3 design v1](m3-design-v1.md) | What M3 must deliver to close phase 1: the Anthropic surface parity check, two-OS determinism and CI, the M3 feature rows, hardening, and a real phase gate; what is re-owned to phase 2; decisions for approval. Approved 2026-11-10 (D86). |
| [M3 close plan v1](m3-close-plan-v1.md) | Tasks 200–241 that close phase 1: page splits and the phase-gate script, CI and determinism, the Anthropic surface parity check, the M3 feature rows and hardening, statuses and the sign-off records. Approved with the design (D86). |
| [M3 parity report v1](m3-parity-report-v1.md) | Output parity check 2 at the M3 close: Anthropic 0.85.0's public surface against the full derivation, the six-row structural checklist (F21 acceptance 3), the classified list by class, rule and owner (0 *fix* rows after ruling OM-13), the naming-gap measurement, the UNCONFIRMED items and what each phase 2 owner inherits. Draft (task 223d). |
| [M3 names to confirm v1](m3-names-to-confirm-v1.md) | Every provisional name the M3 tasks reported (CI, determinism, parity harness, auth block, generator lanes, F4 patch, README, redaction), grouped by task, with alternatives. Awaiting the user (draft, task 241). |
| [M0 generation plan v1](m0-generation-plan-v1.md) | Tasks 6–11: the SDK model, writer kit with atomic output, the TypeScript writer and its runtime files, artefacts, generated tests with Prism, and the core, CLI and M0 end-to-end test. |

M0 has been executed. Each plan above keeps its v1 text and ends with an **Errata (M0 execution,
2026-10-29)** section recording what the build changed:
[foundations errata](m0-foundations-plan-v1.md#errata-m0-execution-2026-10-29),
[generation errata](m0-generation-plan-v1.md#errata-m0-execution-2026-10-29) and the
[phase 1 plan errata](../phase-1-plan-v1.md#errata-m0-execution-2026-10-29).

M1a and M1b have been executed on `m1-pipeline`; M1b closed with proof plan task 48 on 2026-11-04,
with the benchmark fixes P9–P12 merged, before its whole-branch final review. The plans keep their v1 text. The pre-flight rulings above
override them, and the phase 1 plan records what M1 changed in its
[M1a errata](../phase-1-plan-v1.md#errata-m1a-execution-2026-11-02) and
[M1b errata](../phase-1-plan-v1.md#errata-m1b-execution-2026-11-04).
