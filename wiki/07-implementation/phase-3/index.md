---
title: Phase 3 milestone pages
---

# Phase 3 milestone pages

This folder holds the milestone designs and task plans for phase 3 of **stainlex**, the open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration. Phase 3 is MCP servers and
the generated CLI. The phase-level plan is [phase 3 plan v1](../phase-3-plan-v1.md). Each milestone gets a design for
the user's approval, then its task plans.

| Page | What it covers |
|---|---|
| [M8 design v1](m8-design-v1.md) | M8, evidence and seams: build vs buy, the pinned MCP and CLI references, the two observed-output pages, the seams (SDK model, the standalone MCP subpackage, Deno and seeds, docs index, CLI placement, hosted-name guard), the phase renumber, the walking skeletons, and the gate. Draft. |
| [M8 design appendix v1](m8-design-appendix-v1.md) | The M8 overflow: the observed-page checklists (§A), the seam signatures every lane consumes (§B), and the renumber's file list (§C). Draft. |
| [M8 evidence plan v1](m8-evidence-plan-v1.md) | Tasks 700–739: global constraints, review focus, the task index, and the evidence lane. Draft. |
| [M8 evidence plan, tasks 2 v1](m8-evidence-plan-tasks-2-v1.md) | Tasks 700–739 continued: the seams lane, the skeletons and the close, with the self-review. Draft. |
| [M9 MCP server design v1](m9-mcp-design-v1.md) | M9, F31: the generated `packages/mcp-server` (docs tool, local Deno code tool, transports, OAuth, Worker, MCPB, Docker), the MCP conformance driver, the evidence-dependent items M8 settles, and tasks 740–789 outlined. Draft. |
| [M9 MCP server design, tasks v1](m9-mcp-design-tasks-v1.md) | Tasks 740–789 for F31 with sizes and dependencies, the order and the estimate, and the self-review. Draft. |
| [M10 CLI target design v1](m10-cli-design-v1.md) | M10, F30: the generated Go CLI (command tree, input, output formats, pager, explorer, completion and man pages, goreleaser and cask), the CLI conformance driver, the evidence-dependent items, and tasks 790–839 outlined. Draft. |
| [M10 CLI target design, tasks v1](m10-cli-design-tasks-v1.md) | Tasks 790–839 for F30 with sizes and dependencies, the order and the estimate. Draft. |
| [M11 stainlex MCP design v1](m11-stainlex-mcp-design-v1.md) | M11, F47: `stainlex mcp`, its tools and resources, the write rules, and the tests. Draft. |
| [M11 stainlex MCP plan v1](m11-stainlex-mcp-plan-v1.md) | Tasks 840–869 for F47. Draft. |
| [M13 monitor design v1](m13-monitor-design-v1.md) | M13–M15, F48 `stainlex monitor` (built before M8, D132): packages and ports, the check-file format, the run algorithm, Slack, state, scheduling and missed runs, the Runscope import, the Deno sandbox, secrets, tests, acceptance mapping, risks and decisions U-1 to U-9. Draft. |
| [M13 monitor design appendix v1](m13-monitor-design-appendix-v1.md) | The canonical shapes: check-file interfaces and operator semantics (§A), Slack texts as rendered (§B), state, report, JUnit and import-report formats (§C), port and module signatures (§D), the `Monitor/*` rows (§E), the import pipeline and fixtures (§F), workflow templates (§G), code facts (§H), test detail (§I). Draft. |
| [M13 monitor design appendix 2 v1](m13-monitor-design-appendix-2-v1.md) | The run-time shapes (§J: the loader's output, the step and check run contexts, transitions, schedule intervals, kept values) and the amendments to appendix 1 (§K), from the 2026-12-11 pre-flight rulings. Draft. |
| [M13 monitor plan v1](m13-monitor-plan-v1.md) | Tasks 900–999: global constraints, review focus, the task index and order, and M13 (900–911, evidence and seams; 912–916 are on tasks 4). Draft. |
| [M13 monitor plan, tasks 2 v1](m13-monitor-plan-tasks-2-v1.md) | Lane A, the runner, Slack and scheduling (930–945); lane C, generate, explain and the guides (970–973). Draft. |
| [M13 monitor plan, tasks 3 v1](m13-monitor-plan-tasks-3-v1.md) | Lane B, the Runscope import (950–961); M15, proof and launch (980–993); the self-review. Draft. |
| [M13 monitor plan, tasks 4 v1](m13-monitor-plan-tasks-4-v1.md) | The M13 tail (912–916): ports and the core wiring, the HTTP and timer adapters, the CLI group, the walking skeleton and the gate. Draft. |
| [M15 Runscope fidelity v1](m15-runscope-fidelity-v1.md) | Per-fixture import fidelity on the synthetic Runscope fixtures (task 988): counts per test and every manual and changed kind. |
| [M13 monitor names to confirm v1](m13-monitor-names-to-confirm-v1.md) | Every new F48 name with alternatives, for the maintainer to confirm (task 990). Draft. |
| [M15 monitor proof v1](m15-monitor-proof-v1.md) | Each F48 acceptance line with its test, run, commit and date; open items awaiting the user (task 991). Draft. |
| [M16 serverless runners design v1](m16-serverless-runners-design-v1.md) | M16, F48 off the production cloud: AWS Lambda, Cloudflare Workers and Cloud Run runners, the run-once entry and its ports, `monitor bundle`, `monitor init --target`, `monitor serve`, no overlap, state and reports per provider, P8, costs, failure modes, risks and decisions S-1 to S-11. Draft. |
| [M16 serverless runners design appendix v1](m16-serverless-runners-design-appendix-v1.md) | The M16 shapes: signatures (§A), the bundle (§B), stored shapes (§C), deploy-file outlines (§D), the new `Monitor/*` rows (§E), the acceptance tests (§F), the UNCONFIRMED register (§G). Draft. |
| [M16 serverless runners plan v1](m16-serverless-runners-plan-v1.md) | Tasks 1000–1062: global constraints, review focus, the task index and order, and the seams (1000–1012). Draft. |
| [M16 serverless runners plan, tasks 2 v1](m16-serverless-runners-plan-tasks-2-v1.md) | The AWS, Cloudflare and GCP lanes (1020–1043), the docs (1050–1051), the close (1060–1062) and the self-review. Draft. |
| [M16 serverless runners names to confirm v1](m16-serverless-runners-names-to-confirm-v1.md) | Every new M16 name (commands, env vars, slots, diagnostic codes, run path, stores, bundle) with alternatives and a recommendation, for the maintainer to confirm (task 1060). Draft. |
| [F49 Postman design v1](f49-postman-design-v1.md) | F49, Postman collection generation and sync: decisions PC-1 to PC-17 (ruled 2026-12-17) and PC-18 to PC-20 (ruled 2026-12-17, D163), the evidence (the converter, its options, the determinism probe, the Postman API), the `@stainlex/postman` package and its ports, the converter installed into the cache, the generate pipeline (method index, matching, shape, stable IDs). |
| [F49 Postman design, part 2 v1](f49-postman-design-2-v1.md) | Auth and environment files, push (from the generated file, `--create`, client, errors, rate limits, forks), the merge rule, the CI job, tests, risks and the UNCONFIRMED register R-1 to R-11. |
| [F49 Postman plan v1](f49-postman-plan-v1.md) | Tasks 1400–1419: global constraints, review focus, the task index, order and estimate, and the seams (1400–1403, 1418, 1419). |
| [F49 Postman plan, tasks 2 v1](f49-postman-plan-tasks-2-v1.md) | The generate lane (1404–1409), the push lane (1410–1413), the close (1414–1417) and the self-review. |
| [F49 Postman names to confirm v1](f49-postman-names-to-confirm-v1.md) | Every new F49 name (commands, flags, environment variables, files, JSON fields, `Postman/*` codes, package and constants) with alternatives; confirmed 2026-12-17, with the rows that day's rulings added. |
| [F49 converter spike v1](f49-converter-spike-v1.md) | Task 1400: the pinned lock (85 packages, ages, integrity, no install scripts), `npm ci` through a logging proxy, the integrity refusal, the offline load and the determinism probe repeated on four fixtures, with times and sizes. |
| [F49 Postman proof v1](f49-postman-proof-v1.md) | Task 1416: the real-workspace run of `stainlex postman` (setup, generate, create, push, fork and pull), the two defects it found and fixed, and the answers to register R-1 to R-11. |
| [M16 serverless runners proof v1](m16-serverless-runners-proof-v1.md) | Each M16 appendix §F acceptance row with its test, run, commit and date; the Workers CPU measurement; the 2026-12-12 rulings; open items awaiting the maintainer (task 1061). Draft. |
