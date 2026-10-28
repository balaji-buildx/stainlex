---
title: Conventions
---

# Conventions

This folder holds the engineering conventions for **stainlex**, the open-source SDK generator with the
full functionality of Stainless and native `stainless.yml` migration. They are adopted from Amethyst, this
workspace's role-model project, and adapted for a CLI and library. They cover the generator's own source,
not the SDKs it writes.

| Page | What it covers |
|---|---|
| [Code conventions v1](code-conventions-v1.md) | The two kinds of TypeScript in the repo (generator source versus SDK runtime files, which are exempt), file placement by suffix, the size and complexity budget, the strict type rules, errors versus diagnostics, formatting, comments, tests, supply chain, and the gates. |
| [Naming conventions v1](naming-conventions-v1.md) | The naming test, under-naming and over-naming, plain words (SDK model, target writer), verb prefixes, exempt abbreviations, one word per concept, and casing. |
