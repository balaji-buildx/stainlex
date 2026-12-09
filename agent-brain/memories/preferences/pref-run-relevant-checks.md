---
id: pref-run-relevant-checks
title: "Run the relevant checks; do not re-run the full gate for tiny changes"
type: preference
tags: [testing, process]
updated: 2026-12-09
source: "maintainer instructions and corrections, phase 1-2 (2026-11 to 2026-12)"
related: [process-full-gate, process-push-policy]
---
Verify at code level before claiming done, right-sized: affected specs, typecheck and lint for small changes; the
full gate for wide code merges. The maintainer pushed back on re-running a ~40 min gate after only wiki edits and a
small tested fix: "why running again and again for changes that won't impact it?"
