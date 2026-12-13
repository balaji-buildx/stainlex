---
title: Implementation
---

# Implementation

This folder covers how **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration, is built. Pages are **versioned**: a revision becomes
`-v2` and the earlier version is kept, never overwritten.

| Page | What it covers |
|---|---|
| [Phase 3 plan v1](phase-3-plan-v1.md) | **Current, a draft awaiting approval.** Phase 3, MCP servers and the generated CLI (D129): the recon, five milestones (M8 evidence and seams, M9 MCP server, M10 CLI target, M11 stainlex MCP server, M12 proof and close), standards, the acceptance coverage table, the decisions to bring the user, and risks. |
| [Phase 3 milestone pages](phase-3/index.md) | The phase 3 milestone designs and task plans. |
| [Release 0.1 plan v1](release-0.1-plan-v1.md) | **Draft awaiting approval.** The first public release: one bundled `@stainlex/cli` on npm (0.1.0, `latest`), `stainlex monitor setup` for Deno, the monitor image on GHCR, the release workflow with provenance and signatures, and the roadmap after 0.1 (task 992). |
| [Release 0.1 tasks v1](release-0.1-tasks-v1.md) | **Draft awaiting the maintainer's rulings on the open decisions.** The release 0.1 task plan, tasks 1100-1180: global constraints, review focus, the decisions for the maintainer (D-1 to D-17, with the rulings R-15 to R-21 marked), lanes, the R0 checklist and R1, the bundled CLI (1100-1108). |
| [Release 0.1 tasks 2 v1](release-0.1-tasks-2-v1.md) | R2 `stainlex monitor setup` and `--platform` (1110-1116), R3 the tarball install spec (1120-1123), R4 the monitor image (1130-1134). |
| [Release 0.1 tasks 3 v1](release-0.1-tasks-3-v1.md) | R5 the release workflow and changelog (1140-1145), R6/R7 the fix, docs, names and trust (1150-1156). |
| [Release 0.1 tasks 4 v1](release-0.1-tasks-4-v1.md) | The website lane (1160-1164), the R8 launch runbook (1170-1180) and the acceptance coverage table. |
| [Release 0.1 names to confirm v1](release-0.1-names-to-confirm-v1.md) | The new user-facing names of release 0.1 for the maintainer to confirm: `monitor setup`, `--platform`, `STAINLEX_CACHE_DIR`, `STAINLEX_DENO_DIR`, `STAINLEX_DENO_RELEASE_URL`, the four `Monitor/Deno*` codes, `daemon-health.json` and its fields, `stainlexVersion`, `pnpm pack:cli`, the image name, and the open M13 and M16 rows (task 1153). |
| [Phase 2 plan v1](phase-2-plan-v1.md) | Closed (D127). Phase 2, Python, Go and migration: the recon, four milestones (M4 evidence and seams, M5 targets, M6 workflow, M7 migration and close), standards, the acceptance coverage table, the decisions each design settles, and risks. Approved (D101). Closed and signed off by the user on 2026-12-09 ([D127](../06-decisions/decision-log-phase-2-close.md)). |
| [Phase 2 milestone pages](phase-2/index.md) | The phase 2 milestone designs and task plans. |
| [Phase 1 plan v1](phase-1-plan-v1.md) | Closed (D96). Milestones M0–M3 (walking skeleton, pipeline to spec, runtime contract plus the TypeScript target, close the phase), engineering standards, verification, risks, names awaiting confirmation, and the spec corrections made alongside it. |
| [Phase 1 task plans](phase-1/index.md) | The task-level, test-first plans for M0: foundations (tasks 1–5) and generation (tasks 6–11). |
| [Conventions](conventions/index.md) | Code and naming conventions adopted from Amethyst. They govern the generator's source, not the SDKs it writes. |
| [Architecture v2](architecture-v2.md) | **Current.** Packages and the downward dependency rule, the composition root, the writer registry, the ports, hashes versus cache keys, and the failure modes designed out. |
| [Stack decisions v6](stack-decisions-v6.md) | **Current.** S17–S20, the monitor's pins (M13, spike 901): Deno 2.9.8 by per-platform SHA-256, the vendored script libraries (`chai` 4.3.8, `moment` 2.29.4, `underscore` 1.13.6, `crypto-js` 3.1.2), `croner` 11.0.1 for cron, and the Ajv finding on OpenAPI 3.0. S1–S16 stay in v2–v5. |
| [Stack decisions v5](stack-decisions-v5.md) | Superseded by v6, which carries S16 unchanged. S16, the baseline test-suite seeds (D106): the TypeScript baselines' jest toolchain at their pinned lockfiles' versions in pnpm's store, and anthropic-sdk-python's `docstring-parser` and `inline-snapshot` in the wheelhouse. S1–S4 and S6–S8 stay in v2, S9–S12 in v3, S5 and S13–S15 in v4. |
| [Stack decisions v4](stack-decisions-v4.md) | Superseded by v5, which carries S5 and S13–S15 unchanged. S5 amended (release-please's file shapes, no release-please dependency) and S13–S15, the M6 repo-workflow stack: web-tree-sitter 0.27.1 with the TypeScript, Python and Go grammars, the in-process npm, PyPI and Go proxy fakes, and esbuild 0.28.2 for the action bundle. S1–S4 and S6–S8 stay in v2, S9–S12 in v3. |
| [Stack decisions v3](stack-decisions-v3.md) | Superseded by v4, which carries S9–S12 unchanged. S9–S12, the phase 2 toolchain: uv, ruff WASM 0.17.3 and pyright 1.1.399, mypy 1.17 (required from 2026-11-14), and Go with gofmt and `go vet`. S1–S8 stay in v2. |
| [Stack decisions v2](stack-decisions-v2.md) | Superseded by v3, which adds S9–S12. S1–S8 remain current and are carried by reference. |
| [Architecture v1](architecture-v1.md) | Superseded by v2. Kept for the record; it used "IR" and "emitter". |
| [Stack decisions v1](stack-decisions-v1.md) | Superseded by v2. Kept for the record. |
