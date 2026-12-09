---
id: pitfall-low-memory-kill
title: "Gates killed for low memory: do not restart them on your own"
type: pitfall
tags: [performance]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [process-parallel-agents]
---
A full gate running beside heavy agents was killed by the system for low memory. Don't restart it automatically:
tell the maintainer, then re-run alone on an idle machine.
