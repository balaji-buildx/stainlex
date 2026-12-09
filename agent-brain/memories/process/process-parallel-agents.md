---
id: process-parallel-agents
title: "Parallel agents: cap at 8, vitest --maxWorkers=2, check RAM first"
type: process
tags: [agents, performance]
updated: 2026-12-09
source: "stainlex phase 2 execution (2026-11-10 to 2026-12-09)"
related: [process-lanes-worktrees, pitfall-low-memory-kill]
---
Run at most 8 agents at once (the machine has ~32 GB; free RAM is checked before spawning). Every vitest run uses
`--maxWorkers=2`. Heavy suites (full gate, parity, Go/Python matrices) should run alone. Agents must not leave dev
servers running.

**How to apply:** refill free slots with independent work; never run two implementers on the same files.
