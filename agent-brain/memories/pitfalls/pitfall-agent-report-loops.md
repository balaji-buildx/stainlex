---
id: pitfall-agent-report-loops
title: "Some agents re-send their final report repeatedly"
type: pitfall
tags: [agents]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [process-goal-hook]
---
An agent that keeps re-delivering the same final report after its work is merged should be stopped (TaskStop). Do
not re-merge or re-act on duplicate reports.
