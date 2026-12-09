---
id: pref-never-auto-commit-push
title: "Never commit, push, merge or open a PR without explicit say-so"
type: preference
tags: [git, safety]
updated: 2026-12-09
source: "maintainer instructions and corrections, phase 1-2 (2026-11 to 2026-12)"
related: [process-push-policy, pref-commit-attribution]
---
Commit or push only when asked. Never push to `main` and never merge a PR yourself. A push or PR request applies to
that request only: approval in one context does not extend to the next. Stage only relevant files.

**Exception (granted):** during stainlex phase 2 the controller pushed the integration branch after its own green
gate; see [[process-push-policy]].
**How to apply:** when the user says "push and raise PR", do both; otherwise commit locally and say what is ready.
