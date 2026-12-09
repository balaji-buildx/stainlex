---
id: process-full-gate
title: "The stainlex full gate (local)"
type: process
tags: [testing, stainlex]
updated: 2026-12-09
source: "stainlex phase 2 execution (2026-11-10 to 2026-12-09)"
related: [process-push-policy, pref-run-relevant-checks]
---
```
pnpm typecheck && pnpm lint && python tools/verify-wiki.py && pnpm build
npx vitest run tools apps packages --maxWorkers=2
pnpm test:parity -- --maxWorkers=2
```
Go needs `export PATH="/c/Program Files/Go/bin:$PATH" GOPROXY=off`. Phase checks: `python tools/check-phase-gate.py
--closing 2` and `--self-test`. A full run takes ~40 min; run it alone. Typical green numbers at phase 2 close:
617 unit files / ~7460 tests, parity 22 files / 206 tests.
