---
title: The monitor proof (v1)
version: 1
status: draft 2026-12-11
milestone: M15
---

# The monitor proof (v1)

This page ties each F48 acceptance line to the test that proves it, the commits that built it and the date it was
verified. A line with a manual part that needs the user is marked pending, not passed.

Source of the lines: [F48 stainlex monitor](../../02-spec/f48-stainlex-monitor.md). The fidelity numbers are on
[Runscope import fidelity](m15-runscope-fidelity-v1.md). All commits below are dated 2026-12-11.

## Acceptance lines

| Acceptance | Proof | Commits | Status |
|---|---|---|---|
| 1. Each synthetic Runscope fixture imports with at least 90% of steps converted unchanged, and every exception is named in `runscope-import-report.md`. The user's real exports are re-run before the M15 close. | `test/e2e/f48-acceptance.e2e.spec.ts`, `f48-acceptance-1` (task 980). Checkout 30/30, auth-chain 11/11, scripted 6/6; coverage 8/22 with every item named. | 335bcc2b, 22a4ee61 | Synthetic: passed. Real exports (task 989): PENDING, awaiting the user's exports. |
| 2. Following the migration guide, an export reaches its first Slack message in under 10 minutes. | [Migration guide](../../04-migration/runscope-migration-guide.md) (task 973) and its command-parse test in `test/e2e/monitor-agent-guide.e2e.spec.ts`. Walking the guide forced three importer and init fixes (base URL on the environment, flat `--out` layout, CI env block). | ebb5bc97 | Guide and parse test: passed. Automated walk and manual stopwatch walk on a clean machine (task 981): PENDING, the manual part needs the user. |
| 3. The daemon holds a 1-minute schedule for 24 hours with no missed run. The GitHub workflow runs every 5 minutes, and a gap is reported as "missed runs". | `test/e2e/f48-acceptance-3.e2e.spec.ts` (task 982). 1 440 runs at exact 60 s offsets in a fake day. A 17-minute gap on a 5-minute schedule gives missedRuns 2 and a Slack line. | bd096579 | Fake-day test: passed. Real 24-hour Docker soak (task 983): PENDING, manual; the user may watch. |
| 4. Slack gets one message per run. A failure names the step, the assertion, expected against actual, and a response excerpt. A recovery is reported. | `test/e2e/f48-acceptance.e2e.spec.ts`, `f48-acceptance-4` (task 984). | 3c02267b, a9a861e1 | Passed. |
| 5. `matchesSchema` fails a run when a response field has drifted from the spec. | `test/e2e/f48-acceptance-5.e2e.spec.ts` (task 985). | e83cb88a, aae8d499 | Passed. |
| 6. An AI agent given only `docs/agents/monitor.md` creates, runs, debugs and schedules a monitor through the CLI. | The guide (task 972) with its e2e in `monitor-agent-guide.e2e.spec.ts`: every command parses, every code is named, the first check runs. | 41f9a967, 052d2ddd | Guide and e2e: passed. Recorded fresh-agent trial (task 986): PENDING. |
| 7. No secret value appears in any file the importer or `generate` produces (extended to state, reports, stdout/stderr and Slack). | `test/e2e/f48-acceptance-7.e2e.spec.ts` (task 987). Six secret shapes and fragments across import, generate, run output, HTML, Slack, explain and the daemon. | b97650e9, 15fd2fbb | Passed. |

Notes on line 7: the review found the first version vacuous on the script path, because the spawned CLI had no Deno and
the script never ran. 15fd2fbb fixes that and adds positive controls. Running it also exposed a cold-start problem,
fixed in 440c5db4 (Deno start-up no longer counts against the script time limit).

## Verification run

Date 2026-12-11. Integration tip a49a6479 (aac7044d is docs only on top of it).

- Typecheck: clean.
- Unit: 873 passed.
- Unit-process (Deno sandbox): 40 passed.
- E2E: 26 passed (skeleton, acceptance 1, 3, 4, 5, 7, agent guide).
- `python tools/verify-wiki.py`: PASS.
- M13 gate determinism compare: identical across 36 fixtures.

## Known exceptions and open items

- The Anthropic spec behind archive.org is blocked from this machine. That affects 84 phase-2 tests. It is
  environmental and is retried at task 993.
- One unreproduced vitest worker hang of about 3 hours occurred during task 944. It has not recurred.
- Task 903, the Runscope API pull with the user's token, is open.
- Task 992, publishing, happens only on the user's say-so.
- New names are awaiting confirmation: [monitor names to confirm](m13-monitor-names-to-confirm-v1.md).
- Pending on the user: tasks 989 (real exports), 981 (manual stopwatch walk), 983 (24-hour soak) and 986 (recorded
  fresh-agent trial).
