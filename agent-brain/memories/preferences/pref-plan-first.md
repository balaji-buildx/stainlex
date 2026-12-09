---
id: pref-plan-first
title: "Plan first, get approval, then build"
type: preference
tags: [process, planning]
updated: 2026-12-09
source: "maintainer instructions and corrections, phase 1-2 (2026-11 to 2026-12)"
related: [pref-versioned-plans, process-rulings-not-stalls]
---
Non-trivial work starts with a written plan (spec, no code) that the maintainer approves before any implementation.
Multi-step work gets a todo list first. Each step has a `verify:` check.

**Why:** the maintainer wants to catch wrong direction before effort is spent, and iterates on plans.
**How to apply:** for features, designs and site work, write the plan, ask for approval (plan mode / explicit OK),
then execute without further check-ins. Small, obvious fixes don't need a plan.
