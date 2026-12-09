---
id: pitfall-verify-wiki-budget
title: "verify-wiki: 400-line page budget and front-matter on linked .md"
type: pitfall
tags: [wiki]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: []
---
`python tools/verify-wiki.py` fails a page over ~400 lines: move dated sections to a `-notes` page and link it from
the page and the folder index. It scans every repo markdown file (except `test/`, runtime trees, `agent-brain/`), so
a root `.md` linked from the wiki needs front-matter; that is why the exception file is `LICENSE-EXCEPTION` with no
extension.
