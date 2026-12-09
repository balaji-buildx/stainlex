---
id: pitfall-shared-playwright-browser
title: "The Playwright MCP browser is shared between agents"
type: pitfall
tags: [agents, testing]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [process-lanes-worktrees]
---
Parallel agents using the Playwright MCP tools share one browser: one agent navigated or closed another's page.
Briefs for visual checks should say "launch your own headless Chromium via a script; never the shared MCP browser".
