---
id: process-sdd-loop
title: "Subagent-driven development: the loop every task follows"
type: process
tags: [sdd, agents]
updated: 2026-12-09
source: "stainlex phase 2 execution (2026-11-10 to 2026-12-09)"
related: [process-ledgers, process-briefing-subagents, process-rulings-not-stalls]
---
Each plan task runs: implementer subagent -> task review (spec compliance + quality) -> fix rounds (up to 5; rounds
1-3 resume the implementer, 4-5 a fresh, stronger model) -> controller merge into the integration branch -> gate.
Briefs are extracted per task (`task-brief PLAN N`) and diffs handed to reviewers as files (`review-package PLAN BASE
HEAD`). Implementers never dispatch subagents themselves.

**How to apply:** record BASE before dispatch; never review with `HEAD~1`; a reviewer gets the brief, the report
and the review package. Small same-shape edits can be batched into one dispatch.
