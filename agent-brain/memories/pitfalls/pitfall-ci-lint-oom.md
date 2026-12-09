---
id: pitfall-ci-lint-oom
title: "CI lint ran out of heap on the runner"
type: pitfall
tags: [ci, eslint]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [process-ci-manual]
---
Type-aware ESLint over the whole tree exceeded Node's default heap on GitHub's runner (passes locally with more RAM).
Fix in ci.yml: the lint step sets `NODE_OPTIONS: --max-old-space-size=4096`. Also run `prettier --check .` before
CI: an unformatted file another agent reverted failed format:check.
