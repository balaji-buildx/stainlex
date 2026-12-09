---
id: pref-root-cause-first
title: "Root cause first; never patch symptoms"
type: preference
tags: [debugging]
updated: 2026-12-09
source: "maintainer instructions and corrections, phase 1-2 (2026-11 to 2026-12)"
related: [pref-surgical-changes]
---
Find the actual cause (dig git history for when and why it was introduced) before fixing, then re-verify. A failing
test that reproduces the bug comes first, then the fix.

**Example:** the hypeman-go merge vet landed `MergeVetAlreadyFailing`; the root cause was an unclassified offline go
message (`missing go.sum entry for go.mod file`), fixed by reading the import line it stops at, not by silencing it.
