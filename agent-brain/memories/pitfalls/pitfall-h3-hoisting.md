---
id: pitfall-h3-hoisting
title: "Website: incremental pnpm install can hoist h3 v2 and break prerender"
type: pitfall
tags: [website, nuxt, pnpm]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [reference-website-stack]
---
Adding a package (e.g. wrangler) or an incremental `pnpm install` hoisted h3 v2 into `node_modules/.pnpm/node_modules`
and Nitro prerender crashed (`event.req.headers.get is not a function`). Use clean installs: `rm -rf node_modules &&
pnpm install --frozen-lockfile`; use `npx wrangler` rather than a dev dependency.
