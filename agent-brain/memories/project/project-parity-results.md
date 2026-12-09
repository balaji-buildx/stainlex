---
id: project-parity-results
title: "Parity fixtures and results at phase 2 close"
type: project
tags: [stainlex, parity]
updated: 2026-12-09
source: "stainlex wiki and phase 2 close (2026-12-09)"
related: [project-reowned-phase3]
---
Checks: 1 = the baseline's own tests compile and run against stainlex output; 2 = public-surface diff; 3 = wire.
Results `[c1, c2, c3]`: hypeman-ts `[0, 73, 1]`, lumaai-python `[0, 10, 0]` (D109), hypeman-go `[0, 0, 1]`,
onebusaway-go `[0, 7, 0]` (D120). Regenerations: hypeman-ts, lumaai and hypeman-go each 10/10, 0 custom lines lost,
patch 09's planted conflict opens one PR (D119; constructed baselines, synthetic patches). 122 conformance scenarios.
Report: `wiki/07-implementation/phase-2/parity-report-v2.md`.
