---
id: pitfall-nuxt4-silent-breaks
title: "Website: Nuxt 4 / SEO module upgrades broke things silently"
type: pitfall
tags: [website, nuxt, seo]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [reference-website-stack]
---
Found only by diffing all built pages before/after: Unhead 3 deletes a tag given `undefined` (robots meta vanished)
and drops `keywords` from `useSeoMeta`; nuxt-site-config 5 stopped filling `currentLocale` (lost `inLanguage`);
@nuxtjs/seo 6 auto-installs AI Ready (would replace our llms.txt) and Skew Protection (both disabled); nuxt-seo-utils
9's minifier broke `.prose :not(pre) > code` (`seo.minify: false`). Diff the whole build after upgrades.
