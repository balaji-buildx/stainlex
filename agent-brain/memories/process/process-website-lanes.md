---
id: process-website-lanes
title: "How the website was built in under 3 hours"
type: process
tags: [website, agents]
updated: 2026-12-09
source: "stainlex phase 2 execution (2026-11-10 to 2026-12-09)"
related: [process-lanes-worktrees, reference-website-repo]
---
Setup lane (scaffold, tokens, shared components) ran alone first; then 5 lanes in parallel worktrees (home, pages,
blog+SEO, conversion+waitlist, growth tools), each with one brief file plus a shared `common.md` of facts and rules;
then one integration+verification agent; then a Nuxt 4 upgrade agent; then PR. Shared files were off-limits to lanes
except where the brief allowed; cross-lane needs were relayed by the controller.
