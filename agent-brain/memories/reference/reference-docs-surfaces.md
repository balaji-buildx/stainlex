---
id: reference-docs-surfaces
title: "Docs surfaces and who they are for"
type: reference
tags: [docs]
updated: 2026-12-09
source: "repository layout and tools (2026-12-09)"
related: [pref-readme-public-guide-private, website-docs]
---
`README.md` = public, SEO-facing (banner, why stainlex, completion %, comparison). `wiki/` = full internal knowledge.
Website `/docs` = only whitelisted wiki pages (`config/docs-whitelist.ts` in the website repo, synced by
`scripts/sync-docs.mjs`, internal refs stripped). `guide/index.html` = maintainer's private reference.
