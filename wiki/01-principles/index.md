---
title: Principles
---

# Principles

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. This folder holds the ten rules that every feature must obey.

| Page | What it covers |
|---|---|
| [Design principles](principles.md) | P1–P10, each with the evidence behind it: `stainless.yml` compatibility as a contract, the public surface as someone else's promise, determinism, idiomatic output, custom code never lost, loud diagnostics, one runtime contract, local-first, editions, no paywalls. |

Every feature page in [the specification](../02-spec/index.md) is constrained by all ten rules. When a
feature looks over-engineered, look for the principle it is satisfying.
