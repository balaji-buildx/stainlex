---
id: pitfall-prepush-hook
title: "The pre-push hook runs the whole gate and times out under load"
type: pitfall
tags: [git, hooks]
updated: 2026-12-09
source: "learned the hard way during phase 2 and the website build (2026-12)"
related: [process-push-policy]
---
Stainlex's husky pre-push hook runs the full check; with several agents running tests it hit load timeouts (~40 min
runs). It also fires on `git push origin --delete <branch>`, which appeared to hang. Fix: push with `--no-verify`
after your own green gate (policy-approved), including branch deletes.
