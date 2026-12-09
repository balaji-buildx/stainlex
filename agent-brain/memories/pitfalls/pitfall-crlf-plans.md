---
id: pitfall-crlf-plans
title: "Plan files must keep LF line endings"
type: pitfall
tags: [docs]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: []
---
Python text-mode writes on Windows produce CRLF, which shows as stray characters in the plan viewer. Write with
`newline='\n'`. Repos enforce LF via `.gitattributes`.
