---
id: reference-website-stack
title: "Website stack and conventions"
type: reference
tags: [website, nuxt]
updated: 2026-12-09
source: "repository layout and tools (2026-12-09)"
related: [pitfall-h3-hoisting, pitfall-nuxt4-silent-breaks]
---
Nuxt 4.7 SSG, `app/` dir; preset `cloudflare-pages-static`, output `dist/`, slashless URLs (`autoSubfolderIndex:
false`); @nuxt/content v3; @nuxtjs/seo 6 (sitemap, robots, schema-org, og-image with satori cards in Host Grotesk);
@nuxt/fonts; GSAP via `useMotion`/`useMotionEffect` (lazy, reduced-motion aware). `config/`, `data/`, `types/` stay
at the repo root (imported as `~~/`). Waitlist = Cloudflare Pages Function `functions/api/waitlist.ts` on D1
(binding `DB`). English copy inline (no i18n); structured data in typed `data/*.ts` files. Clean installs only.
