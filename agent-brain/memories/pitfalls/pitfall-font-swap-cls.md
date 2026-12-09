---
id: pitfall-font-swap-cls
title: "Website: web-font swaps caused layout shift"
type: pitfall
tags: [website, performance]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [website-design-c3]
---
CLS 0.157 on a blog post came from fonts re-wrapping text. Cause: the mono stack named SFMono/Menlo/Consolas, which
@nuxt/fonts can't build metric fallbacks for. Fix: `'Martian Mono', ui-monospace, monospace` so the size-adjusted
Courier New fallback is used. Reserve terminal and hero heights so animated content never shifts layout.
