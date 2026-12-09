---
id: pitfall-unpinned-network-reads
title: "Agents made unpinned network reads; re-pin through reference:fetch"
type: pitfall
tags: [evidence]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [process-evidence-rules]
---
Three times agents fetched upstream files directly (Go ci.yml files, upload-openapi-spec-action build/action.yml,
merge.run.ts). Each time the fix was to re-pin through `pnpm reference:fetch` and confirm the bytes matched. Briefs
must say: no web fetch, no `git ls-remote`, no unpinned reads.
