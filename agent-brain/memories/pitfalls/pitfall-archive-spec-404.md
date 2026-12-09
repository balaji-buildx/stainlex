---
id: pitfall-archive-spec-404
title: "The archived Anthropic spec can no longer be fetched in CI"
type: pitfall
tags: [ci, parity]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [process-ci-manual]
---
CI's parity cache expired and `pnpm parity:fetch` hit a 404: archive.org's index lists one capture
(`20261016214042`, status 200) but its replay says "not archived". The local cache still holds the SHA-verified file.
Ruling D126: parity counts on the local run; re-pinning to a fetchable source is phase 3.
