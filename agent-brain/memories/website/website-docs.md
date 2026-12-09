---
id: website-docs
title: "Website /docs: whitelist and layout"
type: website
tags: [website, docs]
updated: 2026-12-09
source: "website build 2026-12-08/09"
related: [reference-docs-surfaces]
---
23 whitelisted wiki pages (orientation, principles, migration guides, key mapping, config reference) synced by
`scripts/sync-docs.mjs <stainlex-checkout>`, which strips dated internal notes, decision/task/feature numbers and
Owner columns, and turns links to non-whitelisted pages into plain text. Layout: full width up to 1600 px, collapsible
sidebar (Ctrl/Cmd+B, one line per topic), sticky "On this page", mobile drawer. Never link the site into the internal
wiki.
