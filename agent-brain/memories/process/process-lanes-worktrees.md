---
id: process-lanes-worktrees
title: "Parallel work runs in git worktrees (\"lanes\")"
type: process
tags: [git, agents]
updated: 2026-12-09
source: "stainlex phase 2 execution (2026-11-10 to 2026-12-09)"
related: [process-parallel-agents, pitfall-shared-playwright-browser]
---
Stainlex lanes live in `../stainlex-worktrees/lane-a` ... `lane-q`; `lane-h` held the integration branch. One agent
per worktree and branch. Before reusing a lane: check its branch is merged into the integration tip, the tree is
clean, and no ledger or live agent still uses it.

**How to apply:** `git -C lane-x checkout -b <new> <tip>` rather than resetting. The website used the same pattern
(`stainlex-website-lane1..5`, removed after merge). Seeds in `.cache/` may be stale in old lanes; see
[[pitfall-stale-seeds]].
