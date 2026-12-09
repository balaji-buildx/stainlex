---
id: reference-commands
title: "Everyday stainlex commands"
type: reference
tags: [commands]
updated: 2026-12-09
source: "repository layout and tools (2026-12-09)"
related: [process-full-gate, pitfall-go-env]
---
```
pnpm install && pnpm build
node apps/cli/dist/main.js build [--target python] [--integrate] [--verbose]
node apps/cli/dist/main.js lint | init | migrate | adopt <repo> --frozen-at <t> | diff | preview | release
pnpm check            # full local gate      pnpm test:parity     pnpm check:matrix
python tools/verify-wiki.py   python tools/check-phase-gate.py --closing 2   python tools/generate-exports.py
node tools/check-no-hosted-stainless.mjs
```
Python/Go builds write the SDK and print "no lint or test command was run for this target" (writers declare no check
commands); TypeScript runs tsc + Jest against a Prism mock.
