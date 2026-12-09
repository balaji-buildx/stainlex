---
id: pref-type-discipline
title: "Type discipline: I-prefixed interfaces, no any, no inline object types"
type: preference
tags: [code, typescript]
updated: 2026-12-09
source: "maintainer instructions and corrections, phase 1-2 (2026-11 to 2026-12)"
related: [pref-no-needless-abstraction]
---
Interfaces are `I`-prefixed and live in `interfaces/` or `types/` files. No `any`, no `unknown`/`Record<string,
unknown>` where a real type exists, no inline anonymous object types, no needless `as` casts. Extend an existing type
or enum rather than create a parallel one. No `eslint-disable`: fix complexity or length by extracting a helper.
Detailed JSDoc on exported functions and services.

**Stainlex limits:** files <= 300 counted lines, functions <= 60, complexity <= 8.
