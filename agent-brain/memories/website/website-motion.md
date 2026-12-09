---
id: website-motion
title: "Motion inventory and rules"
type: website
tags: [website, motion]
updated: 2026-12-09
source: "website build 2026-12-08/09"
related: [pitfall-gsap-scrub-unfinished, website-hero-sequence]
---
Grid draw-in, typed terminal, light beams on card borders, self-drawing "How it works" diagram (play once on enter),
pinned regeneration scrubber (10 regenerations, custom lines never move), proof counters, comparator row reveals.
Rules: GSAP loads after first paint; every effect honours `prefers-reduced-motion`; text is always real HTML; CLS 0;
WebGL pauses off-screen and in hidden tabs; cap DPR at 1.5.
