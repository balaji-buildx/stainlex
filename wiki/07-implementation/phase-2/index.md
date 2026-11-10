---
title: Phase 2 milestone pages
---

# Phase 2 milestone pages

This folder holds the milestone designs and task plans for phase 2 of **stainlex**, the open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration. The phase-level plan
is [phase 2 plan v1](../phase-2-plan-v1.md). Each milestone (M4 to M7) gets a design for the user's approval,
then its task plans.

| Page | What it covers |
|---|---|
| [M4 design v1](m4-design-v1.md) | M4, evidence and seams: build vs buy, seven reference fixtures (the Anthropic spec serves TS, Python and Go), the Python and Go observed-output pages, the carry-over evidence verdicts and the provenance rule, the core seams (toolchains, language profile, formatters, guard, offline seeds), CI and the walking skeleton. Approved (D103). |
| [M4 evidence plan v1](m4-evidence-plan-v1.md) | Tasks 300–330: global constraints, review focus, the task index, and the evidence and wiki lane (300–311). |
| [M4 evidence plan, tasks 2 v1](m4-evidence-plan-tasks-2-v1.md) | Tasks 312–330: the seams lane (toolchains, language profile, option models, formatters, guard, seeds), the Python and Go walking skeletons, the hook, CI, and the close. |
| [M7 design v1](m7-design-v1.md) | M7, migration, parity proof and close: `stainlex init` (deterministic heuristics), `migrate` (discovery, report, `--check-export`, `--write`), `adopt` (layout variants, preconditions, the input pinning ladder including stlc hash-less repos, drift classes, invariant and rollback, scratch clone and `--push`), the parity proof by fixture tier, D15, success criterion 7 against fakes, the M7b close, and ten decisions for the controller. Proposed 2026-11-10. |
| [M7 design appendix v1](m7-design-appendix-v1.md) | The fixture matrix by tier, the `--check-export` table, `adopt` detail, the nine adoption codes by step, the re-owned items, and tasks 600–660 with sizes and dependencies. |
| [M7 migration plan v1](m7-migration-plan-v1.md) | Tasks 600–660: global constraints (with the repo-wide typecheck, no real publish/PR/push in tests, pinned network only), review focus, the consumed M6 interfaces by their exact names, the task index, and tasks 600–610 (fixtures, F4 codes, scaffolding, `stainlex init`). Accepted with the design (ON-12, ON-13). |
| [M7 migration plan, tasks 2 v1](m7-migration-plan-tasks-2-v1.md) | Tasks 611–628: `stainlex migrate` (discovery, classification, report, `--write`, `--check-export`, F46 acceptance 1) and `stainlex adopt` (layout to acceptance on scripted repos). |
| [M7 migration plan, tasks 3 v1](m7-migration-plan-tasks-3-v1.md) | Tasks 629–646: the parity proof per language, fix rounds, the 1021 rows, adopt plus 10 regenerations, release continuation, D15, success criterion 7 against the fakes, the handover and wiki updates. |
| [M7 close plan v1](m7-close-plan-v1.md) | Tasks 650–660: the phase gate (phase 3 entries), runtime matrices, CI preparation and the one CI run ("ready, awaiting say-so"), two-OS determinism for three targets, parity report v2, names page, proof, sign-off draft, close; and the self-review. |
| [M6 design v1](m6-design-v1.md) | M6, workflow: the neutral surface model and one reader per language (TS compiler API, Python stdlib `ast`, Go `go/ast`), the baseline compile check, acknowledgement through F4 ignores, `stainlex diff --breaking`; the branch model, trailers, cherry-pick then tree-sitter AST merge then conflict PR, the stateless queue and rerere, the invariant, release-please rules reimplemented with oracles, npm/PyPI/Go publishing, the action (`build`, `preview`, `merge`, `sync`, `release`) and the GitLab template, the local fakes; 12 decisions for the controller. Proposed. |
| [M6 design, tasks v1](m6-design-tasks-v1.md) | The new diagnostics, and tasks 530–599 with sizes and dependencies: M6a (530–549), M6b (550–599). |
| [M5 design v1](m5-design-v1.md) | M5, targets: the writability and runtime-admission rules (settling the Go v1 risk: K and O `field.go` identical once normalised), the reproduced vintages (Python OneBusAway, Go v1 OneBusAway, Go v2 hypeman), the conformance growth (per-target exceptions, build and run variants), the Python, Go and TypeScript carry-over lanes, the acceptance mapping and the controller decisions. Proposed 2026-11-10, approval delegated overnight. |
| [M5 design appendix v1](m5-design-appendix-v1.md) | Tasks 400–520 with sizes and dependencies, the applicability of the 120 conformance scenarios to Python and Go, and the lane detail (writer services, drivers, generated tests, README). |
| [M6 surface plan v1](m6-surface-plan-v1.md) | Tasks 530–549 (M6a): global constraints, review focus, the M6a index, and the briefs for `@stainlex/surface`, the TS, Python and Go readers and rules, the baseline compile check, acknowledgement, `stainlex diff`, the generated workflow and the F41 acceptance. Approved with the design (ON-15). |
| [M6 repo plan v1](m6-repo-plan-v1.md) | Tasks 550–567 (M6b): the M6b index, the diagnostics, evidence task 551, spikes 552–554, the git chain, the invariant, the AST merge, the conflict PR, rerere, and the forge ports and GitHub fake. |
| [M6 repo plan, tasks 2 v1](m6-repo-plan-tasks-2-v1.md) | Tasks 568–584: the GitHub adapter, config branches, F37 acceptance, `@stainlex/release` (versions, release-please files, changelog oracle, commit messages, release PR, tags), `release status`, F38 acceptance, and npm, PyPI and Go publishing with the doctor and fakes. |
| [M6 repo plan, tasks 3 v1](m6-repo-plan-tasks-3-v1.md) | Tasks 585–599: the action (`build`, `preview`, `merge`, `sync`, `release`), fork safety, GitLab, `stainlex preview`, F40 acceptance, the success criterion 7 dry run, the close, and the self-review against design §4. |
