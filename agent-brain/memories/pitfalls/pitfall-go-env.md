---
id: pitfall-go-env
title: "Go needs PATH and GOPROXY=off on this machine"
type: pitfall
tags: [go, env]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [pitfall-stale-seeds]
---
Before Go work: `export PATH="/c/Program Files/Go/bin:$PATH" GOPROXY=off`. Modules come from the seeded cache in
`.cache/gomod`; offline go prints messages like `cannot find module providing package ... GOPROXY=off` and
`missing go.sum entry for go.mod file`, which the merge vet classifies as environment errors.
