---
id: pitfall-stale-seeds
title: "Old worktrees have stale seed caches"
type: pitfall
tags: [seeds, worktrees]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [process-lanes-worktrees]
---
Seed caches live in `.cache/<name>/` with `.seed-key*` markers. A lane created earlier may miss newer seeds. Refresh
from an up-to-date lane: `cp -rn ../lane-e/.cache/* .cache/` then `cp -f` the `.cache/*/.seed-key*` markers.
