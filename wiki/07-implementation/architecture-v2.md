---
title: Architecture v2
version: 2
status: current 2026-10-28 — supersedes architecture v1
---

# Architecture v2

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. This page describes the codebase: the pipeline stages as packages, the seams
between them, and the failure modes designed out from the start.

**Changes from [v1](architecture-v1.md):**
- the plain-word vocabulary of [D20](../06-decisions/decision-log-phase-1.md): the IR is now the **SDK model**,
  and an emitter is now a **target writer**;
- the composition root that replaces a DI framework;
- the SDK runtime files and their exemption from generator conventions;
- cache keys separated from `.stats.yml` hashes ([D24](../06-decisions/decision-log-phase-1.md));
- the `IClock` and `IRandom` ports that make determinism enforceable.

The user-level walkthrough is [how stainlex works](../00-orientation/how-stainlex-works.md). Coding rules
are in [code conventions](conventions/code-conventions-v1.md).

---

## Design goals, in order

1. **One pipeline, many front ends.** The CLI, the CI action, the Studio and the language server all call
   `@stainlex/core`. None of them generates anything itself ([P8](../01-principles/principles.md)).
2. **The SDK model is the only contract between config semantics and target writers.** A target writer
   never reads the spec or `stainless.yml`. That keeps the meaning of `stainless.yml` in one place, and
   makes adding a target purely additive.
3. **Determinism by construction** ([P3](../01-principles/principles.md)). Collections are ordered
   arrays. Time and randomness come only through ports.
4. **Scale is configuration, never a rewrite.** Large specs and many targets are handled by caching and
   bounded parallelism behind the same interfaces.

---

## Packages (pnpm workspace, scope `@stainlex/`)

```
packages/
  diagnostics/     IDiagnostic, collector, code catalogue, ignore rules, fail-on evaluation   F4
  config/          stainless.yml / stainlex.yml loading, JSON schema, editions, workspace    F2, F3
  openapi/         ingest, $ref resolution, Swagger 2 upgrade, combine, transforms          F1, F5
  sdk-model/       ISdkModel types; builders for resources, models, naming, extensions,      F6–F8,
                   client, auth, retries, pagination, streaming, uploads, errors, webhooks   F10–F19
  writer-kit/      source-model primitives, formatter runner, output-file writer             F20
  targets/
    typescript/    TypeScriptWriter + runtime/ (SDK runtime files, copied verbatim)         F21
    python/ go/ …  one package per target, later phases                                    F22–F33
  artefacts/       README, api.md, scripts, CI workflow, .stats.yml, LICENSE                 F34, F36
  conformance/     language-neutral scenarios, scripted server, per-target adapters          F20
  mock-server/     IMockServer + Prism adapter                                              F35
  core/            composition root; runs a build stage by stage; env schema                 —
  surface/ repo/ release/ migrate/                                                          phase 2
apps/
  cli/             `stainlex` command and the diagnostics reporter                           F42
  action/ studio/ language-server/ docs-site/                                               phases 2–5
```

**Dependencies flow downwards only:**
`apps → core → {targets, artefacts, conformance, mock-server} → writer-kit → sdk-model → {config, openapi} → diagnostics`.
`tools/check-file-placement.mjs` also rejects any import that points upwards. A target writer may import
only `sdk-model` and `writer-kit`.

**SDK runtime files.** `packages/targets/<t>/runtime/` holds the hand-written client core for that
language (retries, pagination, errors, uploads, streaming), as [D12](../06-decisions/decision-log.md)
requires.

- The writer copies these files into the SDK verbatim, renaming them where the SDK model says to.
- They are SDK code, not generator code. They follow the published SDK shape, and are exempt from
  generator naming and size rules ([code conventions §0](conventions/code-conventions-v1.md)).
- They never import from `packages/*/src`.

---

## The composition root

There is no DI framework.

- Each package exports a `create…Module()` function from its `*.module.ts`. The function constructs that
  package's services and passes collaborators in through their constructors, typed by interface.
- `@stainlex/core` has the one composition root, `createStainlexCore(options)`. It joins every module and
  binds the ports to their adapters:
  - `ITargetWriter` → the registered writers;
  - `IMockServer` → Prism;
  - `IClock` and `IRandom` → system implementations.
- Tests call the same functions with fakes. This plays the role of Amethyst's Nest DI: one place decides
  what is wired to what.

**Target writers are found through a registry,** following Amethyst's `SecretProviderRegistryService`
pattern. `TargetWriterRegistryService` maps a target name to its `ITargetWriter`, and a target with no
writer resolves to the `Config/NotYetHonoured` path ([F20](../02-spec/f20-target-contract.md)). Adding a
target means registering one writer. Nothing else changes.

---

## Ports

| Port | Purpose | Adapters |
|---|---|---|
| `ITargetWriter` | Writes the SDK model out as one target's files, and declares which SDK-model capabilities it supports | One per target. A missing capability fails the conformance gate; it never degrades silently |
| `IMockServer` | Starts and stops the mock server used by generated tests | Prism ([D11](../06-decisions/decision-log.md)) |
| `IFormatter` | Formats one language's source in-process | Prettier for TypeScript ([D24](../06-decisions/decision-log-phase-1.md)) |
| `IClock`, `IRandom` | The only sources of time and randomness | System; fixed fakes in tests |
| `IGitHost` | Branches, pull requests, comments | Phase 2: GitHub, then GitLab |
| `IRegistryPublisher` | Publishing workflows and pre-flight checks per registry | Phase 2 |
| `ISurfaceReader` | Reads a target's public surface for diffing | Phase 2 |
| `IAssistProvider` | Optional LLM assistance, off by default ([D13](../06-decisions/decision-log.md)) | None enabled |

---

## Hashes and cache keys are different things

| Value | Algorithm | Over | Used for |
|---|---|---|---|
| `.stats.yml` `openapi_spec_hash`, `config_hash` | MD5 hex | the input files' raw bytes, before transforms | Recorded in each SDK for traceability ([D24](../06-decisions/decision-log-phase-1.md)) |
| Stage cache key | SHA-256 hex | canonical JSON of the stage's inputs plus generator version and editions | Skipping unchanged stages in `--watch`, the Studio and the language server |

---

## Failure modes at target load, designed out

| Failure mode | Design |
|---|---|
| A Cloudflare-scale spec, with thousands of operations, blows memory or time | `$ref`s are resolved once into an interned graph. The SDK model is built in one pass. Targets are written in parallel, bounded by CPU count |
| Rebuilding on every keystroke in the Studio or LSP | Content-addressed stage cache (see the previous section) |
| Non-determinism from ordering, locale, line endings or OS paths | Ordered arrays only; `IClock` and `IRandom`; POSIX paths until the file writer; LF enforced by the writer and by `.gitattributes` |
| Custom code lost on regeneration | Writers write to an output path or the `generated` branch only, never to the integrated branch (F37, phase 2) |
| A Fatal found late, after files were written | Config validation, ingest and transforms all run before the SDK model is built. A Fatal stops the run before any file is written ([F4](../02-spec/f04-diagnostics.md)) |
| A partial write when a target fails | Each target writes into a temporary directory and is swapped into its `output_path` only once its format, lint and test steps pass |
