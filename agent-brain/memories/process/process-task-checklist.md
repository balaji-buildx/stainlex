---
id: process-task-checklist
title: "Checklist: starting and finishing a task on stainlex"
type: process
tags: [process, checklist, git]
updated: 2026-12-09
source: "fresh-agent test of the brain, 2026-12-09"
related: [pref-plan-first, process-full-gate, pref-never-auto-commit-push, process-push-policy, process-d-entries, pref-honest-reporting]
---
**Starting**
1. Search the brain for the area you're touching (`qmd search "<topic>"` or `agent-brain/bin/brain-search <words>`).
2. Work in your own worktree and branch ([[process-lanes-worktrees]]); check free RAM before heavy runs.
3. Non-trivial? Write a plan and get approval ([[pref-plan-first]]).

**Finishing**
1. Run the right checks: typecheck, lint, the affected specs, `python tools/verify-wiki.py`; the full gate for wide
   merges ([[process-full-gate]]).
2. Commit with a descriptive message and no attribution trailers ([[pref-commit-attribution]]).
3. **Don't push or open a PR unless the maintainer asked for it in this request** ([[pref-never-auto-commit-push]]).
   When they say "push and raise PR": push the branch (`--no-verify` only after your own green checks,
   [[process-push-policy]]), then open the PR with an emoji title and no test-plan section.
4. Record any maintainer ruling as a D-entry ([[process-d-entries]]); log rulings in the ledger.
5. Report plainly: what's done, what failed or was skipped, what needs the maintainer ([[pref-honest-reporting]]).
6. Learned something the next agent needs? Add or update a memory, then run
   `node agent-brain/bin/brain-index.mjs`.
