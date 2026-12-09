---
id: process-ci-manual
title: "CI is manual-only and costs money: ask before running"
type: process
tags: [ci]
updated: 2026-12-09
source: "stainlex phase 2 execution (2026-11-10 to 2026-12-09)"
related: [pitfall-ci-lint-oom, pitfall-archive-spec-404]
---
Stainlex CI (`.github/workflows/ci.yml`) is `workflow_dispatch` only, ubuntu only, about $1 per run. Trigger with
`gh workflow run ci.yml --ref <branch>` only when approved. At the phase 2 close the maintainer stopped CI and chose
to rely on local gates (parity accepted on the local run, D126; the two-OS byte check recorded "not run").
