---
id: pref-no-needless-abstraction
title: "No needless abstraction; single source of truth"
type: preference
tags: [code]
updated: 2026-12-09
source: "maintainer instructions and corrections, phase 1-2 (2026-11 to 2026-12)"
related: [pref-type-discipline]
---
Don't wrap one-line logic in a helper, and don't add a file or service for one method. Declare a constant once and
use it everywhere; drive repeated structures from one data file (e.g. the website's `data/competitors.ts` feeds the
comparator, pair pages and home teaser). Reuse existing components and patterns before building new ones.
