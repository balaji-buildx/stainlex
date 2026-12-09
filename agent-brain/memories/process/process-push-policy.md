---
id: process-push-policy
title: "Push policy for integration branches"
type: process
tags: [git, stainlex]
updated: 2026-12-09
source: "stainlex phase 2 execution (2026-11-10 to 2026-12-09)"
related: [pref-never-auto-commit-push, pitfall-prepush-hook, process-full-gate]
---
Phase 2 rule (maintainer, 2026-12-06): the controller pushed the integration branch `p2-integration` (never `main`)
with `--no-verify` once its own gate on that tip was green, including `npx vitest run tools`. For small follow-ups
(wiki edits, a narrowly tested fix) the affected checks suffice; don't re-run the full gate. PRs to `main` and merges
happen only on the maintainer's say-so. Deleting remote branches also needs `--no-verify` (the hook fires on delete).
