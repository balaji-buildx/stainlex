---
id: process-ledgers
title: "Ledgers are the recovery map: .superpowers/sdd/<plan>/progress.md"
type: process
tags: [sdd, recovery]
updated: 2026-12-09
source: "stainlex phase 2 execution (2026-11-10 to 2026-12-09)"
related: [process-sdd-loop]
---
Every plan has a git-ignored workspace `.superpowers/sdd/<plan>/` holding `progress.md` (first line names the plan),
briefs, reports and review packages. Each task ends with a `Task N: complete` line; user rulings are logged as
`USER DECISION <date>: ...`. After a context reset, trust the ledger and `git log` over memory.

**Stainlex:** the phase 2 close ledger is `.superpowers/sdd/m7-close-plan-v1/progress.md`.
