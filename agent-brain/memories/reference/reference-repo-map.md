---
id: reference-repo-map
title: "Where things live in the stainlex repo"
type: reference
tags: [stainlex, layout]
updated: 2026-12-09
source: "repository layout and tools (2026-12-09)"
related: [reference-wiki-map, reference-commands]
---
- `apps/cli` (the `stainlex` CLI, `apps/cli/dist/main.js`), `apps/action` (GitHub Action: build, preview, merge).
- `packages/*`: core, sdk-model, openapi, diagnostics, writer-kit, targets/{typescript,python,go} (runtime files in
  `targets/*/runtime/` follow the published Stainless SDK shape), artefacts, release, migrate, surface, conformance.
- `test/` (parity, e2e, fixtures incl. `test/fixtures/acme/m0`), `tools/` (verify-wiki, check-phase-gate,
  hash-build-output, compare-determinism, check-no-hosted-stainless), `wiki/`, `guide/index.html` (private guide),
  `docs/assets/` (README banner, brand SVGs), `agent-brain/` (this).
