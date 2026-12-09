---
id: pref-surgical-changes
title: "Surgical changes: touch only what the task needs"
type: preference
tags: [code, review]
updated: 2026-12-09
source: "maintainer instructions and corrections, phase 1-2 (2026-11 to 2026-12)"
related: [pref-root-cause-first, pref-minimal-fix-plans]
---
Every changed line traces to the request. Don't refactor, reformat or "improve" adjacent code. Remove only what your
change orphaned; mention unrelated dead code instead of deleting it. Fix the same issue everywhere it occurs (all call
sites), but keep each edit narrow.

**How to apply:** if a formatter rewrites a file you didn't own, revert that file (seen in the website lanes).
