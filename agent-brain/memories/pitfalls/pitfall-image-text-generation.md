---
id: pitfall-image-text-generation
title: "Image generators garble text: generate art only, overlay text"
type: pitfall
tags: [brand]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [reference-brand-assets]
---
For banners and social cards, generate background art with no words, then overlay the real logo SVG and text
(Host Grotesk) programmatically (PIL/resvg). Gemini adds a sparkle watermark bottom-right on dark images; paint it
out with the sampled background colour.
