---
id: pitfall-gsap-scrub-unfinished
title: "Website: scroll-scrubbed reveals stay half-drawn"
type: pitfall
tags: [website, motion]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [website-motion]
---
A diagram scrubbed by scroll position never finishes if the visitor stops scrolling or lands with it in view.
Decorative reveals use play-once on enter (`toggleActions: 'play none none none'`, `once: true`) and start
immediately if already in viewport. Keep scrub only where scrolling is the point (the regeneration scrubber), and
restore its state on load.
