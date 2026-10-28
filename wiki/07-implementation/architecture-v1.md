---
title: Architecture v1
version: 1
status: superseded 2026-10-28 by architecture-v2 (kept for the record)
---

# Architecture v1

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. This page describes the shape of the codebase: the pipeline stages as
packages, the seams between them, and the failure modes designed out up front. It is a **proposal**. The
phase 1 implementation plan confirms or revises it, as `architecture-v2.md` if anything changes; this
version is never overwritten.

The user-level walkthrough is [how stainlex works](../00-orientation/how-stainlex-works.md).

---

## Design goals, in order

1. **One pipeline, many front ends.** The CLI, the CI action, the Studio and the language server all call
   the same `core` API. None of them carries generation logic ([P8](../01-principles/principles.md)).
2. **The IR is the only contract between config semantics and emitters.** An emitter never reads the
   OpenAPI document or `stainless.yml` directly. That keeps `stainless.yml` semantics in one place, and
   adding a target purely additive.
3. **Determinism by construction.** Every collection in the IR is ordered. There are no timestamps or
   environment-derived values in emitted files. Hashes use canonical JSON ([P3](../01-principles/principles.md)).
4. **Scale is a configuration matter, never a rewrite.** Large specs (thousands of endpoints) and many
   targets are handled by caching and parallelism behind the same interfaces.

---

## Packages (pnpm workspace)

```
packages/
  config/          stainlex.yml / stainless.yml loader, JSON schema, editions resolution     F2, F3
  openapi/         ingest, $ref bundling, Swagger 2 upgrade, multi-spec combine, transforms  F1, F5
  diagnostics/     IDiagnostic model, code catalogue, ignore rules, fail_on                   F4
  ir/              IR types, IR builder, normaliser (v1/v2), naming, extensions               F6–F8, F10–F19
  emitter-kit/     shared code-model primitives, formatter/linter runners, file writer       F20
  targets/
    typescript/    emitter + static runtime core (+ mcp-server sub-emitter later)            F21 (F31)
    python/        emitter + runtime core                                                    F22
    go/            emitter + runtime core                                                    F23
    …              java, kotlin, ruby, php, csharp, terraform, cli, openapi, sql             F24–F33
  artefacts/       README, api.md, scaffolding, CI workflow templates, .stats.yml            F34, F36
  conformance/     language-neutral scenarios + per-target harness                           F20
  mock/            mock-server adapter (Prism first — D11)                                   F35
  surface/         public-surface extraction per language + diffing                          F41
  repo/            git operations: generated commit, integrate, AST merge, conflict PR, rerere F37
  release/         release-please config, version computation, publish workflow templates    F38, F39
  migrate/         stainless.yml migration report, repo adoption                             F46
  core/            orchestrates a run: ingest → transform → IR → emit → polish → write       —
apps/
  cli/             `stainlex` command                                                        F42
  action/          GitHub Action / GitLab component wrappers over the CLI                    F40
  studio/          self-hosted web app (front end over core)                                 F43
  language-server/ LSP server (front end over core)                                          F44
  docs-site/       docs site generator from SDKJSON (phase 5)                                F45
```

Dependencies only flow downwards: `apps → core → {targets, artefacts, repo, release, migrate} → ir →
{config, openapi, diagnostics}`. Emitters may depend on `ir` and `emitter-kit` only.

---

## The seams (ports and adapters)

| Port | Purpose | Adapters |
|---|---|---|
| `IEmitter` | Turns the IR into files for one target and declares which IR capabilities it supports | One per target. A target missing a capability fails the conformance gate; it never degrades silently |
| `IGitHost` | Branches, PRs, comments and checks | GitHub first, then GitLab. Local-only mode (no host) for `stainlex build` |
| `IRegistryPublisher` | Publish workflow templates and pre-flight checks per registry | npm, PyPI, Go proxy (tag only), Maven Central, RubyGems, NuGet, Packagist, Terraform Registry, Homebrew, Docker |
| `IMockServer` | Starts and stops the mock server for generated tests | Prism ([D11](../06-decisions/decision-log.md)), with room for a stainlex-native server later |
| `ISurfaceExtractor` | Extracts a target's public surface for diffing | TS `.d.ts`, Python stubs, Go exported symbols, … |
| `IAssistProvider` | Optional LLM assistance, off by default ([D13](../06-decisions/decision-log.md)) | None ships enabled |

Interfaces carry the `I` prefix and live in each package's types file.

---

## Failure modes at target load, designed out

| Failure mode | Where it bites | Design |
|---|---|---|
| A huge spec (Cloudflare-scale, thousands of operations) blows memory or time | Normalise and emit | Resolve `$ref`s once into an interned graph. Build the IR in a single pass. Emit targets in parallel worker threads, bounded by CPU count |
| Rebuilding on every keystroke in the Studio or LSP is too slow | `preview --watch`, F43, F44 | Cache content-addressed stage outputs keyed by (spec hash, config hash, generator version, edition). Only stages whose inputs changed re-run |
| Non-determinism from map ordering, locale or OS paths | Every emitter | The IR exposes only ordered arrays. Paths are POSIX inside the pipeline. Locale-independent casing ([P3](../01-principles/principles.md)) |
| Custom code lost on regeneration | `repo` | Never write to the integrated branch directly. Always commit to `generated`, then integrate by cherry-pick, then AST merge, then conflict PR ([P5](../01-principles/principles.md)) |
| A partial publish (some registries succeed, others fail) | `release` | Publishing per registry is idempotent and re-runnable. A version already present is a no-op success, never a failure |
| A transform or config error caught late | `openapi`, `config` | Validate schema and run transforms before any IR work. Fatal diagnostics stop the run before emit ([P6](../01-principles/principles.md)) |

---

## Decided elsewhere

- **Emit technique**: hybrid, with typed code models plus static runtime files ([D12](../06-decisions/decision-log.md)).
- **Studio storage**: Postgres for Studio state, with git winning on import ([D14](../06-decisions/decision-log.md)).
- **Mock server**: upstream Prism behind `IMockServer` ([D11](../06-decisions/decision-log.md)).
- **Concrete library and version choices**: [stack decisions v1](stack-decisions-v1.md).
