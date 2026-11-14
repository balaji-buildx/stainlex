# stainlex — specification

The complete specification for stainlex, an open-source SDK generator with the full functionality
of Stainless and native `stainless.yml` migration: orientation, ten principles, 46 features, the
roadmap and the decisions taken.

> **This file is generated. Do not edit it.**
> It is a concatenation of the canonical stainlex wiki pages, produced for sharing outside the
> wiki. Edit the source pages instead; this file is overwritten on every regeneration.
>
> Source pages listed under each heading. Generated from `stainlex/wiki/`.




---

# Orientation

<!-- source: 00-orientation/what-we-are-building.md -->

## What we are building

**Stainlex is an open-source SDK generator with the full functionality of Stainless.** You give it an
OpenAPI spec and a config file, and it produces idiomatic, publish-ready SDKs. Those SDKs come with
retries, pagination, streaming, typed errors, webhooks, generated tests, a README, a changelog and
automated releases. It also generates a Terraform provider, a CLI and an MCP server, and keeps any
hand-written code in the SDK repos intact across every regeneration.

Its defining feature is that **an existing `stainless.yml` is already a valid stainlex config.**
Teams who generated their SDKs with Stainless can point stainlex at the config and spec they already
have, adopt the SDK repositories they already own, and keep shipping releases. Their users see no
breaking change.

---

### The problem

Stainless was the generator behind the SDKs of OpenAI, Anthropic, Cloudflare, Lithic and many others.
It ran as a hosted service: the config lived in Stainless's Studio, generation happened on Stainless's
servers, and a GitHub App pushed the output into each customer's repositories.

On **2026-05-18** Stainless announced it was joining Anthropic and winding down all of its hosted
products, the SDK generator included. New projects closed that day. Customers kept the SDKs they had
already generated, but the machinery that regenerates them is going away
([why now](why-now.md) has the detail and sources).

That leaves every Stainless customer holding:

- a `stainless.yml` that encodes years of naming, pagination, auth and README decisions, none of which the
  OpenAPI spec expresses;
- production SDK repositories whose `next` branch mixes generated code with hand-written customisations;
- published packages on npm, PyPI, Maven Central and other registries, with users who depend on today's
  public surface.

Regenerating from OpenAPI alone with a different tool changes names, parameter shapes and error types,
which breaks those users. **The config is the asset, and nothing open source honours all of it.**

---

### The shape of the answer

Stainlex is a local-first pipeline. Every step runs on your machine or in your CI; nothing depends on a
hosted service:

```
OpenAPI spec ─┐
              ├─▶ ingest ─▶ transform ─▶ normalise ─▶ SDK model ─▶ target writers ─▶ format ─▶ SDK repos
stainless.yml ┘     (F1)       (F5)         (F7)             (F20–F33)                    (F37)
                         diagnostics (F4) at every step
```

[How stainlex works](how-stainlex-works.md) walks through each stage.

On top of the pipeline sit the workflows Stainless ran for you:

- preserving custom code across regenerations ([F37](../02-spec/f37-custom-code-preservation.md));
- release PRs and changelogs ([F38](../02-spec/f38-versioning-and-release.md));
- publishing to every registry ([F39](../02-spec/f39-publishing.md));
- preview builds on every spec pull request ([F40](../02-spec/f40-preview-builds-and-ci.md));
- breaking-change detection ([F41](../02-spec/f41-breaking-change-detection.md)).

You drive it through a CLI ([F42](../02-spec/f42-stainlex-cli.md)), a self-hosted Studio web UI
([F43](../02-spec/f43-studio.md)) and an editor language server ([F44](../02-spec/f44-language-server.md)).

---

### What "full functionality" means, concretely

The [Stainless reference](../03-stainless-reference/index.md) documents everything Stainless provided. The
[specification](../02-spec/index.md) turns each item into a stainlex feature with acceptance criteria:

| Area | Stainlex features |
|---|---|
| Core pipeline | OpenAPI ingestion, config schema, editions, diagnostics, transforms, resource/method mapping, model naming, `x-stainless-*` extensions, config bootstrap |
| SDK runtime (in every SDK) | client options and environments, auth, retries/timeouts/idempotency, pagination, streaming and WebSockets, file uploads, error hierarchy, webhooks, escape hatches, serialisation |
| Targets | TypeScript, Python, Go, Java, Kotlin, Ruby, PHP, C#, Terraform, CLI, MCP server, OpenAPI (decorated spec), SQL |
| Generated artefacts | README, `api.md`, repo scaffolding, generated tests and mock server, code samples |
| Workflow | custom-code preservation, versioning and releases, publishing, preview builds, breaking-change detection |
| Platform | `stainlex` CLI, self-hosted Studio, language server, docs site, Stainless migration |

**Every feature Stainless sold on a paid tier is free here.** That includes OAuth client credentials,
webhook verification, mock-server tests, breaking-change detection, generator pinning and removing
attribution ([P10](../01-principles/principles.md)).

---

### What is decided

| | |
|---|---|
| Licence | Apache-2.0 ([D9](../06-decisions/decision-log.md)); "stainlex" is a working title pending a trademark search ([D10](../06-decisions/decision-log.md)) |
| Generator written in | TypeScript on Node ([D2](../06-decisions/decision-log.md)) |
| First-release SDK targets | TypeScript, Python, Go ([D3](../06-decisions/decision-log.md)) |
| Interfaces in v1 | CLI **and** self-hosted Studio ([D4](../06-decisions/decision-log.md)) |
| Config compatibility | `stainlex.yml` accepts every documented `stainless.yml` key ([D5](../06-decisions/decision-log.md)) |
| Build or adopt | Standalone, not built on Cloudflare Forge ([D8](../06-decisions/decision-log.md), [build vs buy](../06-decisions/build-vs-buy.md)) |

---

### Where to go next

- [Why now](why-now.md): the wind-down and what it leaves customers holding
- [How stainlex works](how-stainlex-works.md): the pipeline, stage by stage
- [Success metric](success-metric.md): what "full functionality" and "easy migration" mean as numbers
- [Design principles](../01-principles/principles.md): the ten rules every feature obeys
- [Specification](../02-spec/index.md): all 46 features

<!-- source: 00-orientation/why-now.md -->

## Why now — the Stainless wind-down

Stainlex is an open-source SDK generator with the full functionality of Stainless. This page explains why
it is needed now, and why migration from `stainless.yml` is its headline feature rather than a footnote.

Evidence for everything here is in [raw evidence 04](../99-method/raw/04-wind-down-and-prior-art.md).

---

### What happened

| Date | Event |
|---|---|
| **2026-05-18** | Stainless announces it is joining Anthropic and **winding down all hosted products, including the SDK generator**. New signups, projects and SDKs close the same day. |
| same | Customers are told they own the SDKs generated so far and may modify them freely. Transition help is offered at `app.stainless.com/transition` (unreachable when checked on 2026-10-28). |
| same | No shutdown date is given for existing projects. Nothing says the generator will be open-sourced. |
| 2026-09-28 | Cloudflare, previously a Stainless customer, open-sources **Forge**, its own generation pipeline. It does not read `stainless.yml`. |

Archive copies of each source: `https://web.archive.org/web/2026*/<url>`.

---

### What a Stainless customer is left holding

Stainless was a hosted service, so much of what made it work was not in the customer's hands.

| Asset | Where it lived | What happens to it |
|---|---|---|
| `stainless.yml` config | Stainless config repo / Studio | Exportable, but nothing open source reads all of it |
| OpenAPI spec | Customer's own repo | Unaffected |
| **Staging** SDK repos | `stainless-sdks` GitHub org (Stainless-owned) | Go away with the service |
| **Production** SDK repos | Customer's GitHub org | Kept. Their `generated` branch stops moving, and `next` holds generated code mixed with custom code |
| Release automation | Stainless GitHub App (`stainless-app[bot]`) plus release-please in the repo | The bot stops. The workflows stay, but nothing feeds them new generated commits |
| Preview packages | `pkg.stainless.com` | Go away |
| Docs site | `*.stldocs.app`, an Astro project in `stainless-sdks` | Must be forked and self-hosted |
| Hosted MCP servers | `*.stlmcp.com` (already deprecated) | Go away |
| Published packages | npm, PyPI, Maven, RubyGems, NuGet, Packagist, Terraform Registry | Kept, along with every user who depends on them |

[Publishing handover](../04-migration/publishing-handover.md) covers how stainlex replaces each hosted
piece.

---

### Why "just switch generators" breaks users

The OpenAPI spec does not determine an SDK's public surface. A large part of it comes from
`stainless.yml`:

- **Naming**: resource and method names, model names, `custom_casings`, union variant names.
- **Shape**: positional parameters, `$client` methods, sub-resource nesting, unwrapped responses.
- **Behaviour**: pagination schemes, streaming handlers, retry and timeout defaults, idempotency header.
- **Packaging**: package names, module paths, Maven coordinates, client class name, environment-variable
  prefix.

Feeding the same spec to a different generator without that config changes names, parameter structures
and error types. To every downstream user, that is a major-version break. Competing generators other than
Scalar and the Python-only stainful require the config to be re-expressed by hand
([build vs buy](../06-decisions/build-vs-buy.md)).

---

### The gap stainlex fills

No open-source tool found on 2026-10-28 offers all three of the following:

1. **Every Stainless target**: the TypeScript, Python, Go, Java, Kotlin, Ruby, PHP and C# SDKs, plus
   Terraform, the CLI, the MCP server, the OpenAPI target and SQL.
2. **Native `stainless.yml`**: an unchanged config is a valid stainlex config
   ([D5](../06-decisions/decision-log.md), [compatibility mode](../04-migration/compatibility-mode.md)).
3. **Repo adoption**: stainlex takes over an existing Stainless-generated production repository, rebuilds
   its `generated` baseline, and keeps every line of custom code ([repo adoption](../04-migration/repo-adoption.md)).

The bar it is measured against: **a migrated customer regenerates, and their users see no breaking
change** ([success metric](success-metric.md)).

<!-- source: 00-orientation/how-stainlex-works.md -->

## How stainlex works

Stainlex is an open-source SDK generator with the full functionality of Stainless. This page walks
through one generation run, start to finish, and names the feature that owns each stage. The package
layout and interfaces are in [architecture v2](../07-implementation/architecture-v2.md).

---

### One run, end to end

```
 inputs                    pipeline (one process, deterministic)                     outputs
 ──────                    ─────────────────────────────────────                     ───────
 openapi.yml ───┐
                ├─▶ 1 ingest ─▶ 2 transform ─▶ 3 normalise ─▶ 4 build SDK model ─┐
 stainlex.yml ──┘    (F1)         (F5)           (F7, F8)      (F6, F10–F19) │
 (or stainless.yml)                                                          ▼
                                                     5 emit per target (F20–F33)
                                                                │
                                                     6 format, lint, test (F34, F35)
                                                                │
                                                     7 write to `generated` branch
                                                                │
                                                     8 merge into integrated branch (F37) ─▶ SDK repos
                                                                │
                                                     9 release PR → publish (F38, F39) ───▶ registries

 diagnostics (F4) are collected at every stage; a Fatal stops the run
```

| # | Stage | What happens | Owner |
|---|---|---|---|
| 1 | **Ingest** | Load the OpenAPI document (3.0 or 3.1; Swagger 2 is upgraded first). Multi-file specs are combined and `$ref`s resolved. Load and validate the config against its JSON schema, then resolve the top-level and per-target editions. | [F1](../02-spec/f01-openapi-ingestion.md), [F2](../02-spec/f02-config-file.md), [F3](../02-spec/f03-editions.md) |
| 2 | **Transform** | Apply `openapi.transforms` in order (update, append, merge, remove, copy, move). A transform that fails stops the run with a diagnostic. | [F5](../02-spec/f05-openapi-transforms.md) |
| 3 | **Normalise** | Name every schema, deduplicate shared shapes, resolve unions and discriminators, apply `custom_casings` and the `x-stainless-*` naming extensions. The normalizer version (v1 or v2) depends on the edition. | [F7](../02-spec/f07-models-and-naming.md), [F8](../02-spec/f08-openapi-extensions.md) |
| 4 | **Build SDK model** | Map endpoints onto `resources` → `methods` / `models` / `subresources`, then attach client options, auth, pagination, streaming, retries, idempotency and serialisation rules. The result is the **SDK model**, a language-neutral model of the whole SDK. | [F6](../02-spec/f06-resources-and-methods.md), [F10](../02-spec/f10-client-and-environments.md)–[F19](../02-spec/f19-serialisation-and-presence.md) |
| 5 | **Emit** | Each enabled target turns the SDK model into source files that follow its language's idioms. Every target implements the same runtime contract. | [F20](../02-spec/f20-target-contract.md)–[F33](../02-spec/f33-sql-target.md) |
| 6 | **Polish** | Generate the README, `api.md`, CI workflows, scripts and tests. Run the language's formatter, linter and test suite against a mock server. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md), [F35](../02-spec/f35-tests-and-mock-server.md) |
| 7 | **Commit generated** | Commit the output to the repository's `generated` branch: pure generator output, never edited by hand. | [F37](../02-spec/f37-custom-code-preservation.md) |
| 8 | **Integrate** | Carry the new generated commit onto the integrated branch (`next`) without losing custom code. The order is: cherry-pick, then an AST-aware merge, then a conflict pull request. | [F37](../02-spec/f37-custom-code-preservation.md) |
| 9 | **Release** | Conventional-commit history drives a release PR with a changelog. Merging it tags a release and publishes it to the registries. | [F38](../02-spec/f38-versioning-and-release.md), [F39](../02-spec/f39-publishing.md) |

---

### Where you interact with it

| Interface | Use it for | Feature |
|---|---|---|
| `stainlex` CLI | Everything: `init`, `build`, `preview --watch`, `migrate`, `adopt`, `release` | [F42](../02-spec/f42-stainlex-cli.md) |
| CI action | Preview builds on spec PRs, and builds plus integration on merge | [F40](../02-spec/f40-preview-builds-and-ci.md) |
| Studio (self-hosted) | Editing config and spec with live diagnostics, an SDK preview, build history and branches | [F43](../02-spec/f43-studio.md) |
| Language server | The same diagnostics, completion and go-to-definition inside VS Code or any LSP editor | [F44](../02-spec/f44-language-server.md) |

All four call the same pipeline. The Studio and the language server are front ends; neither has
behaviour of its own ([P8](../01-principles/principles.md)).

---

### Where a Stainless customer enters

A Stainless customer starts with `stainlex migrate` and `stainlex adopt` rather than `stainlex init`:

1. **Migrate the config.** Run the existing `stainless.yml` through compatibility mode. You get a report
   listing every key as honoured, renamed or unsupported
   ([compatibility mode](../04-migration/compatibility-mode.md), [key mapping](../04-migration/key-mapping.md)).
2. **Adopt the repos.** For each production repo, stainlex rebuilds the `generated` baseline so that
   `generated..next` still equals exactly the customer's custom code
   ([repo adoption](../04-migration/repo-adoption.md)).
3. **Prove parity.** Compile the previous SDK's public-API tests against the new output. Zero failures
   means zero breaking changes for users ([output parity](../04-migration/output-parity.md)).

The full sequence is the [migration runbook](../04-migration/runbook.md).

<!-- source: 00-orientation/success-metric.md -->

## Success metric

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. This page turns "full functionality" and "easy migration" into numbers that can
be measured. The full list of release gates is in [success criteria](../05-roadmap/success-criteria.md).

---

### The one number that matters

> **Zero breaking changes for a migrated customer's users.**

A Stainless customer whose config uses only documented keys runs `stainlex migrate` and
`stainlex adopt`, then regenerates. Then:

- the previous SDK's public-API tests compile and pass against the new output
  ([output parity](../04-migration/output-parity.md));
- `git diff generated..next` in every adopted repo equals the customer's custom code from before
  migration, with nothing lost and nothing duplicated ([repo adoption](../04-migration/repo-adoption.md));
- the next release is a patch or minor version, never a forced major.

Every other metric supports this one.

---

### Supporting metrics

| # | Metric | How it is measured | v1.0 target |
|---|---|---|---|
| M1 | **Config acceptance** | Share of documented `stainless.yml` keys, at every nesting level, that stainlex honours ([key mapping](../04-migration/key-mapping.md)) | **100 %** of keys that affect the v1 targets (TypeScript, Python, Go) or the platform. Every other key is accepted and flagged with a diagnostic, never silently dropped |
| M2 | **Extension acceptance** | Share of documented `x-stainless-*` OpenAPI extensions honoured ([extension catalogue](../03-stainless-reference/openapi-extensions.md)) | **100 %** for v1 targets |
| M3 | **Runtime conformance** | Pass rate of the shared conformance suite ([F20](../02-spec/f20-target-contract.md)) per target: retries, pagination, streaming, errors, uploads, webhooks, serialisation | **100 %** for each shipped target |
| M4 | **Public-surface parity** | For reference SDKs that are open source and were generated by Stainless, the previous release's public-API test compiles against stainlex output | **0 failures** for at least three reference SDKs per v1 language |
| M5 | **Custom-code survival** | Adoption plus N regenerations on reference repos with real custom code | **0 lines lost**; every conflict surfaces as a conflict PR |
| M6 | **Determinism** | Same spec, config and generator version produce identical output across two machines and two runs | **byte-identical** |
| M7 | **Diagnostic quality** | Every diagnostic carries a code, severity, location and suggested fix ([F4](../02-spec/f04-diagnostics.md)) | **100 %** |
| M8 | **No paywall** | Stainless paid-tier features available in stainlex ([pricing and tiers](../03-stainless-reference/pricing-and-tiers.md)) | **all** |

---

### Why parity is measured on the public surface, not on bytes

Matching Stainless output byte for byte is not the goal; it is not achievable or needed. Formatting,
comment wording and the internals of private helpers can differ without any user noticing. What users
notice is the **public surface**: type names, method names, parameter shapes, error classes and
behaviour. Stainless's own breaking-change detection defined "breaking" the same way: it compiled the
previous SDK's public-API tests against the new SDK. Byte parity is not a goal
([D15](../06-decisions/decision-log.md)).

---

### Reference SDKs used for measurement

Open-source, Stainless-generated SDKs with a public spec are the test fixtures for M4 and M5. Candidates
include the Lithic, OpenAI and Anthropic SDKs for TypeScript, Python and Go. Choosing the fixtures is part
of the phase 2 plan ([build order](../05-roadmap/build-order.md)).



---

# Design principles

<!-- source: 01-principles/principles.md -->

## Design principles

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. These ten rules apply to **every** feature in
[the specification](../02-spec/index.md). They are not features themselves.

Each rule has its evidence attached: something Stainless did, or something its wind-down exposed. If a
design decision looks over-cautious, the evidence line usually explains why.

---

**P1 — `stainless.yml` compatibility is a contract.**
An unchanged `stainless.yml` that uses only documented keys is a valid stainlex config and produces a
working build. A key stainlex does not yet honour raises a diagnostic naming the key and the feature that
will honour it. It is never silently dropped. *Evidence: the config, not the spec, holds an SDK's naming,
pagination, auth and packaging decisions. Every competing generator except Scalar (closed) and stainful
(Python only) makes customers re-express it by hand
([raw 04](../99-method/raw/04-wind-down-and-prior-art.md)).*

**P2 — The public surface belongs to someone else's users.**
Type names, method names, parameter shapes, error classes and runtime behaviour are a promise the SDK owner
made to their users. Stainlex changes them only through a change that is detected, declared, and bumped
with semver. *Evidence: Stainless defined "breaking" as the previous SDK's public-API tests failing to
compile against the new SDK, and offered detection only on its Enterprise tier
([raw 03 §5](../99-method/raw/03-platform-and-workflow.md)).*

**P3 — Output is deterministic.**
The same spec, config and generator version produce byte-identical output on every machine and every run.
No timestamps, map-ordering or environment leaks into generated files. *Evidence: Stainless computed the
`openapi_spec_hash` and `config_hash` it records in every SDK's `.stats.yml`, and sold generator-version
pinning as an Enterprise feature. Reproducibility was the product
([raw 01 addendum](../99-method/raw/01-config-schema.md)).*

**P4 — Generated code reads as if a careful human wrote it in that language.**
Each target follows its own language's idioms and stays light on dependencies. Examples: zero runtime
dependencies and native `fetch` in TypeScript; httpx and Pydantic in Python; functional options and
`context` in Go. No lowest-common-denominator template is stamped across languages. *Evidence: the most
common criticism of OpenAPI Generator is non-idiomatic output; Stainless's TypeScript SDKs ship with zero
dependencies ([raw 02](../99-method/raw/02-sdk-runtime-and-targets.md)).*

**P5 — Custom code is never lost.**
Regeneration preserves every customer edit on the integrated branch. Where a merge cannot be made safely,
it becomes a conflict pull request for a human; nothing is ever silently overwritten.
`git diff generated..next` always equals exactly the custom code. *Evidence: Stainless's merge chain
(cherry-pick, then AST merge, then conflict PR) existed because customer repos mix generated and
hand-written code ([raw 03 §3](../99-method/raw/03-platform-and-workflow.md)).*

**P6 — Fail loudly, early, and with the fix.**
Every problem is reported as a diagnostic with a stable code, a severity (Fatal, Error, Warning, Note), a
precise location in the spec or config, and a suggested fix. A diagnostic can be suppressed only
explicitly, in `diagnostics.ignored`, with a reason. Nothing falls back silently. *Evidence: Stainless's
catalogue of 37 diagnostic categories, its `fail_on` levels, and transforms that "fail loudly"
([raw 03 §5](../99-method/raw/03-platform-and-workflow.md)).*

**P7 — One runtime contract, every target.**
Retries, timeouts, pagination, streaming, errors, uploads, webhooks and serialisation behave identically in
every language. A shared conformance suite proves it, and every target must pass that suite before it
ships. *Evidence: Stainless's defaults are the same across languages (2 retries, 0.5 s initial backoff,
8 s cap, 60 s timeout, the same retryable status codes), so users switching language get the same
behaviour ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).*

**P8 — Local-first, no lock-in, no telemetry.**
Every capability runs offline from the CLI or in the user's own CI. Using stainlex needs no account, no
hosted service and no phone-home. The Studio and the language server are front ends to the same pipeline;
neither adds behaviour of its own. *Evidence: when Stainless's hosted service wound down, its customers
lost the ability to regenerate. The staging repos, preview packages, docs hosting and MCP hosting all
lived on infrastructure the customer did not control
([why now](../00-orientation/why-now.md)).*

**P9 — Editions, not surprises.**
A change to a generator default that would alter generated output only ships behind an opt-in edition,
either top-level or per target. Every edition's changes are documented, and each can be switched off
individually. A config without an edition gets the oldest behaviour, never the newest. *Evidence:
Stainless's dated editions, where the oldest is the default when no edition is given, have per-setting
opt-outs and are per target with no cascade ([raw 01 §3](../99-method/raw/01-config-schema.md)).*

**P10 — No paywalls.**
Every capability is free and in the open-source tree. That includes everything Stainless reserved for paid
tiers: OAuth client credentials, webhook verification, mock-server tests, breaking-change detection,
generator pinning, removing attribution, unlimited endpoints and unlimited preview builds. *Evidence:
Stainless's tiering, which capped the free plan at 25 endpoints and limited custom code
([raw 03 §8](../99-method/raw/03-platform-and-workflow.md)).*



---

# Feature catalogue

<!-- source: 02-spec/index.md -->

## Stainlex specification — all 46 features

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Each feature below has its own self-contained page. Every page lists:

- the exact `stainless.yml` keys and `x-stainless-*` extensions the feature must honour;
- its requirements;
- the Stainless evidence behind it;
- its acceptance criteria.

**New here?** Read [what we are building](../00-orientation/what-we-are-building.md) first, then
[the design principles](../01-principles/principles.md). Those ten rules constrain every feature on this
page.

**Area** groups features by layer:

| Area | Meaning |
|---|---|
| `core` | The generation pipeline |
| `runtime` | Behaviour inside every generated SDK |
| `target` | One output kind |
| `artefact` | Generated files around the code |
| `workflow` | Repos, releases and CI |
| `platform` | Interfaces and migration |

**Phase** is defined in [build order](../05-roadmap/build-order.md); phases 1–3 together are v1.0.

**Status** doubles as the build tracker. Every page's front-matter carries `status: specified | in-progress | built`.
A feature is `built` when every acceptance criterion and every Must-do the page owns pass; items the page
assigns to another feature or milestone do not hold it back (ruling M74, M1a model plan ledger).
The `in-progress` features are the ones the M0 walking skeleton built in part
([phase 1 plan §3](../07-implementation/phase-1-plan-v1.md)), whose scope table says how much of
each, F8, which M1a started, and F19, which M1b task 37 started. M1a built F1, F2 and F5 (`built`). F2, F3, F4, F6, F7 and F8 end with
an **M1a status** note on what M1a built and what is left, and F42's status note covers M1a too.
F2, F3, F4, F16, F21, F35 and F42 also end with an **M0 status** note on what M0 built and where it
departs from the page; F37's note gives the M0 limit that stands in for it.
At the M1b close (2026-11-04), F6, F7, F8, F11, F13, F19, F21 and F35 end with an **M1b status** note on
what M1b built and what holds the page at `in-progress`, with its owner. No status changed: under
ruling M74 each of them still owns an item for M2 or a later phase.
At the M2c close (2026-11-08), F21, F34 and F35 also end with an **M2c status** note.

At the M2a close (2026-11-07), F10, F11, F12, F13, F16, F18 and F19 end with an M2a status note (F10, F12, F16 and
F18 carry several, one per task). F18 moves from `specified` to `in-progress`: M2a built its raw responses,
platform headers, `fetchOptions` and undocumented requests. None of the seven is `built`: under ruling M74 each
still owns an open item, which its own status note names, and F18's logging (client task 34) is not on this branch.
**Dated note, 2026-11-07 (M2a task 57).** Client task 34 is now merged, so F18's logging is on the branch:
its status notes on the [F18 page](f18-escape-hatches.md) (task 34 and its fix round 1) record it, and
`f18-acceptance-4`, `f18-log-query-api-key` and `f18-log-oauth-token-request` pass. F18 stays `in-progress`.

**M2b close, part 1 (2026-11-07).** F14 (SSE, JSON Lines and WebSockets), F15, F17 and F20 end with a dated **M2b close**
status note: what tasks 67 to 84 built and merged on the M2b branch, and what is still owed with its owner. No status
changed. F14, F15 and F17 have passing acceptance scenarios, but F20's acceptance 1, 2 and 5 are unmet (tasks 85 and 87),
and the rows flip only after task 87's proof run, in part 2 of task 86. The open items are collected in
[M2b close: pending work](../05-roadmap/pending-work-m2b-close.md).

**M2b close, part 2 (2026-11-07, task 87 proof run).** Statuses flipped from the proof run's evidence (`e66d194`:
conformance 117 passed, 0 failed, rows covered 12/12; parity 39 passed, 3 skipped). Under ruling M74:
- **F17 is `built`.** Acceptance 1 to 5 pass, and nothing the page owns is open.
- **F14 is `in-progress`.** Acceptance 1 to 5 pass, but F14 still owns `streamingMethodShape` and `stream_event_model` (M3),
  and the WebSocket upgrade with an OAuth2 401 does not replay the token (M3, F14 and F11).
- **F15 is `in-progress`.** Acceptance 1 to 5 pass, but F15 still owns NDJSON request bodies (M3) and
  `excludedMediaType` and `excludedResponseMediaType` (phase 2). `uploads/f15-acceptance-5` stalls on Bun
  (owner M3, D72).
- **F20 is `in-progress`.** Acceptance 1, 2, 5 and 6 pass. The task 87 report records no evidence for acceptance 3
  and 4, and an enabled writerless target whose inner typos go unreported is owed to M3 (F20). M2b's benchmark is
  deferred to the combined M2c run (OD-48).

**M2c close, part 1 (2026-11-08).** F21, F34 and F35 end with a dated **M2c status** note: what the M2c tasks built on the
`m2c-typescript` branch, each acceptance with its test or scenario id, what is UNCONFIRMED, the kinds re-owned past M2
(OD-60, OD-62), and what stays open with its owner. No status changed under ruling M74:
- **F21 stays `in-progress`.** It still owns acceptance 3 and 4 (M3) and the Bun, Deno and Node 18 runtime gaps (D72).
- **F34 stays `in-progress`.** Acceptance 1 to 6 pass (task 134, OD-73), but `readme.example_types` is still
  `Config/NotYetHonoured` (OD-61.6), as are `streaming.assign_to` and `docs.response_property`.
- **F35 stays `in-progress`.** Acceptance 1 to 5 pass (task 127), but `unsatisfiableComposition` and `testValue` are
  owned by F35 (phase 2).
- **F20 stays `in-progress`.** Checked: its page carries no M2c evidence for acceptance 3 and 4, so nothing changed.
- The F6 note (task 115) and the F7 note (task 116) were checked and are present.

**M3 close, status flips (2026-11-10, task 240, D86).** F3, F4, F6, F7, F10, F12, F13, F16, F18, F19, F34 and F35 are `built`: every acceptance criterion passes and what each still lists is owned by phase 2 or another feature (ruling M74). F42 stays `in-progress` with Acceptance 1 and `lint --watch --format jsonl` in its `open_in_later_phase`. F15, F20 and F21 wait on the CI runtime-matrix record and are unchanged. `python tools/check-phase-gate.py` lists them until they are settled. *Note, 2026-11-10: the matrix was recorded in CI run 4 and these three were settled in round 4, below.*

The proof run and the benchmark are recorded in the [parity gate plan](../07-implementation/phase-1/parity-gate-plan-v1.md)
§15 and the [M1b benchmark page](../07-implementation/phase-1/m1b-benchmark-v1.md). The open items are collected in
[pending work](../05-roadmap/pending-work.md).

The owners are in [M2b close: pending work](../05-roadmap/pending-work-m2b-close.md). F42's M2b note
(`f42-stainlex-cli.md`, task 83) was verified present.

**The spec doubles as the parity checklist.** Each page's `stainless_keys` front-matter names the
Stainless config it is responsible for. The [key mapping](../04-migration/key-mapping.md) points every
documented key at exactly one owning feature.

---

### All features

| # | Feature | Area | Phase | Status |
|---|---|---|---|---|
| **F1** | [OpenAPI ingestion](f01-openapi-ingestion.md) | core | 1 | built |
| **F2** | [Config file and JSON schema](f02-config-file.md) | core | 1 | built |
| **F3** | [Editions and generator pinning](f03-editions.md) | core | 1 | built |
| **F4** | [Diagnostics](f04-diagnostics.md) | core | 1 | built |
| **F5** | [OpenAPI transforms](f05-openapi-transforms.md) | core | 1 | built |
| **F6** | [Resources and methods](f06-resources-and-methods.md) | core | 1 | built |
| **F7** | [Models, naming and normalisation](f07-models-and-naming.md) | core | 1 | built |
| **F8** | [`x-stainless-*` OpenAPI extensions](f08-openapi-extensions.md) | core | 1 | built |
| **F9** | [Config bootstrap (`stainlex init`)](f09-config-bootstrap.md) | core | 2 | built |
| **F10** | [Client options and environments](f10-client-and-environments.md) | runtime | 1 | built |
| **F11** | [Authentication](f11-authentication.md) | runtime | 1 | built |
| **F12** | [Retries, timeouts and idempotency](f12-retries-timeouts-idempotency.md) | runtime | 1 | built |
| **F13** | [Pagination](f13-pagination.md) | runtime | 1 | built |
| **F14** | [Streaming (SSE / JSONL) and WebSockets](f14-streaming-and-websockets.md) | runtime | 1 | built |
| **F15** | [File uploads, multipart and binary responses](f15-file-uploads.md) | runtime | 1 | built |
| **F16** | [Error hierarchy](f16-errors.md) | runtime | 1 | built |
| **F17** | [Webhook verification and unwrap](f17-webhooks.md) | runtime | 1 | built |
| **F18** | [Escape hatches: raw responses, undocumented requests, custom HTTP client, logging, platform headers](f18-escape-hatches.md) | runtime | 1 | built |
| **F19** | [Serialisation and field presence (query, multipart, nullable vs omitted)](f19-serialisation-and-presence.md) | runtime | 1 | built |
| **F20** | [Target contract and conformance suite](f20-target-contract.md) | target | 1 | in-progress |
| **F21** | [TypeScript target](f21-typescript.md) | target | 1 | in-progress |
| **F22** | [Python target](f22-python.md) | target | 2 | specified |
| **F23** | [Go target](f23-go.md) | target | 2 | specified |
| **F24** | [Java target](f24-java.md) | target | 4 | specified |
| **F25** | [Kotlin target](f25-kotlin.md) | target | 4 | specified |
| **F26** | [Ruby target](f26-ruby.md) | target | 4 | specified |
| **F27** | [PHP target](f27-php.md) | target | 4 | specified |
| **F28** | [C# target](f28-csharp.md) | target | 4 | specified |
| **F29** | [Terraform provider target](f29-terraform.md) | target | 5 | specified |
| **F30** | [CLI target](f30-cli-target.md) | target | 5 | specified |
| **F31** | [MCP server](f31-mcp-server.md) | target | 5 | specified |
| **F32** | [OpenAPI target (decorated spec)](f32-openapi-target.md) | target | 4 | specified |
| **F33** | [SQL target (Postgres extension)](f33-sql-target.md) | target | 5 | specified |
| **F34** | [README, `api.md` and repo scaffolding](f34-readme-and-repo-scaffolding.md) | artefact | 1 | built |
| **F35** | [Generated tests and mock server](f35-tests-and-mock-server.md) | artefact | 1 | built |
| **F36** | [Code samples and docs integrations](f36-code-samples.md) | artefact | 4 | specified |
| **F37** | [Repo model and custom-code preservation](f37-custom-code-preservation.md) | workflow | 2 | specified |
| **F38** | [Versioning, changelog and release PRs](f38-versioning-and-release.md) | workflow | 2 | specified |
| **F39** | [Publishing to registries](f39-publishing.md) | workflow | 2 | specified |
| **F40** | [Preview builds, config branches and CI](f40-preview-builds-and-ci.md) | workflow | 2 | specified |
| **F41** | [Breaking-change detection](f41-breaking-change-detection.md) | workflow | 2 | in-progress |
| **F42** | [`stainlex` CLI](f42-stainlex-cli.md) | platform | 1 | built |
| **F43** | [Studio (self-hosted)](f43-studio.md) | platform | 3 | specified |
| **F44** | [Language server](f44-language-server.md) | platform | 3 | specified |
| **F45** | [Docs site and API reference](f45-docs-site.md) | platform | 5 | specified |
| **F46** | [Stainless migration](f46-stainless-migration.md) | platform | 2 | specified |

---

### By build phase

The sequencing rationale is in [build order](../05-roadmap/build-order.md).

**Phase 1 — Foundation and TypeScript** (23 features)
[F1](f01-openapi-ingestion.md) [F2](f02-config-file.md) [F3](f03-editions.md) [F4](f04-diagnostics.md)
[F5](f05-openapi-transforms.md) [F6](f06-resources-and-methods.md) [F7](f07-models-and-naming.md)
[F8](f08-openapi-extensions.md) [F10](f10-client-and-environments.md) [F11](f11-authentication.md)
[F12](f12-retries-timeouts-idempotency.md) [F13](f13-pagination.md) [F14](f14-streaming-and-websockets.md)
[F15](f15-file-uploads.md) [F16](f16-errors.md) [F17](f17-webhooks.md) [F18](f18-escape-hatches.md)
[F19](f19-serialisation-and-presence.md) [F20](f20-target-contract.md) [F21](f21-typescript.md)
[F34](f34-readme-and-repo-scaffolding.md) [F35](f35-tests-and-mock-server.md) [F42](f42-stainlex-cli.md)

Status-note companion pages (dated notes split from the feature page, no status of their own): 
[F14](f14-streaming-and-websockets-status.md) [F21](f21-typescript-status.md) [F22 webhooks](f22-python-webhooks.md) [F22 headers and logging](f22-python-status.md) [F22 scripts and CI](f22-python-scripts.md) [F35](f35-tests-and-mock-server-status.md)

**Phase 2 — Python, Go and migration** (9 features)
[F9](f09-config-bootstrap.md) [F22](f22-python.md) [F23](f23-go.md) [F37](f37-custom-code-preservation.md)
[F38](f38-versioning-and-release.md) [F39](f39-publishing.md) [F40](f40-preview-builds-and-ci.md)
[F41](f41-breaking-change-detection.md) [F46](f46-stainless-migration.md)

**Phase 3 — Studio and language server** (2 features). **Phases 1–3 make up v1.0.**
[F43](f43-studio.md) [F44](f44-language-server.md)

**Phase 4 — Remaining SDK languages** (7 features)
[F24](f24-java.md) [F25](f25-kotlin.md) [F26](f26-ruby.md) [F27](f27-php.md) [F28](f28-csharp.md)
[F32](f32-openapi-target.md) [F36](f36-code-samples.md)

**Phase 5 — Non-SDK targets and docs** (5 features)
[F29](f29-terraform.md) [F30](f30-cli-target.md) [F31](f31-mcp-server.md) [F33](f33-sql-target.md)
[F45](f45-docs-site.md)

---

### By area

| Area | Features |
|---|---|
| core | F1–F9 |
| runtime | F10–F19 |
| target | F20–F33 |
| artefact | F34–F36 |
| workflow | F37–F41 |
| platform | F42–F46 |

**M3 close, status flips round 3 (2026-11-10, task 240, D86).** F8, F11 and F14 are `built` under ruling M74: every acceptance criterion passes and what each still lists is owned by phase 2 (F8: carried-only output on Go, Terraform, snippets and examples, `x-stainless-param`; F11: OD-43 `duplicateAuthHeader` lift; F14: `streamingMethodShape`, WebSocket kinds, the 401 replay, and `stream_event_model` as a config input for `stainlex adopt`). F15, F20 and F21 still wait on the CI runtime-matrix record.

**M3 close, status flips round 4 (2026-11-10, task 240, CI run 4, D72, D86).** The runtime matrix is recorded: Node 24, Node 22 and Bun 1.4.4 pass 120/120, Node 18 passes 112/120 (no global `File` or `WebSocket`) and Deno fails 0/120 at driver module resolution. F15 is `built` (acceptance 1 to 5 pass; the Bun stall did not recur; NDJSON and `excludedMediaType` are phase 2). F20 stays `in-progress` with acceptance 4 owned by F23 (phase 2). F21 stays `in-progress` with acceptance 1 (Node 18 and Deno), acceptance 4, `enable_treeshaking` and NDJSON bodies owned by phase 2. `python tools/check-phase-gate.py` reports no problems.

**Phase 1 signed off (2026-11-10, D96).** The user signed off D87 to D96 and the M3 names, and set the generated TypeScript SDK floor at Node 20: F21 acceptance 1 now reads Node 20, Node 22, Deno and Bun, and the runtime matrix runs Node 20 in place of Node 18. No Node 20 run is recorded yet, so that part stays owned by phase 2.

**M4 note (2026-11-10, task 329).** No status flips. The task 308 evidence verdicts are recorded as dated notes on F7, F8, F11, F13, F14, F15, F19, F21 and F37, and the M5 build rows, the M4 ticks and the items owned by "phase 3, re-check on new evidence" are on [pending work: phase 2](../05-roadmap/pending-work-phase-2.md). F22 and F23 stay as they are, as `python tools/check-phase-gate.py` requires.

<!-- source: 02-spec/f01-openapi-ingestion.md -->

## F1 — OpenAPI ingestion

**Area: core · Phase 1 · Stainless parity: full, plus built-in Swagger 2 upgrade and spec combining**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the first stage of every run. It loads the OpenAPI document, upgrades Swagger 2,
combines several spec files into one, and resolves every `$ref`. The result is a single in-memory document
in which every node remembers where it came from. Every later stage reads that document:
[transforms (F5)](f05-openapi-transforms.md), [normalisation (F7)](f07-models-and-naming.md) and the SDK model
builder ([F6](f06-resources-and-methods.md)).

F1 owns no `stainless.yml` key. The config can only *point at* the spec, and that pointer lives in the
workspace file ([F2](f02-config-file.md)).

**Must do**
- **Accept OpenAPI 3.0.x and 3.1.x**, in JSON or YAML, read by content rather than by file extension.
  - A 3.1 `type: [T, "null"]` is the same nullable as a 3.0 `nullable: true`. Both feed the
    nullable-versus-omitted model in [F19](f19-serialisation-and-presence.md).
  - The 3.1 top-level `webhooks` section is read and handed to [F17](f17-webhooks.md).
- **Upgrade Swagger 2.0 in-process.**
  - Convert it to OpenAPI 3.0 before any other stage runs, and emit a Note that names the upgrade.
  - The upgrade is deterministic: the same Swagger input always gives the same 3.0 output (P3).
  - Swagger 1.x and any other format is a Fatal error.
  - Status: Swagger 2 shared bodies are hoisted to `components.requestBodies`; the SDK model refuses them until model plan task 23.
- **Combine multiple spec files** that the user names (two or more root documents) into one document,
  before transforms run.
  - Paths are merged.
  - Component maps are merged. A component that is byte-identical after `$ref` normalisation in two
    files appears once.
  - The same `method + path` in two files is a Fatal error that names both files.
  - The same component name with different content in two files is an Error that names both locations.
    The run never keeps one copy silently (P6).
- **Resolve `$ref`s.**
  - Internal refs (`#/components/...`) and relative file refs (`./schemas/card.yaml#/Card`) resolve from
    the local disk, relative to the referring file.
  - A spec is untrusted input: it arrives in pull requests. A local file ref is therefore followed only
    inside the repository that holds the root spec (its nearest ancestor with a `.git`), or inside the
    root spec's own directory when no repository holds it
    ([D51](../06-decisions/decision-log-phase-1.md)). Containment is judged on the real path, so an
    absolute path, a `../` past the boundary and a symbolic link leading out are all refused. Each
    raises `Schema/ExternalReference` (Error) at the `$ref`, and the file is never read. A `../shared`
    ref inside the repository keeps working.
  - Remote `http(s)` refs are never fetched implicitly (P8). They raise `Schema/ExternalReference`
    (Error) at the `$ref` unless the user passes `--allow-remote-refs`, which
    [F42](f42-stainlex-cli.md) defines (D35). With it, the document is fetched over HTTPS only, once
    per run, and a fetch or parse failure is the same Error naming the URL and the reason. A
    relative ref inside a remote document resolves against that document's URL, never the local
    disk, and the remote document's bytes count in the spec hash.
  - Cycles are kept as graph edges, not expanded. [F7](f07-models-and-naming.md) then decides whether a
    recursive schema must be a model.
- **Keep a source location on every node:** file, line, column and JSON pointer. That location must
  survive the upgrade, combining and ref resolution. [F4](f04-diagnostics.md) needs it so that every
  diagnostic points at the user's own file, not at a merged intermediate.
- **Preserve source order** of paths, operations, properties and enum members. YAML anchors and aliases
  are expanded. A duplicate mapping key is an Error, never last-one-wins.
- **Fail fast on unusable input** with Stainless's codes: an unparsable document is
  `OpenAPISpecFatalError` (Fatal), structurally invalid OpenAPI is `OAS/NotValid` (Error; a missing `info.version` alone is a Warning,
  [D28](../06-decisions/decision-log-phase-1.md), because Stainless built such specs), a dangling ref
  is `OAS/ReferenceNotFound` (Error), and `NoHTTPMethodFound` (Fatal) means no endpoints are configured. The SDK model raises it
  (model plan task 18), and a spec with no operations is not by itself Fatal here.
- **Report constructs Stainless does not support** instead of guessing:
  - `additionalProperties: {}` raises `Unsupported/EmptyAdditionalProperties` (Warning; write `true` instead).
  - `propertyNames` raises `Unsupported/PropertyNames` (Warning).

  Both are stainlex-only codes ([D25](../06-decisions/decision-log-phase-1.md)), listed in the
  [diagnostics catalogue](f04-diagnostics.md). Each warning points at the node in the file it was written in.
- **Hash the input.** Compute the spec hash that [F34](f34-readme-and-repo-scaffolding.md) writes to
  `.stats.yml` as `openapi_spec_hash`.
  - The hash is taken over the raw input bytes, before any transforms.
  - The hash is MD5 over the raw input bytes, in 32 hex characters ([D24](../06-decisions/decision-log-phase-1.md)).
    Stainlex need not reproduce Stainless's value byte-for-byte: parity is measured on the public surface
    ([D15](../06-decisions/decision-log.md)).

**Stainless behaviour honoured**
- Stainless supports OpenAPI 3.0 and later. Swagger 2 had to be upgraded first, either with an external
  tool or with the GitHub Action's `prepare/swagger` subaction (S11; [raw 03 §2](../99-method/raw/03-platform-and-workflow.md)).
- For multiple specs, Stainless recommended combining them with the Redocly CLI before upload, or running
  one project per spec. It has no config key for multiple specs (S13). The Action's `prepare/combine`
  subaction did the combining in CI.
- An external `$ref` that cannot be resolved is `Schema/ExternalReference`, an Error (S9).
- Reference pages: [platform workflow](../03-stainless-reference/platform-workflow.md),
  [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md).

**Beyond Stainless**
- The Swagger 2 upgrade and spec combining are built into the pipeline rather than run as CI steps.
  `stainlex build` therefore works offline on the same inputs a Stainless customer passed to the Action
  (P8).
- A combine conflict is a coded diagnostic. Redocly's join behaviour is not reproduced.

**Out of scope**
- AsyncAPI, GraphQL, Protobuf and other non-OpenAPI inputs.
- Linting style rules that have no effect on generation.
- Editing the spec. That is [F5](f05-openapi-transforms.md).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S11: https://www.stainless.com/docs/openapi/requirements/, retrieved 2026-10-28.
- S13: https://www.stainless.com/docs/openapi/multiple/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- `prepare/swagger` and `prepare/combine`: https://github.com/stainless-api/upload-openapi-spec-action,
  retrieved 2026-10-28 ([raw 03 §2](../99-method/raw/03-platform-and-workflow.md)).

**Acceptance**
1. A Swagger 2.0 petstore builds. Its SDK model equals the SDK model built from the same API hand-written as
   OpenAPI 3.0, and the run reports exactly one upgrade Note.
2. A spec split across `root.yaml` and `schemas/*.yaml` with relative refs builds offline, and a
   diagnostic on a property in `schemas/card.yaml` reports that file and line.
3. Two root specs that both define `get /accounts` fail with one Fatal diagnostic naming both files.
4. A ref to `https://example.com/x.yaml` without the opt-in produces `Schema/ExternalReference` and makes
   no network request.
5. Ingesting the same inputs twice gives the same document hash and the same node order.

---

**Status** (`built`). Every acceptance criterion has a passing test named `f1-acceptance-N`, except
that criterion 4 is covered at the loader (the fetcher is called zero times). Its CLI half, that
the CLI itself makes no request without the flag, landed with `--allow-remote-refs` in model plan
task 21: `cli-program.acceptance.spec.ts` checks that a remote `$ref` is refused without the flag and
fetched with it. The spec is read as far as the typed subset: unsupported-construct
warnings cover schemas in `paths` and `components` (schemas, parameters, request bodies, responses) and
run after normalisation today, moving after the transforms with F5. Schemas under `webhooks` are not in the
typed subset yet, so they are not checked until F17 reads them.

**Depends on:** none · **Feeds:** [F5](f05-openapi-transforms.md), [F6](f06-resources-and-methods.md),
[F7](f07-models-and-naming.md), [F17](f17-webhooks.md)
**Applies:** [P3, P6, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f02-config-file.md -->

## F2 — Config file and JSON schema

**Area: core · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature finds, loads and validates the config file and the workspace file. It also
publishes a JSON schema, so that editors validate and autocomplete the config with no stainlex-specific
plugin. Every other feature reads its keys through the validated config object this feature produces.

The config's top-level keys are each owned by the feature that honours them. For example, `pagination`
belongs to [F13](f13-pagination.md). The full key → feature table is the
[key mapping](../04-migration/key-mapping.md). F2 owns only the file, its discovery and its validation.

**Must do**
- **Accept both filenames.** `stainlex.yml` and `stainless.yml`, plus any `*.stainless.yml`, are read
  identically ([D5](../06-decisions/decision-log.md)).
  - If both `stainlex.yml` and `stainless.yml` exist in the same directory, that is Fatal
    (`Migration/AmbiguousConfigFile`, naming both). Neither is picked silently (P6).
  - YAML and JSON are both accepted.
- **Discovery order** (first match wins). Each step is reported at Note level in verbose output:
  1. An explicit `--config` path.
  2. The workspace file's `stainless_config` entry.
  3. `stainlex.yml`, `stainless.yml` or `*.stainless.yml` in the current directory.
- **Workspace file.**
  - Read `.stainless/workspace.json`, and also the legacy name `stainless-workspace.json`. Search
    upward from the current directory.
  - Honour its keys `project`, `openapi_spec`, `stainless_config` and `targets.<name>.output_path`.
  - Resolve every path relative to the workspace file, not to the current directory.
  - `project` names a Stainless cloud project. Stainlex has no projects (P8), so it parses the key and
    ignores it with a Note.
  - **Stainlex addition** (not Stainless behaviour): stainlex also accepts `.stainlex/workspace.json`.
    When both directories exist, the stainlex one wins and a Warning says so. Only the stainlex
    file may carry `generator_version` ([F3](f03-editions.md)).
  - Without any workspace file, fall back to `openapi.yml` or `openapi.json`, and to `stainlex.yml`,
    `stainless.yml` or `*.stainless.yml`, in the current directory, as Stainless did.
- **Validate the config against a published JSON schema**, and do it before any generation work starts.
  - The schema covers every documented `stainless.yml` key, plus stainlex additions marked as such.
  - Every violation is a `Config/*` diagnostic with the YAML line and column and the key path.
  - The schema is versioned with the generator. Its URL is local-first: it ships inside the package, and
    `stainlex schema` prints it.
- **Honour the `$schema` modeline.**
  - A first-line comment `# yaml-language-server: $schema=<url>` is preserved untouched.
  - When the URL points at Stainless (`app.stainless.com/config.schema.json`, or the older
    `app.stainlessapi.com/config-internal.schema.json`), the language server
    ([F44](f44-language-server.md)) maps it to the bundled stainlex schema. The Stainless URL no longer
    resolves.
- **Never drop a key silently (P1).**
  - A documented Stainless key that stainlex does not yet honour raises the stainlex code
    `Config/NotYetHonoured`, naming the key, the owning feature and its phase. Severity has three tiers:
    - **Warning** when the key's effect was never documented by Stainless, e.g.
      `client_settings.response_headers` ([D22](../06-decisions/decision-log-phase-1.md)). The build continues; output parity catches any
      real difference.
    - **Warning** when the key enables a whole target whose writer has not shipped. The target is
      skipped and every other target still builds, so an unchanged `stainless.yml` keeps producing
      the targets stainlex supports (P1).
    - **Error** when the key would change the output of a target stainlex *is* generating, so the build
      fails rather than silently diverging from Stainless output (P2).
    - **Note** otherwise.
  - An unknown key raises `Config/UndocumentedKey` as a **Warning**, not an Error, naming the nearest
    documented key. It is probably a typo, but the live machine schema is gone and the only recovered
    copy is a 2026-05-17 capture ([D16](../06-decisions/decision-log.md)), so a real customer file may
    legitimately contain keys that are valid but undocumented. Under the default `fail_on: error`
    ([F4](f04-diagnostics.md)) such a file still builds, and the Warning keeps it from being silent.
  - A renamed key raises Stainless's `Config/Deprecated` (Note).
- **Required keys** ([D21](../06-decisions/decision-log-phase-1.md)).
  - Only `organization.name` is required, plus `package_name` for each enabled target.
  - The 2026-05-17 schema capture also required `environments`, `resources` and `readme`. Stainlex fills
    in documented defaults when they are missing and raises a Note, so it never rejects a config
    Stainless accepted ([config reference](../03-stainless-reference/config-reference.md),
    [D16](../06-decisions/decision-log.md)).
- **Hash the config** for `.stats.yml` `config_hash` ([F34](f34-readme-and-repo-scaffolding.md)).
  - The hash is computed over the file bytes as read.
  - It is MD5 over those raw bytes, in 32 hex characters ([D24](../06-decisions/decision-log-phase-1.md)).
- **Load deterministically (P3).**
  - Map order is source order.
  - Environment variables are never interpolated into the config.
  - The parsed config object is immutable once validated.

**Stainless behaviour honoured**
- The Stainless reference example begins with the `yaml-language-server` `$schema` modeline. The machine
  schema at `app.stainless.com/config.schema.json` returned HTTP 522 on every attempt
  ([raw 01](../99-method/raw/01-config-schema.md)); a Wayback capture dated 2026-05-17 was recovered and
  is cited as [S] in the [config reference](../03-stainless-reference/config-reference.md).
- The workspace file: `.stainless/workspace.json` (or legacy `stainless-workspace.json`) with
  `project`, `openapi_spec`, `stainless_config` and `targets.*.output_path`, searched upward. Paths are
  relative to the file. The fallback is `openapi.yml`/`openapi.json` and `*.stainless.yml` in the current
  directory (S14).
- `Config/Deprecated` (Note) and `Config/OpenAPIReferenceInvalid` (Error) are documented codes (S9).
- Reference pages: [config reference](../03-stainless-reference/config-reference.md),
  [platform workflow](../03-stainless-reference/platform-workflow.md).

**Beyond Stainless**
- The schema is bundled and works offline. Stainless's hosted schema is gone.
- Unknown-key warnings with a suggested correction. Stainless's behaviour on unknown keys is
  UNCONFIRMED.

**Out of scope**
- Semantics of individual keys. Each owning feature defines those.
- Upgrading old keys automatically. That is [F46](f46-stainless-migration.md).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S14: https://www.stainless.com/docs/reference/workspace/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- Config reference and modeline: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28
  ([raw 01 §1](../99-method/raw/01-config-schema.md)).

**Acceptance**
1. A real customer `stainless.yml`, unchanged and with its Stainless `$schema` modeline, passes schema
   validation with zero Errors. Every documented key it contains is either honoured or reported by
   `Config/NotYetHonoured` naming its feature.
2. `stainlex build` run from a subdirectory finds `.stainless/workspace.json` two levels up and resolves
   `openapi_spec: ../api/openapi.yml` relative to the workspace file.
3. A misspelled `client_setings:` produces one `Config/UndocumentedKey` Warning at its line, suggesting
   `client_settings`.
4. VS Code with only the YAML extension shows schema completion for `client_settings.opts.*.read_env`.

**M1a status** (2026-11-02, `built`). Every acceptance criterion has a passing test named
`f2-acceptance-N`: 1 on 17 real public configs and the every-key synthetic config (config plan
task 4), 2 at workspace discovery, 3 at the unhonoured-key report, and 4 on the bundled schema, since
the completion itself is the editor's ([M1 design §12](../07-implementation/phase-1/m1-design-v1.md)).
The config plan built the rest of the page: the typed schema (R3), located diagnostics (R13) and the
discovery Warnings and Notes (R14). Two items on this page belong to other features: mapping the
Stainless `$schema` URL to the bundled schema is the language server's ([F44](f44-language-server.md),
phase 3), and the `targets.node` alias lands with [F21](f21-typescript.md) in M2 (R17). The M0 note
below is kept as history.

**M0 status** (2026-10-29, `in-progress`). Rulings R*n* are in
`.superpowers/sdd/m0-foundations-plan-v1/progress.md`, G*n* in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- **Built:** discovery, the workspace file's `openapi_spec`, `stainless_config` and
  `targets.<name>.output_path`, schema validation of the keys M0 honours, `Config/UndocumentedKey`, the
  key-ownership registry and `Config/NotYetHonoured`. The schema checks only the keys M0 models; whether
  any other key is documented is decided by the registry, never by the schema (R3).
- **Located diagnostics, one exception.** An unparsable config, and an unparsable, invalid or
  unreadable workspace file, are a `UserGeneratedFatalError` at the parser's line and column (the start
  of the file when the parser names none), and the run exits `1` (R13, built in M1a). A workspace file
  is read as strict JSON, so a trailing comma is a Fatal even though YAML would accept it. A missing or
  unreadable config, such as a directory, stays the `configFileNotFound` exception (exit `2`).
- **Discovery refuses an overlapping output path.** A `targets.<name>.output_path` that is or contains
  the workspace file's directory, the config, a spec, the current or home directory, or a filesystem
  root is `outputPathOverlap` (exit `2`), so `lint` raises it too (G48). See the M0 contract on
  [F42](f42-stainlex-cli.md).
- **Built in M1a** (R14): `Config/WorkspaceFileShadowed` when `.stainlex/workspace.json` and
  `.stainless/workspace.json` share a directory (the nearer directory wins, so no Warning across
  directories), `Migration/HostedServiceKey` for `project`, `Config/UndocumentedKey` for a
  `generator_version` outside `.stainlex/workspace.json`, and the `Config/DiscoveryStep` Notes under
  `--verbose`. The `targets.node` alias to `typescript` lands with [F21](f21-typescript.md) in M2,
  and the hash is settled by D24.
- **The Error tier** applies when the key would change a target that is both enabled and shipped,
  following "a target stainlex *is* generating" above, not merely any enabled target (R16).
- **`targets.node`** is treated as an unshipped target in M0: a Warning, and the target is skipped.
  Its alias to `typescript`, with `Migration/DeprecatedTarget`, lands with
  [F21](f21-typescript.md) in M2 (R17).

---

**Depends on:** none · **Used by:** every feature that reads config
**Applies:** [P1, P3, P6, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**Status note, 2026-11-07 (M2c task 103).** The M0 treatment of `targets.node` above has been replaced:
`targets.node` is no longer an unshipped target that is skipped with a Warning. It is now read as
`targets.typescript` with `Migration/DeprecatedTarget`, as the [F21](f21-typescript.md) status note of
the same date describes.

<!-- source: 02-spec/f03-editions.md -->

## F3 — Editions and generator pinning

**Area: core · Phase 1 · Stainless parity: full · Generator pinning free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. An **edition** is a dated opt-in to a breaking change in generator defaults. This feature
resolves the top-level edition and each target's edition, then exposes the resulting behaviour switches
to every other stage. It also lets a project pin the exact generator version, so that a build is
reproducible (P3).

**Must do**
- **Resolve two independent editions** (glossary: *edition*):
  - The top-level `edition` governs how the config is interpreted.
  - Each `targets.<lang>.edition` (form `<lang>.<YYYY-MM-DD>`, e.g. `typescript.2025-10-10`) governs one
    target writer.
  - They never cascade. A target with no edition gets that target's **oldest** edition, never the
    top-level one.
- **A missing edition means the oldest**, `2025-10-08`, never the newest (P9).
  - `stainlex init` ([F9](f09-config-bootstrap.md)) writes the newest editions explicitly, so new
    projects start current.
- **An unknown edition is `Config/UnknownEdition` (Error).**
  - The message lists the valid editions for that scope.
  - A target edition with the wrong language prefix is the same Error.
- **Hold the edition registry as data.** There is one table: edition → list of behaviour switches → the
  key that opts out of each switch. Every feature reads a switch through that registry and never
  compares dates itself, so each switch is declared once.
- **Every switch has a per-setting opt-out**, owned by the feature whose behaviour it changes, and the
  opt-out always wins over the edition. The documented opt-outs are:

| Edition | Behaviour switched on | Opt-out | Owner |
|---|---|---|---|
| `2025-10-08` | Original behaviour (the default when `edition` is absent) | — | — |
| `2025-10-10` | No functional change. This was Stainless's default for new projects | — | — |
| `2026-01-30` | Per-endpoint security | `settings.per_endpoint_security: false` | [F11](f11-authentication.md) |
| `2026-02-23` | Union variant names prefer the schema `title` | top-level `prefer_title_over_refnames: false` | [F7](f07-models-and-naming.md) |
| `2026-05-06` | V2 normalizer | `settings.normalizer: v1` | [F7](f07-models-and-naming.md) |
| `typescript.2025-10-08` | Initial TypeScript edition | — | [F21](f21-typescript.md) |
| `typescript.2025-10-10` | Default package manager changes from yarn to pnpm | `targets.typescript.options.package_manager: yarn` | [F21](f21-typescript.md) |
| `python.2025-10-08` | Initial Python edition | — | [F22](f22-python.md) |
| `python.2025-11-20` | Default package manager changes from Rye to uv. This is a prerequisite for PyPI OIDC | `targets.python.options.use_uv: false` | [F22](f22-python.md) |

- **Other target editions:**
  - Editions for Go (e.g. `go.2026-04-15`), Java, Kotlin, Ruby, PHP, C#, Terraform, CLI, OpenAPI and MCP
    exist, but their changes are UNCONFIRMED.
  - They must be recorded on [editions](../03-stainless-reference/editions.md) before the owning target
    ships.
  - Until then, stainlex accepts the edition string and emits a Warning naming the unverified edition.
    It does not reject the edition.
- **Report the resolved editions.**
  - Every build prints the resolved edition per scope and the active switches.
  - The preview diff ([F40](f40-preview-builds-and-ci.md)) shows an edition bump as its own change.
- **Generator pinning.**
  - A project can pin the exact stainlex version. A build under a different version stops with an Error
    before any output is written.
  - The pin lives outside `stainless.yml`, in the workspace file ([F2](f02-config-file.md)), as a
    **stainlex addition**: Stainless had no such key, because its generator version was pinned in the
    hosted Studio. The key is `generator_version` in `.stainlex/workspace.json`, a stainlex addition ([D18](../06-decisions/decision-log.md)).
  - The generator version used is also recorded in the generated commit's trailer, so any SDK commit can
    be traced to the generator that produced it.
- **Stainlex's own future editions** continue the dated scheme and never reuse a date Stainless
  published. Every new edition gets a row in the registry table, on its documentation page, with its
  opt-out.

**Stainless behaviour honoured**
- Five top-level editions, their changes and opt-outs, the oldest-by-default rule and the no-cascade rule
  (S10).
- The placement of `prefer_title_over_refnames` is **top-level**, per S10. This resolves raw 01's
  UNCONFIRMED placement.
- TypeScript editions come from S17. Python editions come from S16.
- `Config/UnknownEdition` is an Error (S9).
- Generator version pinning lived in the Studio Settings tab and was Enterprise-only. It was not a
  `stainless.yml` key ([raw 03 §1](../99-method/raw/03-platform-and-workflow.md)).
- Reference: [editions](../03-stainless-reference/editions.md),
  [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md).

**Beyond Stainless**
- Pinning is free and local (P10, [D6](../06-decisions/decision-log.md)). It also works without a hosted
  Settings page (P8).

**Out of scope**
- What each switch does. That is specified on the owning feature's page.
- Upgrading a project's editions automatically. `stainlex migrate` may suggest it ([F46](f46-stainless-migration.md)).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S10: https://www.stainless.com/docs/reference/editions/, retrieved 2026-10-28.
- S16: https://www.stainless.com/docs/sdks/python/, retrieved 2026-10-28.
- S17: https://www.stainless.com/docs/sdks/typescript/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- Pinning: https://www.stainless.com/docs/enterprise/pin-sdk-versions/, retrieved 2026-10-28.

**Acceptance**
1. A config with `edition: 2026-01-30` and no `targets.typescript.edition` resolves to per-endpoint
   security on, and to TypeScript edition `typescript.2025-10-08`, so yarn is the package manager.
2. `edition: 2026-05-06` plus `settings.normalizer: v1` produces output identical to `edition:
   2026-02-23` for a spec whose names v1 and v2 disagree on.
3. `edition: 2026-13-01` fails with `Config/UnknownEdition` listing the five valid dates.
4. A workspace pinned to version X, built with version Y, stops before writing any file.

**M1a status** (2026-11-02, `in-progress`). Acceptance 2, 3 and 4 pass as tests named
`f3-acceptance-N`, and so does the SDK-model half of acceptance 1 (per-endpoint security on,
`typescript.2025-10-08`). Its output half, yarn written as the package manager, is TypeScript output
that lands with [F21](f21-typescript.md) (config plan ruling F2), so F3 stays `in-progress` until then.

**2026-11-10 (M3 task 234): acceptance 1, output half.** `f3-acceptance-1-output`
(`packages/artefacts/src/services/sdk-edition-package-manager.acceptance.spec.ts`) builds `edition:
2026-01-30` with no `targets.typescript.edition` and checks the written SDK: `scripts/bootstrap` runs
`yarn install`, `scripts/lint` names no `pnpm`, and there is no `pnpm-workspace.yaml`. Yarn is the
`typescript.2025-10-08` default ([F21](f21-typescript.md), Package manager). The `status` is unchanged.

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`, R*n* in
`.superpowers/sdd/m0-foundations-plan-v1/progress.md`.
- **Built:** the edition registry with every edition in the table above (R22), resolution by the oldest
  and no-cascade rules, the opt-outs, and `Config/UnknownEdition`. **M1a (built):** generator pinning
  (`Config/GeneratorVersionMismatch` stops `build` before the SDK model, writing nothing, as a null
  config does, G45) and the `--verbose` resolved-editions Note (`Config/EditionsResolved`). Acceptance 2
  is proven in the model plan, task 17.
- **`package_manager: npm`** also opts out of the pnpm switch: an explicit package manager overrides
  the edition default, though only `yarn` is documented (R21).
- **The Warning for an unverified edition** (`Config/UnverifiedEdition`) is built: the three later Go
  editions are known but their changes are UNCONFIRMED (D38), so using one warns at its key (R22).
- **`settings.normalizer`** accepts only the documented `v1`. Any other value is a
  `Config/SchemaViolation` until a real customer config shows otherwise (R23).
- **A switch no feature honours yet** raises `Config/NotYetHonoured` while it is on, naming its owner:
  pnpm [F21](f21-typescript.md) (G11, G43, G49). F11 honours per-endpoint security (M2a protocol tasks
  42 and 43, 2026-11-07). F7 honours union variant names (M1a task 15) and the V2 normalizer (M1a task 17). While V2 is on, one
  `Config/NormalizerV2Unverified` Warning at the edition key says undocumented differences may remain;
  it replaces G49's Error for that switch (D34). Acceptance 2 passes: `edition: 2026-05-06` with
  `settings.normalizer: v1` writes the same files as `2026-02-23`, apart from `.stats.yml`'s
  `config_hash`, which is the MD5 of a different config file.
  - It is an **Error** when the switch's target is being generated, following F2's tiers (G49), and a
    **Note** when it is not, because no generated output changes (G51).
  - The finding sits on the opt-out key when the config writes it, and otherwise on the edition key.
  - So a config on `edition: 2026-01-30` or later, or on `typescript.2025-10-10`, makes `build` exit
    `1` until each switch is opted out, rather than building output that silently ignores the
    edition.

---

**Depends on:** [F2](f02-config-file.md), [F4](f04-diagnostics.md)
**Applies:** [P3, P9, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 4 pass: `f3-acceptance-1` and `-3` (`edition.service.spec.ts`), `-2` (`normalizer.acceptance.spec.ts`), `-4` (`core.module.spec.ts`) and the output half `f3-acceptance-1-output` (task 234). Nothing the page owns is open.

**2026-11-13 (M6b task 580): the `pythonUv` switch.** The registry table's `python.2025-11-20` row (Rye to uv) is now the edition switch `pythonUv`, owned by [F22](f22-python.md): `EditionService.isSwitchOn(pythonUv, ...)` is true on `python.2025-11-20` or later unless `targets.python.options.use_uv: false` opts out. The SDK model resolves `IPythonTargetModel.useUv` from the config value, else from the switch, and [F39](f39-publishing.md) reads that: PyPI trusted publishing (`auth_method: oidc`) on an SDK that does not use uv raises `Publish/OidcRequiresUv`. The switch is honoured, so it raises no `Config/NotYetHonoured`.

<!-- source: 02-spec/f04-diagnostics.md -->

## F4 — Diagnostics

**Area: core · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. A **diagnostic** is a coded finding about the spec, the config or the build. This feature
defines the diagnostic object, how every stage reports one, how a user suppresses one, and how a build
decides to fail. The CLI ([F42](f42-stainlex-cli.md)), the Studio ([F43](f43-studio.md)) and the language
server ([F44](f44-language-server.md)) all show the same diagnostics, produced by this one mechanism (P8).

**Must do**
- **One diagnostic shape.** Each diagnostic carries:
  - `code`: `Category/Name`, e.g. `Endpoint/NotConfigured`.
  - `severity`.
  - `message`: one sentence, in the user's terms.
  - `location`: one or more of a spec location and a config location. A spec location is a file, line,
    column and JSON pointer, taken from [F1](f01-openapi-ingestion.md). A config location is a file,
    line, column and key path.
  - `target`: the language, when the finding applies to one target only.
  - `fix`: a suggested edit, and where possible a machine-applicable patch.
- **Four severities**, in decreasing order:
  - **Fatal**: stops the run, and nothing is written.
  - **Error**: Stainless's guidance is to resolve it before a 0.0.1 release.
  - **Warning**: resolve before 1.0.0.
  - **Note**: investigate before 1.0.0.
- **Stable codes.**
  - Every Stainless code is kept with its spelling and severity, so a `diagnostics.ignored` entry
    written for Stainless still matches.
  - Stainless's Misc codes (`OpenAPISpecFatalError`, `NoHTTPMethodFound`, `FormatterCommandError`,
    `LinterCommandError`, `TestCommandError`) have no category prefix, and keep that spelling.
  - Stainlex-only codes always use the `Category/Name` form. Every one of them is listed in
    [Stainlex-only codes](#stainlex-only-codes) below; the
    [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md) lists only Stainless's own.
  - A code, once published, is never renamed or reused.
- **Suppression only by explicit entry (P6).**
  - `diagnostics.ignored.<Code>: true` silences every instance of that code.
  - A list form silences specific instances. Each entry is `{location, reason}` or `{target, reason}`.
  - Stainlex requires a `reason` on list entries and warns when one is missing. Whether Stainless required
    it is UNCONFIRMED.
  - A plain-string entry is Stainless's documented shorthand and cannot carry a reason, so only an object
    entry without `reason` is warned about (D38: whether Stainless requires a reason is UNCONFIRMED).
  - An entry naming both `location` and `target` suppresses only a diagnostic matching both.
  - Fatal diagnostics cannot be suppressed.
  - A suppression that matches nothing is a Note, so stale ignores are surfaced.
  - The `location` format inside `ignored` is UNCONFIRMED: Stainless messages mention `oas_path` and
    `config_path` (S9). Stainlex accepts a JSON pointer into the spec, a config key path, or an
    `<verb> <path>` endpoint string. The [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md)
    must confirm the Stainless form.
- **`fail_on` threshold.**
  - The run exits non-zero when any unsuppressed diagnostic is at or above the threshold.
  - The threshold is `never`, `note`, `warning`, `error` or `fatal`, and the default is `error`, as in the
    Stainless GitHub Action.
  - It is a CLI flag and a CI-action input ([F40](f40-preview-builds-and-ci.md)), not a `stainless.yml`
    key.
- **Collect, don't stop.**
  - Every stage reports all its findings, then the run continues unless one of them is Fatal.
  - Output order is deterministic: by severity, then file, line and code (P3).
- **Machine-readable output.**
  - `--format json` emits the diagnostic list.
  - The same JSON is what the language server and Studio consume.
- **Nothing falls back silently (P6).**
  - Whenever a stage substitutes a default, renames something or skips something, it must emit a
    diagnostic.
  - Examples from the Stainless catalogue: `Name/Collision` (Warning), `Schema/CannotInferName` (Warning)
    and `Endpoint/NotConfigured` (Note).
- **Unhonoured keys.** A documented key that stainlex parses but does not yet honour is a diagnostic
  (`Config/NotYetHonoured`), never a silent drop (P1; [F2](f02-config-file.md)).

**Stainless behaviour honoured**
- The four severities and their release guidance (S9).
- 37 categories plus the Misc fatals (S9). A few of the codes that F1–F19 depend on:

| Code | Severity | Meaning |
|---|---|---|
| `Endpoint/NotConfigured` | Note | An endpoint is in the spec but not in the config, so it is skipped |
| `Endpoint/BothSpecifiedAndUnspecified` | Error | An endpoint is in both `resources` and `unspecified_endpoints` |
| `Model/Recommended` | Note | A schema should be declared as a model |
| `Method/PaginatedWithoutMatchingScheme` | Warning | No pagination scheme matches, so pagination is skipped |
| `Transform/Failed` | Error | A transform step failed |
| `OpenAPISpecFatalError` | Fatal | The spec cannot be parsed |

- `diagnostics.ignored` maps a code to `true` or to a list of `{location|target, reason}` (S3).
- The Action's `fail_on` takes `never`, `note`, `warning`, `error` or `fatal`, default `error`
  ([raw 03 §2](../99-method/raw/03-platform-and-workflow.md)).
- Studio showed details and a fix for each diagnostic. The language server offered quick fixes and an
  "ignore warning" action ([raw 03 §1](../99-method/raw/03-platform-and-workflow.md)).
- Reference: [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md).

**Beyond Stainless**
- Diagnostics include machine-applicable fix patches.
- Unmatched ignores are reported.
- A reason is required on instance-level ignores.

#### Stainlex-only codes

These codes do not exist in Stainless. They are the complete set used anywhere in this wiki; a new one is
added here before any page uses it. Each is suppressible through `diagnostics.ignored` like a Stainless
code, except at Fatal severity.

| Code | Severity | Raised when | Specified on |
|---|---|---|---|
| `Config/NotYetHonoured` | Warning if it enables a target not yet shipped (target skipped); Error if it changes a generated target's output; Note otherwise | A documented key's owning feature has not shipped | [F2](f02-config-file.md), [key mapping](../04-migration/key-mapping.md) |
| `Config/KeyNotApplicable` | Error; **Warning** for a client option's `send_as_body_param` that some methods cannot apply (dated note below) | A config key is written where it can never apply, so it is ignored: `to` on an `http` method, `endpoint` on an alias method, or a resource key `$client` or `$shared` cannot hold ([D49](../06-decisions/decision-log-phase-1.md), ruling M45) | [F6](f06-resources-and-methods.md) |
| `Config/DiscoveryStep` | Note | `--verbose` is on and a discovery step found the config file; it names the step and the workspace-relative path | [F2](f02-config-file.md) |
| `Config/UndocumentedKey` | Warning; **Error** for an unknown target name ([D18](../06-decisions/decision-log.md)) | A config key or `x-stainless-*` extension appears in no documented Stainless source | [F2](f02-config-file.md), [compatibility mode](../04-migration/compatibility-mode.md) |
| `Config/WorkspaceFileShadowed` | Warning | `.stainlex/workspace.json` and `.stainless/workspace.json` sit in the same directory, so the `.stainlex` one wins | [F2](f02-config-file.md), [compatibility mode](../04-migration/compatibility-mode.md) |
| `Migration/AmbiguousConfigFile` | Fatal | More than one candidate config file is found | [F2](f02-config-file.md), [compatibility mode](../04-migration/compatibility-mode.md) |
| `Migration/AmbiguousPlacement` | Note | A key with an ambiguous documented placement is read at one of its candidate locations | [key mapping](../04-migration/key-mapping.md) |
| `Migration/DeprecatedTarget` | Warning; Fatal if `targets.typescript` is also present | `targets.node` is present | [F21](f21-typescript.md), [compatibility mode](../04-migration/compatibility-mode.md) |
| `Migration/HostedServiceKey` | Note | A key tied to a hosted Stainless service is given its local meaning; the F40 action inputs `stainless_api_key`, `org` and `project` raise it too, one Note each (M6 task 550, 2026-11-11) | [key mapping](../04-migration/key-mapping.md) |
| `Adoption/NotStainlessLayout` | Fatal | No `generated` branch, or no integrated branch | [repo adoption](../04-migration/repo-adoption.md) |
| `Adoption/ForeignGenerator` | Fatal | Another generator's markers are present | [repo adoption](../04-migration/repo-adoption.md) |
| `Adoption/StainlessBotActive` | Error | `generated` moved after the freeze, or the Stainless App still has write access | [repo adoption](../04-migration/repo-adoption.md) |
| `Adoption/GeneratedNotIntegrated` | Fatal | Generated commits have not reached the integrated branch | [repo adoption](../04-migration/repo-adoption.md) |
| `Adoption/InputsUnpinned` | Error | The spec and config of the last Stainless build cannot be established | [repo adoption](../04-migration/repo-adoption.md) |
| `Adoption/InputHashMismatch` | Error | A `.stats.yml` hash or endpoint count disagrees with the pinned inputs | [repo adoption](../04-migration/repo-adoption.md) |
| `Adoption/PublicSurfaceDrift` | Error | Generator drift touches the public surface | [repo adoption](../04-migration/repo-adoption.md) |
| `Adoption/CustomCodeChanged` | Fatal | The custom-code invariant does not hold | [repo adoption](../04-migration/repo-adoption.md) |
| `Adoption/StaleReleasePr` | Warning | The open release PR is more than 60 days old | [repo adoption](../04-migration/repo-adoption.md) |
| `Parity/PublicSurfaceChanged` | Error | One public-surface item differs from the baseline | [output parity](../04-migration/output-parity.md) |
| `Parity/BaselineMissing` | Error | The parity baseline cannot be found | [output parity](../04-migration/output-parity.md) |
| `OAS/Swagger2Upgraded` | Note | A Swagger 2.0 document is upgraded to OpenAPI 3.0 in-process | [F1](f01-openapi-ingestion.md) |
| `OAS/DuplicateOperation` | Fatal | Two combined root specs define the same `method + path` | [F1](f01-openapi-ingestion.md) |
| `OAS/ConflictingComponent` | Error | Two combined root specs define one component name with different content | [F1](f01-openapi-ingestion.md) |
| `OAS/DuplicateKey` | Error | A mapping key appears twice in the spec | [F1](f01-openapi-ingestion.md) |
| `OAS/ExtensionMisplaced` | Warning | An `x-stainless-*` extension sits outside its documented placement | [F8](f08-openapi-extensions.md) |
| `OAS/ExtensionShapeInvalid` | Warning | A catalogued extension's value has the wrong JSON kind and its owner has no code of its own for it; the extension is ignored | [F8](f08-openapi-extensions.md) |
| `OAS/ExtensionOverriddenByConfig` | Note | The config and an `x-stainless-*` extension configure the same thing and no documented code covers it (for example `x-stainless-auth` in `security_schemes` and in `components.securitySchemes`); the config wins | [F8](f08-openapi-extensions.md) |
| `Unsupported/EmptyAdditionalProperties` | Warning | A schema uses `additionalProperties: {}` | [F1](f01-openapi-ingestion.md) |
| `Unsupported/PropertyNames` | Warning | A schema uses `propertyNames` | [F1](f01-openapi-ingestion.md) |
| `Unsupported/NotKeyword` | Warning | A schema uses a `not` other than `{required: [...]}` or an `anyOf` of such sets, the forms generated test values honour (T6, 2026-11-05; `anyOf` form added 2026-11-06) | [F35](f35-tests-and-mock-server.md) |
| `Schema/SiblingKeywordNotApplied` | Warning | A keyword beside a lone `allOf` entry is one the entry's type cannot take: a `pattern` or `format` beside an entry with a different one, or a scalar keyword beside a declared model or shared type (T2, 2026-11-05) | [F7](f07-models-and-naming.md) |
| `Schema/KeywordIgnoredForType` | Warning | A schema keyword cannot apply to the schema's declared `type`, so it is ignored and the schema follows `type`; the message names the keyword and the type. Raised for `properties` or `additionalProperties` beside `type: string` (T18, 2026-11-06). Stainlex-only: Stainless's handling is UNCONFIRMED | [F7](f07-models-and-naming.md) |
| `Schema/NormalizerV1Difference` | Warning | Normalizer V1 is on and one of its documented bugs changes the output at this schema; V2 would not ([D42](../06-decisions/decision-log-phase-1.md)) | [F7](f07-models-and-naming.md) |
| `Config/SchemaViolation` | Error | A config value fails the bundled JSON schema | [F2](f02-config-file.md) |
| `Config/DuplicateKey` | Error | A mapping key appears twice in the config | [F2](f02-config-file.md) |
| `Config/DefaultApplied` | Note | A missing `environments`, `resources` or `readme` is filled with its documented default ([D21](../06-decisions/decision-log-phase-1.md)) | [F2](f02-config-file.md) |
| `Config/IgnoreWithoutReason` | Warning | A list-form `diagnostics.ignored` entry has no `reason` | [F4](f04-diagnostics.md) |
| `Config/UnusedIgnore` | Note | A `diagnostics.ignored` entry matches nothing | [F4](f04-diagnostics.md) |
| `Config/FatalNotSuppressible` | Error | A `diagnostics.ignored` entry names a Fatal code | [F4](f04-diagnostics.md) |
| `Config/UnverifiedEdition` | Warning | An edition whose changes stainlex has no verified source for is used (UNCONFIRMED, D38) | [F3](f03-editions.md) |
| `Config/GeneratorVersionMismatch` | Error | The running generator differs from the pinned `generator_version` | [F3](f03-editions.md) |
| `Config/EditionsResolved` | Note | `--verbose` is on; it lists the edition of each scope and the switches that are on | [F3](f03-editions.md) |
| `Config/NormalizerV2Unverified` | Warning | The V2 normalizer is on: stainlex implements every documented V1/V2 difference, but undocumented ones may remain ([D34](../06-decisions/decision-log-phase-1.md)) | [F7](f07-models-and-naming.md) |
| `Config/TargetDependencyMissing` | Error | `terraform` or `cli` is enabled without `go`, or `sql` without `python` | [F20](f20-target-contract.md) |
| `Config/InvalidDuration` | Error | A timeout is neither milliseconds nor ISO 8601 | [F12](f12-retries-timeouts-idempotency.md) |
| `Config/MockServerSubstituted` | Note | `settings.mock_server: steady` runs upstream Prism instead ([D11](../06-decisions/decision-log.md)) | [F35](f35-tests-and-mock-server.md) |
| `Transform/MissingCommand` | Error | An `openapi.transforms` entry has no `command` | [F5](f05-openapi-transforms.md) |
| `Streaming/NoYieldHandler` | Warning | A `streaming.on_event` list has no `yield` handler | [F14](f14-streaming-and-websockets.md) |
| `Resource/SharedHasMethod` | Error | A method is declared under `$shared`, which holds models only; it is not generated (ruling M39) | [F6](f06-resources-and-methods.md) |
| `Method/AliasTargetInvalid` | Error | An alias method's `to` is missing, or names a method that is not an `http` method of the same resource | [F6](f06-resources-and-methods.md) |
| `Method/FormUrlEncodedBody` | Note | A form-urlencoded body is encoded with the query rules | [F15](f15-file-uploads.md) |
| `TypeScript/NpmPackageManager` | Note | `package_manager: npm` is used | [F21](f21-typescript.md) |
| `ReadmeExample/TypeCheckFailed` | Error | A generated README example fails to type-check | [F34](f34-readme-and-repo-scaffolding.md) |
| `ReadmeExample/EndpointNotConfigured` | Error | A README example's `endpoint` is not `"<verb> <path>"` of a configured method, or calls one a generated target leaves out (naming that target), so the README has no example call (rulings M70, M71) | [F34](f34-readme-and-repo-scaffolding.md) |
| `Unsupported/NotYetWritten` | Error | A generated target's writer cannot write a shape of the SDK model yet; it names the `target` and the feature and milestone that write it, and that target is not built (ruling M70) | [F20](f20-target-contract.md) |
| `Unsupported/ConstantNotEmitted` | Note | A target does not emit a `constants.package` value; its writer names the value in `ITargetInspection.unemittedConstants` and core raises one Note per value, at its config key (ruling M70; M5c task 498). No shipped target lacks them: TypeScript emits every one | [F7](f07-models-and-naming.md) |
| `Unsupported/BehaviourNotWritten` | Warning | A writer does not write a behaviour yet, such as an artefact its language profile does not provide or a client behaviour a preview writer leaves out; in practice only preview writers raise it, though core raises it for any writer whose profile omits an artefact; it names the `target`, the behaviour and the feature and milestone that write it, and the target is still built (ruling ON-25; M4 task 325). A writer moves to shipped only with none on its acceptance fixtures | [F20](f20-target-contract.md) |
| `Method/RequestBodyWithoutContent` | Error | An operation's `requestBody` has no `content`, or an empty one, so the method has no body (ruling M70) | [F6](f06-resources-and-methods.md) |
| `Response/OnlyDefaultResponse` | Error | An operation declares only a `default` response, so it has no success response to type (UNCONFIRMED, D38; ruling M70) | [F6](f06-resources-and-methods.md) |
| `Parameter/StyleNotHonoured` | Warning | A parameter's `style`, `explode` or `allowReserved` differs from what the SDK sends, so the SDK sends its own encoding; it is located at the key and says what is sent instead. Stainlex-only: whether Stainless reads `style` is UNCONFIRMED ([Q22](../06-decisions/open-questions.md), M1b task 38) | [F19](f19-serialisation-and-presence.md) |
| `Build/TestsSkipped` | Note | `stainlex build --skip-tests` skipped a target's test step, so its SDK's tests were not run; one per target built, naming the target. The lint step (the type-check) still ran. Stainlex-only: Stainless has no such flag (2026-11-05) | [F42](f42-stainlex-cli.md) |
| `Test/ValueOmitted` | Warning | A generated endpoint test has a value with no valid derivation, so the nearest optional property or parameter holding it is left out of the test with optional params, or, when every holder is required, the test is generated as skipped with the reason; one per left-out entry or skipped test, naming it. Stainlex-only: the rule is UNCONFIRMED against Stainless (ruling T11, 2026-11-05) | [F35](f35-tests-and-mock-server.md) |
| `Toolchain/NotFound` | Error | A check or conformance step needs an external toolchain (Python, uv or Go) that is neither named by its `STAINLEX_TOOLCHAIN_*` variable nor on `PATH`; the message names the tool and an install hint (uv from astral.sh, Go from go.dev, Python through `uv python install`). Stainlex-only (M4 task 313, 2026-11-10) | [F20](f20-target-contract.md) |
| `Go/ModulePathConflict` | Error | `targets.go.module_path` and `targets.go.options.go_module_path_override` are both set to different values; the message names both keys. Stainlex-only: Stainless documents the override but no such check (UNCONFIRMED); the rule is F23 acceptance 5 (M5b task 443) | [F23](f23-go.md) |
| `Conformance/ExceptionNowPasses` | Error | A conformance scenario with a `targetExceptions` entry for the target being run passes for that target, so the stale exception fails the run; it is reported in the scenario's failures, not in a build. Stainlex-only (M5 design §3.4, task 401, 2026-11-13) | [F20](f20-target-contract.md) |
| `Go/ConflictingSurfaceOptions` | Error | `targets.go.options.enable_v2` and `targets.go.options.code_style` name different Go surfaces: `enable_v2: true` with `code_style: v1`, or `enable_v2: false` with `code_style: v2`; the message names both keys and values. Stainlex-only: the config reference states what `enable_v2` does but no effect of `code_style` (UNCONFIRMED), so the rule is a literal reading of the two names (M5b task 444) | [F23](f23-go.md) |
| `Breaking/SurfaceChanged` | Error | A surface change is classified breaking; names the old and new symbol, the target and, if known, the config key. Stainlex-only (M6 task 530, 2026-11-10) | [F41](f41-breaking-change-detection.md) |
| `Breaking/BaselineTestFailed` | Error | A baseline public-API test fails the type check against the new output; names the test and symbol. Stainlex-only (M6 task 530, 2026-11-10) | [F41](f41-breaking-change-detection.md) |
| `Breaking/BaselineMissing` | Note | Detection is on but there is no baseline tag or release branch, so it is skipped (a new SDK). Stainlex-only (M6 task 530, 2026-11-10) | [F41](f41-breaking-change-detection.md) |
| `Breaking/SurfaceUnreadable` | Error | A reader cannot parse a file, so that target's result is incomplete. Stainlex-only (M6 task 530, 2026-11-10) | [F41](f41-breaking-change-detection.md) |
| `Migration/ExportIncomplete` | Error, Warning | `migrate --check-export` finds an item missing from a Stainless export: Error for a missing X1, X2, X6, X7 or X12 item, Warning for X3 and X5 (checklist: M7 design appendix §B). Stainlex-only (M7 task 601, ON-13 item 9, 2026-11-10) | [repo adoption](../04-migration/repo-adoption.md) |
| `Adoption/HostedReferenceInCustomCode` | Error | A file outside the generated tree names a hosted Stainless identifier, which adoption may not rewrite; the message gives the file and line. Stainlex-only (M7 task 601, ON-13 item 9, 2026-11-10) | [repo adoption](../04-migration/repo-adoption.md) |
| `Repo/KeepFileKept` | Note | Generation would have deleted or overwritten a `keep_files` or `examples/` path, so it was carried forward from `generated`'s previous tree; names the path. Stainlex-only (M6 task 550, 2026-11-11) | [F37](f37-custom-code-preservation.md) |
| `Repo/SemanticMergeApplied` | Note | A conflicted file was resolved by the AST merge; names the file and its declarations. Stainlex-only (M6 task 550, 2026-11-11) | [F37](f37-custom-code-preservation.md) |
| `Repo/ConflictPrOpened` | Warning | The cherry-pick and the AST merge both failed, so a conflict PR is open; names the files. Stainlex-only (M6 task 550, 2026-11-11) | [F37](f37-custom-code-preservation.md) |
| `Repo/IntegrationPaused` | Note | A conflict PR is open, so this build reached `generated` only and is queued. Stainlex-only (M6 task 550, 2026-11-11) | [F37](f37-custom-code-preservation.md) |
| `Repo/IntegratedBranchStarted` | Note | The integrated branch did not exist, so the first `build --integrate` started it at the new `generated` commit and integrated nothing (no custom code yet); names the branch. Stainlex-only (M6 task 564, ON-42, 2026-11-13) | [F37](f37-custom-code-preservation.md) |
| `Repo/ConflictPrCloseDeferred` | Note | A merged conflict PR is integrated, but the build ran without `--push`, so the review's branches and its local record are kept; a `--push` run closes it. Stainlex-only (M6 task 564, ON-45, 2026-11-13) | [F37](f37-custom-code-preservation.md) |
| `Repo/IntegratedBranchHeldBack` | Note | A paused `--push` build left commits of the integrated branch unpushed: while a conflict PR is open, only the build that closes it pushes the integrated branch, after the custom-code check passes. Stainlex-only (M6 task 564, ON-51, ON-52, 2026-11-13) | [F37](f37-custom-code-preservation.md) |
| `Repo/CustomCodeChanged` | Fatal | The custom-code interdiff is not empty; the local refs are reset and nothing is pushed. Distinct from `Adoption/CustomCodeChanged`, which adoption raises. Stainlex-only (M6 task 550, 2026-11-11) | [F37](f37-custom-code-preservation.md) |
| `Repo/PushRejected` | Error | A fast-forward push was rejected three times; nothing was forced. Stainlex-only (M6 task 550, 2026-11-11) | [F37](f37-custom-code-preservation.md) |
| `Repo/ConfigBranchRecordUnreadable` | Warning | A commit the parent reaches carries a `Stainlex-Config-Branch-Commit` record with no value, even with its continuation lines joined; it names no config branch, so it blocks no merge and is ignored. The message names the commit. Stainlex-only (M6 task 569, ON-64, 2026-11-14) | [F37](f37-custom-code-preservation.md) |
| `Release/UnsupportedOption` | Error | `release-please-config.json` uses a field stainlex does not implement; names the field. Stainlex-only (M6 task 550, 2026-11-11) | [F38](f38-versioning-and-release.md) |
| `Release/ExtraFileNotUpdated` | Warning | An `extra-files` entry was left unchanged because release-please would leave it unchanged: no `x-release-please-version` line or block in it, or no version number in the string at `$.version`; names the file. Stainlex-only (M6b task 572, 2026-11-13) | [F38](f38-versioning-and-release.md) |
| `Release/TitleVersionInvalid` | Error | The edited release PR title is not `release: <semver>` above the current version; the computed version is kept. Stainlex-only (M6 task 550, 2026-11-11) | [F38](f38-versioning-and-release.md) |
| `Publish/OidcRequiresUv` | Error | PyPI OIDC is asked for on an SDK that does not use uv. Stainlex-only (M6 task 550, 2026-11-11) | [F39](f39-publishing.md) |
| `Action/ForkPreviewReadOnly` | Note | A fork PR's preview ran without write tokens, so it produced artefacts only and no branches. Stainlex-only (M6 task 550, 2026-11-11) | [F40](f40-preview-builds-and-ci.md) |
| `Action/CommitMessageUnreadable` | Warning | `merge` cannot parse an edited commit-message block, so the computed message is used. Stainlex-only (M6 task 550, 2026-11-11) | [F40](f40-preview-builds-and-ci.md) |
| `Action/GuessConfigWithoutAssist` | Note | `guess_config` is set and the assist plugin is off, so `stainlex init` drafted the config. Stainlex-only (M6 task 550, 2026-11-11) | [F40](f40-preview-builds-and-ci.md) |

**Out of scope**
- The meaning of each individual code. Each code is specified by the feature that raises it.
- Severity overrides. A user cannot promote a Note to an Error in config, except through `fail_on`.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- `fail_on`: https://github.com/stainless-api/upload-openapi-spec-action, retrieved 2026-10-28.

**Acceptance**
1. A config with `diagnostics: { ignored: { Model/Recommended: true } }` copied from a Stainless project
   suppresses exactly those Notes, and no others.
2. A list-form ignore with a `location` that no longer matches produces one Note naming the stale entry.
3. With `--fail-on warning`, a build with one unsuppressed Warning exits non-zero and still writes its
   output. With the default threshold, the same build exits zero.
4. `--format json` output for the same inputs is byte-identical across two runs.
5. An attempt to ignore `OpenAPISpecFatalError` is itself an Error.

**Note, 2026-11-07 (M2a × M2b integration fix-ups, ruling N6).** `Config/KeyNotApplicable` may also be
raised as a **Warning**, at a client option's `send_as_body_param`, when some written method sends its
body whole as binary or text: that body is not an object, so the option is never sent there (P1). The
key still applies to every other method, so the run is not failed, which an Error would do. The code is
D49's; the Warning severity is stainlex's own choice and awaits the user's confirmation
([F10](f10-client-and-environments.md) note of the same date).

**Note, 2026-11-11 (M6 task 550, the M6b diagnostics).** The `Repo/*` (F37), `Release/*` (F38), `Publish/*` (F39) and `Action/*` (F40) rows above are the codes M6b raises; each is Stainlex-only, with the wording and severities fixed in the [M6 design](../07-implementation/phase-2/m6-design-v1.md). `Migration/HostedServiceKey` now also covers the F40 action inputs.

**Note, 2026-11-10 (M3 task 231, D86: the machine-applicable patch).** The gap named in the M1a status
below is built, minimally. Stainlex-only (Beyond Stainless): Stainless documents no patch format (it
names only the language server's quick fixes, [raw 03 §1](../99-method/raw/03-platform-and-workflow.md)),
so the shape is stainlex's own and is never claimed as parity. Names are provisional, pending the
user's confirmation.
- **Shape.** Beside `fix` (unchanged, the human text), a diagnostic carries `patch`: `null`, or
  `{ operations }`, each operation `{ kind, keyPath, value }`. `kind` is `set` (write `value`, adding
  the key when absent) or `remove` (delete the key); `keyPath` uses the config location's key-path
  syntax; `value` is the empty mapping `{}` for a `set` and `null` for a `remove`, the only values any
  fix writes so far. A patch edits the file of the diagnostic's config location, so only a diagnostic
  with one carries a patch. Every operation is idempotent. In `--format json` the key is always printed
  and is additive within result schema v1 ([F42](f42-stainlex-cli.md) note of the same date).
- **Filled only where the edit is mechanical.** Two codes so far: `Config/DefaultApplied` (`set` the
  section to `{}`) and `Config/FatalNotSuppressible` (`remove` the `diagnostics.ignored` entry). Every
  other code prints `"patch": null`. Renames and moves (`Config/Deprecated`, `Migration/DeprecatedTarget`,
  a single-candidate `Did you mean X?`) and spec-file edits need an operation beyond `set` and `remove`,
  and are left for later.
- **Applying.** A plain run applies no patch. `stainlex lint --fix` ([F42](f42-stainlex-cli.md), M5c task 502)
  applies every patch to the config and lints again; the language server
  ([F44](f44-language-server.md), phase 3) and the tests apply one through the config package, which
  edits through the `yaml` document model so comments and key order survive. The printer still
  normalises some formatting away from the edit (a multi-line flow mapping is joined onto one line,
  a flow sequence gains inner spaces, some blank lines between sections go): 11 of the repository's 94
  config files are affected this way; the rest round-trip byte for byte.
- **Acceptance 6** (proposed). For each code that carries a patch, applying it to the config and
  linting again removes exactly that finding and leaves every other diagnostic and every other line of
  the config unchanged: `f4-acceptance-6` in `packages/core/src/fix-patch.acceptance.spec.ts`. With it,
  every F4 criterion passes and the row is ready to flip to `built` at the M3 close.

**Note, 2026-11-10 (M3 task 231 fix round, ruling OM-5).** In `--format json`, `patch` is printed only
when the diagnostic has one, and the result schema moves to version `2` instead of staying additive
within v1 ([F42](f42-stainlex-cli.md) note of the same date). Removing a key repeated in its mapping
removes every copy. Acceptance 6 also covers removing the only `diagnostics.ignored` entry (it leaves
`ignored: {}`, which raises nothing), and compares every other diagnostic's message and fix too.

**M1a status** (2026-11-02, `in-progress`). Every acceptance criterion passes as a test named
`f4-acceptance-N`: config plan task 5 built the ignore rules (the three `location` forms, stale-ignore
Notes, refusing to ignore a Fatal), and task 1 the catalogue generated from this page. F4 stays
`in-progress` for one gap in a Must-do it owns (ruling M74): today a `fix` is only a suggested
edit; the machine-applicable patch is unbuilt (Must do, Beyond Stainless). `ReadmeExample/TypeCheckFailed` is
[F34](f34-readme-and-repo-scaffolding.md)'s, below.

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`, R*n* in
`.superpowers/sdd/m0-foundations-plan-v1/progress.md`.
- **Built:** `IDiagnostic`, the collector and its ordering, the JSON form, `--fail-on`, and a catalogue
  of the codes M0 raises. Ignore rules landed in M1a (above). `fail_on` is CLI-only and never a config key ([D39](../06-decisions/decision-log-phase-1.md)).
- **Added to the M0 catalogue:** `OAS/DuplicateKey` (R24) and Stainless's `OAS/NotValid` (R25), both
  Error (`OAS/NotValid` is a Warning for a missing `info.version` alone,
  [D28](../06-decisions/decision-log-phase-1.md)), owned by [F1](f01-openapi-ingestion.md). `Security/SchemeNotFound` (Error,
  [F11](f11-authentication.md)) is raised from M0 for a `client_settings.opts.*.auth.security_scheme`
  naming no scheme in the spec (G44).
- **Deviation (closed in M2c task 133b, 2026-11-08).** M0 did not type-check the README example, so
  it never raised `ReadmeExample/TypeCheckFailed`; the build now type-checks each README block and
  raises it per failing block ([F34](f34-readme-and-repo-scaffolding.md)). Since M1a (G47-I3) the SDK model resolves the example, so `lint`
  and `build` both report one that does not fit: `ReadmeExample/EndpointNotConfigured` (Error),
  `ReadmeExample/UnknownProperty` and `ReadmeExample/MissingParam` (Notes). The M0 exception
  `invalidReadmeExample` is gone.

---

**Depends on:** [F2](f02-config-file.md) · **Used by:** every stage
**Applies:** [P1, P3, P6](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 6 pass (`f4-acceptance-1` to `-6`; `-6` is `fix-patch.acceptance.spec.ts`, task 231 and its fix round, ruling OM-4 and OM-5). The minimal machine-applicable patch is the whole of what D86 asked of F4. Renames, moves, any-JSON values, spec-file edits and a `--fix` flag are not phase 1 (OM-4: phase 2, F42 and F44).

**Note, 2026-11-11 (M6 task 543, acknowledging a break; stainlex-own, UNCONFIRMED against Stainless).** A diagnostic's location gains a third part, `surface`, `{ target, symbol }` or `null` like its siblings. `Breaking/SurfaceChanged` and its siblings fill it. The JSON result schema moves to version 3, because the closed v2 diagnostic schema refuses the new key. A break is acknowledged with no new config key: a `diagnostics.ignored.Breaking/SurfaceChanged` entry whose `location` reads `<target>:<symbol>`, for example `typescript:Client.messages.create`, with a `reason` that the rule keeps (`ISuppressionRule.reason`) so the acknowledged break can be reported with it ([F41](f41-breaking-change-detection.md) acceptance 5). The form is told from a spec pointer (it starts with `/`) and a config key path (a quoted token puts a dot or quote before any colon). The symbol must be the owner path the surface reader reports and the surface diff names, compared exactly, with no ancestor matching. An entry keyed on an alias path of the same symbol therefore matches nothing and is reported as `Config/UnusedIgnore`, as is an entry left unmatched once the baseline moves.

<!-- source: 02-spec/f05-openapi-transforms.md -->

## F5 — OpenAPI transforms

**Area: core · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. A **transform** is an ordered edit to the OpenAPI spec, declared in `openapi.transforms`. It
lets an SDK owner fix or reshape a spec they cannot change at the source. For example, they can hide an
internal field, rename a property, or add a missing `discriminator`. Transforms run after
[ingestion (F1)](f01-openapi-ingestion.md) and before [normalisation (F7)](f07-models-and-naming.md), so
every later stage sees only the transformed spec.

**Must do**
- **Run every entry in declared order.**
  - Each entry is `{command, reason, args}`.
  - Every entry sees the output of the previous one.
  - All values are deep-cloned, so no two nodes share identity after a transform.
- **Support exactly the six Stainless commands, with their arguments:**

| Command | Args | Semantics |
|---|---|---|
| `update` | `target`, `value`, optional `template` | Replace the value at existing paths. With `template: true`, `value` is a string containing `{{value}}`, which is substituted with each target's current string value. Fails if a path does not exist |
| `append` | `target`, `value` | Push items onto arrays, or add properties to objects. Fails if an added object property already exists, in which case use `merge` instead |
| `merge` | `target`, `value` (object) | Deep-merge into each target object. Existing properties are overwritten and nested objects are merged recursively |
| `remove` | `target`, optional `keys` | Delete the matched nodes, or only the listed keys of matched objects. Array items are removed in descending index order |
| `copy` | `from`, `to` (string or list) | `from` must match exactly one node. A destination is created if its parent exists. Cannot create array indices |
| `move` | `from`, `to` | `from` must match exactly one node. If both are under the same parent, the key is renamed. Otherwise the node is copied and the source removed |

- **Targets are JSONPath-Plus expressions.**
  - A target can be one string or a list.
  - Supported syntax: bracket keys (`$.paths["/users/{id}"].get`), wildcards, recursive descent (`..`),
    indices and filters (`[?(@.in == "query")]`).
  - The JSONPath dialect must match JSONPath-Plus semantics exactly, because existing configs were
    written against it.
- **Schema matching.**
  - An `update` target may be `{matches_schema: <path>, ignore: <path>}`.
  - It selects every schema that deep-equals the schema at `matches_schema`, excluding the `ignore`
    path.
- **Fail loudly (P6).**
  - A transform that cannot apply is `Transform/Failed` (Error) and stops the transform stage.
  - The diagnostic names the entry's index, its `reason`, the config line, and the specific failure:
    - no node matched
    - the property already exists
    - the target is not an object
    - an array index cannot be created
    - the document root cannot be updated
- **Report useless transforms.** An entry whose application leaves the document unchanged is
  `Transform/Useless` (Note), so dead transforms are found after the upstream spec is fixed.
- **Keep provenance.**
  - Every node a transform writes records the transform's config location as its origin.
  - A diagnostic about that node can then point at the config line that introduced it, as well as the
    spec.
- **Expose the transformed spec.**
  - `stainlex spec --transformed` writes it out.
  - The [OpenAPI target (F32)](f32-openapi-target.md) publishes it as `openapi.with-transforms.yml`.
  - The language server shows it live ([F44](f44-language-server.md)).
- **Be deterministic (P3).** No transform reads the clock, the environment or the network.

**Stainless behaviour honoured**
- The command set, argument names, `template`/`{{value}}`, `matches_schema`/`ignore`, the deep-clone
  rule, the failure cases and the JSONPath-Plus dialect all follow S12.
- The config reference shows entries without `command`, but the transforms reference includes it
  ([raw 01 §2](../99-method/raw/01-config-schema.md)). Stainlex requires `command`.
  - An entry without `command` is an Error that suggests the inferred command, but only when exactly one
    command fits its `args`.
  - Whether Stainless inferred the command is UNCONFIRMED.
- `Transform/Failed` (Error) and `Transform/Useless` (Note) (S9).
- Reference: [config reference](../03-stainless-reference/config-reference.md),
  [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md).

**Beyond Stainless**
- Per-node provenance from config to spec.
- The CLI flag that exports the transformed spec, without needing a hosted "live transformed spec" view.

**Out of scope**
- Any command beyond the six.
- Scripting, loops and conditionals.
- Changing the input file on disk. Transforms only ever change the in-memory document.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S12: https://www.stainless.com/docs/openapi/transforms/reference/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.

**Acceptance** (5 is met by 32 fixtures in `test/fixtures/transforms/s12/`, rebuilt in stainlex's own names from the 2026-05-10 captures of the
reference and the guide; `31-remove-useless-after-upstream-fix` is built from F5's table, as no capture shows `Transform/Useless`)
1. `{command: remove, reason: hide internal, args: {target: "$.components.schemas.Account.properties.internal"}}`
   removes the property from every generated SDK type.
2. `update` with `template: true` and `value: "Acme {{value}}"` rewrites every matched `description`.
3. `append` adding an existing property fails with `Transform/Failed`, pointing at the entry's config line
   and suggesting `merge`.
4. A `remove` whose target no longer exists after an upstream fix raises `Transform/Useless`, not an
   Error.
5. Every worked example on the Stainless transforms reference (S12), rebuilt as a fixture, produces the
   result the reference describes.

**Open item (from M1a task 4):** real configs use transform commands the reference does not list: `extractToRefs`
(scaleapi/scale-agentex `stainless/stainless.yml`), `mergeObject` and `guessDiscriminantUnions` (Stainless's
docs-platform `sample-configs/stainless-v0/stainless.yml`). The config schema accepts any command name, so F5 decides
whether each is honoured or reported (UNCONFIRMED, D38).

**Resolved for now (M1a spec plan, Task 12, ruling S1, researched 2026-10-31):** none of the three commands is
documented anywhere stainlex can cite, so each is reported, not honoured.
- Searched every archive.org capture from 2026-01 to 2026-05-18:
  - the transforms reference: 20260414085526, 20260414092616 (both digest `7OVNRXYWLZY4ZJM2AVIYQ3EL2PBHNPXZ`) and
    20260510150431 (`T372TCARKLFVU26KQIKH2S4X246SEEEY`). The two digests differ only in the page's chat widget; the
    reference text is identical;
  - the transforms guide: 20260312225846, 20260414083557 and 20260510143433.
  - None of the five distinct captures mentions `extractToRefs`, `mergeObject` or `guessDiscriminantUnions`. All of
    them list exactly the six commands in the table above.
- The source repositories only use the commands; they never define them:
  - scaleapi/scale-agentex writes `extractToRefs` with an undocumented argument shape, `args.ref.{target, name}`;
  - stainless/docs-platform's v0 sample writes `mergeObject` with `args.target` and `args.object`, and
    `guessDiscriminantUnions` with no `args`. That sample uses the deprecated `openapi.transformations` spelling.
  - A GitHub code search finds only copies of those two files.
- So each of the three raises `Config/NotYetHonoured` (Error) at the entry's `command` key, naming F5, and the entry is
  skipped; the later entries still run. If Stainless documents one of them, it is implemented with a test then.

**Implementation choices the reference does not settle (UNCONFIRMED, D38):**
- `append` with a list `value` onto an array pushes each item. The reference says "Item(s) to push".
- A `copy` or `move` destination that does not exist is created under every node its parent expression selects,
  provided its last segment names one key and is not a pattern such as `*`, `..` or a filter.
- Every item of an `update`, `append` or `merge` target list must match, or the entry fails with "no node matched".
  `remove` instead removes whatever matches, and is `Transform/Useless` when nothing does.
- An expression that JSONPath-Plus cannot parse, or a filter its `safe` evaluator refuses, fails the entry as "no node
  matched", with the evaluator's reason in the message.
- `template: true` on a target that is not a string fails as "the target is not an object", with a message that names
  the string requirement. The reference gives this case no failure of its own.
- A `from` that matches nothing fails as "no node matched", and one that matches several fails as "not a single
  match".
- `remove` with `keys` on a match that is not an object fails as "the target is not an object", as `merge` and
  `append` do. The reference says such a node is removed whole, but deleting a whole node because a key list did not
  apply would lose data without a word, against P1.
- A `move` whose `to` lies inside its own `from` fails as "not a single match", with a message saying the move would
  remove what it moved. Run as a copy and then a removal, it would silently delete the node.
- A `move` whose `to` contains its own `from` (an ancestor) fails as "not a single match", with a message saying the
  copy would overwrite what it moves from. Run as a copy and then a removal, it would delete from the copied content.
- A target that puts a wildcard inside a path key, such as `$.paths./beta/*.get.summary`, selects nothing: JSONPath-Plus
  reads `/beta/*` as one literal key (checked against the library). The transforms reference writes one example this
  way, so stainlex fails it as "no node matched" (fixture `32-update-wildcard-inside-a-path-key-matches-nothing`), and
  the rebuilt wildcard example uses `$.paths.*.get.summary`. If Stainless expands such keys, this is a dialect gap to close.
- A node a transform wrote has no spec position, because no spec file holds it. Its findings name the transform entry
  as their config location, and the nearest node that came from the spec as their spec location. A node a transform
  copied or moved keeps the lines it was copied from.
- When `openapi.transforms` and `openapi.transformations` are both set, the old list is not applied, and its
  `Config/Deprecated` note says it is ignored.
- An entry without `command` whose arguments fit only `update` (`target`, `value` and `template`) is told to use `update`.
  This follows the same exactly-one-fit rule as `remove`.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F4](f04-diagnostics.md)
**Applies:** [P3, P6](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f06-resources-and-methods.md -->

## F6 — Resources and methods

**Area: core · Phase 1 · Stainless parity: full · Unlimited endpoints, free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature builds the **shape of the SDK**: which **resources** exist (`client.accounts`,
`client.accounts.cards`), which **methods** each resource has, and how each method binds to one spec
endpoint. Its output is the resource tree of the SDK model, which every target writer renders in its own idiom.
Method *types* other than `http` are specified by their own features:
- `websocket` in [F14](f14-streaming-and-websockets.md)
- `webhook_unwrap` in [F17](f17-webhooks.md)

**Must do**
- **Resource tree.** `resources` maps a snake_case name to a resource with:
  - `methods`
  - `models` (owned by [F7](f07-models-and-naming.md))
  - `subresources`, nested to any depth
  - `description`, the resource's docstring
- **Reserved resources:**
  - `$client` holds methods that sit directly on the client, such as `client.health()`.
  - `$shared` holds only models. A method under `$shared` is `Resource/SharedHasMethod` (Error).
  - A resource key a reserved resource can never apply (`$client`: `subresources`, `description`,
    `custom`, `deprecated`, `standalone_api`, `use_namespace_in_type_names`; `$shared`:
    `subresources`, `description`, `custom`, `skip`, `only`, `deprecated`) is ignored with the
    stainlex-only `Config/KeyNotApplicable` (Error, [D49](../06-decisions/decision-log-phase-1.md)).
    Which keys Stainless ignores there is UNCONFIRMED (D38).
- **Method declaration.**
  - A method is either the shorthand string `"<verb> <path>"` or an object.
  - `type` defaults to `http`. The other types are `websocket`, `webhook_unwrap` and `alias`.
  - An `http` method needs `endpoint`: a lowercase verb, a space, then a path beginning `/`. Its `to`
    can never apply and is `Config/KeyNotApplicable` (Error, D49).
  - Method names must be unique within their resource. Clashes are `Method/NameNotValid` (Error).
  - Target writers may map conventional names idiomatically. Stainless's Go output, for example, renders
    `create`/`retrieve` as `New`/`Get`. That mapping belongs to the target page, not to the SDK model.
- **Alias methods.**
  - `type: alias` with `to` points at another `http` method in the same resource.
  - The alias exists so that a renamed method keeps its old name working.
  - An alias pointing at a non-HTTP method, or at a method in another resource, is
    `Method/AliasTargetInvalid` (Error).
  - An alias's own `endpoint` can never apply, because an alias binds through `to`, so it is
    `Config/KeyNotApplicable` (Error, D49). Its `positional_params`, `unwrap_response` and
    `body_param_name` are not honoured on an alias yet (`Config/NotYetHonoured`, Error), so the alias
    calls its target with the target's own. Whether Stainless lets an alias override them is
    UNCONFIRMED (D38).
- **Endpoint accounting.** Every spec operation ends in exactly one of three states:
  - **Configured.** It is bound to one method, either in config or through `x-stainless-method`
    ([F8](f08-openapi-extensions.md)).
  - **Deliberately excluded.** It is listed in `unspecified_endpoints`, which raises
    `Endpoint/IsIgnored` (Note).
  - **Not configured.** It is neither of the above, which raises `Endpoint/NotConfigured` (Note) and
    generates no code.

  Further rules:
  - A config endpoint that is not in the spec is `Endpoint/NotFound` (Error).
  - An endpoint that is both configured and listed in `unspecified_endpoints` is
    `Endpoint/BothSpecifiedAndUnspecified` (Error).
  - The configured count is written to `.stats.yml` as `configured_endpoints`.
- **Positional parameters.**
  - By default, the last path parameter is positional and every other parameter goes in the params
    object.
  - `positional_params` replaces the default with an ordered list of names. An unknown name is
    `Parameter/NotFound` (Warning).
  - `settings.positional_params: false`, the only valid value, disables positional parameters
    SDK-wide.
- **Response envelope unwrapping.**
  - `settings.unwrap_response_fields` (e.g. `["data"]`) lists envelope properties to unwrap
    automatically.
  - `settings.unwrap_multiproperty_response_fields: true` also unwraps envelopes that have other
    top-level properties.
  - Per method, `unwrap_response` names the property to unwrap, or `false` turns unwrapping off.
  - Envelope failures are diagnosed, not guessed:
    - `Method/MissingEnvelopeUnwrap` (Warning)
    - `Method/AmbiguousEnvelopeUnwrap` (Warning)
    - `Response/TypeNotObjectForEnvelope` (Error)
- **Body parameter name.**
  - When the request body is not an object (an array, for example), `body_param_name` names the
    argument.
  - Without it, a fallback name is used and `Method/BodyRootParamUnnamed` (Note) is raised.
- **Per-language inclusion.**
  - `skip` is `true` or a list of languages. `only` is a list of languages. Both work on resources and on
    methods.
  - Language values are `node`, `typescript`, `python`, `go`, `java`, `kotlin`, `ruby`, `terraform`,
    `cli`, `php`, `csharp`, `sql`, `http` and `openapi`.
  - If both are set, `skip` wins and `Unsupported/SkipAndOnly` (Warning) is raised. The documented rule
    names no scope, so stainlex applies this one rule to every placement: resources, methods, models, and
    the properties and union variants a schema's `x-stainless-skip`, `x-stainless-model-skip` and
    `x-stainless-model-only` exclude ([F7](f07-models-and-naming.md); D47, M1b task 35). A resource's
    exclusions pass down to its methods and sub-resources.
- **Deprecation and docs.**
  - `deprecated` is a message string, or a per-language map with a `default`. Each target writer marks the
    method or resource deprecated in its idiom. A method is also deprecated by its operation's
    `deprecated: true`, with `x-stainless-deprecation-message`; the config wins (M1b task 34, F8).
    The `@deprecated` form TypeScript writes on a method is UNCONFIRMED: only a property's is observed
    ([TypeScript output observed](../03-stainless-reference/typescript-output-observed.md)).
  - `document: false` suppresses the method's snippet docs.
- **`custom: true` on a resource** hands that resource to custom code. The generator emits no
  implementation for it. Stainless's exact semantics are UNCONFIRMED, so stainlex treats the resource's
  files as `keep_files` ([F37](f37-custom-code-preservation.md)) until the semantics are verified.
- **No endpoint limit.** Stainless's free tier capped a project at 25 endpoints. Stainlex has no cap
  (P10, [D6](../06-decisions/decision-log.md)).
- **No silent drops in a bound endpoint** ([P1](../01-principles/principles.md), M1 design §3C and §7 item P12). A
  parameter, request body or response written as a local `$ref` is read as the node it points at,
  wherever in the spec that is: a component, a node under `paths`, or one the loader resolved from
  another file. A `$ref` that points at nothing is `OAS/ReferenceNotFound`, and a loop is
  `Schema/DirectlyReferencesSelf` or `Schema/RecursiveMustBeModel`; the part is left out after the
  finding, so nothing reaches a writer unresolved. A parameter with no `in`, or one other than `path`, `query`, `header` or `cookie`, is
  `Parameter/InvalidLocation`; one with no `name` is `Parameter/MissingName`. Both are Warnings, and
  the parameter is ignored. One written with `content` takes its media type's schema. One with no
  schema, its own or under `content`, is `Parameter/MissingSchema` (Warning) and typed `string`. A `requestBody` with no `content`, or an empty one, is `Method/RequestBodyWithoutContent`
  (Error). An operation whose only response is `default` is `Response/OnlyDefaultResponse` (Error,
  UNCONFIRMED, D38). A JSON success response with no schema is typed `unknown`, with
  `Schema/TypeMissing` (Warning). A body is JSON when its media type's essence is `application/json`
  or ends in `+json`, ignoring case and parameters.

**Stainless behaviour honoured**
- Every key above, with its type and default, comes from S3.
- The `$client`/`$shared` rules, naming guidance and the Go `New`/`Get` mapping come from S15. Aliases
  for endpoint migration come from S18. The diagnostics come from S9.
- `Endpoint/NotSpecified` (Error) also exists in S9 with a description that overlaps `Endpoint/IsIgnored`.
  Which one Stainless raised for a `unspecified_endpoints` entry is UNCONFIRMED. Stainlex raises
  `IsIgnored` and reserves `NotSpecified`.
- Unstable endpoints were handled by convention (a `beta` resource, a separate SDK, or raw requests), not
  by a key (S8).
- Reference: [config reference](../03-stainless-reference/config-reference.md).

**Out of scope**
- Models and naming, which is [F7](f07-models-and-naming.md).
- Pagination (`paginated`, [F13](f13-pagination.md)), streaming (`streaming`, [F14](f14-streaming-and-websockets.md))
  and `default_request_options` ([F12](f12-retries-timeouts-idempotency.md)).
- `skip_test_reason`, which is [F35](f35-tests-and-mock-server.md).
- `docs.response_property`, which is [F34](f34-readme-and-repo-scaffolding.md).
- `mcp`, `cli` and `terraform`, which are [F31](f31-mcp-server.md), [F30](f30-cli-target.md) and
  [F29](f29-terraform.md).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S15: https://www.stainless.com/docs/sdks/configure/, retrieved 2026-10-28.
- S18: https://www.stainless.com/docs/sdks/configure/migrate-endpoints/, retrieved 2026-10-28.
- S8: https://www.stainless.com/docs/sdks/configure/unstable-or-undocumented-endpoints/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.

**Acceptance**
1. `accounts: {methods: {retrieve: "get /accounts/{id}"}}` produces `client.accounts.retrieve(id)` with
   `id` positional.
2. A spec with 40 operations, 30 configured and 5 listed in `unspecified_endpoints`, reports 5
   `Endpoint/NotConfigured` Notes, 5 `Endpoint/IsIgnored` Notes, and `configured_endpoints: 30`.
3. `create: {type: alias, to: create_v2}` makes `create` and `create_v2` call the same endpoint, with the
   same parameter and return types.
4. `skip: [go]` on a method removes it from the Go SDK only, and the build stays clean.
5. With `settings.unwrap_response_fields: [data]`, `GET /accounts/{id}` returning `{data: Account}`
   returns an `Account`.

**M1a status** (2026-11-01, `in-progress`, ruling M46). M1a tasks 18 and 19 built the resource tree,
aliases, per-language inclusion, positional parameters, envelope unwrapping, body parameter naming,
soft-required parameters and endpoint accounting, with all five acceptance criteria. Task 20 built
`x-stainless-method` binding with [F8](f08-openapi-extensions.md): an annotated operation is bound
after its resource's configured methods and counts as configured. Still to build:
- `custom: true` handled as `keep_files`, with [F37](f37-custom-code-preservation.md).

**M1b status** (2026-11-04, tasks 37 and 40). The TypeScript signature of a method with several path
parameters is built: only the last path parameter is positional (as before) and the others are
fields of the params object, as the reference SDK writes `versions.retrieve(version, params)`.
Task 40 builds `positional_params` on a query or body parameter, which becomes an argument sent in
the query or the body, and the body parameter: a body sent whole is always one positional argument,
named by `body_param_name` or `body`, after the listed ones (UNCONFIRMED, D38, ruling M48; see
[F19](f19-serialisation-and-presence.md)). A parameter renamed by `x-stainless-param` keeps its new
name as its argument or params field ([F8](f08-openapi-extensions.md), erratum 40-R1). A `DELETE`
whose JSON success response has no schema returns nothing (`APIPromise<void>`) and sends an `Accept`
of any media type (erratum 40-R2, evidence CF); every other verb keeps `unknown` with
`Schema/TypeMissing` (UNCONFIRMED).

**M1b status** (2026-11-04, task 48, `in-progress`, ruling M74). All five acceptance criteria pass as
`f6-acceptance-N` tests, and every method the acme M1 fixture's `stainless.yml` binds is written in
TypeScript (`test/e2e/m1b-real-apis.e2e.spec.ts`). What holds F6 at `in-progress`, with its owner:
- `custom: true` handled as `keep_files`: [F37](f37-custom-code-preservation.md), phase 2. The
  TypeScript writer refuses a custom resource until then (`customResource`, owner F37 (phase 2));
- a parameter's own OpenAPI `deprecated` was not read: read since M2c task 115 (2026-11-08, below);
- the response-kind check for a followed `$ref` is a heuristic (task 41): F6, M2 ([pending work](../05-roadmap/pending-work.md) §2).

**2026-11-10 (M3 task 234): the followed-`$ref` response-kind heuristic is ratified.** The guard
(`openApiResponseObjectSchema`) accepts a node with `content` or `description` and none of `type`,
`properties`, `items`, `allOf`, `oneOf`, `anyOf`. Tests in `reference-resolver.service.spec.ts` pin it: a
real Response is followed, a schema with a structural key is refused, and a schema holding only a
`description` with `enum` is accepted, a known false positive that must flip if the guard is tightened.
The OpenAPI 3.1 Response Object it rests on is **UNCONFIRMED**: it is not in this wiki's sources. The
heuristic is kept; the false positive stays listed in [pending work](../05-roadmap/pending-work.md) §2.

**2026-11-06 (D5, T14): a request body on a GET or HEAD.** A `requestBody` on a `GET` or `HEAD` operation
is ignored: the method is kept, and the body is neither in its signature, nor sent, nor tested
(`fetch` refuses to send one). It raises the Warning `Method/RequestBodyNotSupported` at the operation.
That is Stainless's own catalogued code for a GET with a request body, so no stainlex-only code is
added (user ruling, 2026-11-06), and a migrating user's `diagnostics.ignored` entry for it keeps
working. The mock spec drops the same
bodies ([F35](f35-tests-and-mock-server.md)). Whether Stainless also drops the body, and how it treats a
`HEAD`, is UNCONFIRMED.

**2026-11-06 (M2a task 9; D73, D82): a parameter's schema and a request body's schema.** A path,
query, header or cookie parameter now carries its own schema's `x-stainless-skip` (and model skip and
only) and its deprecation, and those of the undeclared component it `$ref`s; TypeScript leaves an
excluded parameter out of the params type and tags a deprecated one. A path parameter is never left out
of TypeScript or tagged, positional or not: the model carries neither its typescript skip nor its
deprecation, and both stay `Config/NotYetHonoured` (fix round 1). A request body's own schema's
skip is united into each body field, or into the whole-body parameter (F-5, UNCONFIRMED).

**2026-11-08 (M2c task 115, status note): a parameter's own `deprecated`.** A query, header or cookie
parameter's Parameter Object `deprecated: true` is now read into `IParameterModel.deprecation`, with the
message from its `x-stainless-deprecation-message` (empty when it has none), ahead of its schema's
deprecation, which still applies when the Parameter Object has none and follows an undeclared `$ref` as
before. A message with no `deprecated: true` is `Schema/DeprecationMessageWithoutDeprecation` and ignored.
A path parameter's stays unread (the rule above). The TypeScript writer has no separate rule for it: it
tags the params field `@deprecated <message>` exactly as it does for a schema's deprecation. Stainless's
own form for a deprecated parameter is UNCONFIRMED (D38), so no per-target or positional form is added.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F2](f02-config-file.md), [F4](f04-diagnostics.md),
[F7](f07-models-and-naming.md)
**Applies:** [P1, P2, P6, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 5 pass (`f6-acceptance-1` to `-5`). The followed-`$ref` response-kind heuristic is ratified (task 234, above); the renamed positional path field is tested through `renderPath` (commit `8035f7c5`); `custom: true` belongs to [F37](f37-custom-code-preservation.md) (phase 2) and does not hold F6 (ruling M74).

**2026-11-10 (M5c task 490, evidence triage).** Rule: [provenance appendix](../07-implementation/phase-2-plan-v1.md) (banner before any generator switch; a line in a generated file from a bot codegen commit; identical across independent SDKs). "Phase 3" means owner "phase 3, re-check on new evidence". Pins and citations: [M5 TypeScript pool](../07-implementation/phase-2/m5-typescript-pool-v1.md). 
- Row 25 (a parameter's own `x-stainless-skip`, reported `Config/NotYetHonoured`): **phase 3.** The docs name the key, but no generated output paired with a spec shows a skipped parameter. The warning stays.

<!-- source: 02-spec/f07-models-and-naming.md -->

## F7 — Models, naming and normalisation

**Area: core · Phase 1 · Stainless parity: full (v1 naming parity is the main risk)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. The **normalizer** is the stage that names every schema, deduplicates shared shapes, resolves
unions and discriminators, and applies casing rules. It runs after [transforms (F5)](f05-openapi-transforms.md).
Type names are the largest part of an SDK's **public surface**, so this feature is where
[P2](../01-principles/principles.md) is won or lost. A Stainless customer's regenerated SDK must keep
every type name it had ([output parity](../04-migration/output-parity.md)).

**Must do**
- **Declared models.** `resources.<r>.models.<name>` binds a name to one schema. Every method that uses
  the schema then shares that one type, instead of each getting its own inline copy.
  - The value is a schema string: `"#/components/schemas/Card"`, the bare `Card`, or a JSONPath/JMESPath
    query that matches exactly one schema. Stainlex does not honour a JMESPath query yet: a value that
    names no component schema and holds `.`, `[` or `|` is `Config/NotYetHonoured` (Error). How
    Stainless tells a JMESPath value from a bare name is UNCONFIRMED (erratum 33-R3).
  - Alternatively, the value is a model object with `openapi_uri` (required), `deduplicate`,
    `force_generation` (default false), `force_params_generation`, `param_model`, `skip`, `only` and
    `deprecated`.
  - `skip` and `only` resolve as a resource's and a method's do (F6, D47): `skip` wins over `only`, and
    `Unsupported/SkipAndOnly` (Warning) is raised where both are set. The model's schema carries them too,
    as `x-stainless-skip`, `x-stainless-model-skip` and `x-stainless-model-only`; the config's and the
    schema's together give one inclusion, so a model whose config sets `only` and whose schema sets a
    skip is excluded by the skip alone. How Stainless combines a config key with a schema extension is
    UNCONFIRMED: stainlex adds the skips and intersects the `only` lists, then applies the one rule.
    The warning is raised at each place that sets both keys (the config entry, the schema), or at the
    config entry when each sets one. The same three extensions on a property or a union variant
    exclude it from the listed targets. TypeScript omits an excluded property, body field or variant
    from its types, params types and test values, and keeps one that only other targets skip (for
    example Anthropic's `anyOf` variants skipped for `go` and `cli`). A union all of whose variants
    TypeScript omits is refused as an unwritable shape (owner F7, M2); what Stainless writes then is
    UNCONFIRMED.
  - `deprecated` is a message or a per-language map; the map's `default` is the message of every
    language it does not list, and a map with no `default` deprecates only the languages it lists
    (UNCONFIRMED, D38). The config wins over the schema's `deprecated: true` and its
    `x-stainless-deprecation-message`. The same schema keys deprecate a property and a union
    variant. TypeScript writes `@deprecated <message>` on a deprecated property and a union variant
    writes nothing, both observed in Anthropic's SDK ([TypeScript output observed](../03-stainless-reference/typescript-output-observed.md)).
    The `@deprecated` form on a model is UNCONFIRMED: no model is observed deprecated, so stainlex
    follows the property's form, with the `typescript` entry's message, else the default. Writing the
    description before the tag on a model property is UNCONFIRMED too (M1b task 34).
  - `$shared` models are for types used across resources ([F6](f06-resources-and-methods.md)).
  - A declared model covers only the `$ref`s to its schema. An inline copy of the schema is an inline
    type with its inferred name, unless the model's `deduplicate` lists it (erratum 33-R3(1), ruling
    R8; Stainless's config reference).
- **Alias models.** `type: alias, to: <resource>.<model>` re-exports a model under a second name, and
  the target may be in another resource. Targets that cannot express an alias raise their own code, such
  as `Java/UnsupportedAliasModel` (Error).
- **Deduplication.**
  - `deduplicate` lists schemas that render as this model even when they are not `$ref`-identical.
    Stainlex reads an entry as a reference (`#/components/schemas/LegacyAccount`, or the JSON pointer
    of an inline copy) or as a bare schema name; both forms are UNCONFIRMED (ruling R9). The schema it
    names renders as the model at every `$ref` to it and where it is written inline; a copy it does
    not list keeps its own type. An entry is looked up without following a `$ref`. A JSONPath or
    JMESPath entry, a schema entry whose node is itself a `$ref` (its fix names the target when the
    target is a schema) and an alias's entry are `Config/NotYetHonoured` (Error); an entry that names
    nothing, or a node that is not at a schema's place even when it is a `$ref`, is `Model/NotFound`
    (Error); none of them is read (M1b task 36, ruling T36-a). An entry's fragment is
    percent-decoded once (M1b final fix wave). Two models that cover one schema, by their own
    reference or a `deduplicate` entry, are `Model/DuplicateDefinition`, and the first holds the
    schema's uses.
  - `force_generation` emits a model no endpoint uses.
  - `force_params_generation` does the same for the params form. It is read into the SDK model
    (`isParamsForced`); no target writes a params form of a model yet, so TypeScript output does not
    change (research follow-up 36-R1, M1b task 36).
  - `param_model: <resource>.<model>` links a response model to its params counterpart and generates
    conversion helpers.
- **Recommendations, not silent sharing.**
  - A structurally repeated schema that is not declared raises `Model/Recommended` (Note).
  - `settings.suggest_all_potential_models: true` widens the set of candidates reported: every
    schema that could be a model, not only repeated ones, still as a Note (erratum 36-R2). Stainlex
    recommends each undeclared component schema that at least one method uses, where the default needs
    three; which schemas Stainless counts as candidates is UNCONFIRMED (M1b task 36).
  - Name conflicts are diagnosed:
    - `Model/DuplicateName` (Error)
    - `Model/GeneratedNameClash` (Error)
    - `Name/Collision` (Warning, a fallback name is used)
    - `Schema/PropertyNameCollision` (Error)
- **Inferred names.**
  - Undeclared request and response types are named from their position:
    - resource path + method + role (params, response)
    - nested types under their parent
  - The exact Stainless derivation is UNCONFIRMED. It is observed in generated `api.md` files, e.g.
    `CompletionCreateParams`.
  - `standalone_api: true` drops the ancestors' names from a resource's type names and keeps its own,
    even under `use_namespace_in_type_names: true`, as Isaacus's `UniversalCreateParams` shows
    (erratum 33-R3(3), ruling R16; UNCONFIRMED, since the config reference's Go example seems to
    disagree).
  - `use_namespace_in_type_names` controls ancestor prefixes on params and unnamed response types.
  - When no name can be inferred, a placeholder is used and `Schema/CannotInferName` (Warning) is
    raised.
- **Unions and composition.**
  - `oneOf` and `anyOf` both become a union.
  - `discriminator.propertyName` selects the variant at runtime. A variant missing the property raises
    `Schema/DiscriminatedUnionVariantMissingProperty` (Warning).
  - `allOf` flattens into one object unless an entry is a `$ref` model, in which case that model is used
    for composition.
  - Variant names come from the declared model's name, then `x-stainless-variantName`, then (from
    edition `2026-02-23`) the schema `title`, then the components name, then `UnionVariant<n>` from 0
    (the order is confirmed by the editions reference; the spelling of a derived name is UNCONFIRMED).
    A title is PascalCased word by word, so `CustomerPOBox` is `CustomerPoBox`.
  - A union variant that is an inline object is declared as a member of its parent's namespace, named
    for the variant: `Parent.Card | Parent.Bank`, as openai-node's `Custom.Text | Custom.Grammar`. It
    is not written in place (preflight ruling R13, erratum 27-R2). A variant that is a `$ref` is
    written as its model or inline type. A union of string literals and the string primitive writes
    the literals first and `(string & {})` last.
  - Under normalizer V1 a variant that `$ref`s a union contributes that union's variants to the
    enclosing union, and `Schema/NormalizerV1Difference` names V2, which keeps the reference. The
    difference kind is `inconsistentSimplification`, pinned and UNCONFIRMED (M75).
  - Top-level `prefer_title_over_refnames: false` restores ref-name-first. The same key under
    `settings` is honoured too, with `Migration/AmbiguousPlacement` (Note), because the Stainless docs
    never stated its section; the top-level value wins if both are set.
  - Unnameable variants raise `Schema/CannotInferUnionVariantName` (Warning).
- **Recursion.** A recursive schema must be a declared model. Otherwise it raises
  `Schema/RecursiveMustBeModel` (Error).
- **Enums are open** and are covered at runtime by [F19](f19-serialisation-and-presence.md).
  - `x-stainless-renameMap` renames members.
  - `x-stainless-const` marks a single-value enum that the SDK fills in automatically.
  - `x-enum-descriptions` documents members.
  - Inconsistent member types raise `Schema/InconsistentEnumMembers` (Error).
- **Casing.**
  - Config names are snake_case. Each target writer converts them to its language's casings.
  - `custom_casings.<word>` overrides one word, in one of three forms:
    - `{initialism: true|false}`. `false` removes a default initialism.
    - `{snake, pascal, capital, camel}`.
    - `{singular, plural}`.
  - The default initialism set is the documented one: 3ds, ach, acl, ai, api, ats, cpu, crm, db, dns,
    e2e, eeoc, gb, gpu, hd, hris, html, http, https, id, ip, iso, jsonl, kb, kyb, kyc, lfs, mb, mp3, mp4,
    nft, saml, sdk, sku, sms, ss, ssh, sso, url.
- **Normalizer versions.**
  - Two normalizers are implemented: **v1**, and **v2** from edition `2026-05-06`.
  - v2 shares `$ref`'d types instead of duplicating them, and fixes several v1 bugs.
  - `settings.normalizer: v1` keeps v1 under the newer edition.
  - The full list of v1/v2 differences is UNCONFIRMED.
  - Reproducing v1 exactly is required for migrating existing customers, who are on the older editions.
    The method is reverse-engineering from published SDKs, checked by
    [output parity](../04-migration/output-parity.md). Parity is judged on the public surface ([D15](../06-decisions/decision-log.md)).
- **Constants.**
  - `constants.package` exports named values from the root package.
  - This works in Python and TypeScript only. Other targets raise a Note that the constant was not
    emitted.
- **Determinism (P3).** The name of a type depends only on the spec, the config and the edition. It
  never depends on traversal order or hash order.

**Builder's rulings (M1a task 16, D38).** Each is UNCONFIRMED until a Stainless source settles it.
- ~~Moving a schema between `$ref` and inline never renames it.~~ Superseded by erratum 33-R3(1): a
  model covers only `$ref`s to its schema (M14 superseded; `deduplicate` lists copies, M1b task 36).
- Without `use_namespace_in_type_names: true`, only a resource's own name prefixes its inferred types, as in
  Anthropic's `BatchCreateParams` for `messages.batches`.
- A `Name/Collision` fallback appends the next free number from 2 (`AccountCreateParams2`).
- The `Schema/CannotInferName` placeholder is `Unnamed<Role>` (`UnnamedParams`, `UnnamedResponse`).
- A nested type is named for the property that holds it, under its parent (`AccountCreateParams.Address` in
  TypeScript); an array property's item is named for the property's singular (`scopes` gives `Scope`, as
  OpenAI's `ChatCompletion.Choice`). A map stays inline. An array response's inline item is
  `<Response>Item`, a member of the response type (Cloudflare's
  `ScanBulkCreateResponse.ScanBulkCreateResponseItem`; erratum 33-R3(2), superseding M30 in part), and
  an inline object in a union is a member named for its variant (erratum 27-R2).
- A nested name a sibling or an ancestor already has gets the same numbered fallback, with `Name/Collision`
  (`scope` and `scopes` give `Scope` and `Scope2`; an `address` inside model `Address` gives `Address2`).
  So does a nested name equal to a global type the writer names in members (TypeScript's `Array`, `Record`).

**Builder's rulings (M1a task 17, D34, D38, D42).** The normalizers. Each is UNCONFIRMED until a Stainless
source settles it.
- Six V1/V2 differences are listed (the editions reference's six fixes, retrieved 2026-11-01). Two are
  pinned. The other four have no source showing what output they change, so V1 and V2 behave alike for
  them: changed meaning, inconsistent simplification, dropped intersection members and orphaned
  diagnostic locations.
- **Duplicated inlined types.** V1 writes a `$ref`'d component schema that is not a model as its own inline
  type at each use, and raises `Schema/NormalizerV1Difference` there. V2 writes one shared type named
  after the schema (PascalCased), declared under `$shared`, and uses it at every use. A single use counts
  too, because the reference says V2 "always" uses shared references.
  - Only an object schema with properties is shared. The root of a method's params or response type is
    never shared, so it keeps its inferred name, and neither is an `allOf` entry, which is merged.
    Union variants stay inline.
  - A clash gets the numbered fallback, with `Name/Collision`.
- **Generic metadata wins.** V1 documents a property written `anyOf: [{$ref}, {type: null}]` with the
  referenced schema's description, and raises `Schema/NormalizerV1Difference` when the property's own
  description differs. V2 keeps the property's own. Under both normalizers, a property written
  `{$ref, description}` keeps its own description, and a reference with no description takes the
  referenced one.
  - Source: the Anthropic 0.85.0 SDK, which is V1 output. `ModelInfo.capabilities`, `Message.container`
    and `Message.stop_details` show the referenced schema's description, and `ModelCapabilities.batch`
    shows its own.
- While V2 is on, `Config/NormalizerV2Unverified` (Warning, D34) is raised once, at the edition key.
- A plain-string `custom_casings` entry is the term's PascalCase and Capital Words spelling.
- Every declared model is still written whether or not an endpoint uses it, so `force_generation` changes
  no TypeScript output yet.

**Stainless behaviour honoured**
- The model, alias, casing and constants keys come from S3.
- The model guidance (one per resource, consider a model at 3+ uses) comes from S15.
- The union and `allOf` rules come from S11, the edition switches from S10 and the codes from S9.
- `prefer_title_over_refnames` is top-level (S10). It is not in the config reference, which raw 01 noted
  ([raw 01 §2](../99-method/raw/01-config-schema.md)).
- Reference: [config reference](../03-stainless-reference/config-reference.md),
  [editions](../03-stainless-reference/editions.md).

**Out of scope**
- Per-language reserved-word renames such as `Python/NameNotAllowed`. Each target page specifies its own.
- Spec-side naming extensions, which are catalogued in [F8](f08-openapi-extensions.md). This page only
  consumes them.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S10: https://www.stainless.com/docs/reference/editions/, retrieved 2026-10-28.
- S11: https://www.stainless.com/docs/openapi/requirements/, retrieved 2026-10-28.
- S15: https://www.stainless.com/docs/sdks/configure/, retrieved 2026-10-28.

**Acceptance**
1. Declaring `accounts.models.account: Account` makes `retrieve`, `create` and `list` all return the
   same `Account` type in every target.
2. A declared model covers only `$ref`s to its schema: inlining `Account` in the spec, with no config
   change, gives each inline copy its inferred name (`AccountRetrieveResponse`, and
   `AccountListResponse.AccountListResponseItem` for the list's item). Listing a copy in the model's
   `deduplicate` renders it as `Account` again (M1b task 36). This replaces
   "byte-identical output", which rested on ruling M14 (erratum 33-R3(1)).
3. `custom_casings: {acme: {pascal: ACME}}` renders `AcmeClient` as `ACMEClient`.
4. A union whose variants carry `title: Card` and `title: Bank` gets variants named `Card` and `Bank`
   under edition `2026-02-23`, and the ref names under `prefer_title_over_refnames: false`.
5. For three published Stainless SDKs on edition `2025-10-08`, stainlex's v1 normalizer reproduces every
   exported type name listed in their `api.md`. In M1 this is checked two ways
   ([M1 design §9](../07-implementation/phase-1/m1-design-v1.md)):
   - on the synthetic fixture `test/fixtures/acme/m1/`, whose exported type names equal the committed
     list `exported-type-names.json`, each row naming the F7 rule it comes from;
   - on Anthropic's `api.md`, as the parity case `surface.api-md-type-names` (M1b).

**M1a status** (2026-11-02, `in-progress`). M1a tasks 15–17 built the type references (primitives,
objects, arrays, unions, enums and constants), declared, shared, alias and `x-stainless-model` models,
inferred and nested names, `custom_casings`, title versus ref naming, and normalizers V1 and V2.
Acceptance 1, 3 and 4 pass as tests named `f7-acceptance-N`, and so does acceptance 5's synthetic
half. Both halves of acceptance 2 pass as `f7-acceptance-2` tests: the inferred names since M1b task
33, and `deduplicate` listing the three inline copies since M1b task 36. The
synthetic fixture builds with its `stainless.buildable.yml`; its `stainless.yml` also binds shapes
TypeScript writes only from M1b, for the M1a end-to-end test. Still to build:
- acceptance 5's parity half, Anthropic's `api.md` names (`surface.api-md-type-names`, M1b);
- in TypeScript, unions and enums ([F21](f21-typescript.md)) and properties beside
  `additionalProperties` (D41), M1b; until then the writer refuses each with
  `Unsupported/NotYetWritten`. M1b task 33 honours a declared model's `x-stainless-naming`
  `typescript` `type_name`, which renames the model at every use; any other TypeScript override is
  refused until M2. The `type_name` is PascalCased with the SDK's casing, as every type name is,
  so `custom_casings` and the initialisms win (`api` is `API`; UNCONFIRMED, M76 and Q14, "config
  wins"). Within one word only the first letter is re-cased (`iOSDevice` is `IOSDevice`);
- models declared under a subresource are read (M1b task 31, superseding rulings M41 and M43), at any
  depth, named by their config key with no ancestor prefix. Only `<resource>.<model>` is cited for an
  alias `to`, a `param_model` and an `x-stainless-model` path: `$resource.$model` for `to` and
  `param_model` in the [config reference for resources](../03-stainless-reference/config-reference-resources.md),
  and a dotted `resource.model` for `x-stainless-model` in the
  [extensions reference](../03-stainless-reference/openapi-extensions.md), each citing its Stainless
  page with its retrieval date. The nested spelling `<resource>.<subresource>.<model>` that stainlex
  accepts for all three appears in neither, so it is UNCONFIRMED (D38, ruling T31-a/b);
- the four V1/V2 differences that no source pins yet (task 17's rulings above).

**M1b status** (2026-11-04, task 48, `in-progress`, ruling M74). All five acceptance criteria pass, acceptance 5 the two
ways M1 checks it (phase 1 plan errata): its parity half passes as the parity case `surface.api-md-type-names` (task 45), and the
synthetic fixture now builds from its own `stainless.yml`: task 48 removed `stainless.buildable.yml`
(ruling R28). M1b wrote in TypeScript what the M1a note left: enums and unions (tasks 26 and 27),
properties beside `additionalProperties` (task 30), models under sub-resources (task 31), a declared
model's `type_name` (task 33), deprecation and target inclusion (tasks 34 and 35), and `deduplicate`
(task 36). A declared model whose schema collapses to another declared model (a lone `allOf` part, or
an `anyOf` of the model and `null`) is written as a type alias of it, `export type OnlyCard = Card`
(task 48; UNCONFIRMED, D38, [Q33](../06-decisions/open-questions.md)). What holds F7 at `in-progress`, each owned by F7 for M2
([pending work](../05-roadmap/pending-work.md) §2):
- the TypeScript naming overrides other than a declared model's `type_name` (`namingOverride`);
- a union all of whose variants TypeScript omits (`emptyUnion`);
- `param_model`'s conversion helpers: TypeScript swaps in the params model at request positions
  (task 29) but writes no helper, and no TypeScript form is observed
  ([Q29](../06-decisions/open-questions.md));
- a params form for `force_params_generation`, which is read and writes nothing (36-R1).

The four V1/V2 differences no source pins stay as task 17 ruled (Q11, M75).

**M1b close, review** (2026-11-04, task 48 fix round 1). The alias form for a lone `allOf` part is a
choice for the user ([Q33](../06-decisions/open-questions.md)): an `allOf` with a model entry is
observed as `interface X extends Model`, so `interface OnlyCard extends Card {}` is the other
candidate. An `anyOf` of a model and `null` stays `Card | null`. Two declared models whose aliases lead
back to each other are refused as `aliasCycle`, owner F21 (M2).

**2026-11-06 (M2a task 9; D73, D82): referenced skips and deprecations.** A property or union variant
that `$ref`s a component schema that is no declared model, directly or as its lone `allOf` entry, takes
the component's `x-stainless-skip` (and model skip and only) and its deprecation, as
[F8](f08-openapi-extensions.md) records; a declared model still carries its own, so a union member that
names one writes no tag (Cloudflare's `SettingsAPI.Mirage`). An `allOf` entry with
`x-stainless-skip: true` excludes the property or variant using that composition from every target
(ruling 9-a): Cloudflare's `ServiceToken` has no `created_at`, `updated_at` or `last_seen_at`, while
`expires_at`, a direct `$ref` to the same timestamp, is kept.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F3](f03-editions.md), [F5](f05-openapi-transforms.md)
**Applies:** [P2, P3, P6, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-05 (D2, T2 and fix rounds 1 and 2): keywords beside a lone `allOf`.** The scalar keywords
beside a lone `allOf` entry apply to the entry's type, the strictest of each bound winning
(`mergeStrictestConstraints`, the one copy of that rule). A `pattern` or `format` beside an entry that
has a different one, and a scalar keyword beside a declared model or shared type, are not applied and
raise the stainlex-only Warning `Schema/SiblingKeywordNotApplied` ([F4](f04-diagnostics.md), owner F7).
A `required` beside a lone `allOf` of a declared model leaves a declared model that is that `allOf`
the alias of D56 (`type X = Model`, `type X = Model | null` when nullable, `aliasCycle` as before); only
its generated test values fill the required names. All are stainlex's own readings, UNCONFIRMED
against Stainless.

**2026-11-05 (D3, T8a and D2-e): union exclusivity and required-only alternatives.** A union carries
`isExclusive`: `true` for a `oneOf`, `false` for an `anyOf`. A union normalizer V1 merges a `$ref`'d
union into is exclusive when either union is, the stricter reading, so a value that satisfies it
satisfies the spec as written. A `oneOf` or `anyOf` whose every entry is an untyped `{required: [...]}`
(no `type`), beside an object's fields or as an `allOf` entry, adds no union part: the object keeps
its properties and its type has no `& (unknown | unknown)`; the sets are carried as
`objectConstraints.requiredAlternatives` (T5). An entry with `type: object` is still typed as an object
variant and merged, so no written type changes. Both are stainlex's own readings, UNCONFIRMED against
Stainless. The types change no written output; before D2-e such an object blocked the target as an
`unsatisfiableComposition`.

**2026-11-05 (D3 fix round 1, I3): closed objects.** An object type and a model definition carry
`isClosed`: `true` when `additionalProperties: false` is on its own schema or on an `allOf` entry merged
into it. Such an entry closes the object to its own names, so at least to the names `properties`
lists, which is the reading a test value is judged by. No written type changes. Stainlex's own reading,
UNCONFIRMED against Stainless; the name `isClosed` is provisional.

**2026-11-06 (D5, T18; user ruling 2026-11-06): fields beside `type: string`.** A schema with `type: string`
that also lists `properties` or `additionalProperties` follows its `type`: it is typed, sent and tested
as a string, never as an object. Each ignored keyword raises the stainlex-only Warning
`Schema/KeywordIgnoredForType` ([F4](f04-diagnostics.md)), naming the keyword and the type. The benchmark
has one such schema (load-balancer pools `PATCH`). Other keyword and type pairs are not checked: no evidence
for them. The rule is stainlex's own, UNCONFIRMED against Stainless.

**2026-11-08 (M2c task 116, status note): `namingOverride` is re-owned to F7 (phase 2); `emptyUnion` is deleted.**
- A `typescript` entry of `x-stainless-naming` on a schema TypeScript writes inline, a non-`type_name` category on
  a declared model, or a `type_name` that clashes with another written name stays refused as `namingOverride`.
  No source shows its effect (erratum 33-R1), so the owner is F7 (phase 2), not M2. UNCONFIRMED (D38).
- This supersedes the list above that names `emptyUnion` as refused. A union whose every variant TypeScript omits
  is not refused: its holder is omitted from the written model as an excluded member is, and the kind is gone. No
  observed instance exists.
- `paramVariantTypeNameClash` (F7, phase 2, OD-58.2) is unchanged.

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 5 pass (`f7-acceptance-1` to `-5`, with `surface.api-md-type-names` for 5). Re-owned to phase 2 and not holding the page (ruling M74, D86): `param_model` conversion helpers and `force_params_generation` (no TypeScript form is sourced, Q29, 36-R1), `namingOverride` and `paramVariantTypeNameClash` (task 116, OD-58.2).

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- `paginated-response-naming` (39 rows): EVIDENCE FOUND in four SDKs (corrected 2026-11-11: the page-class rule holds in three, AN, LI and CF; OA's alias ends in `Page`, see the M5 task 493 note below) (R4 §3; AN `models.ts:55`, `beta/skills/skills.ts:132`; LI `disputes-v2.ts:29`; OA `audit-logs.ts:38`; CF `bgp-prefixes.ts:154`). The page alias is the item name pluralised plus the page class; an inferred item is `<Method>Response`. Owner: M5c build row; the exception cases rest on few instances and stay provisional.
- Per-resource method-name scope (388 rows): EVIDENCE FOUND (R4 §7; AN `MessageCreateParams` in `messages/messages.ts:2662` and `beta/messages/messages.ts:3531`; CF `zones/settings.ts:1566,2331` for the one numbered case). Names are scoped per resource, and a numbered fallback appears only between siblings of one parent. This contradicts D38's SDK-wide name set. Owner: M5c build row with its own mini-design, which amends D38; gate on the Cloudflare benchmark.
- `batch-params-type-reuse` (100 rows): PARTIAL (R4 §1). One instance (AN `messages/batches.ts:375`); the same SDK writes it inline in beta (`beta/messages/batches.ts:445`), so the rule is not recoverable. Owner: phase 3.
- `X`/`XParam` (40 rows): PARTIAL, with a contradiction (R4 §2). One schema used on both sides gives a Param twin in CF (`policies.ts:893,910`) and none in AN. Nobody should build "both-sided means Param". Owner: phase 3.
- `param_model` and `force_params_generation`: NO SOURCE (R4 §4). Owner: phase 3.
- `nested-deprecated-model-alias` (2 rows): hand-written, not generator output (R4 §5; AN `messages.ts:2521-2528`, added by human commit b88834fc, #706). Moved to [F37](f37-custom-code-preservation.md); dropped from F7.

**2026-11-10 (M5c task 490, evidence triage).** Rule: [provenance appendix](../07-implementation/phase-2-plan-v1.md) (banner before any generator switch; a line in a generated file from a bot codegen commit; identical across independent SDKs). "Phase 3" means owner "phase 3, re-check on new evidence". Pins and citations: [M5 TypeScript pool](../07-implementation/phase-2/m5-typescript-pool-v1.md). 
- `namingOverride` and `paramVariantTypeNameClash`: **phase 3.** No generated output paired with a spec shows either (the M4 task 308 reads cover method-name scope and paginated naming, not these). The refusals stay.

**2026-11-10 (M5 task 493): paginated response naming built (TypeScript).** The R4 evidence above is honoured. A paginated method declares no list body: an inline item takes the method's inferred response name (`SkillListResponse`) with its nested objects under it (`SkillListResponse.Source`), and a declared-model item keeps its model. The page alias is the plural of the item name, then the page class (`SkillListResponsesPageCursor`, `ModelInfosPage`, `DisputeV2sCursorPage`, `BGPPrefixesSinglePage`). Against Anthropic 0.85.0 the 39 `paginated-response-naming` rows close: 37 leave the list and 2 (`FileListResponse`) move to `response-model-name-uses`, the real config's `FileMetadata` giving that name. The exception cases stay provisional, and the Cloudflare benchmark has no name expectation to update. **Correction (fix round 1):** the page-class rule rests on three SDKs (AN, LI, CF), not the four R4 §3 lists. OpenAI is an observed exception: its pinned source (cf810ed5) ends the alias in `Page` whatever the class (`audit-logs.ts:38` `AuditLogListResponsesPage = ConversationCursorPage<...>`, `batches.ts:56` `BatchesPage = CursorPage<Batch>`); the cause (a config option or the generator vintage) is UNCONFIRMED, and stainlex follows the three SDKs that agree.

**2026-11-11 (M5 task 492, D38 amended by ON-24): the per-resource method-name scope built.** An inferred
method type name (params, response, stream event and split params) must be free only in its method's two
resource families: its resource's parent's family and its resource's own. A method of `$client` is in the
root family only. Otherwise the name gets the numbered fallback `<name><n>` from 2, as before. These stay
SDK-wide: declared model names, normalizer V2 shared names and the nested-type ruling. Numbering within a
family is UNCONFIRMED (D38). See the
[M5c design](../07-implementation/phase-2/m5c-method-scope-design-v1.md). In the AN parity derivation,
Beta's ten numbered names lose their number.

- **Known limitation (Task 493 review M1; ruling ON-32, option C).**
  - **What happens.** A paginated method whose item is a declared model declares no list body
    (`findDeclaredResponseType`). The SDK model still claims its `<Method>Response` name in the method's
    families, because names are claimed when methods are bound and pagination is decided after every
    binding.
  - **Effect.** A later inferred name of the same family could be numbered against a type that is never
    written.
  - **Measured.** On 2026-11-11 the effect was 0. The AN compile derivation has 2 such names and 0
    method-level `Name/Collision` findings on them. The CF benchmark lint config has none.
  - **Fixed in the writer.** The TypeScript writer's naming-override clash check skips these names.
  - **Fixing the SDK model** would mean deciding pagination at binding. That is left for a measured case.

**2026-11-12 (M5c task 494): resource class names in the type-name scope, and the union-merge Note.**
- **Class clashes.** Each resource's class name is claimed in its parent's family and the SDK-wide set
  before any method is mapped, so an inferred method type name or a V2 shared name that equals one is
  numbered with `Name/Collision`. A declared model is named before the tree exists, so it is renamed: one
  named like a class in its two families (`resolveTypeNameFamilies`; `$shared` against the top level) takes
  the next free `<name><n>` from 2, with `Name/Collision` at its config key, and the class keeps its name.
  Without it, a model `Cards` in `accounts` beside `accounts.cards` fails at `tsc`. Same-named
  sub-resources under different parents never clash. Every configured resource counts, whatever target
  excludes it. UNCONFIRMED (D38): no pinned SDK shows the clash, so the direction and scope are stainlex's.
- **The union-merge Note.** Normalizer V1 merges a `$ref`'d union into the union that names it, so its own
  `x-stainless-naming` has no type at that use. It is `Config/NotYetHonoured` only when no direct use
  carries it: carriers are counted as the build walks and reported at its end, so the order of uses does
  not matter. The variant's own overrides, beside its `$ref`, are still reported at the entry.

<!-- source: 02-spec/f08-openapi-extensions.md -->

## F8 — `x-stainless-*` OpenAPI extensions

**Area: core · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. An **`x-stainless-*` extension** is a vendor key placed in the OpenAPI spec rather than in the
config. API teams use these keys to keep SDK decisions next to the schema they affect. This feature reads
every documented extension, validates where it is placed and what shape it has, and hands it to the
feature that acts on it. Stainless customers' specs already carry these keys. Stainlex must honour them
unchanged, because many customers cannot edit an upstream spec (P1).

**Must do**
- **Read every extension in the catalogue below**, at its documented placement only.
  - The same extension at an undocumented placement is a Warning naming the valid placements.
  - Extensions survive [transforms (F5)](f05-openapi-transforms.md), so a transform can add or remove
    them.
- **Config wins over spec.**
  - When config and an extension both configure the same thing, the config wins and a diagnostic is
    raised.
  - For methods, an extension on an already-configured operation is `Method/XStainlessAlreadyConfigured`
    (Warning).
  - The same `x-stainless-method` value on two operations is `Method/XStainlessDuplicate` (Warning).
  - A malformed value is `Method/XStainlessInvalidSyntax` (Warning) or `Method/XStainlessInvalid`
    (Error). Models get the matching `Model/XStainless*` codes.
- **Unknown extensions are never dropped silently (P1).** An `x-stainless-*` key that is not in the
  catalogue raises `Config/UndocumentedKey` (Warning, [F4](f04-diagnostics.md)) naming the key and the
  closest documented one.
- **Strip extensions from emitted artefacts** that are not meant to carry them. The decorated spec of
  [F32](f32-openapi-target.md) keeps them only when configured to.

**Catalogue.** Placement and shape follow S1. The **Owner** column names the feature that acts on the
extension; it matches the [key mapping](../04-migration/key-mapping-extensions.md), which is canonical.

| Extension | Placement | Shape | Effect | Owner |
|---|---|---|---|---|
| `x-stainless-method` | Operation | `"res.sub.method"` / `"$client.x"`, or `{path, …method options}` | Binds the operation to a resource method from the spec side | [F6](f06-resources-and-methods.md) |
| `x-stainless-deprecation-message` | Operation, Schema | string | Message shown with `deprecated: true` | F6 (schema placement applied by [F7](f07-models-and-naming.md)) |
| `x-stainless-model` | Schema | `"res.model"` / `"$shared.x"`, or `{path}` | Declares a model from the spec side | F7 |
| `x-stainless-skip` | Schema | bool or language list | Skips generating the schema | F7 |
| `x-stainless-model-skip` | Schema | bool or language list | No named model; the type is still generated inline | F7 |
| `x-stainless-model-only` | Schema | language list | Generates the named model only in the listed languages | F7 |
| `x-stainless-override-schema` | Schema | Schema Object | Replaces the schema for generation only | F8 |
| `x-stainless-param` | Request-body schema, Parameter, a parameter's schema (erratum 40-R1) | `false` or a name string | `false`: no named params type; string: names it, or renames the parameter | F7 |
| `x-stainless-empty-object` | Schema, Parameter | bool | An empty object, not an unknown type | [F19](f19-serialisation-and-presence.md) |
| `x-stainless-any` | Schema | `true` | Accepts any JSON; silences the bare-`{}` note | F7 |
| `x-stainless-naming` | Schema (any, inline variants and array `items` included; erratum 33-R1) | language → category (e.g. `type_name`) → name | Per-language name override | F7 |
| `x-stainless-variantName` | `oneOf`/`anyOf` variant | string | Names a variant without making it a model | F7 |
| `x-stainless-renameMap` | Enum schema | new name → original value | Renames enum members, including non-identifier values | F7 |
| `x-stainless-const` | Single-value enum | bool | The value never widens; the SDK sets it automatically | F7 |
| `x-stainless-nominal` | Enum schema | bool | A distinct type rather than an alias (Go only today) | [F23](f23-go.md) |
| `x-stainless-enum-deprecations` | Enum schema | array parallel to `enum`: `false`, `true` or a message | Per-member deprecation | F7 |
| `x-stainless-pagination-property` | Property in a pagination scheme | `{purpose, from_header?, is_top_level_array?, required?}` | Assigns a pagination purpose | [F13](f13-pagination.md) |
| `x-stainless-useDefault` | Parameter (top-level) | bool | Sends the schema `default` when the caller omits the value | F19 |
| `x-stainless-soft-required` | Parameter | bool | Required in the signature, not enforced on the wire | F6 |
| `x-stainless-typescript-use-array-suffix` | Schema | `true` | Legacy: appends `Item` to a type used in an array (an inline item; on a declared model not honoured, erratum 33-R2) | [F21](f21-typescript.md) |
| `x-stainless-go-rename-response-model` | Schema | `true` | Keeps a model's earlier Go name once it appears in responses; advised by `Go/AddedParamsSuffix` (S9) | [F23](f23-go.md) |
| `x-stainless-only` | Media Type Object | language list | Restricts that content type to the listed languages | F8 |
| `x-stainless-snippets` | Operation | language → snippet | Hand-written snippets override the generated docs examples | [F36](f36-code-samples.md) |
| `x-stainless-examples` | Operation | `{title, request (per-language), response}` | Custom examples | [F45](f45-docs-site.md) |
| `x-stainless-terraform-configurability` | Property | `required`, `computed`, `optional`, `computed_optional` | Whether a Terraform user can set the attribute | [F29](f29-terraform.md) |
| `x-stainless-collection-type` | Array property | `list` (default) or `set` | Terraform collection kind | F29 |
| `x-stainless-terraform-always-send` | Property | bool | Always sent on update (computed attributes only) | F29 |
| `x-stainless-auth` | `security_schemes` entry | `{scheme_keyword?, disable_base64?}` | Auth prefix keyword and Basic encoding | [F11](f11-authentication.md) |
| `x-enum-descriptions` | Enum schema | array of strings | Member descriptions (not a Stainless-prefixed key) | F7 |

- S1 also has a Webhooks section, and it is empty.
- S1 documents no extension on security schemes or at the document root.
  - `x-stainless-auth` is documented only inside the config's `security_schemes` (S3).
  - Whether it is also read from `components.securitySchemes` is UNCONFIRMED. Stainlex reads it in both
    places, with config winning.
- **Two placements are widened beyond S1's table, from real usage (UNCONFIRMED, D38).** The Anthropic
  OpenAPI spec the parity gate uses (`test/parity/anthropic-0.85.0`, SDK 0.85.0) carries both:
  - `x-stainless-nominal` on `{const, description}` union variants: a `const` schema holds the enum
    and single-value-enum placements.
  - `x-stainless-pagination-property` on request query-parameter schemas: a parameter's schema holds
    the pagination-property placement. Any property also does, because the pagination scheme is in
    the config.
- **`Config/NotYetHonoured` for an extension follows F2's tiers by reach.** An extension on a node no
  generated target writes (nothing under a configured method's operation or a declared model, `$ref`s
  followed) is a Note. Only a reachable one takes the output-effect tier.

**Stainless behaviour honoured**
- The catalogue, placements and shapes come from S1. `x-enum-descriptions` comes from S11, and
  `x-stainless-go-rename-response-model` and the diagnostic codes from S9.
- S1's purpose list for `x-stainless-pagination-property` omits `has_next_page`, `max_per_page` and
  `previous_cursor_param`, which S3 lists. Stainlex accepts the union of the two lists.
- Reference: [OpenAPI extensions](../03-stainless-reference/openapi-extensions.md).

**Out of scope**
- The behaviour each extension triggers. That is specified on its owner's page.
- Extensions from other generators (`x-speakeasy-*`, `x-fern-*`). Importing them is not planned.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S1: https://www.stainless.com/docs/openapi/extensions/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S11: https://www.stainless.com/docs/openapi/requirements/, retrieved 2026-10-28.

**Acceptance**
1. A spec using every catalogue extension at its documented placement builds with no extension
   diagnostics, and each extension changes the output as its owner page specifies.
2. `x-stainless-method: accounts.list` on an operation that the config already binds raises exactly one
   `Method/XStainlessAlreadyConfigured`, and the config binding is used.
3. `x-stainless-modle` (a typo) raises a Warning suggesting `x-stainless-model`.
4. `x-stainless-skip: [go]` on a schema removes it from the Go SDK only.

**M1a status** (2026-11-01, `in-progress`). M1a task 14 built the catalogue, placement and shape
checks and acceptance 3; task 20 built acceptance 2 and the SDK-model half of acceptance 1, whose
output half waits on each owner (below). Every catalogued extension is now read into
an SDK-model field, the config winning where both set one (`OAS/ExtensionOverriddenByConfig` for
`x-stainless-auth`, `Model/DuplicateDefinition` for a model, `Method/XStainlessAlreadyConfigured`
for a method). The Go, Terraform, snippet and example fields are carried only ([D31](../06-decisions/decision-log-phase-1.md)).
A field that would change TypeScript output before its owner lands is refused by the TypeScript
writer: the auth keyword (F11), an empty object and a sent default (F19), and a request or success
response media type `x-stainless-only` keeps from TypeScript (owner F15 (M2): choosing another media
type needs a non-JSON encoder). The array suffix is read on any schema that is not a
declared model's: an inline array item is named its property's singular plus `Item`
(`Request.RequestItem`, erratum 33-R2, ruling R15). On a declared model, whose name the config
gives, its effect is UNCONFIRMED, so it is `Config/NotYetHonoured`. `x-stainless-naming` is read on
any schema and carried by the type, union variant or model built from it (M1b task 33). Each
schema's overrides have one carrier: the type built from it, else the union variant it is, else
none, and then they are `Config/NotYetHonoured`; this single-carrier rule is UNCONFIRMED (D38), since
only where an override may stand is researched (Q14). A
`typescript` `type_name` on a declared model renames it in TypeScript; every other TypeScript
override is refused, owner F7 (M2). An override nothing can carry, such as one on a string
property, is `Config/NotYetHonoured`: an Error for an entry of a generated target (`typescript`
today), else a Note. On an
operation it is `OAS/ExtensionMisplaced`, because no source places it there (erratum 33-R1,
ruling R14). A `type_name` is PascalCased with the SDK's casing, so
`custom_casings` and the initialisms win (UNCONFIRMED, M76).
`x-stainless-deprecation-message` is read on an operation, a declared model's schema, a property, a
union variant (M1b task 34, ruling R24) and a parameter's own schema other than a path parameter's
(M2a task 9); on an array item, a path parameter's schema, or a union entry the union collapses to, it
is `Config/NotYetHonoured`. A parameter written with `content` reads its first media type's schema as
its own (fix round 3). At each placement a message beside no `deprecated: true` is
`Schema/DeprecationMessageWithoutDeprecation` (Warning) and ignored. On an operation the method's
`deprecated` config wins over the spec; an alias keeps only its own config's deprecation, because how
Stainless treats an alias of a deprecated operation is UNCONFIRMED. The placement is honoured on every
operation and property node, including an operation no method binds and a property nothing reaches;
those are never read, so a message without `deprecated: true` there raises no warning, and no output
depends on them.
F13 (M1b task 43) reads `x-stainless-pagination-property` in a pagination scheme's `request` and
`response`: `purpose`, `from_header`, `is_top_level_array` and `required`. Decided under D38
(UNCONFIRMED):
- `x-stainless-method` must name a resource the config has (else `Method/XStainlessInvalid`, as for
  a model); its object form may not set `endpoint`, `to` or a `type` other than `http`;
- a config `x-stainless-auth` replaces the spec's as a whole block, not key by key;
- `x-stainless-snippets`, an example's `request` and `x-stainless-naming` accept the config's
  language names as keys;
- `x-stainless-terraform-always-send` beside `required` or `optional` is
  `Terraform/XStainlessAlwaysSendInvalid`; beside no configurability it is kept;
- `x-stainless-empty-object` makes a schema without a `type` an object; on a schema of another
  type (a 3.1 type list naming `object` is an object) it is `OAS/ExtensionShapeInvalid`; on a
  parameter whose schema `$ref`s a declared model the parameter keeps the model, and the reference
  sets `isEmptyObject` (M58, F19, M1b task 39), carried data no writer reads yet: the TypeScript writer
  writes the model by name. It writes a named empty interface, `<Parent>.<Property>`, for an inline
  empty object (erratum 39-R1);
- `x-stainless-useDefault` is honoured on a top-level query parameter (F19, M1b task 39): the default
  is checked against the parameter's type, and one that does not fit is `OAS/InvalidDefault` (Note)
  and ignored; `x-stainless-const` on a required or soft-required parameter is filled in by the SDK
  (F19, M1b task 39);
- a valid `x-stainless-override-schema` is scanned as the schema it replaces, so its own
  extensions are checked and honoured as if they stood on its owner; an extension beside it, or
  anywhere beneath the schema it replaces, is `OAS/ExtensionMisplaced` (generation never reads
  it), and an override that is not a schema object is `OAS/ExtensionShapeInvalid` and ignored;
- a `x-stainless-pagination-property` purpose must be one of the documented purposes; on a spec
  schema its other keys are `Config/NotYetHonoured` (Note), because stainlex reads them only in a
  pagination scheme; a component schema a parameter's schema `$ref`s holds the placement, as the
  parameter's own schema does;
- the Terraform extensions of an inline request-body property, which a body parameter cannot
  carry, are `Config/NotYetHonoured` (ruling M52);
- an `x-stainless-naming` category must be a snake_case name.

M1b task 40 reads `x-stainless-only` on the media types of an operation's success response (its first
`2xx` or `2XX` status, inline or through `components.responses`) into `IMethodModel.responseMediaTypes`;
on another response it stays `Config/NotYetHonoured`. A string `x-stainless-param` on a parameter, or
on a parameter's own schema, renames the parameter: Anthropic's spec writes `x-stainless-param: betas`
inside the `x-stainless-override-schema` of its `anthropic-beta` header's schema, and the published SDK
names the argument `betas` (erratum 40-R1, evidence AN). So the placement "a parameter's schema" is
added beside the Parameter Object. The Parameter Object's name wins over its schema's (UNCONFIRMED,
D38). The rename holds in the SDK model for every location; the TypeScript writer names the params field
or argument by it and sends the value under the wire name. Header parameters stay refused. A string on
the schema of a request body sent whole, when no other parameter makes a params object, names nothing,
so the SDK model reports it `Config/NotYetHonoured` (Error, owner F8 (M2)), as `x-stainless-param: false`
is everywhere.

Still to build:
- acceptance 4, which needs the Go target ([F23](f23-go.md));
- the behaviour each carried field triggers, on its owner's page (F11, F13, F19, F21, F23, F29, F36,
  F45), and the TypeScript naming overrides other than a model's `type_name` (F7, M2);
- the Go rename on a schema that is not a declared model, and the array suffix on a declared model;
- the model extensions on a schema that is not a declared model, and `x-stainless-param` as `false`
  (owner F8 (M2));
- the `x-stainless-pagination-property` keys other than `purpose` on a spec schema, and
  request-body Terraform attributes (F13, F29).

**M1b status** (2026-11-04, task 48, `in-progress`, ruling M74). Acceptance 2 and 3 pass. Acceptance 4
passes at the SDK-model level (`f8-acceptance-4`), the standard D31 sets for a criterion that needs
Go and the one F6 acceptance 4 is held to; it is re-checked on Go output with F23.
Acceptance 1's SDK-model half passes too. Its output half now holds in TypeScript for the extensions whose owners
M1b built: the auth keyword (F11, task 42), the pagination property in a scheme (F13, task 43), the
empty object, sent default and filled constant (F19, task 39), the array suffix on an inline item and
`x-stainless-naming` `type_name` (F21 and F7, task 33), and the deprecation message (task 34). What
holds F8 at `in-progress`, with its owner:
- acceptance 1's output half for the carried-only extensions, proven at the SDK-model level (D31)
  and re-checked on each target's output: Go ([F23](f23-go.md)), Terraform
  ([F29](f29-terraform.md)), snippets ([F36](f36-code-samples.md)) and examples
  ([F45](f45-docs-site.md));
- `x-stainless-param: false`, and a string `x-stainless-param` that names nothing: F8 (M2);
- the TypeScript naming overrides other than a declared model's `type_name`: F7 (M2);
- the M1a note's other items: the Go rename on a schema that is not a declared model, the array
  suffix on a declared model, the model extensions on a schema that is not a declared model, the
  `x-stainless-pagination-property` keys other than `purpose` on a spec schema (F13), and request-body
  Terraform attributes (F29).

**2026-11-06 (M2a task 9; D73, D82): skip and deprecation on referenced components.** The
Cloudflare benchmark's 60 `Config/NotYetHonoured` Errors for `x-stainless-skip` and
`x-stainless-deprecation-message` sat on component schemas reached by `$ref`, on `allOf` entries and on
one request body. Both extensions, and `x-stainless-model-skip` and `x-stainless-model-only` beside the
skip, are now read there:
- on a component schema that is no declared model, when every use is a property, a union variant or
  a query, header or cookie parameter's schema that `$ref`s it directly or as its lone `allOf` entry.
  The use takes the component's skip, united with its own, and its deprecation when it has none (F-3,
  confirmed for a skip and a deprecation on a property, on Cloudflare's SDK v7.3.0; "own wins", the
  set union and `only` handling are UNCONFIRMED). A component also used anywhere else (a response root,
  an array item, a request body, a path parameter, or the sole non-null entry of a union, which
  collapses to it) stays `Config/NotYetHonoured`; its property, variant and parameter uses still take
  it. A skip or deprecation written inline on such a collapsed entry is `Config/NotYetHonoured` too,
  because no variant is built from it (fix round 2). Under normalizer V1, a union component that a variant `$ref`s is merged into the enclosing union,
  so its skip and deprecation are reported `Config/NotYetHonoured` where they are written (fix round
  1). The `$ref` is followed one hop;
- on a parameter's own schema; a path parameter's skip that leaves typescript out, and its deprecation,
  stay not honoured, because no source says how a URL segment is left out, and whether TypeScript
  tags one depends on whether the config makes it positional. The model carries neither;
- as `x-stainless-skip: true` on an `allOf` entry of a schema that is no declared model, which skips
  the whole schema it composes, so the property using it is absent (ruling 9-a, overturning F-4, D82). The list form there stays not
  honoured;
- on a request body's own schema, united into each body field or the whole-body parameter (F-5,
  UNCONFIRMED: Cloudflare's one instance is a `terraform` skip, which changes no TypeScript).

The Cloudflare lint now raises none of the 60; the 14 `OAS/ExtensionMisplaced` Warnings naming the two
extensions (on operations and Parameter Objects) are unchanged.


**Note 2026-11-10** (M3 task 235). `x-stainless-param: false` and a string `x-stainless-param`
that names nothing are re-owned to F8 (phase 2). This replaces the "F8 (M2)" owner given above,
which is left as first written. The code already names that owner (`honoured-extensions.constant.ts`,
`endpoint-shape-report.service.ts`), and each stays `Config/NotYetHonoured`.
- `false`: the sources give its meaning, "no named params type" (S1;
  [OpenAPI extensions](../03-stainless-reference/openapi-extensions.md)). None of them shows the
  TypeScript form. [TypeScript output observed](../03-stainless-reference/typescript-output-observed.md)
  lists it under "Not observed (UNCONFIRMED)", and raw 09 §11 records that [EX] never showed it.
  Writing a form would mean inventing an output shape, so it waits for a reference SDK that uses it.
- A string that names nothing, on a request body sent whole with no other params-object
  parameter: no source describes it.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F6](f06-resources-and-methods.md), [F7](f07-models-and-naming.md)
**Applies:** [P1, P6](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, round 3, D86, ruling M74): status `built`.** Every criterion the page owns passes.
- Acceptance 1: `f8-acceptance-1` (`every-extension.acceptance.spec.ts`, the aggregate test and one per extension field): every catalogue extension at its placement gives no extension diagnostics and sets its model field. The TypeScript output half is built for the extensions whose owners landed in M1b (the M1b status note above).
- Acceptance 2: `f8-acceptance-2`. Acceptance 3: `f8-acceptance-3`. Acceptance 4: `f8-acceptance-4`, at the SDK-model level, the D31 standard; it is re-checked on Go output with F23 (phase 2), as F6 acceptance 4 is.
- Owned by phase 2 or by another feature, and not holding the page: the output half of the carried-only extensions on Go, Terraform, snippets and examples ([F23](f23-go.md), [F29](f29-terraform.md), [F36](f36-code-samples.md), [F45](f45-docs-site.md)); `x-stainless-param: false` and a string `x-stainless-param` that names nothing, F8 (phase 2, task 235 note above); the TypeScript naming overrides other than a declared model's `type_name`, F7 (phase 2); the Go rename, the array suffix on a declared model and the model extensions on a schema that is no declared model; `x-stainless-pagination-property` keys other than `purpose` (F13, phase 2, D86); request-body Terraform attributes (F29).

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- `x-stainless-param` string form: EVIDENCE FOUND (R5 §7; CF-SPEC `R2 Bucket.json` line 5620 with CF-TS `r2/buckets/buckets.ts:203-209`, `storage_class` sent as header `cf-r2-storage-class`). A string on a nested schema property does not rename a header argument. Owner: M5c build row.
- `x-stainless-param: false`: NO SOURCE (R5 §7). Owner: phase 3.

**2026-11-10 (M5c task 498): the string form is built.** The R2 header parameters carry the string on the parameter's own schema (`cf-r2-storage-class`: `allOf` of the storage-class component, with `x-stainless-param: storage_class`). The SDK model already read that placement (erratum 40-R1), and the TypeScript writer writes it: the params field is `storage_class` and the header goes out as `cf-r2-storage-class`, as CF-TS `r2/buckets/buckets.ts:203-209` shows. Task 498 pins it with `x-stainless-param-header.acceptance.spec.ts`. The same spec's other R2 header, `cf-r2-jurisdiction`, takes the string through a `$ref` to a component schema (`r2_jurisdiction`); that placement is still `OAS/ExtensionMisplaced` and the header keeps its wire name, because no source here shows the SDK name for it (UNCONFIRMED, D38). `x-stainless-param: false` stays `Config/NotYetHonoured`, owner phase 3.

<!-- source: 02-spec/f09-config-bootstrap.md -->

## F9 — Config bootstrap (`stainlex init`)

**Area: core · Phase 2 · Stainless parity: functional (deterministic in place of LLM-drafted)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. Someone starting from a bare OpenAPI spec needs a first config. This feature writes one:
`stainlex init` reads the spec and proposes the resources, methods, models, pagination, auth and
environments. The user then refines the result with diagnostics. Stainless customers who are migrating
already have a config and use [F46](f46-stainless-migration.md) instead.

F9 owns no config key. It *writes* keys that other features own.

**Must do**
- **Deterministic guess (P3).** The same spec always produces the same config, byte for byte. No network
  call is made and no model is consulted, unless the user has explicitly enabled the optional LLM
  assist plugin, which is off by default ([D13](../06-decisions/decision-log.md)).
- **Resources and methods** ([F6](f06-resources-and-methods.md)):
  - Group operations by their first non-parameter path segment. Fall back to the first tag when paths
    are flat.
  - Nest further segments as `subresources`.
  - Name methods by REST shape:
    - `get` on a collection becomes `list`
    - `get` on an item becomes `retrieve`
    - `post` on a collection becomes `create`
    - `put`/`patch` on an item becomes `update`
    - `delete` becomes `delete`
    - anything else uses the snake_cased `operationId`
  - Name collisions are resolved deterministically and each is reported as a Note.
- **Models** ([F7](f07-models-and-naming.md)):
  - Declare one model per resource from the item schema its `retrieve`/`create` returns.
  - Also declare a model for every component schema referenced from three or more places.
  - Put cross-resource models in `$shared`.
  - Every other candidate is left to `Model/Recommended`.
- **Pagination** ([F13](f13-pagination.md)): for `list` methods, match response shapes against the six
  scheme types and propose one named scheme per distinct shape, with its purposes filled in. A shape
  that matches no type is left out and reported, not guessed.
- **Auth and client options** ([F10](f10-client-and-environments.md), [F11](f11-authentication.md)):
  - Turn each `components.securitySchemes` entry into a client option with `auth.security_scheme`.
  - Basic auth gets `username`/`password` roles. OAuth2 client credentials gets `client_id`/`client_secret`
    roles.
  - Each option gets `read_env: <ORG>_<NAME>`.
- **Environments:** one entry per `servers[]` URL, named from its `description` where there is one. The
  first server becomes the default.
- **Editions:** write the newest top-level edition and the newest edition for each enabled target
  ([F3](f03-editions.md)). Unlike a missing edition, which means the oldest, a new project starts
  current.
- **Explain itself.**
  - Every guessed block carries a YAML comment saying which rule produced it.
  - `init` then runs a full diagnostic pass and prints the result, so the user starts from a known list
    of things to refine.
- **Never overwrite.** If a config already exists, `init` writes `stainlex.init.yml` alongside it and
  prints a diff. It never replaces the existing file.
- **Workspace.** `init` also writes the stainlex workspace file ([F2](f02-config-file.md)), with the spec
  path, the config path and one `output_path` per target.

**Stainless behaviour honoured**
- Stainless drafted the first config with an LLM on first generation. The same capability was exposed as
  the `Configs Guess` API and the GitHub Action's `guess_config` input. `stl init` was a wizard that
  created or linked a project ([raw 03 §1–2](../99-method/raw/03-platform-and-workflow.md)).
- The model guidance (one model per resource, consider a model at three or more uses) comes from S15.
- Reference: [platform workflow](../03-stainless-reference/platform-workflow.md).

**Beyond Stainless**
- The guess runs offline and is reproducible.
- Each guessed block is annotated with its reason.

**Out of scope**
- LLM-drafted configs and naming suggestions in the default path. They exist only through the optional
  assist plugin ([D13](../06-decisions/decision-log.md)): opt-in, user-supplied key, never run in CI by default.
- Interactive wizards for project linking. Stainlex has no hosted projects (P8).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- `Configs Guess` and `guess_config`: https://www.stainless.com/docs/llms.txt and
  https://github.com/stainless-api/upload-openapi-spec-action, retrieved 2026-10-28.
- `stl init`: https://www.stainless.com/docs/quickstart-cli/, retrieved 2026-10-28.
- S15: https://www.stainless.com/docs/sdks/configure/, retrieved 2026-10-28.

**Acceptance**
1. `stainlex init` on the Petstore spec writes a config that builds with zero Errors. Running `init`
   twice gives byte-identical files.
2. A spec with `GET /accounts`, `GET /accounts/{id}` and `POST /accounts` produces
   `accounts.methods.{list, retrieve, create}` and an `accounts.models.account` model.
3. A cursor-paginated list response with `data` and `next_cursor` produces a `cursor` scheme with the
   `items` and `next_cursor_field` purposes.
4. Running `init` where `stainless.yml` exists leaves it untouched and writes `stainlex.init.yml`.

**Note (2026-11-10, M7 task 601, ON-13 item 5).** A name collision during `init` raises `Name/Collision` at Stainless's Warning severity, not Error. The acceptance criteria above are unchanged.

**Note (2026-11-11, M7 task 604).** Two `init` details are stainlex's own choices, not Stainless behaviour. The shared-prefix strip never removes a path's last literal segment, so a single path `/v1/accounts` loses only `/v1`. Resources are listed in the order the sorted operation walk first meets them, not alphabetically. The acceptance criteria are unchanged.

**Note (2026-11-11, M7 task 605).** Four method-naming details are stainlex's own choices, not Stainless behaviour. A path is an item path when its last segment is a parameter, so `POST /a/{id}/close` is `create` in the `close` subresource. An operation with no `operationId` that F9's table does not name is called `<method>_<last literal segment>`. On a duplicate name the first operation in the sorted walk keeps it and each later one falls back to its `operationId`. A method still clashing gets `_2`, `_3` appended to its shape name. Each renamed method raises one `Name/Collision` warning. The acceptance criteria are unchanged.

**Note (2026-11-11, M7 task 606).** Model selection has six details that are stainlex's own choices, not Stainless behaviour. A reference location is one `$ref` in `paths` (path-level parameters included) or in `components` (schemas, parameters, request bodies, responses); a schema's `$ref` to itself is not a location, and webhooks are not counted. A resource uses a component when one of its own operations references it directly, and a nested resource is a different resource from its parent, so a component shared by a parent and its child goes to `$shared`. A component referenced three or more times that no resource uses directly also goes to `$shared`, because no single resource owns it. The item schema is the first three-digit `2xx` response in code-point order whose chosen media type (`application/json`, else the first in code-point order) has a direct `$ref` schema; a local `components.responses` `$ref` response is followed one level, and `create` is read only when `retrieve` gave none. A model is named by the snake_cased component name, and when two components in one scope snake to the same name the first in component-name order keeps it. `init` raises no `Model/Recommended` itself: F7's pass raises it for what is left. The acceptance criteria are unchanged.

**Note (2026-11-11, M7 task 608).** Auth, environments and editions details that are stainlex's own choices, not Stainless behaviour. A scheme that is not Basic or OAuth2 client credentials (bearer, API key, the other OAuth2 flows, OpenID Connect, a `$ref` entry) gets one `value` option. Options are named after their scheme (`<scheme>_username`, `<scheme>_password`, `<scheme>_client_id`, `<scheme>_client_secret`, or just `<scheme>`; task 609 adds `_value` where a shipped target's client already uses the name), schemes are listed in code-point order, and an option name an earlier scheme took gets `_2`, `_3`. `<ORG>` is the `--org` value or `info.title`, each run of non-alphanumerics made one `_`, upper-cased. An environment is named from its `description` as snake_case words, `environment_<n>` (1-based position) when it has none, with `_<n>` appended on a repeated name; URLs are kept as written, and each `{variable}` in them gets one `server_variable` client option (F10), named after the variable, with `default` and `description` taken from the server's `variables` entry (the first server to mention a variable wins, `enum` is not written because F10 has no key for it), so the fresh config has no `Environment/InvalidURL`. A target's edition is the newest *verified* row of the edition registry for it (`EditionService.newestVerifiedEdition`); a later unverified row, such as the later Go editions, is skipped so `init` never writes an edition that raises `Config/UnverifiedEdition`. The acceptance criteria are unchanged.

**Note (2026-11-11, M7 task 607).** Pagination matching is stainlex's own table, not Stainless behaviour: Stainless published no matcher for `init`, so the wire names (`data`, `next_cursor`, `starting_after`, `offset`, `page` and the rest, in `init-pagination-matchers.constant.ts`) are common API conventions chosen here; the purposes and the `request`/`response` split are F13's. Only a `get` method named `list` is matched, inside a resource or at the top level. A response that is itself an array has no fields, so it stays unmatched. A type is proposed when every purpose F13 requires of it is found by name and JSON type, query parameters and `components.parameters` `$ref`s included, and the response body's direct properties (one `$ref` hop) are the fields. Types are tried in the order `cursor_id`, `cursor`, `offset`, `page_number`, `cursor_url`, and the first fit wins. Lists of one type, field names and field types share one scheme, named `<type>_page`, then `_2`, `_3`. `fake_page` and `max_per_page` are never proposed (both UNCONFIRMED in F13). A list that fits nothing gets no scheme, and `init` raises nothing for it itself: the emitter writes `paginated: true` on that method, so F13's pass raises `Method/PaginatedWithoutMatchingScheme` (Warning) for it, once per method, and nothing is dropped silently. F13's pass raises that code only for a method with `paginated` set. The acceptance criteria are unchanged.

**Note (2026-11-11, M7 task 609).** Emitter, write path and command details that are stainlex's own choices, not Stainless behaviour. Every key `init` writes is one the config schema models. The config opens with a `# init: <rule id>` comment above `organization`, `edition`, `environments`, `client_settings` (and each option), `targets`, `pagination`, each resource, each `methods` and `models` map (a model's id names the rule that declared it) and each list left unmatched; rule ids are stainlex's own names. `organization.name` is `--org`, else `info.title`, as written, and `targets.typescript.package_name`, which the schema requires, is that name in kebab-case; no other target gets a `package_name`. Methods are the shorthand `"<verb> <path>"` with the path as the spec writes it (after no prefix strip); top-level methods go under `resources.$client`, shared models under `resources.$shared`; a list that fits no pagination scheme is the object form `{ endpoint, paginated: true }`, so F13 raises `Method/PaginatedWithoutMatchingScheme`. An operation whose only response is `default` is left out of the resources and written under `unspecified_endpoints` with a `# init: default-only-response` comment, because binding it raises `Response/OnlyDefaultResponse` (Error); F6's `Endpoint/IsIgnored` (Note) reports it, deleting its line undoes the choice, and the Petstore builds with zero Errors. A client option (a scheme's or a server variable's) whose name a shipped target's client already uses gets `_value` appended, then `_2`, `_3`: each writer's language profile says which names are taken (`isClientOptionNameFree`), so the TypeScript client's members, constructor names (`environment`, `opts`, `timeout`, `fetch`, `logger`, `console`) and `<scheme>Auth` helpers are covered (`petstore_auth` gives `petstore_auth_value`). Every name-keyed map is printed in the documented order (`$shared`, `$client`, then walk order; code-point order for options and environments), including an integer-like name such as `2`, which a plain JavaScript object would list first. `init` reads one spec (`--spec`, else `openapi.yml` or `openapi.json`) with no transforms and enables every shipped target. `--config` is refused on `init` (exit 2), since `init` writes a config and does not read one. The `sdks/<target>` output path is for the workspace file only; D36 is unaffected, because `build` still refuses a target with no `output_path`. Where no config exists it writes `stainlex.yml` and `.stainless/workspace.json` (the spec, the config and `sdks/<target>` output paths); a workspace file that already exists is left as it is. Where a config exists it writes `stainlex.init.yml` beside it and prints the changed lines (`-` only in the existing file, `+` only in the new one), writes no workspace file (one naming the new file would redirect discovery away from the user's config), and refuses with exit 2 when `stainlex.init.yml` exists too. Files are created with an exclusive write, never over another. The proposed config is loaded and validated from its bytes before anything is written; one that fails is a stainlex bug (exit 1) and nothing is written. The diagnostic pass is `lint` over the written config, merged with the guess's own findings (`Name/Collision`, located at the operation in the spec). A workspace write that fails removes the config this run wrote, so a rerun takes the same branch. The assist seam (`IAssistProvider`) receives a copy of the finished config (`IInitConfig`) and may return comment text per key; each line becomes a whole `#` line above that key, so the data written is byte-identical with or without a provider, and none is registered by default. `--format json` prints the same document as `lint`. The acceptance criteria are unchanged.

**Note (2026-11-11, M7 task 610).** The four acceptance criteria are now named tests, `f09-acceptance-1` to `f09-acceptance-4` in `packages/core/src/services/init.acceptance.spec.ts` (core, not bootstrap, because the specs run the real `IStainlexCore.init` and core depends on bootstrap). Each runs `init` on a fixture spec in a temporary directory: the Petstore `openapi3.yaml` gives 0 Errors and identical SHA-256s for every written file over two runs, and the Swagger 2 `swagger.json` (raising `OAS/Swagger2Upgraded`) gives the same config; an accounts spec gives `list`, `retrieve`, `create` and the `account` model; a `data` plus `next_cursor` list gives a `cursor` scheme with the `items` and `next_cursor_field` purposes; an existing `stainless.yml` keeps its SHA-256, `stainlex.init.yml` is written, and a second run exits 2. Every Must-do and acceptance criterion the page owns now passes (tasks 604 to 610), so the page is `built`. The acceptance criteria are unchanged.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F2](f02-config-file.md), [F3](f03-editions.md),
[F4](f04-diagnostics.md), [F6](f06-resources-and-methods.md), [F7](f07-models-and-naming.md),
[F10](f10-client-and-environments.md), [F11](f11-authentication.md), [F13](f13-pagination.md)
**Applies:** [P3, P6, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f10-client-and-environments.md -->

## F10 — Client options and environments

**Area: runtime · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature defines the generated client's constructor and three things it controls:
- **client options** (`client_settings.opts`), named constructor arguments that can read environment
  variables and are sent on requests;
- **environments**, the named base URLs;
- **default headers**.

Every other runtime feature reads its settings from the client this feature builds.

**Must do**
- Generate one client class, named `client_settings.default_client_name`, which defaults to
  `organization.name`.
- Generate an async variant where the language has one ([F18](f18-escape-hatches.md)).
- Generate one constructor argument per `opts` entry, typed by `type` (`boolean`, `number`, `string` or
  `integer`) and documented by `description`.
- Use `example` in generated tests and snippets.
- Use `client_settings.default_client_example_name` (default `client`) as the variable name in every
  snippet.
- Generate the environments as a language-native enumeration plus a base-URL override.

**Target contract** (identical in every SDK; tested by the [conformance suite (F20)](f20-target-contract.md))
1. **Option resolution.** Each option resolves from the explicit constructor argument, then the
   environment variable named in `read_env`, then `default`.
2. **Required options.**
   - A required option with no resolved value fails at construction, with a client-side error naming the
     argument and its environment variable. It never fails later, at request time.
   - Stainless's guide treats `nullable: false` as required. The config reference's wording is ambiguous,
     so the exact rule is UNCONFIRMED.
3. **Base URL resolution.**
   - The order is: explicit base-URL argument, then `<PREFIX>_BASE_URL`, then the explicitly chosen
     environment, then the **first** entry of `environments`.
   - `<PREFIX>` is `client_settings.default_env_prefix`. It defaults to the organization name, converted
     to upper snake case.
4. **Ambiguous URL.** If the caller sets an environment *and* a base URL is present, whether by argument
   or by `<PREFIX>_BASE_URL`, construction fails with an error saying the two conflict. The caller can
   explicitly clear the base URL to use the environment.
5. **Server variables.**
   - An option with `server_variable: <var>` fills `{var}` in the chosen environment URL. The value is
     percent-encoded.
   - An unfilled variable fails at construction.
   - An invalid URL template is `Environment/InvalidURL` (Error) at generation time.
6. **Option transport.** An option's resolved value is sent on every request as:
   - the named header (`send_in_header`);
   - a query parameter (`send_as_query_param`);
   - a JSON body property (`send_as_body_param`);
   - a path parameter (`send_as_path_param`).

   A per-request value of the same name overrides it.
7. **Default headers.**
   - `client_settings.default_headers` are sent on every request.
   - Resource-level `default_request_options.headers` are sent on that resource's methods.
   - A per-request header overrides both. A per-request *removal* (TS `null`, Python `Omit`, Go
     `WithHeaderDel`) removes the header entirely.
   - Merge precedence: client defaults, then resource defaults, then auth ([F11](f11-authentication.md)),
     then platform headers ([F18](f18-escape-hatches.md)), then per-request.
   - **Amended 2026-11-07 (D67, M2a task 26):** the order is Anthropic's. See the task 26 note under
     "Stainless behaviour honoured".
8. **Copy with options.**
   - The client offers a copy with overridden options, so the original is never mutated.
   - Setting an environment on the copy clears an inherited base URL.
9. **Construction is pure.** It never performs network I/O. Auth token fetching is lazy
   ([F11](f11-authentication.md)).

**Per-language surface**
- **TypeScript:** `new Acme({ apiKey, environment: 'sandbox', baseURL, defaultHeaders, defaultQuery })`;
  `client.withOptions({...})`.
- **Python:** `Acme(api_key=..., environment="sandbox", base_url=..., default_headers=..., default_query=...)`;
  `client.with_options(...)`.
  - The httpx pool is set by `client_settings.python.default_http_limits`, which is owned by
    [F22](f22-python.md). The defaults are 100 connections and 20 keep-alive.
- **Go:** `acme.NewClient(option.WithAPIKey(...), option.WithEnvironmentSandbox(), option.WithBaseURL(...),
  option.WithHeader(...))`.

**Stainless behaviour honoured**
- `environments` is a name → URL map, and the first entry is the default. Raw 02 marked this
  UNCONFIRMED; S3 settles it.
- The option sub-keys, `server_variable`, `default_env_prefix`, `default_client_name` and
  `default_client_example_name`, with their defaults, come from S2 and S3.
- The Ambiguous URL error and `withOptions` clearing the base URL come from lithic-node (S24).
  `defaultHeaders`/`defaultQuery` and their removal semantics come from openai-node (S23). This resolves
  raw 02's UNCONFIRMED item.
- The Python pool defaults come from S22. `Environment/InvalidURL` and `Environment/ProtocolRelativeURL`
  come from S9.
- **UNCONFIRMED:** `client_settings.response_headers` is a string map with no documented purpose (S3).
  Stainlex parses it and raises a Warning that it is not yet honoured (P1) until its meaning is
  established.
- **Note, 2026-11-07 (M2a task 24, ruling OD-14).** These three are stainlex's own and UNCONFIRMED
  against Stainless:
  - A `number`, `integer` or `boolean` option with `read_env` is refused for TypeScript as the
    unwritable shape `nonStringEnvironmentOption` (owner F10, M2). An environment variable is a
    string, and no source says how Stainless converts it.
  - An option `default` or `example` that is not a value of the option's `type` is refused with
    `Config/NotYetHonoured` (Error) at that key. Examples are an object, `v3` on an `integer`, or
    `.nan` on a `number`. The config reference types both keys as any value.
  - An explicit `default_env_prefix` is cased like the organization name: each run of
    non-alphanumeric characters becomes `_`, then the result is upper-cased. Whether Stainless
    re-cases an explicit prefix or uses it as written is not known.
- **Note, 2026-11-07 (M2a task 25, rulings M2-Q13, N7 and OD-21).** These are stainlex's own and
  UNCONFIRMED against Stainless:
  - A config with no `environments` builds. The SDK has no `environment` option, and `baseURL` or
    `<PREFIX>_BASE_URL` is required: construction throws `<Client>Error` without either. The spec's
    `servers[0]` is not used (D79).
  - An environment URL with a `{var}` that no option's `server_variable` fills is
    `Environment/InvalidURL` (Error), because the template can never be filled (D82). A URL is also
    checked by replacing each `{var}` with `x` and parsing it. A URL starting `//` is only
    `Environment/ProtocolRelativeURL` (Note) in the SDK model, and the environment is kept there.
  - The TypeScript writer refuses a protocol-relative environment as the unwritable shape
    `protocolRelativeEnvironment` (owner F10, M2), at `environments.<name>` (ruling OD-21). No
    request URL can be built from `//host` without a base, and no source says which base or scheme
    Stainless uses, so the URL is never rewritten.
  - Open items, both silent today: an option whose `server_variable` names a `{var}` that no
    environment URL contains (or that is set when there are no environments), and two options that
    name the same `{var}`, where the first fills it. A typo on either side still leaves a `{var}`
    unfilled, which is the Error above.
  - A server variable is filled only when no base URL is given, and only when the chosen
    environment's URL contains it.
  - `withOptions` (TypeScript) carries the base URL to the copy only when it was given by argument
    or `<PREFIX>_BASE_URL`, and the override names no environment. Otherwise it passes
    `baseURL: null`, so the copy resolves its own environment URL, with its own server variables,
    and does not read `<PREFIX>_BASE_URL` again (contract 8). AN 0.85.0 carries `baseURL`
    unconditionally, because Anthropic has no environments
    ([AN-M2a row 22](../03-stainless-reference/typescript-output-observed.md)).
  - A `baseURL` that the `withOptions` override gives wins over the environment the original was
    built with: the copy does not inherit that environment, so it does not throw Ambiguous URL
    (ruling OD-21). An override of `baseURL: null` keeps the inherited environment.
- **Note, 2026-11-07 (M2a task 26, rulings D67 and N6).** Contract 7's merge order is amended to the
  reference SDK's (D67; [AN-M2a row 3](../03-stainless-reference/typescript-output-observed.md)). Later
  wins:
  1. the idempotency header (F12, task 29);
  2. the client's own group: `Accept`, the platform headers (F18, task 32), then
     `client_settings.default_headers` in config order, then each `send_in_header` option (a later
     one of the same name replaces an earlier one; see fix round 1 below);
  3. the credentials (F11);
  4. the caller's `defaultHeaders` option;
  5. the body's headers;
  6. the per-request headers.

  These are stainlex's own and UNCONFIRMED against Stainless:
  - Resource `default_request_options.headers` go after the client defaults (D67; written by task 27).
  - The four option transports (ruling N6, D82). TypeScript writes them as follows:
    - a header option is an entry of the client's own group;
    - a query option is a member of `defaultQuery()`, before the `defaultQuery` option, which the
      call's query overrides (a call's `undefined` removes it);
    - a body option is the first property of every JSON-object body, so the call's own value wins. A
      body sent whole is not joined, because it need not be an object;
    - a path option makes the path parameter optional in the signature and the params type. The call's
      value wins, and with neither the method throws `<Client>Error` before anything is sent.
  - An option that resolves to `null` sends nothing, in every place.
  - A second `send_*` key on one option is `Config/NotYetHonoured` (Error) at that key. The first, in
    source order, is the transport.
  - A `default_headers` value that is not a string is `Config/NotYetHonoured` (Error) at its key, and
    is not sent. The reference describes the key as a string map. This includes a `null` value
    (`X-A:` or `X-A: null`), which Stainless might read as a removal.
- **Note, 2026-11-07 (M2a task 26, fix round 1).** These are stainlex's own and UNCONFIRMED against
  Stainless. They correct the note above where it differs:
  - Within the client's own group, a header named again (matched case-insensitively) replaces the
    earlier entry, so one key is never written twice. A `default_headers` entry can replace `Accept`,
    and a `send_in_header` option can replace a `default_headers` entry of the same name. An option
    that resolves to `null` then sends nothing under that name, not the config's value.
  - A second option that sends a value under the same name at the same location (a header name
    compared case-insensitively) is `Config/NotYetHonoured` (Error) at its `send_*` key, and sends
    nothing.
  - A body option is written as a spread of its own, `{ ...{ tenant: … }, ...body }`, so the call's
    value and a constant the SDK fills in both replace it. The body property stays as the spec types
    it: whether Stainless makes a required body property optional when an option fills it, as it does
    for a path parameter here, is unknown, and it is not built.
  - A path option whose `type` cannot be assigned to the path parameter's type (an `integer` option
    for a `string` parameter, or any option for an enum) is refused for TypeScript as the unwritable
    shape `pathTransportTypeMismatch` (owner F10, M2), at its `send_as_path_param`.
  - A `send_as_path_param` that names no path parameter of any method is `Config/NotYetHonoured`
    (Warning) at that key, because it would never be sent.
- **Note, 2026-11-07 (M2a task 27, resource default headers; ruling OD-29).** Stainlex's own forms,
  UNCONFIRMED against Stainless:
  - A resource's `default_request_options.headers` are sent on its methods and on every
    sub-resource's. A sub-resource that names a header again (matched case-insensitively) replaces the
    ancestor's value, so the nearest resource wins. Two spellings of one header on one resource are
    one header, the later winning, as in the client group (OD-24). The SDK model holds the resolved
    set per resource (`IResourceModel.defaultHeaders`).
  - TypeScript writes them first in the method's own headers object,
    `headers: buildHeaders([{ 'X-Cards': "1", … }, options?.headers])`. The method's `Content-Type`,
    `Accept` and header constants follow, and a resource header of the same name is left out, so the
    method's own value wins and no key is written twice. A header parameter the caller sets follows as
    a spread, so it wins when given.
  - Because that object is the method's group, it reaches the request in the per-request slot of the
    D67 order. The resource's headers therefore beat the client's own group (`Accept` and
    `default_headers`), the credentials (auth), the `defaultHeaders` client option and the body
    headers. So a resource `Authorization` replaces the F11 credential, and a resource `Content-Type`
    replaces a plain-JSON body's `application/json`. Only the caller's per-request `options.headers`
    beat them, and a per-request `null` removes one. Contract 7's original order put resource defaults
    before auth; which one Stainless writes is unknown. OD-29 keeps the pinned form until Stainless
    evidence says otherwise, and records the alternatives (resource headers before auth, or refusing a
    resource header that names `Authorization` or a security-scheme header).
  - A header value that is not a string is `Config/NotYetHonoured` (Error) at its key and is not sent,
    as for `default_headers`.
  - Under `$client`, `default_request_options` is `Config/NotYetHonoured` (Error), because whether its
    headers reach the client's own methods is unknown. Under `$shared`, which has no methods, it is
    `Config/KeyNotApplicable` (Error).
  - The conformance fixture `client-core` and the `client` scenarios `f10-acceptance-1-a` to
    `f10-acceptance-5`, `f10-server-variable` and `f10-resource-headers` prove acceptance 1–5, contract 4's
    server variable and the resource headers against the TypeScript target.
- **Note, 2026-11-07 (M2a task 30, carried from task 27).** A header name under
  `client_settings.default_headers` or a resource's `default_request_options.headers` must be one HTTP
  header name, an RFC 9110 §5.6.2 token (`` ^[!#$%&'*+.^_`|~0-9A-Za-z-]+$ ``), the same declaration
  that checks `client_settings.idempotency.header` (F12). A name no request could send, such as
  `X Trace`, is `Config/SchemaViolation` (Error) at that name, so the config is refused at load
  instead of writing an SDK that fails at send time. It is one finding: Ajv's `propertyNames` summary
  at the map is dropped (task 30 fix round 1). The refusal is stainlex's own; whether Stainless refuses such a name is UNCONFIRMED.
- **Note, 2026-11-07 (M2a × M2b integration fix-ups, ruling N6).** Stainlex's own forms, UNCONFIRMED
  against Stainless:
  - A body option joins every object body, not only a JSON one: a form-urlencoded body (before
    `stringifyQuery`) and a multipart body (inside `multipartFormRequestOptions`) also start with it,
    under the call's own value. The wire forms are in the [F15](f15-file-uploads.md) note of the same
    date.
  - A body sent whole as binary or text is no object, so ruling N6 covers it too: the option is not
    sent on it. That is no longer silent (P1): when any written method has such a body, each
    `send_as_body_param` raises `Config/KeyNotApplicable` (**Warning**) at that key, naming those
    endpoints (`put /raw, put /notes`). It is a Warning, not the code's usual Error, because the key
    still applies to every object body; the severity is stainlex's own and awaits confirmation
    ([F4](f04-diagnostics.md) note of the same date). A JSON body sent whole keeps N6's silent rule.
- Reference: [config reference](../03-stainless-reference/config-reference.md),
  [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).

**Out of scope**
- How credentials are attached, which is [F11](f11-authentication.md).
- Timeouts and retries, which is [F12](f12-retries-timeouts-idempotency.md).
- Custom HTTP clients, which is [F18](f18-escape-hatches.md).
- `opts.*.required_in_tests`, which is [F35](f35-tests-and-mock-server.md).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S2: https://www.stainless.com/docs/sdks/configure/client/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S22, S23, S24: lithic-python `_constants.py`, openai-node and lithic-node `src/client.ts` on GitHub,
  retrieved 2026-10-28.

**Acceptance** (conformance scenarios, run against every SDK target)
1. With `ACME_API_KEY` set and no argument, the client sends that key. With both set, the argument wins.
2. A client built with no `apiKey` and no environment variable fails at construction, naming
   `ACME_API_KEY`.
3. With `environments: {production: …, sandbox: …}` and no choice, requests go to production. With
   `environment: sandbox`, they go to sandbox.
4. With `ACME_BASE_URL` set and `environment: sandbox` passed, construction fails with the ambiguous-URL
   error.
5. An option with `send_in_header: Acme-Version` and `default: v3` sends `Acme-Version: v3` on every
   request. A per-request removal sends no such header.

---

**Depends on:** [F2](f02-config-file.md), [F6](f06-resources-and-methods.md)
**Applies:** [P4, P6, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 5 pass as the conformance scenarios `f10-acceptance-1-a` to `-5` (`packages/conformance/scenarios/client/`), in the M2b and M2c proof runs ([parity gate plan](../07-implementation/phase-1/parity-gate-plan-v1.md) §15). The option refusal kinds this page names stay refused and are phase 2 (OD-62, [pending work](../05-roadmap/pending-work.md) §2).

**2026-11-10 (M5c task 490, evidence triage).** Rule: [provenance appendix](../07-implementation/phase-2-plan-v1.md) (banner before any generator switch; a line in a generated file from a bot codegen commit; identical across independent SDKs). "Phase 3" means owner "phase 3, re-check on new evidence". Pins and citations: [M5 TypeScript pool](../07-implementation/phase-2/m5-typescript-pool-v1.md). 
- The option refusal kinds this page names (including `nonStringEnvironmentOption`): **phase 3.** No bannered SDK read shows a shape for any of them, and no spec was paired with an output.

<!-- source: 02-spec/f11-authentication.md -->

## F11 — Authentication

**Area: runtime · Phase 1 · Stainless parity: full · OAuth2 client credentials free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature attaches credentials to requests. It covers:
- bearer tokens, API keys and HTTP Basic;
- OAuth2 client credentials, where the SDK fetches and refreshes its own token;
- per-endpoint security, which sends only the credentials an operation declares.

Credentials are client options ([F10](f10-client-and-environments.md)) that are linked to a security
scheme.

**Must do**
- **Scheme sources.**
  - Read `components.securitySchemes` and the spec's `security` lists.
  - The config's `security_schemes` replaces individual schemes by name, and the config's top-level
    `security` replaces the spec's top-level list.
- **Linking options to schemes.**
  - `client_settings.opts.<opt>.auth: {security_scheme, role}` binds an option to a scheme.
  - `role` is one of `value` (the default), `username`, `password`, `client_id` or `client_secret`.
  - Basic auth needs exactly one `username` and one `password` option. OAuth2 client credentials needs
    exactly one `client_id` and one `client_secret` option.
- **Configuration diagnostics** (S9):
  - a reference to an undefined scheme is `Security/SchemeNotFound` (Error);
  - a bad role is `Security/InvalidSchemeRole` (Error);
  - an invalid scheme is `Security/SchemeNotValid` (Warning);
  - a spec with no usable root `security` is `Security/MissingConfiguration` (Note);
  - a non-nullable option that only some security alternatives need is `ClientOpt/UnnecessarilyRequired`
    (Warning).
- **OAuth2 authorization-code and implicit flows** generate nothing. The user obtains a token
  themselves and passes it as a bearer token, as in Stainless.

**Target contract** (tested by [F20](f20-target-contract.md))
1. **Bearer** (`http`, `scheme: bearer`).
   - The SDK sends `Authorization: Bearer <value>`.
   - `x-stainless-auth.scheme_keyword` replaces the word `Bearer`, e.g. with `Token`.
2. **API key** (`apiKey`). The value goes in the header or query parameter named by `name`, according
   to `in`.
   - The query placement is in the scheme schema (S3). Runtime behaviour for it was UNCONFIRMED in
     raw 02, so the conformance suite pins it.
3. **Basic** (`http`, `scheme: basic`).
   - The SDK sends `Authorization: Basic base64(username:password)`.
   - `x-stainless-auth.disable_base64: true` sends `username:password` unencoded.
   - `scheme_keyword` replaces `Basic`.
4. **Several schemes without per-endpoint security.** Every credential the user supplied is sent on
   every request. This is the Stainless default before edition `2026-01-30`.
5. **Per-endpoint security.** It is on from edition `2026-01-30` ([F3](f03-editions.md)), and
   `settings.per_endpoint_security: false` turns it off.
   - An operation's own `security` list overrides the global one.
   - The list is a set of alternatives (OR), each a set of schemes (AND). The SDK picks the **first
     alternative, in listed order**, whose credentials are all present, and sends only those.
   - An empty alternative `{}` permits an unauthenticated call.
   - If no alternative can be satisfied and `{}` is absent, the SDK raises a client-side authentication
     error before sending. The error names the options that would satisfy the operation.
   - The selection order and the pre-send error are stainlex decisions, because Stainless's behaviour
     here is UNCONFIRMED.
6. **OAuth2 client credentials** (`oauth2` with a `clientCredentials` flow).
   - **Token URL.** It comes from `flows.clientCredentials.tokenUrl`, or from the config's
     `security_schemes` override when the spec lacks it.
   - **Lazy fetch.** The token is fetched on the first request that needs it, never at construction.
   - **Caching.** The token is cached per client instance and reused until it expires. On expiry, a new
     token is fetched automatically.
   - **Refresh.** Concurrent requests share one in-flight token fetch (single-flight). Stainlex
     refreshes 30 s before the `expires_in` deadline. The skew is a stainlex choice, UNCONFIRMED in
     Stainless.
   - **Token request.**
     - It is a form-encoded `POST` with `grant_type=client_credentials`.
     - The client authenticates with HTTP Basic, per RFC 6749 §2.3.1.
     - Scopes come from the operation's security requirement.
     - The request format is UNCONFIRMED in Stainless, and the conformance fixture pins it.
   - **Failures.** Token requests follow the retry policy of [F12](f12-retries-timeouts-idempotency.md).
     When retries are exhausted, the SDK raises the normal error hierarchy
     ([F16](f16-errors.md)) for the token call.
   - **Rejected token.** A 401 on an API call made with a cached token invalidates the token, and the
     call is retried once with a fresh one. This is a stainlex decision.
7. **Redaction.** No credential value ever appears in logs, error messages or raw-response dumps
   ([F18](f18-escape-hatches.md)).

**Per-language surface**
- **TypeScript:** `new Acme({ apiKey })`, or `{ clientID, clientSecret }` for OAuth2: `client_id`
  cased by the F7 initialism rule (ruling OD-41).
- **Python:** `Acme(api_key=...)`, or `client_id=` / `client_secret=` for OAuth2.
- **Go:** `option.WithAPIKey(...)`, or one `option.With<Opt>` per credential.
- Digest auth: Stainless skipped it on unsupported targets with `Security/DigestAuthNotSupported`
  (Warning). Which targets supported it is UNCONFIRMED. Stainlex v1 emits that Warning on every target
  until a target page specifies digest.

**Stainless behaviour honoured**
- The roles, the OAuth2 token lifecycle, retry of token requests, `- {}`, and sending all credentials
  when there are multiple keys: S2.
- The scheme shapes and `x-stainless-auth`: S3.
- Per-endpoint security: S19 (changelog, 2026-02-04) and S10.
- **Discrepancy.** The changelog (S19) names no opt-out, while S10 and S3 give
  `settings.per_endpoint_security: false`. Stainlex honours the opt-out.
- **Conflict.** A Stainless support article (S20) says SDKs generate no OAuth token management and
  recommends a pre-request hook. The client-settings guide (S2), which is the canonical docs page,
  documents generated client-credentials handling. Stainlex follows S2.
- OAuth2 client credentials was a paid Stainless feature. In stainlex it is free (P10,
  [D6](../06-decisions/decision-log.md); [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md)).
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).

**Out of scope**
- Workload-identity federation, AWS SigV4 and similar customer-specific schemes. In Stainless SDKs these
  were custom code ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).
- WebSocket auth, which is [F14](f14-streaming-and-websockets.md).
- Webhook keys, which is [F17](f17-webhooks.md).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S2: https://www.stainless.com/docs/sdks/configure/client/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S10: https://www.stainless.com/docs/reference/editions/, retrieved 2026-10-28.
- S19: https://www.stainless.com/changelog/codegen-support-for-per-endpoint-security, retrieved 2026-10-28.
- S20: https://support.stainless.com/articles/4983677245-how-does-stainless-handle-oauth-2-0-authentication, retrieved 2026-10-28.
- RFC 6749 §2.3.1 and §4.4: https://www.rfc-editor.org/rfc/rfc6749, retrieved 2026-10-28.

**Acceptance** (conformance scenarios)
1. A bearer scheme with `scheme_keyword: Token` sends `Authorization: Token abc`.
2. With edition `2025-10-08` and both `api_key` and `bearer_token` set, a request to an operation whose
   security lists only `BearerAuth` carries both headers. With edition `2026-01-30`, it carries only
   `Authorization`.
3. An operation with `security: [{}, {ApiKey: []}]` succeeds with no key and sends no auth header.
4. In the OAuth2 client-credentials flow, ten concurrent first requests cause exactly one token request.
   After a mock clock passes `expires_in`, the next request fetches a new token.
5. A token endpoint returning 503 twice and then 200 succeeds, after two retries spaced by the F12
   backoff.

**M1b status** (2026-11-04, tasks 42 and 48, `in-progress`). M1b task 42 built TypeScript
authentication for a bearer scheme, a basic scheme and an API key in a header. It reads
`scheme_keyword` and `disable_base64` from `x-stainless-auth` (the config's wins) and
`client_settings.opts.*.auth.role` and `nullable`. Acceptance 1 passes as `f11-acceptance-1`. Several
schemes without per-endpoint security send every supplied credential, in option order. Two supplied
schemes that write the same header name are refused as `multipleSecuritySchemes` (ruling T42-b). A
digest scheme raises `Security/DigestAuthNotSupported` (Warning) and is skipped for TypeScript
(ruling T42-a). Left, owner F11 (M2): OAuth2, an API key outside a header and per-endpoint security,
each refused as `securityScheme` or `multipleSecuritySchemes`, and acceptance 2–5 ([pending work](../05-roadmap/pending-work.md) §2).
Ruling P12-b: a config in which no option supplies every scheme of any one alternative of some written
operation's effective security (its own `security`, else the root list; `{}` or an empty list needs none)
is refused as `securityScheme`, because the client would send no credential (UNCONFIRMED, D38: Stainless
may build such a config as a credential-less SDK). A scheme name the spec does
not define stays in its alternative and raises `Security/SchemeNotFound` at that list (ruling P12-d).

**Ruling 2026-11-05** (M1b names page, [D57](../06-decisions/decision-log-phase-1.md)). The kind
`securityScheme`, which the M1b entries on this page name, is split into three, each owned by F11 (M2):
`unsupportedSecurityScheme` (a scheme whose credentials the TypeScript writer cannot send: only bearer,
basic and header API keys are written), `misplacedAuthKey` (an `x-stainless-auth` key on a scheme it does
not apply to) and `missingCredentialOption` (ruling P12-b: operations need credentials no client option
supplies). M10: a digest scheme does not count as supplied for TypeScript, because digest is not written
for it (`Security/DigestAuthNotSupported`, ruling T42-a). A client option bound to a digest scheme sends
nothing, so an operation only digest authenticates is refused as `missingCredentialOption`, and the message
says why the digest option does not count; an operation that offers digest or another alternative passes
once the other alternative is supplied. An operation that alternatively needs no authentication is
unaffected. Refusing is the P1-safe reading, and stays UNCONFIRMED (D38): no Stainless source says what it
builds for a digest-only operation.

**Note 2026-11-05** (second split, [D57](../06-decisions/decision-log-phase-1.md)). The earlier text on this page that refuses two supplied schemes writing the same header name as `multipleSecuritySchemes` (ruling T42-b) is now `duplicateAuthHeader`; `multipleSecuritySchemes` stays for several schemes under per-endpoint security. Wherever this page says `securityScheme`, read `unsupportedSecurityScheme`, `misplacedAuthKey` or `missingCredentialOption` (D57), the three kinds the ruling above splits it into. The text above is left as first written.

**M1b close, after the benchmark fixes** (2026-11-04, task 48 fix round 1). Ruling P12, recorded
above, is merged (91cc376): a config whose options supply no alternative of a written operation's
security is refused as `securityScheme`, and an undefined scheme name raises `Security/SchemeNotFound`.
Parked for M2, owner F11 and F20: generated test clients set only required options, so a client whose
credential options are all `nullable` sends nothing in its tests (ruling P12-c). The M0 end-to-end case
4b relies on that gap and needs a new trigger once it is fixed (ruling P12-e). Also for M2: the shipped
SDK's comment on a non-Latin-1 basic credential under `disable_base64` lacks its UNCONFIRMED label and
has no generate-time diagnostic, and `disable_base64` on a bearer or API-key scheme is refused without
a cited source (task 42; [pending work](../05-roadmap/pending-work.md) §2).

**M1b final fix wave** (2026-11-04). The P12-b refusal shape is located at `client_settings.opts`,
and its message's three-operation example cut and its once-per-scheme list are tested. Refusing
`disable_base64` beside a bearer token or an API key is labelled UNCONFIRMED (D38) in code as well as
here. The non-Latin-1 note under `disable_base64` keeps its UNCONFIRMED label on this page only: a
label must not ship into a customer's SDK runtime file.

**Note 2026-11-06** (D4b, T17, ruling 2026-11-05, narrowed by user ruling I1 the same day). This
applies to an operation whose only security alternative is `{}` (`security: [{}]`, no
authentication). The runtime is unchanged: it still sends the configured credentials, as the rules
above say. Only the operation's generated endpoint tests are written as skipped, with the reason and
the stainlex-only Warning `Test/ValueOmitted` ([F35](f35-tests-and-mock-server.md)). An operation with
`{}` beside a real alternative (optional authentication) keeps its tests, because the mock accepts
the credential alternative. Stainless's behaviour here is UNCONFIRMED.

**Note 2026-11-07** (M2a protocol tasks 42 and 43, ruling M2-Q16). Per-endpoint security is honoured
for TypeScript, so edition `2026-01-30` and later no longer raise `Config/NotYetHonoured` for it.
Under it, each method writes `__security` after `...options`: one alternative as an object, several
as an array, and `{}` when the operation has no effective security. The client sends the first
alternative whose options are all set. If none is set, it throws `<Client>Error` before sending. The
selection order and the error wording are UNCONFIRMED. An older edition, or
`per_endpoint_security: false`, writes no `__security`, and its output does not change.
`multipleSecuritySchemes` is removed. An API key in the query is now written under every edition
by the client's `authQuery` member, which the reference SDK has no counterpart of (UNCONFIRMED). An
OAuth2 scheme without a client-credentials token URL sends its token as a bearer token, as this
page's OAuth2 section says. `unsupportedSecurityScheme` now covers only an API key in a cookie,
owner F11 (phase 2). OAuth2 client credentials are refused as their own kind,
`oauth2ClientCredentials`, owner F11 (M2), until task 45 writes them.

A new kind, `authBoundTransport` (owner F11 (M2)), refuses a client option bound to a scheme whose
`send_*` transport sends it anywhere the scheme does not. A bound option is sent by its scheme
alone, and its transport is not written, so per-endpoint security can leave it out of a request.
A transport that repeats the scheme's own placement, meaning the same header or the same query
parameter, is accepted and sent once. This applies under every edition. It answers task 26 review
concern 7 and is UNCONFIRMED. The call is logged as decision OD-32 (M2 overnight decision log). Its
option (b), sending the transport beside the scheme under a non-per-endpoint edition, is the
additive reversal.

**Note 2026-11-07** (M2a protocol task 44, contract 6, rulings M2-Q35 and M2-Q36). The TypeScript
runtime has an OAuth2 client-credentials token manager, `internal/oauth.ts`. It is not shipped in
any SDK yet: task 45 writes the scheme and ships the file with it.
- The token request is a form `POST` of `grant_type=client_credentials`, plus `scope` (the sorted
  scopes, joined by spaces) when there are any. It authenticates with HTTP Basic over the
  form-encoded id and secret, and sends `__security: {}`, so it carries none of the client's other
  credentials. It follows the client's retry policy.
- One token is cached per sorted, de-duplicated scope set, and concurrent callers share one request.
  A failed request is forgotten. A token is replaced 30 seconds before its `expires_in` deadline; with
  no `expires_in`, it is kept until a 401.
- A response without a string `access_token` throws `<Client>Error`; `token_type` is not checked
  (UNCONFIRMED).
- A 401 to a call that sent a token discards that token, if it is still cached, and sends the call
  again at once with a fresh one, keeping its idempotency key and `X-Stainless-Retry-Count`. A call
  is replayed once, so a second 401 is `AuthenticationError`. Whether a failure of the replay is
  retried under the call's remaining retries, as it is, is UNCONFIRMED.
- The writer now writes `#selectHelpers` for a client with an OAuth2 client-credentials scheme under
  every edition, so the token request's `{}` is honoured. That case stays refused until task 45.
- The token request goes through the client's own request pipeline (UNCONFIRMED). So the token host
  also receives the client's `defaultQuery`, its `defaultHeaders`, the options it sends as headers or
  query parameters, the `X-Stainless-*` headers and, for an SDK with an idempotency header, an
  `Idempotency-Key`. RFC 6749 §3.2 has the server ignore parameters it does not recognise. Tasks 45
  and 46 re-check this against the fixture.
- `expires_in` is read only as a JSON number (RFC 6749 §5.1). A string value, such as `"3599"`, is
  treated as no expiry: the token is kept until a 401 replaces it (UNCONFIRMED).
- An `expires_in` of 30 or less (zero and negative values included) is already stale when it
  arrives, so every request fetches a new token. That is one token request per API request, though
  concurrent callers still share one. This follows the pinned formula and is UNCONFIRMED.
- The 401 replay is written only for a client with an OAuth2 client-credentials scheme, in the
  `authFields`, `authReplay` and `authMembers` slots. No other SDK carries it.

**Note 2026-11-07** (M2a protocol task 45, contract 6). The TypeScript writer writes OAuth2 client
credentials. The `oauth2ClientCredentials` refusal is removed, so `unsupportedSecurityScheme`
(an API key in a cookie, phase 2) is the only scheme refusal left besides `misplacedAuthKey`,
`authBoundTransport` and `duplicateAuthHeader`.
- `internal/oauth.ts`, the 401 replay, the token manager field and the `ClientCredentialsTokenManager`
  import are written only when a scheme has a client-credentials `tokenUrl`. An older-edition SDK
  without one does not move (Review Focus 4).
- The scheme's helper sends `Authorization: Bearer <token>` (or its `scheme_keyword`), and nothing
  while an optional client id or secret is unset. A required one is not checked for `null`.
- **Scopes.** Under per-endpoint security they come from the alternative `#selectHelpers` picks.
  `#selectHelpers` now returns each picked helper with what its alternative asks of the scheme, so an
  earlier alternative it skipped never supplies them. A request without `__security` under
  per-endpoint security uses the root list's scopes (UNCONFIRMED). Without per-endpoint security the
  helper writes the root list's scopes as a constant. The SDK model carries them as
  `ISecuritySchemeModel.rootScopes`: the scopes of the first root alternative that names the scheme
  (choosing the first is UNCONFIRMED).
- **Option names** are the config's own, cased by the F7 rule. `id` is a default initialism, so
  `client_id` is written `clientID`, as `account_id` is `accountID`. Ruling OD-41 confirms
  `clientID`; the casing stays UNCONFIRMED against a Stainless-generated OAuth2 SDK.
- An authorizationCode-only scheme is still sent its `value` option as a bearer token.
- Rulings OD-37 (the token request goes through the client pipeline, the replay keeps its retries,
  a string `expires_in` means no expiry), OD-5 and OD-32 are unchanged.

**Note 2026-11-07** (M2a status, protocol task 46, rulings M2-Q35, OD-37, OD-41 and OD-43). Acceptance
1–5 run as conformance scenarios in `packages/conformance/scenarios/authentication/`, with six more
`f11-*` scenarios beside them, and all of them pass on the TypeScript target. The OAuth2
pending-work row is ticked. An API key in a cookie stays refused (phase 2).
- **Fixtures.** There are three: `auth-legacy` (edition `2025-10-08`), `auth` (ApiKeyAuth, BearerAuth
  and QueryKey) and `auth-oauth` (OAuth plus KeyAuth, so `duplicateAuthHeader` keeps refusing OAuth
  beside a bearer scheme; lifting it under per-endpoint security is M3 work, OD-43). The token route
  is the scenario's own `POST /oauth/token`, served for `https://auth.conformance.invalid`. Each
  OAuth scenario lists the origins it expects, which proves the token request went to the `tokenUrl`
  host.
- **Acceptance 4 ruling (M2-Q35).** The expiry runs on real time, not a mock clock. The token answers
  `expires_in: 31`, which against the 30 s skew is fresh for 1 s. A later call made with `waitMs:
  1500` (a new scenario call field) therefore fetches a second token. Removing the wait leaves one
  token POST, so the scenario fails, which shows the wait is what ages the token.
- **Pinned by the scenarios.** All ten concurrent calls share a single token POST. Its body is
  exactly `grant_type=client_credentials&scope=read`, and its `Authorization` is
  `Basic Y2lkOmNzZWNyZXQ=`. Retries of the token POST send `x-stainless-retry-count` 0, 1 and 2,
  with gaps in the F12 bands. The token POST also carries an `Idempotency-Key`, which its retries
  reuse; that comes from OD-37 and is UNCONFIRMED.
- **UNCONFIRMED, as scenarios.**
  - `f11-optional-auth-with-key`: the first satisfiable alternative is `{}`, so a key that is set is
    not sent.
  - `f11-token-rejected-replayed`: the replay keeps `x-stainless-retry-count` `0` (OD-37).
  - `f11-token-rejected-twice`: a second 401 ends the call as `status` 401.
- The vitest test that was named `f11-acceptance-1` is now `a scheme keyword replaces Bearer` (D66).

**Dated note, 2026-11-07 (M2a task 57, from the task 46 review, M2).** Three more pinned token-POST
details are UNCONFIRMED against a Stainless source:
- the token POST carries no `x-api-key` (`f11-acceptance-2-b`; OD-37's no-leak reasoning);
- its body is the form `grant_type=client_credentials&scope=read` (`f11-acceptance-4`, `-5`);
- its `Authorization` is the `Basic` client pair (`f11-acceptance-4`, `-5`).
The body and header follow RFC 6749 §2.3.1 and §4.4.2, not a cited Stainless SDK.


**Note 2026-11-10** (M3 task 222, OD-59 follow-up). A header parameter whose name, in any case, is
the `name` of a valid `apiKey` scheme sent in a header that a client option binds by
`auth.security_scheme` is client-managed, like a `default_headers` key (OD-59): it leaves the
method's params, signature, tests and README example, and the client sends it. A scheme no option
binds, an `apiKey` in the query and an `http` scheme's `Authorization` are not covered; the last
stays open (owner F11, phase 2). Under per-endpoint security the header is client-managed on every
method, though the client sends it only where the operation's security picks the scheme. The rule is UNCONFIRMED
against Stainless. A scheme the config alone defines (`security_schemes`, a name the spec lacks)
counts, as "Scheme sources" above allows; the derived Anthropic parity config uses that form.

**Note 2026-11-10** (M3 task 222 fix round 1, ruling OM-9). This corrects the note above. Under
per-endpoint security, an auth-scheme header is client-managed only on a method whose effective
security (its own `security`, else the root list) names the scheme in some alternative. On any
other method, one with `security: []` or one whose alternatives name only other schemes, a declared
header parameter of that name stays a params field, because the client would not send it there.
With per-endpoint security off, every supplied credential is sent on every request (contract 4),
so the header stays client-managed on every method.


**Note 2026-11-10** (M3 task 235, OD-43). Lifting `duplicateAuthHeader` under per-endpoint
security is re-owned to F11 (phase 2). This replaces "M3 work" in the M2a status note above, which is
left as first written; the TypeScript owner table already names F11 (phase 2). Task 222's derived
auth block holds one scheme, and the reference SDK's two credentials write different headers
(`X-Api-Key` and `Authorization`). So no evidence shows two schemes that share a header. Two paths
would still lose a credential silently if the refusal were lifted:
- A request without `__security`, such as a custom `client.get` or `client.post`, sends every
  scheme's helper.
- An alternative that requires two such schemes together sends both.

Lifting the refusal therefore needs a stainlex rule for the request without `__security`, and no
source supports one (UNCONFIRMED).

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md), [F12](f12-retries-timeouts-idempotency.md)
**Applies:** [P6, P7, P9, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, round 3, D86, ruling M74): status `built`.** Acceptance 1 to 5 pass in TypeScript, the only phase 1 target, as the scenarios `f11-acceptance-1`, `-2-a`, `-2-b`, `-3`, `-4` and `-5` (`authentication` row). Owned by phase 2 and not holding the page:
- lifting `duplicateAuthHeader` under per-endpoint security (OD-43): F11 (phase 2), task 235 note above;
- an `http` scheme's `Authorization` as a client-managed header parameter (task 222 note above), the async `ApiKeySetter` (OM-12), an API key in a cookie, `missingCredentialOption`, `misplacedAuthKey`, `authBoundTransport`, non-Latin-1 basic credentials and `disable_base64`: F11 (phase 2);
- the WebSocket upgrade 401 replay under OAuth2: F14 (phase 2, OM-6);
- the derived Anthropic parity config holds the API key scheme only; the bearer scheme and `authToken` rows are config input, owned by the real Stainless config (phase 2, `stainlex adopt`, OM-13).

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- `duplicateAuthHeader`: **provenance check failed, so the row is re-owned.** R5 §10 reads openai-node `src/client.ts` at b7fe31a0 (release 7.55.0, 2026-11-10). That file's banner reads "generated from our OpenAPI spec by Castiron", not Stainless, and its commit post-dates the Castiron switch (2026-08-12), so it never counts. Owner: phase 3. A lead for that re-check, not a verdict: `src/client.ts` at v7.0.0 (cf810ed5, release commit 2026-07-27) carries the Stainless banner, mentions `adminAPIKeyAuth` and defaults `options.__security ?? { bearerAuth: true }`; it was not read for the full rule.
- An `http` scheme's `Authorization` as a client-managed header: PARTIAL (R5 §10; AN `client.ts:452-495`). The evidence shows omit-by-null and override-by-header, not the method-parameter question. Owner: phase 3.
- `disable_base64` on a non-basic scheme: PARTIAL, schema only (R5 §10; the docs list it under basic only). No generated basic-auth SDK found. Owner: phase 3.

**2026-11-10 (M5c task 490, evidence triage).** Rule: [provenance appendix](../07-implementation/phase-2-plan-v1.md) (banner before any generator switch; a line in a generated file from a bot codegen commit; identical across independent SDKs). "Phase 3" means owner "phase 3, re-check on new evidence". Pins and citations: [M5 TypeScript pool](../07-implementation/phase-2/m5-typescript-pool-v1.md). 
- `duplicateAuthHeader` (ON-5): **ADMITTED, M5c task 508.** openai-node v7.0.0 (`cf810ed5`, 2026-07-27) `src/client.ts` has the Stainless banner and predates the Castiron switch. Its per-endpoint `__security` mechanism came in bot commit `f711b1c0` (`client.ts:565-616@cf810ed`, `request-options.ts:80`). Its `?? { bearerAuth: true }` default (`:696,793,1176`) came from `a2573817`, a human patch re-committed by the bot, so that line is **not admitted**. Four independent bannered SDKs (Finch, keycard, chunkify, grid) each write two schemes to `Authorization` and default a request without `__security` to every scheme, in declaration order, the later replacing the earlier on a shared header. This closes the "no source supports a rule for the request without `__security`" gap in the 2026-11-10 task 235 note. Still refused: an alternative needing two same-header schemes together (no source), and the case with per-endpoint security off.
- Cookie API key: **ADMITTED, M5c task 509**, one bannered bot-authored instance (`promptingcompany/sdk-typescript client.ts:375-380@37288de`): the credential is a client option and is sent as a header named by the cookie's name. Single source, so only that shape.
- `ApiKeySetter`: **phase 3.** The only bannered copies are openai-node (`client.ts:250,265@cf810ed`, from human PR #1587, `51c8c022`) and anthropic-sdk-typescript (human `f09faaee`); both fail the line rule.
- `missingCredentialOption`: **phase 3.** A refusal about stainlex config; no Stainless output to settle it.

**2026-11-13 (M5c task 508, ON-5): `duplicateAuthHeader` is lifted under per-endpoint security.**
- **Provenance check of the all-schemes default (controller ruling, task 490).** `git log -S` was **not run**. The pinned caches (`test/reference/.cache/<fixture>-source`) are hash-checked file trees with no `.git`, no clone of the four repositories exists on this machine, and the task may not read the network. Authorship of the `options.__security ?? { <every scheme> }` line is therefore unverified by git (UNCONFIRMED). The fallback is the banner plus the file evidence:
  - each `src/client.ts` carries the Stainless banner on line 1;
  - the same construct sits at Finch `client.ts:802@12469f5` (`{ bearerAuth: true, basicAuth: true }`), keycard `client.ts:765@85b7fd2` (`{ bearerAuth: true, oAuth2Auth: true }`), chunkify `client.ts:773@79c40f3` (`{ projectAccessTokenAuth: true, teamAccessTokenAuth: true }`) and grid `client.ts:957@417cbde` (`{ basicAuth: true, agentAuth: true, webhookSignatureAuth: true }`);
  - each default lists every scheme in the order its `authHeaders` calls the helpers (Finch `:328-329`, keycard `:275-276`, chunkify `:305-306`, grid `:474-476`).
  These are four independent vendors, so the admission rests on Appendix A's clause (a), identical across independent SDKs. The openai-node finding (`a2573817`, a human patch narrowing the default to `{ bearerAuth: true }`) is carried from task 490 and was not re-verified here. grid's other pin, `f876a478`, has no `__security` default.
- **Heads.** Finch (`12469f5`), keycard (`85b7fd2`) and chunkify (`79c40f3`) are bannered heads of non-OpenAI vendors, as task 490 pinned them on 2026-11-10; they were not re-checked, because the task reads no network. The generator switch is per vendor, and none of these three files carries another generator's banner. grid is left out of this sentence: it has two pins, so `417cbde` is not established as its head.
- **Behaviour.** With per-endpoint security on, schemes that write the same header are written. The writer already does what the four SDKs do, through `#selectHelpers` (protocol task 43):
  - a method's `__security` picks the scheme it sends, and `security: []` writes `__security: {}`;
  - a request without `__security`, such as `client.get`, sends every scheme's helper in declaration order through `buildHeaders`, so the later scheme's value replaces the earlier one on the shared header (`openai-node-7.0.0 src/internal/headers.ts:72-96`);
  - an unset optional credential leaves the earlier value standing, because `buildHeaders` skips an `undefined` value (`headers.ts:59`).
  So the change is the refusal alone (`SecuritySchemeShapeService`).
- **Still refused (`duplicateAuthHeader`, owner F11 (phase 2)).**
  - Per-endpoint security off: every credential is sent on every request (contract 4), so one would be lost.
  - An alternative of a written method, or of a websocket handshake, that requires two schemes on one header together. No source writes this.
  - Two API keys in one query parameter. No source, and `authQuery` would repeat an object key.
- **Departures from the pinned shape, kept from protocol task 43.**
  - `authHeaders(opts)` reads `__security` through `#selectHelpers`; the pinned SDKs take a `schemes` argument, `authHeaders(opts, schemes)`.
  - An unset credential's helper returns `buildHeaders([{ Authorization: undefined }])`, not `undefined`. The merge result is the same.
  - `validateHeaders` checks nothing.
  Following the pinned signature would move every per-endpoint SDK's `client.ts` (the `auth` and `auth-oauth` conformance fixtures), so it was not done here. The runtime files are unchanged.
- **Tests.** `authentication.acceptance.spec.ts`, describe block "two schemes on one header under per-endpoint security". It covers two bearer schemes, plus the Finch pair (bearer and basic) and the keycard pair (bearer and OAuth2 client credentials). The keycard pair builds and compiles, and a request without `__security` fetches one token and sends it as the later scheme. A method naming either scheme sends only that one. The conformance scenario is `client/f11-shared-header` on the new fixture `auth-shared-header`: the method sends `Bearer first`, and `client.get` sends `Bearer second`.

**2026-11-13 (M5c task 509): an API key in a cookie is written.**
- **Evidence.** One bannered, bot-authored SDK: `promptingcompany/sdk-typescript` `src/client.ts@37288de` (banner on line 1; the cookie scheme came in bot commit `67eb1ec`, 2026-05-15, as task 490 found with `git log -S"cookieAuth"`; not re-run here, since the pinned cache has no `.git` and the task reads no network). Single SDK, so the shape is read as exactly what that file shows:
  - the credential is a client option (`sessionToken`, `:84-86`; env `TPC_SESSION_TOKEN`, `:220`);
  - `cookieAuth` (`:375-380`) returns `buildHeaders([{ 'better-auth.session_token': this.sessionToken }])`: the cookie's name as a request header, with no prefix and no `Cookie` header;
  - `authHeaders` (`:353-359`) calls it in scheme order beside the other helpers.
- **Behaviour.** A `type: apiKey, in: cookie` scheme writes a helper named by the scheme (`toAuthHelperName`) that sends the header named by the scheme's `name`, from the option bound to it, in scheme declaration order. An unset optional option sends no header. The name is also in `#redactedLogNames`, since the runtime's fixed `cookie` entry does not cover it, and two schemes that write that header collide as `duplicateAuthHeader` like any header key. Whether a `Cookie` header is also sent, or the server needs one: UNCONFIRMED, so none is sent.
- **Still refused (`unsupportedSecurityScheme`, owner F11 (phase 2)).** A cookie name that is not an HTTP header token, because the runtime's `buildHeaders` throws on one (`openai-node-7.0.0 src/internal/headers.ts:15,78-80`). The pattern is `@stainlex/config`'s `headerNamePattern`, the one declaration, which `@stainlex/sdk-model` re-exports for the target (fix round 1). A header-located API key with a non-token name is still not checked at generate time (pending work).
- **Departures from the pinned file, kept for consistency with the header API key.** The helper writes `buildHeaders([{ '<name>': this.<option> }])` with no early `return undefined` for a `null` option; `buildHeaders` drops the header either way. `validateHeaders` still checks nothing, so the pinned file's per-header check and its "Could not resolve authentication method" message (`:341-349`) are not written.
- **Tests.** `authentication.acceptance.spec.ts`: a scheme `cookieAuth` named `better-auth.session_token` with option `session_token` writes `sessionToken` and sends `better-auth.session_token: tok` when set and nothing when unset; the value is `***` in a debug log; the helpers follow scheme order; a name `bad name` is refused. The TypeScript conformance fixtures have no cookie scheme, so no scenario was added and the determinism manifest did not move.

<!-- source: 02-spec/f12-retries-timeouts-idempotency.md -->

## F12 — Retries, timeouts and idempotency

**Area: runtime · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. Every generated SDK retries transient failures with exponential backoff, bounds each attempt
with a timeout, and can send an idempotency key that stays the same across retries. A user switching
languages must get exactly the same retry behaviour, so the numbers below are a contract, not a
suggestion (P7).

**Must do**
- **Config values.**
  - Read `client_settings.default_retries` (`max_retries`, `initial_delay_seconds`, `max_delay_seconds`)
    and `client_settings.default_timeout` (milliseconds or an ISO 8601 duration such as `PT60S`).
  - Read the per-method `default_request_options` (`timeout`, `max_retries`).
  - An unparsable duration is a config Error.
- **Generated defaults.**
  - Bake the resolved config values into the client as its defaults.
  - Expose all of them as constructor options and per-request options.

**Target contract** (tested by [F20](f20-target-contract.md))
1. **Defaults.**
   - 2 retries (3 attempts in total), 0.5 s initial delay, 8 s maximum delay.
   - A 60 s timeout. Python also uses a 5 s connect timeout.
   - `max_retries: 0` means exactly one attempt.
2. **Precedence.** A per-request option beats the method's `default_request_options`, which beats a
   constructor option, which beats the config default.
3. **What is retried.**
   - Connection failures and timeouts are retried.
   - Responses with status 408, 409, 429 or ≥ 500 are retried.
   - Nothing else is retried.
   - A response header `x-should-retry: true` forces a retry, and `false` forbids one. Either value
     overrides the status rule.
   - A request whose body is a non-replayable stream is not retried.
4. **Server-directed delay.**
   - Read `retry-after-ms` (milliseconds) first, then `retry-after` as seconds, then `retry-after` as an
     HTTP date.
   - Use the value when it is between 0 and 60 s inclusive. It is **not** capped by
     `max_delay_seconds`.
   - Otherwise fall back to backoff.
   - Stainless's two codebases disagree at 0: Node honours `0`, Python does not. Stainlex picks
     "honour 0".
5. **Backoff.**
   - The delay before retry *n* (0-based) is `min(initial × 2ⁿ, max) × (1 − 0.25 × U)`, where `U` is
     uniform in [0, 1).
   - The jitter is subtractive, so delays fall between 0.75 and 1.0 of the base: 0.375–0.5 s, then
     0.75–1 s, and so on.
   - The conformance suite injects `U` and the clock, and asserts exact delays.
6. **Timeout scope.**
   - A timeout bounds one attempt, not the whole call.
   - A timed-out attempt raises the timeout error ([F16](f16-errors.md)) only after retries are
     exhausted. Until then, it counts as a retryable failure.
7. **Idempotency key.** When `client_settings.idempotency.header` is set:
   - Every non-GET request carries that header.
   - The value is generated **once per logical call, before the first attempt**, and resent unchanged on
     every retry.
   - A key supplied by the caller, through a per-request option or an explicit header, is never
     overwritten.
   - The value is `stainless-<lang>-retry-<uuid4>`, e.g. `stainless-node-retry-…` or
     `stainless-python-retry-…`, matching existing SDKs byte-for-byte in format. The Go prefix is
     UNCONFIRMED.
8. **Retry visibility.** Every attempt carries `X-Stainless-Retry-Count` (0 on the first attempt) and its
   timeout header, unless the caller set them or `omit_stainless_headers` is on
   ([F18](f18-escape-hatches.md)).
9. **Auth token requests** ([F11](f11-authentication.md)) follow the same policy.

**Per-language surface**
- **TypeScript:** `maxRetries` and `timeout` (ms) in the constructor and per request; `idempotencyKey`
  per request.
- **Python:** `max_retries`, and `timeout` as a float or `httpx.Timeout`; per call through
  `client.with_options(...)` or the `timeout=` argument.
- **Go:**
  - `option.WithMaxRetries(n)`, `option.WithRequestTimeout(d)` (per attempt) and
    `option.WithMaxRetryDelay(d)`.
  - **Known divergence:** Stainless's Go SDKs have no default timeout. They rely on `context` deadlines.
    Stainlex keeps that behaviour, for public-surface parity (P2), and records it as a documented
    per-language exception to the contract. [F23](f23-go.md) owns it.

**Stainless behaviour honoured**
- The defaults 2 / 0.5 s / 8 s / 60 s, the 25 % jitter, the idempotency header and the
  key format come from S2. Generated SDK source shows the format as `stainless-<lang>-retry-<uuid4>`
  (lithic-node: `stainless-node-retry-`). The keys come from S3.
- The exact retry decision, the server-delay parsing, the 60 s bound, the jitter formula and stable keys
  across retries were confirmed in lithic-python (S21, S22), openai-node (S23) and lithic-node (S24).
- Python's in-code comment calls the jitter "plus or minus half a second", which its own formula
  contradicts. Stainlex follows the formula.
- OpenAI's 600 s timeout is that customer's override, not the generator default (S23).
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).
- **Note, 2026-11-07 (M2a task 28, rulings M2-Q45 and N8).** These are stainlex's own and UNCONFIRMED
  against Stainless, unless a ruling is named:
  - **Durations.** A non-negative integer is milliseconds. An ISO 8601 duration
    `P[nD][T[nH][nM][n[.n]S]]` is converted, a fractional result rounded to the nearest millisecond.
    Years, months, weeks and any other value are `Config/InvalidDuration` (Error) at the key, and the
    default applies. The config reference says only "ms or ISO 8601".
  - **One parser.** The config schema now checks `client_settings.default_timeout` and a method's
    `default_request_options.timeout` only as a number or a string (and `null` for the method).
    The SDK model's `DurationService` owns the grammar, so a bad value is reported beside every other
    finding instead of stopping the run. An editor using the JSON schema no longer flags a bad
    duration string on these two keys. The Terraform timeouts keep their schema pattern (F29).
  - **Client values.** `default_timeout` fills the client's `DEFAULT_TIMEOUT`. `default_retries` fills
    the default `maxRetries` and the two backoff delays, held in milliseconds and written in seconds.
    A key left out keeps its default.
  - **Method defaults (M2-Q45, D79).** A method's `timeout` and `max_retries` are written as
    `{ …entries, timeout: 2000, maxRetries: 0, ...options }`, so a per-request option beats the
    method, which beats the constructor, which beats the config (contract 2). A `$client` method
    honours them too. An alias carries its target's, and its own `default_request_options` is
    `Config/NotYetHonoured` (Error), as its other override keys are.
  - **`timeout: null` (N8)** is `Config/NotYetHonoured` (Error) at the key. Whether it means "no
    timeout" or "the client's timeout" is UNCONFIRMED, so the client's timeout applies.
  - A negative or fractional `max_retries`, and a negative delay, are written as given; nothing
    refuses them yet (amended by fix round 1, below).
  - Task 27's refusal of `resources.$client.default_request_options` (resource level, `headers`
    only) stays: this task honours only the method-level key.
- **Note, 2026-11-07 (M2a task 28, fix round 1).** This amends the note above where it differs:
  - Two refusals are stainlex's own and UNCONFIRMED: a quoted millisecond value such as `'60000'`, and
    a lowercase duration such as `pt60s`. Both are `Config/InvalidDuration` (Error). If Stainless
    accepts either, stainlex fails a file Stainless builds.
  - **Known limit.** A timeout above 2,147,483,647 ms (2³¹−1, about 24.8 days, for example `P30D`) is
    accepted, but Node's `setTimeout` clamps it to 1 ms, so every attempt of the TypeScript client
    times out at once. It is not refused; the controller logs it as a decision.
  - A negative `max_retries` (client or method), `initial_delay_seconds` or `max_delay_seconds` is now
    `Config/SchemaViolation` (Error) at its key (`minimum: 0`). A fractional method `max_retries` is
    still written as given, because the config reference types it as a number.
  - The two timeout keys' schema descriptions now state the format (milliseconds, or an ISO 8601
    duration of days to seconds such as `PT60S`) and give `examples: [60000, 'PT60S']`.
- **Note, 2026-11-07 (M2a task 29, contracts 7 and 8, AN-M2a rows 1, 3, 4 and 5).**
  - `client_settings.idempotency` and its `header` are honoured. The SDK model carries
    `IClientModel.idempotencyHeader` (`null` without `header`), and the TypeScript client base writes
    it as the initial value of `protected idempotencyHeader?: string`. The reference SDK declares the
    field with no value, so how an SDK with a header sets it is UNCONFIRMED.
  - A non-GET request of a client with a header sets `options.idempotencyKey ??=
    defaultIdempotencyKey()` (`stainless-node-retry-<uuid4>`) on its first attempt. The key is
    written back to the call's options, so every retry sends it. A caller's `idempotencyKey`, or the
    header given explicitly in the call's `headers`, wins.
  - `buildRequest(options, { retryCount })` takes the attempt's retry count, so a replay (protocol
    tasks 44–46) can resend the same count. Every attempt sends `X-Stainless-Retry-Count`, and
    `X-Stainless-Timeout` (the attempt's limit, `options.timeout ?? client timeout`, truncated to
    whole seconds) when that limit is above 0. The resolved limit follows M2-Q14 (D79): a method with
    no timeout of its own sends the client's `60`.
  - Header groups, later winning: the idempotency key, then the retry count and timeout, then the
    client's own group (`defaultHeaders` slot), the credentials, `defaultHeaders`, the body's, and the
    call's own. A configured default header or a caller's header of the same name therefore replaces
    a retry visibility header.
  - `uuid4` is `crypto.randomUUID()`, else an RFC 4122 v4 UUID from `crypto.getRandomValues`, else
    from `Math.random`.
  - `header` must be one HTTP header name (an RFC 9110 §5.6.2 token, `` ^[!#$%&'*+.^_`|~0-9A-Za-z-]+$ ``),
    so a value no request could send, such as `''` or `Idempotency Key`, is `Config/SchemaViolation`
    (Error) at the key (task 29 fix round 1). The key's schema description states the format.
  - `omit_stainless_headers` stays `Config/NotYetHonoured` until task 32.

**Out of scope**
- Circuit breakers, rate-limit token buckets and hedged requests. Stainless has none of these.
- Retrying streamed responses after the first byte, which is [F14](f14-streaming-and-websockets.md).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S2: https://www.stainless.com/docs/sdks/configure/client/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S21, S22: lithic-python `_base_client.py` and `_constants.py`, retrieved 2026-10-28.
- S23, S24: openai-node and lithic-node `src/client.ts`, retrieved 2026-10-28.
- Go timeout behaviour: https://github.com/lithic-com/lithic-go, retrieved 2026-10-28
  ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).

**Acceptance** (conformance scenarios)
1. A mock server returns 503, 503, 200. The call succeeds after exactly 3 attempts, with injected-jitter
   delays of 0.5 s and 1.0 s at `U=0`.
2. A mock server returns 400. Exactly one attempt is made.
3. `429` with `retry-after-ms: 1500` waits 1.5 s. `retry-after: 120` is ignored, and backoff is used
   instead.
4. `500` with `x-should-retry: false` is not retried. `400` with `x-should-retry: true` is retried.
5. With `idempotency.header: Idempotency-Key`, a `POST` retried twice sends the same key on all three
   attempts, and a `GET` sends none.
6. A method with `default_request_options: {timeout: 2000}` times out at 2 s, while a sibling method
   uses 60 s.

- **Note, 2026-11-07 (M2a task 30, D68 and M2-Q14).** This amends acceptance 1 and 6 as they are
  observed:
  - **Acceptance 1 (D68).** The scenario asserts each delay **within its band**, not an exact delay at
    `U=0`: a `backoff` gap of base 500 then 1000 ms must fall in `[0.75·base − 25, base + 250]` ms,
    measured from the scripted server's arrival stamps. Exact-jitter checks stay in the runtime unit
    tests.
  - **Acceptance 6 (M2-Q14, D79).** It is observed as `cards.export`
    (`default_request_options.timeout: 2000`) ending in a `timeout` error against a 3 s header delay
    and sending `X-Stainless-Timeout: 2`, while the sibling `cards.retrieve` survives the same delay
    and sends `60`. Both run with `max_retries: 0`, so one attempt each.
  - The conformance fixture `client-core` gains `idempotency.header: Idempotency-Key` and
    `cards.export` (`GET /cards/export`). The scenarios `f12-acceptance-1` to `-4`,
    `f12-zero-retries`, `f12-connection-reset` and `f12-retry-count` (row `retries`),
    `f12-acceptance-5` and `f12-caller-key` (row `idempotency`) and `f12-acceptance-6` (row
    `timeouts`) prove acceptance 1–6 and contracts 1, 3, 7 and 8 against the TypeScript target.
  - Acceptance 3's two halves are two calls, so the `retry-after: 120` half is the call's first retry
    and its backoff base is 500 ms. Acceptance 4's `400` with `x-should-retry: true` is followed by a
    `200`, so the second call succeeds after 2 attempts.

---

**Depends on:** [F10](f10-client-and-environments.md)
**Applies:** [P2, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**Status note, 2026-11-07 (M2a task 32).** Two lines of the task 29 note above have changed.
- `omit_stainless_headers` is now honoured ([F18](f18-escape-hatches.md) contract 10): `true` drops
  `X-Stainless-Retry-Count` and `X-Stainless-Timeout` together with the platform headers.
- The retry count and timeout are no longer a group of their own. They sit in the client's own group,
  after `Accept` and `User-Agent` and before the platform headers, as in the reference SDK (AN-M2a row
  3). A configured default header or a caller's header of the same name still replaces them.

**Status note, 2026-11-07 (M2a task 32 fix round 1, ruling OD-42).** `X-Stainless-Timeout` is sent only
when the call or its method sets a timeout: a per-request `timeout`, or a method's
`default_request_options.timeout`. The client's own timeout is never sent, so a call that sets none
sends no header. This replaces the task 29 note's resolved limit (`options.timeout ?? client timeout`,
read from D79 / M2-Q14).
- The evidence is a recorded wire request of the reference SDK (AN 0.85.0): a call that set no timeout
  carried no `X-Stainless-Timeout`. Its `buildHeaders` reads the call's own options (`client.ts:939`),
  not the copy that `client.ts:937` fills with the client's timeout.
- M2-Q14 still holds for the time limit itself: the sibling method waits the client's 60 s. Only the
  header changed. `f12-acceptance-6` now expects no header on that call.

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 6 pass as the conformance scenarios `f12-acceptance-1` to `-6` (`retries`, `idempotency` and `timeouts` rows), in the M2b and M2c proof runs. Nothing the page owns is open.

<!-- source: 02-spec/f13-pagination.md -->

## F13 — Pagination

**Area: runtime · Phase 1 · Stainless parity: full (`fake_page` UNCONFIRMED)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. A **pagination scheme** is a named page shape. It maps request and response fields to
**purposes** so that the SDK knows how to fetch the next page. List methods then return a typed page that
the user can iterate item by item across every page, or step through by hand.

**Must do**
- **Declare schemes.** `pagination` is one scheme or a list of them. Each scheme has:
  - `name`
  - `type`: `offset`, `cursor`, `cursor_id`, `cursor_url`, `page_number` or `fake_page`
  - `request` and `response`, written as OpenAPI-style property maps
  - optional `param_location` (`query`, the default, or `body`)
  - optional `description`
  - optional `continue_on_empty_items` (default false)
- **Assign purposes.** Each property's role comes from its `x-stainless-pagination-property` block,
  which can hold `purpose`, `from_header`, `is_top_level_array` and `required`. Valid purposes by type:

| Type | Request purposes | Response purposes |
|---|---|---|
| all | — | `items` (required), `has_next_page`, `max_per_page` |
| `offset` | `offset_count_param` | `offset_total_count_field`, `offset_count_start_field` |
| `cursor` | `next_cursor_param`, `previous_cursor_param` | `next_cursor_field` |
| `cursor_id` | `next_cursor_id_param`, `previous_cursor_id_param` | `cursor_item_id` (on the item) |
| `cursor_url` | — | `cursor_url_field` |
| `page_number` | `page_number_param` | `current_page_number_field`, `total_page_count_field` |

  - A purpose used on the wrong type is `Pagination/UnusedPurposeConfig` (Error).
  - A duplicated purpose is `Pagination/DuplicatePurpose` (Error).
  - A non-array `items` is `Pagination/UnsupportedItemsSchemaType` (Error).
  - A non-boolean `has_next_page` is `Pagination/ExpectedHasNextPageToBeBoolean` (Error).
  - An ambiguous property is `Pagination/MissingProperty` (Error).
- **Match methods to schemes.**
  - A method named `list_*` is paginated automatically when exactly one scheme matches its request
    parameters and response fields by name and type.
  - A method named plain `list` is matched too. The pagination guide names only `list_`, but the
    config reference matches every method, and real configs opt plain `list` out with
    `paginated: false` (raw 09 §15).
  - `paginated: true` opts any other method in. `paginated: <name>` pins one scheme.
  - Matching outcomes:
    - several schemes match: `Method/MatchedMultiplePages` (Warning)
    - `paginated` set but nothing matches: `Method/PaginatedWithoutMatchingScheme` (Warning)
    - a pinned scheme that does not fit: `Method/ExpectedMatchPaginationScheme` (Warning)
    - no scheme configured at all: `Pagination/NotConfigured` (Note)
  - APIs whose items key varies need one scheme per key.
- **Locate fields anywhere.**
  - Fields may be nested inside response objects.
  - `from_header` reads a value from a response header, such as `Link` for `cursor_url`.
  - `is_top_level_array` marks a response body that is itself the item array.

**Target contract** (tested by [F20](f20-target-contract.md))
1. **Iteration is lazy.**
   - The first page is fetched by the call.
   - The next page is fetched only when the user iterates past the last item already received.
   - An error on any page fetch is raised at that point of iteration ([F16](f16-errors.md)), and every
     page fetch is retried under [F12](f12-retries-timeouts-idempotency.md).
2. **Next-page rules.** "Stop" means `has_next_page()` returns false. The general rules apply to every
   type:
   - An empty `items` array stops, unless `continue_on_empty_items: true`.
   - A `has_next_page` field equal to `false` stops.

   Then, by type:
   - **cursor.** Stop when `next_cursor_field` is null or empty. Otherwise resend the original request
     with `next_cursor_param` set to that cursor.
   - **cursor_id.** Resend with `next_cursor_id_param` set to the last item's `cursor_item_id`.
     - If the original request set `previous_cursor_id_param`, page backwards from the first item
       instead.
     - This behaviour is confirmed in lithic-node (S26).
   - **cursor_url.** Stop when the URL from the field or header is absent. Otherwise fetch that URL,
     whose query is authoritative.
   - **offset.** The next offset is the start offset plus the number of items received. The start offset
     is `offset_count_start_field` when present, otherwise the request's offset. Stop when
     `offset_total_count_field` is present and has been reached.
   - **page_number.** The next page is the current page plus one. The current page is
     `current_page_number_field` when present, otherwise the request's page. Stop when
     `total_page_count_field` is present and has been reached.
   - The per-type stop rules for offset and page_number are a stainlex contract. Stainless's exact rules
     are UNCONFIRMED; only the empty-items and `has_more` rules are confirmed in code (S21, S26).
3. **Parameter placement.** With `param_location: body`, the next-page parameters are written into the
   JSON body rather than the query.
4. **Manual control.** Every page exposes:
   - its items;
   - `has_next_page()`;
   - `get_next_page()`, which raises a client error when there is no next page;
   - the raw response.
5. **No duplicate or skipped items.** On an unchanged dataset, auto-iteration yields exactly the items
   that manual page-by-page fetching yields, in the same order.
6. **`fake_page`** is listed in Stainless's config reference but never described. Stainlex treats it
   ([D18](../06-decisions/decision-log.md)) as a single page that never has a next page. That mirrors lithic-node's `SinglePage` class
   (S26), and the treatment is UNCONFIRMED.

**Per-language surface**
- **TypeScript:** `for await (const a of client.accounts.list())`. The page has `hasNextPage()`,
  `getNextPage()` and `iterPages()`. An unawaited list call is itself async-iterable.
- **Python:** `for a in client.accounts.list()` (`async for` on the async client). The page has
  `has_next_page()`, `get_next_page()`, `next_page_info()` and `iter_pages()`.
- **Go:** a separate auto-paging method returning an iterator. The name is specified by [F23](f23-go.md).

**Stainless behaviour honoured**
- The scheme keys, purposes and `continue_on_empty_items` come from S3. Type descriptions, matching,
  `from_header`, `is_top_level_array` and `param_location` come from S4. Codes come from S9.
- The empty-items-stops rule, `has_more`, and backward `ending_before` paging were confirmed in
  lithic-node and lithic-python (S21, S26).
- Raw 02 calls `cursor_id` the recommended default.
- The guide (S4) lists five types. The reference (S3) adds `fake_page`.
- `max_per_page` is a documented purpose (S3), but its runtime effect is UNCONFIRMED. Stainlex records
  it in the SDK model, and target writers use it only in docs until it is confirmed.
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).

**Out of scope**
- GraphQL-style connection pagination.
- Server-side cursors that need a session.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S4: https://www.stainless.com/docs/sdks/configure/pagination/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S21, S26: lithic-python `_base_client.py` and lithic-node `src/core/pagination.ts`, retrieved 2026-10-28.

**Acceptance** (conformance scenarios)
1. A `cursor_id` list over 25 items with a page size of 10 yields 25 items after exactly 3 requests,
   using `starting_after=<id of item 10>` and then `<id of item 20>`.
2. A cursor page with `has_more: false` and 10 items stops after one request.
3. A `cursor_url` scheme with `from_header: Link` follows the header URL, and stops when it is absent.
4. An empty first page stops immediately. With `continue_on_empty_items: true`, it fetches the next page.
5. A method `list_cards` with no `paginated` key, whose response matches the only scheme, is paginated
   in every target.

**M1b status** (2026-11-03, `in-progress`). M1b task 43 built F13 for TypeScript:
- The config's `pagination` (one scheme or a list) is read into the SDK model's schemes, each
  fragment's `x-stainless-pagination-property` through the one reader F8 uses. All five checks
  above raise their codes at the config key. A scheme without `items` or without the field its kind
  pages by is `Config/NotYetHonoured`, because stainlex does not infer an untagged field's purpose
  (UNCONFIRMED).
- Methods are matched as above. Fields are compared by type family, and a fragment with no `type`
  fits any field (UNCONFIRMED). A method whose response is unwrapped from an envelope (by
  `unwrap_response` or `settings.unwrap_response_fields`) is not paged: when a scheme would page it
  but for the unwrap, that is `Config/NotYetHonoured` (Error) at the method (ruling T43-a). Only the
  next-page parameters and the items array are compared then, since the envelope's other fields are
  not in the SDK model (UNCONFIRMED). `Pagination/NotConfigured` is raised once, when a method would
  be matched but no `pagination` exists, or it is an empty list (UNCONFIRMED: the catalogue does not
  say when it fires).
- TypeScript ships `AbstractPage` and `PagePromise` in the runtime's `core/pagination.ts`, in the
  reference SDK's shape (raw 09 [AN]), only in an SDK with a scheme. The page classes are generated
  into `src/pagination.ts`, which also re-exports `./core/pagination`, so `<pkg>/pagination` offers
  everything the reference's does (ruling T43-b). **Known cost of R25:** the runtime owns
  `core/pagination.ts`, so `<pkg>/core/pagination` lacks the per-scheme classes the reference keeps
  there. A paginated method returns `PagePromise<Page<Item>, Item>` through the client's
  `getAPIList` or `requestAPIList`.
- `has_next_page: false` is checked when the next request is formed, so `getNextPage()` raises on
  the last page as contract 4 requires. A `Link` header is read for its `rel="next"` target
  (UNCONFIRMED). The single scheme of the one-scheme form is named `page` when it sets no name
  (UNCONFIRMED). `required` only drops the `?` from the field's declaration (UNCONFIRMED).
- An `offset` page that is empty under `continue_on_empty_items` advances by the requested page size
  (its `max_per_page` parameter); with none known, paging stops (UNCONFIRMED, ruling T43-c). This
  applies only to a scheme with a stop field: without one, `continue_on_empty_items` is refused (I1).
- A `cursor_url` next URL is requested as given, absolute URLs included, so the client's
  authentication headers go to whatever host the field or `Link` header names. The reference SDK's
  absolute-URL handling does the same.

Still to build: Python and Go; the per-item `<Items>Page` type alias the reference declares beside
each list method; `max_per_page` in docs.

**M1b status** (2026-11-04, task 48). Acceptance 1–5 pass in TypeScript as `f13-acceptance-N`
(task 43). Acceptance 5 says "in every target", so Python and Go hold it open
([F22](f22-python.md), [F23](f23-go.md), phase 2). Left for M2, owner F13 ([pending work](../05-roadmap/pending-work.md) §2): the per-item
`<Items>Page` alias and `max_per_page` in docs; a method a scheme would page but whose response is
unwrapped (ruling T43-a); the `x-stainless-pagination-property` keys other than `purpose` on a spec
schema; and `continue_on_empty_items` on an `offset` or `page_number` scheme with no stop field
(`has_next_page`, or the total or page count), which is refused with `Config/NotYetHonoured` (Error)
at the key since the M1b final fix wave (I1): the scheme still pages, and an empty page stops it, so
the SDK never requests forever.

**M2a status** (2026-11-07, protocol tasks 53–55). This supersedes the "Still to build" line above for the
alias and `max_per_page`, which are built; Python and Go stay open.
- **`Pagination/MissingProperty`** (Error) is raised at `pagination[<i>].response` or `.request` when no
  property carries `items`, or a purpose the kind needs to form its next request. It replaces
  `Config/NotYetHonoured` in exactly that case (task 53; trigger UNCONFIRMED, S9 says "ambiguous property").
- **Spec-schema keys.** `x-stainless-pagination-property` keys other than `purpose` on a spec schema stay
  `Config/NotYetHonoured` (Note), so nothing is silent (P1). Honouring them moves to M3 (OD-7): schemes are
  built once while the overlay needs a per-method schema, and a spec-wide match by wire name is ambiguous.
- **The `<Items>Page` alias** (task 54). Each list method's resource file declares
  `export type <Items>Page = <Scheme><<Item>>`, exported from the resource namespace and the resources index;
  a client method's alias goes in `top-level.ts`. The claim is per resource file: the first scheme for an
  item takes the alias, and a later scheme for the same item in that file gets none and a `Name/Collision`
  Warning (OD-11, UNCONFIRMED). A declared model of the alias's name is `Model/GeneratedNameClash` (Error),
  and an inline item type gets no alias. A `max_per_page` field's doc starts "The most items one page can
  hold."
- **Kept refused, with owners.** T43-a (a method a scheme would page whose response is unwrapped) stays
  `Config/NotYetHonoured` (Error), owner F13 (M2-Q39). `continue_on_empty_items` on an `offset` or
  `page_number` scheme with no stop field stays refused (I1), owner F13: honouring it needs a documented stop
  rule.
- **Conformance** (task 55). The `pagination` row holds 14 scenarios over the fixtures `pagination` (one
  scheme per item, so no OD-11 Warning) and `pagination-single`: `f13-acceptance-1`, `-2`, `-3`, `-4-a`,
  `-4-b`, `-5`, and `f13-offset`, `-page-number`, `-fake-page`, `-body-location`, `-backward`,
  `-page-error-retried`, `-auto-equals-manual` and `-cursor-url-query-authoritative`. Each passed on its
  first run and was proved to bite by a reverted mutation. Contract 4 (`getNextPage()` past the last page
  throws) needs a call shape the `pages` mode lacks, so the TypeScript writer test proves it. The writer's
  `f13-acceptance-N` tests are renamed descriptively (D66).
- **`wire.models.list.page-result`** stays an expected parity failure, and is not promoted. Read
  statically (task 55 ran no parity): the derived parity `stainless.yml` has no `pagination` block, so the
  generated `models.list` returns the plain body, while the reference returns a `Page` whose JSON also
  carries `options`, `response` and `body`. The gap is the parity config's M2 widening (derivation log, M2
  row), owner the parity gate, not F13.

**2026-11-10 (M3 task 234, D86): spec-schema keys are config placement only.** OD-7's premise, a spec
schema overriding a scheme's property, has no Stainless source. Stainless puts `from_header`,
`is_top_level_array` and `required` on `pagination[]` `request` and `response` fragments, "not in the spec
itself" ([OpenAPI extensions](../03-stainless-reference/openapi-extensions.md), line 85), and stainlex
already honours them there. On a spec schema only `purpose` is read. D86 re-owns the spec-schema overlay
(a per-method schema and a wire-name match) to **phase 2**, gated on evidence such as a real Stainless
spec carrying the keys on a schema; until then it would be a guess. The `Config/NotYetHonoured` Note is
kept (P1) and its message now says "config placement only". This replaces "Honouring them moves to M3"
in the M2a status above. No behaviour changed.

---

**Depends on:** [F6](f06-resources-and-methods.md), [F7](f07-models-and-naming.md),
[F10](f10-client-and-environments.md)
**Applies:** [P6, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 5 pass in TypeScript, the only phase 1 target, as the scenarios `f13-acceptance-1` to `-5` (`pagination` row); Python and Go re-check acceptance 5 in F22 and F23 (phase 2), as for [F17](f17-webhooks.md). Phase 2 and not holding the page: the spec-schema pagination overlay (D86, above), a method a scheme would page but whose response is unwrapped (T43-a), and `continue_on_empty_items` on a scheme with no stop field (OD-76).

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- `continue_on_empty_items` with no stop field: PARTIAL (R5 §8; CF-TS `core/pagination.ts:31-35,134-166`). The docs give no rule for offset or page-number schemes without a stop field, so the refusal is correct and stays. Attributing OA's `NextCursorPage.hasNextPage` override to the flag is UNCONFIRMED. Owner: phase 3.

**2026-11-10 (M5c task 490, evidence triage).** Rule: [provenance appendix](../07-implementation/phase-2-plan-v1.md) (banner before any generator switch; a line in a generated file from a bot codegen commit; identical across independent SDKs). "Phase 3" means owner "phase 3, re-check on new evidence". Pins and citations: [M5 TypeScript pool](../07-implementation/phase-2/m5-typescript-pool-v1.md). 
- The spec-schema `x-stainless-pagination-property` keys and T43-a (a method a scheme would page whose response is unwrapped): **phase 3.** No spec was paired with a generated SDK, so neither rule can be read from output. The refusals stay.

**2026-11-10 (M5 task 493): page alias names.** The alias is `<Items><PageClass>`, with the item's last word plural and the page class the scheme's name in PascalCase (`CardsCursorIDPage` for `cursor_id_page`; `ModelInfosPage` for `page`), as three SDKs show (Anthropic, Lithic and Cloudflare; R4 listed four, but OpenAI is the exception: its pinned source (cf810ed5) ends the alias in `Page` whatever the class (`audit-logs.ts:38` `AuditLogListResponsesPage = ConversationCursorPage<...>`, `batches.ts:56` `BatchesPage = CursorPage<Batch>`); the cause (a config option or the generator vintage) is UNCONFIRMED, and stainlex follows the three SDKs that agree.) An inline item takes the method's response name and gets an alias too (supersedes the 2026-11-07 line that an inline item gets none). Two schemes for one item now name two aliases, so the per-file scheme claim and its `Name/Collision` for aliases are removed; `Model/GeneratedNameClash` still guards an alias name another declared or inferred type has.

**2026-11-11 (M5c task 495).** A paginated method returns through `getAPIList` only, with `method: '<verb>'` after the params entries for a list that is not a `GET` (OA `cf810ed5` `vector-stores.ts:113-118`); generated code no longer calls `requestAPIList`. A page class takes its response interface as the body (`core/pagination.ts:148`).

**Update 2026-11-13 (M5 task 412, Python).** The Python writer writes `pagination.py` for an SDK with a scheme: a `Sync<Name>` and
`Async<Name>` page class per scheme, named by the scheme's configured name in PascalCase (`cursor_page` is
`SyncCursorPage`). Only three kinds have an observed page, so only they are written: `cursor` (A `pagination.py:13-47,108-113@40155da`,
with a previous cursor when the scheme has one), `cursor_id` (L `pagination.py:14-55@a345491`; a scheme with no previous
parameter is that page's forward half alone, UNCONFIRMED) and `fake_page` (L `pagination.py:98-120@a345491`). Every other shape is
refused with `Unsupported/NotYetWritten` at `pagination[<i>]`: `offset`, `page_number` and `cursor_url` schemes (no observed Python
page), `continue_on_empty_items`, a `description`, a previous cursor sent in the body, a field read from a header or nested, a
response that is itself the item array, and a field with any other purpose. A body-located forward cursor is written as
`PageInfo(json=...)`, which the base client takes (UNCONFIRMED: no page shows it). Which of A's optional `has_more` and L's required
one a field's `required` flag selects is UNCONFIRMED. Only A has a bannered `pagination.py` of the three SDKs the task named
(O and I have none); L, the lithic pin, supplies `cursor_id` and `fake_page` and is the controller's to confirm.

**Update 2026-11-14 (M5 task 434, Python).** Paginated methods are written, and `page_number` joins the written kinds.
- **Methods.** A paginated method returns `Sync<Page>[Item]` through `self._get_api_list(path, page=..., [body=...,]
  options=..., model=Item)`, adding `method="post"` for a POST. Its async twin is a plain `def` with no `await`, which returns
  `AsyncPaginator[Item, Async<Page>[Item]]` (A `resources/models.py:89-152,220-283@40155da`; H
  `resources/workspaces/peers/peers.py:154-173,524,537,570-576@9be4f05`, with `model=` and `method="post"` at `:171-172`).
  openai-python 2.54.0 shows the same shape but is Castiron, a lead only (ON-66).
  - A method whose scheme is refused is still written. The scheme's own `pagination[<i>]` refusal blocks the SDK, so there is
    no second refusal at the method.
  - Refused: a paginated stream, a body or response that is not JSON, a verb other than GET or POST, and an item that is not a
    declared model.
- **`page_number`** is written from honcho-python-core (H, `pagination.py:13-37@9be4f05`, banner on line 1, a four-line
  pre-stlc `.stats.yml`), whose config scheme `page` is paired with it at `plastic-labs/honcho-stainless-config@d0fe5dad`
  (`openapi.stainless.yml:136-165`). The next page is the current page field (or 1 when that field is missing) plus one.
  Paging stops once the total page count field is reached. A scheme without either field has no observed page and is
  refused, since H never reads the page from the request.
  - The fixture's `numbered_page` has no current page field, so it stays refused.
  - The page's fields now follow config order around the items field, as H puts `total` before `items`. This is observed in
    H alone, since A's and L's configs are not pinned.
- **Still refused, with no pinned Python page** (re-owned on F22 for gate 425's `notWritten` list):
  - `cursor_url`;
  - `offset`;
  - a top-level-array response;
  - `continue_on_empty_items`;
  - a `page_number` scheme with no current page or total page count field.

  The Stainless-bannered `pagination.py` files of A, L and H show none of these. openai-python 2.54.0's (a lead only, ON-66)
  shows none either. F13 acceptance 5 holds for Python: `pagination-single`'s `list_cards` walks 25 items in 3
  requests, and that check is pytest, not the conformance runner.

<!-- source: 02-spec/f14-streaming-and-websockets-status.md -->

## Streaming (SSE / JSONL) and WebSockets status notes

Dated status notes, rulings and fix rounds moved out of [Streaming (SSE / JSONL) and WebSockets](f14-streaming-and-websockets.md) on 2026-11-10 (M3 task 200) to keep that page under the 400-line budget. Words such as "above" in these notes refer to the main page. Front matter and `stainless_keys` stay on the main page.

**M2b amendment** (2026-11-07, task 60; D63, M2-Q24, M2-Q41, MB-1, MB-6, MB-8). Changed in place above: the two
discriminator Warnings (both are in the [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md)
and were missing from this page), the reconnect and queue lines, and `require_websocket_dependencies`.
- **Acceptance 5 is M2b scope for TypeScript** (D63). Task 78 builds it.
- **Reconnect defaults** (contract 3): see the line above. `WS-M2b 4` to `6` replace three parts of MB-8: the
  overflow rule, the handler's overrides, and the single oversized message (accepted into an empty queue).
  Tasks 75 to 78 follow the note on [TypeScript output observed](../03-stainless-reference/typescript-output-observed.md#m2b-reads-2026-11-07).
- **SSE fields** (contract 1): the Anthropic SDK reads only `event` and `data` and drops `id` and `retry`
  (`AN-M2b 5`). Stainlex parses all four per the WHATWG format; the yielded events carry neither.
- **JSONL without a `streaming` block** (contract 6; MB-1): the Anthropic SDK's results method sets
  `stream: true` **and** `__binaryResponse: true` and sends `Accept: application/binary` (`AN-M2b 9`), then
  builds the decoder from the response. MB-1 names only the binary flag; tasks 71 and 73 follow the observed
  form. Its `JSONLDecoder` does not skip blank lines and does not abort on early exit, unlike its other
  line-stream reader (`AN-M2b 6`); whether stainlex's JSONL reader skips blank lines is a task 72 decision.
- **No handler matches** (contract 4): the Anthropic SDK's own handler list drops unlisted events (`AN-M2b 5`).
  That is one observed instance, not Stainless's generic rule, so the contract's UNCONFIRMED label stands.
- **Not observed:** a generated browser WebSocket class, and any guard against using handlers and iteration
  together (contract 2). Both stay as written, from S7.


**M2b SDK-model rulings** (2026-11-07, task 71; M2-Q41, MB-1, MB-7, OD-30).

Sourced from the [config reference](../03-stainless-reference/config-reference-resources.md) rows
`…streaming.param_discriminator` and, in the [client and runtime reference](../03-stainless-reference/config-reference-client-and-runtime.md),
`on_event[].handle`, `event_type` ("yes (event kind)") and `data_starts_with` ("yes (data kind)"): the config schema
requires each, so a block without one fails validation. A `streaming` block on an `alias` method is
`Config/NotYetHonoured`, and on a `websocket` or `webhook_unwrap` method `Config/KeyNotApplicable` (D49).

Overlapping handlers follow the [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md) (OD-30):
the handlers involved are ignored. Every fallthrough handler is dropped when there are two or more, and every `event`
handler matching an event type another one matches is dropped **whole**, not only for that type (the granularity is
stainlex's reading of the catalogue's "all are ignored", UNCONFIRMED). `Streaming/NoYieldHandler` is checked on the list
left. A handler keeps only the key it matches on.

Stainlex's readings where the sources are silent, each UNCONFIRMED against Stainless:
- `Streaming/CannotInferParamsName` follows this page's text, not the catalogue's "no params type name can be inferred":
  it is raised for every dual-mode method (`param_discriminator` set) without `params_type_name`, even though a name is
  inferred, and never for an always-streaming method, which has no split params types. Without `params_type_name` the
  base name is the method's params type name; `params_type_name` is kept as written, not re-cased.
- `Streaming/UnsupportedParamsStructure` applies to any method with a `streaming` block whose request body is a bare
  `oneOf`/`anyOf`; the method is left out and its endpoint is not reported as not configured.
- Without `stream_event_model`, the event type is the schema of the success response's first streamed media type in
  spec order (`text/event-stream` or a JSON Lines type), not the media type chosen for the non-streaming response;
  failing that, the chosen one's. `type` is inferred from that same media type.
- A handler with neither `kind`, `event_type` nor `data_starts_with` is a fallthrough handler.
- `stream_event_model` must name a model of the method's own resource, as the config reference says (enforced since
  task 73); a link to any other resource, a parent's or child's included, is `Model/NotFound` (UNCONFIRMED for parent
  and child resources: the catalogue has no code of its own).


**TypeScript writer status** (2026-11-07, M2b task 73; AN-M2b 9–10, MB-1, M2-Q41).

- **Dual mode:** `<Base>Base` (every field, the discriminator `boolean`), `<Base>NonStreaming` (`?: false`),
  `<Base>Streaming` (`: true`) and the union `<Base>`; three overloads returning `APIPromise<R>`,
  `APIPromise<Stream<E>>` and `APIPromise<Stream<E> | R>`; the call passes `stream: body.stream ?? false`. The params
  argument is always required, because the streaming params require the discriminator (UNCONFIRMED for params with
  no required field). The nested types stay in the params type name's namespace.
- **Always streaming:** `APIPromise<Stream<E>>` with `stream: true`. **JSON Lines without a block** (MB-1):
  `APIPromise<JSONLDecoder<E>>` through `_thenUnwrap`, with `stream: true` and `__binaryResponse: true`.
  **JSON Lines with a block:** `APIPromise<Stream<E>>` through `Stream.fromReadableStream(props.response.body, …)`, so
  the line handlers apply (stainlex's route, UNCONFIRMED; the runtime's `fromReadableStream` takes a `null` body and
  aborts and throws, as `JSONLDecoder.fromResponse` does).
- **Handlers:** each `on_event` handler is an `if` in declared order; an `event_type` list is an `||` chain and `null`
  is `sse.event === null`; a fallthrough handler is written bare, and nothing after it. The JSON Lines loop takes only
  `data_starts_with` and fallthrough handlers.
- **Names** (UNCONFIRMED, suggest-and-confirm): an inline event schema is `<Resource><Method>StreamEvent`; the split
  base and its three names are claimed together, a clash moving all four to `<base><n>`.
- **`skip: [node]`** writes the event stream or JSON Lines response as an unread binary `Response`, as MB-2 does for
  an unconfigured event stream (UNCONFIRMED).
- **`stream_event_model`** must name a model of the method's own resource, as the config reference says; any other
  link, a parent's or child's included, is `Model/NotFound` (the catalogue has no code of its own; UNCONFIRMED).
- **Refused** (`streamingMethodShape`, owner `F14 (M3)`, UNCONFIRMED): a dual-mode JSON Lines stream, a dual-mode
  method whose non-streaming response is not JSON or is unwrapped from an envelope, a `param_discriminator` that is
  no params field, and a paginated stream. The temporary `streamingMethod` refusal and `nonJsonResponse` are retired.
- **Generated tests:** an operation whose success response is read as a stream (event stream or JSON Lines) gets
  its endpoint tests written as skipped, with the reason, because the mock (Prism) has no serializer for those media
  types and answers 500 (UNCONFIRMED: whether Stainless skips them).
- **Fix round 1 (2026-11-07, task 73 review):** the discriminator is optional in `<Base>Base` even when the spec
  requires it, as the reference types it (UNCONFIRMED for a spec-required one); a skipped stream test keeps its call,
  so the SDK's compile still checks it; a dual-mode test sends the discriminator `false`, the non-streaming overload
  (UNCONFIRMED); `streamingMethodShape` also refuses a configured JSON Lines stream whose line loop reaches no `yield`
  and a `param_discriminator` that is not a boolean (UNCONFIRMED).

**Conformance status** (2026-11-07, M2b task 74; Gate M2-Q41, MB-1, OD-22, OD-30, OD-39).

Three fixtures in `packages/conformance/fixtures/`, hosts `api.conformance.invalid`: `streaming` (acceptance 1's
handler list, a dual-mode `messages.create`, and a JSON Lines `batches.results` with a block), `streaming-handlers`
(`done`, `error`, `break`, `continue` and `yield` on distinct triggers, no fallthrough) and `streaming-default` (no
`on_event`, an always-streaming `events.tail`, and a JSON Lines `batches.export` with no block). Fourteen scenarios in
the `streaming` row pass against the TypeScript target:
- **Acceptance 1 to 4.** An `event: error` matched by the `error` handler raises a status-less API error (see below). Three events then `[DONE]` give exactly three items. A `break` closes the connection at
  once (`closedByClient`, one item) and a `done` reads to the end (`finished`, one item), each with events still to come
  100 ms apart. A dual-mode call with `stream: false` returns the whole object, and with `stream: true` its events.
- **Contracts 1 and 3 to 8.** `continue` skips, an unmatched event is skipped, no `on_event` yields every event, a
  truthy `error_property` raises an API error, multi-line `data`, comments, `id` and `retry` parse per WHATWG, the
  caller's own `break` releases the connection, a 400 is a status error with no item, a 503 before the stream is
  retried, and JSON Lines with and without a block yield one item per line (with a block, a line split across chunks
  is joined and a blank line is skipped, OD-22).
- **Config form** (OD-39). The configuration reference types `on_event[].event_type` as a string, a list of strings
  or `null`, so a list holding `null` fails validation. `streaming-handlers` therefore writes `event_type: [message,
  null]` as two adjacent `yield` handlers, `message` and `null`, which match the same events in the same order.
- **Acceptance 2 met** (2026-11-07, after the M2a merge, OD-38 and OD-39(a)). The scenario is committed as pinned: an
  `event: error` with `{message: overloaded}` gives error kind `client`, `errorClass api` and the message `overloaded`.
  The TypeScript driver now gives a `client` error its neutral class key too, so a status-less `APIError` is `api`;
  a `connection`, `timeout` or `abort` error still has none.

**WebSockets conformance status** (2026-11-07, M2b task 78; D63, M2-Q24, MB-8, OD-12).

- **Fixture `websocket`:** resource `realtime`, method `connect` (`type: websocket`, `path: /realtime`), client
  events `{type: m1}` and server events `{type: hello}` / `{type: ack}`, discriminated by `type`. The SDK gets
  `RealtimeWS` in `realtime/ws.ts`, which the harness drives through the `ws` guard.
- **Auth deviation (superseded 2026-11-07, see "Query key" below):** the plan pins an API key in the query, but a query API key is still refused for TypeScript
  on this branch (protocol tasks 42–43 are not merged into M2b yet). The fixture uses a header API key
  (`X-Api-Key`) instead, so the upgrade's credentials are asserted, and no browser `RealtimeWebSocket` is
  written for it. The browser class is left unproved end to end until the query key lands.
- **Scenarios** (`scenarios/streaming/`), all passing:
  - `f14-acceptance-5`: acceptance 5. Without a handler, a `terminate` (1006) ends the call with one handshake
    and no reconnect. With `reconnect: continue`, the client reconnects once, and an `m1` sent during the
    reconnect delay reaches the second connection only (`webSocketMessages` `[]` then `[{type: m1}]`).
  - `f14-websocket-exchange`: a client event goes out as JSON on a handshake carrying the credentials (`X-Api-Key`
    then; the query key since the switch below), and a server event comes back.
  - `f14-websocket-no-reconnect-1000`: a server close 1000 never reconnects, even with a handler.
- **Not covered:** a server `type: 'error'` event is still routed only to `event` and the iterator (task 76,
  finding 5). The fixture's server union has no `error` member, so the OD-12 routing is not added here.
- **Fix round 1 (2026-11-07, task 78 review):**
  - **Synchronised send:** `f14-acceptance-5` no longer waits a fixed 50 ms before sending `m1`, a wait that
    could lose the race with close detection under load. It uses a new client session step,
    `waitForReconnecting: true`. The step waits for a `reconnecting` item that has not been waited for yet,
    and it is a fault after 10 s.
  - **Tracker, done 2026-11-07 (see "Query key" below):** switch the `websocket`
    fixture from the header key to `in: query`. When it switches, three things change:
    - each upgrade's `rawQuery` will carry the key;
    - the `x-api-key` header assertions go;
    - `RealtimeWebSocket` (browser) gets written. Add a scenario or compile check for it then.
  - **Tracker, open (harness):** an error raised after the session's iterator has ended kills the driver
    (an unheard `WebSocketError`). It must be fixed before any scenario expects a WebSocket error outcome.
- **Query key** (2026-11-07, after the M2a merge brought protocol tasks 42–43):
  - **Fixture `websocket` now pins the plan's query key**: `ApiKeyAuth` is `apiKey` `in: query`, named `api_key`. Every
    handshake's `rawQuery` is `api_key=test-key`, including the reconnect handshake in `f14-acceptance-5` call 2.
    `f14-acceptance-5`, `f14-websocket-exchange` and `f14-websocket-no-reconnect-1000` run on it.
  - **The browser class is written and proved end to end.** The name map's WebSocket entry gains
    `browserWebSocketEntry` (`resources/realtime/websocket`, `RealtimeWebSocket`), filled by the same
    `isBrowserWebSocketWritten` rule the writer uses, and `null` when no browser class is written. A
    `webSocketSession` call with `browser: true` opens it. A target with no browser class is a fault, never the
    Node class. Two scenarios pass on Node's global `WebSocket`, behind the harness guard:
    `f14-websocket-browser-exchange` and `f14-websocket-browser-reconnect` (1006, one reconnect, the key on both
    handshakes, `m1` on the second connection only).
  - **Header-key coverage kept**: fixture `websocket-header-key` (`X-Api-Key`) with `f14-websocket-header-key`
    proves that header credentials reach the Node socket's handshake.
**WebSocket handshake credentials** (2026-11-07, M2a × M2b integration fix-ups; review finding 8). After the M2a merge
the handshake is built by the client's `buildRequest`, so it carries the auth query, the default query and the
default headers. It sent no `__security`, so under per-endpoint security ([F11](f11-authentication.md), edition
`2026-01-30`) it sent every credential the client had. It now selects credentials as an HTTP request does:
- A websocket method has no OpenAPI operation, so its security alternatives are the root `security` list (the
  config's, else the spec's), held as `IWebSocketMethodModel.securityAlternatives`; empty when none is set.
- Under per-endpoint security the TypeScript classes pass them as the internal `__security` connection option,
  `super(client, '/realtime', 'type', { ...options, __security: { bearerAuth: true } })`, written after the spread
  so a caller cannot replace it. The runtime hands it to `buildRequest`, so `#selectHelpers` picks the first
  alternative whose options are all set, and a handshake with none set is refused before any socket opens.
- Without per-endpoint security nothing is passed, and every credential is sent, as for an HTTP method.
- Under per-endpoint security with no root `security` list, the alternatives are empty and the classes pass
  `__security: {}`, as an HTTP operation with no effective security does, so the handshake sends no credential.
  Unlike an operation, a websocket method cannot declare security of its own, so a spec that lists security only
  per operation gets an unauthenticated socket. This is open for the user to decide: keep it, pass no `__security`
  when the root list is empty, or refuse that shape.

Stainless's own handshake credentials are UNCONFIRMED; this is stainlex's reading. The refusal fallback (refusing a
websocket method on a per-endpoint-security client with several schemes) was not needed.

**Status note, 2026-11-07 (M2b close, part 1 of task 86).** Built and merged on the M2b branch at `ecb537d`: the
SSE and JSON Lines model, runtime and TypeScript writer (tasks 71 to 73), the WebSocket model, reconnecting runtime and
writer (tasks 75 to 77), and the conformance scenarios for both (task 74, fourteen; task 78, six including the browser class).
Acceptance 1 to 5 each have a passing scenario; acceptance 2 was met after the M2a merge (OD-38, OD-39). Still owed:
- `streamingMethodShape` refusals (a dual-mode JSON Lines stream, a non-boolean discriminator, a paginated stream, and
  the others listed above): owner F14 (M3).
- `stream_event_model`: the parity events are typed `Message`, not `RawMessageStreamEvent`; deferred to M3.
- An error raised after a WebSocket session's iterator has ended kills the conformance driver (an unheard
  `WebSocketError`). Owner task 85, before the first scenario that expects a WebSocket error outcome.
- No scenario covers a server `type: 'error'` event (the fixture's union has no `error` member), the `skip: [node]`
  route, or a JSON Lines block with a `[DONE]` line. No scheduled owner; recorded in
  [pending work](../05-roadmap/pending-work-m2b-close.md).
- The runtime-matrix rerun over these scenarios is owed to task 87. The index status stays `specified` until task 87's
  proof run; part 2 of task 86 flips it.

**Status note, 2026-11-07 (M2b close, part 2 of task 86).** The index status moves from `specified` to `in-progress`: acceptance 1 to 5 pass in the task 87 proof run (conformance 117 passed, 0 failed, 12/12 rows), and the runtime-matrix rerun is done (see [F20](f20-target-contract.md)). The Bun websocket close-reason failure was fixed in `e66d194`. Still owed to F14 (M3): `streamingMethodShape` refusals and `stream_event_model`. A WebSocket upgrade rejected with 401 under OAuth2 does not replay the token (M3, F14 and F11).

**Status note, 2026-11-10 (M3 task 232): WebSocket refusals settled; the rest re-owned to phase 2 (D86).**
- **Event skip: already built, no new code.** The documented skip of an event without the discriminator
  (`WebSocket/EventMissingDiscriminator`, Warning) or whose discriminator is not an enum
  (`WebSocket/EventDiscriminatorNotAnEnum`, Warning) is done in the SDK model (`WebSocketEventService.checkVariant`).
  Both codes are in the [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md) and contract 1
  above; `web-socket-method.service.spec.ts` covers each, and a union left empty is
  `WebSocket/EventSchemaIsNotADiscriminatedUnion` (Error, UNCONFIRMED). A skipped event never reaches the writer, so
  `webSocketEventShape` is raised only for what the contract does not document.
- **`webSocketEventShape`, owner F14 (phase 2).** Left: a server event variant whose discriminator property TypeScript
  alone leaves out (`x-stainless-skip: [typescript]`), and a non-object `query_params_schema_uri`. Reason: the contract
  documents a skip only for a spec-level missing or non-enum discriminator, and no source says what Stainless writes
  for the target-level case or a non-object query. Skipping the variant silently would break P1, and a writer cannot
  raise the model's Warnings. Stays a refusal.
- **`webSocketTypeNameClash`, owner F14 (phase 2).** It follows the `…TypeNameClash` family: a refusal with the
  numbered fallback not applied, as `webhookEventTypeNameClash` (F17, phase 2) and `paramVariantTypeNameClash` (F7,
  phase 2, OD-58.2) are. Reason: the event and query type names are stainlex's own (UNCONFIRMED, above), and no
  source shows how Stainless numbers a clashing name (`Name/Collision` in the catalogue says only that a generated name
  may be undesirable). Reusing F7's numbered fallback would invent that rule for WebSocket names.
- **`webSocketPathParameter`, owner F14 (phase 2).** Reason: the only observed class, `ResponsesWS`, takes no path
  values (WS-M2b 2), and the Stainless WebSockets guide's path-parameter text is not in the wiki. It could move back
  into M3 only with a new approved read: that guide, or a generated SDK with a parameterised WebSocket path.
- The kind owners changed from `F14 (M3)` to `F14 (phase 2)` in `unwritable-shape-owners.constant.ts`. The index status
  is unchanged (task 240).

**Status note, 2026-11-10 (M3 task 240, rulings OM-6 and OM-7): two more items re-owned to phase 2.** No M3 task builds either, and no source shows the behaviour, so each stays refused or untested rather than guessed (P1).
- **`streamingMethodShape`, owner F14 (phase 2).** The refusals listed above (a dual-mode JSON Lines stream, a dual-mode method with a non-JSON or unwrapped non-streaming response, a non-boolean `param_discriminator`, a paginated stream) stay refusals. The owner text in `unwritable-shape-owners.constant.ts` changed from `F14 (M3)` to `F14 (phase 2)`.
- **A WebSocket upgrade rejected with 401 under OAuth2, owner F14 (phase 2).** The token is not invalidated or replayed on the upgrade; M2a's replay lives only in `makeRequest`. No source shows Stainless's WebSocket auth replay. Untested, as before.
- Still open for M3 and unchanged: `stream_event_model`, waiting on the parity classification (task 221). The index status is unchanged.

**Status note, 2026-11-10 (M3 task 240, round 3): `stream_event_model` settled, index status `built`.** The parity event type (`Stream<Message>` where the reference has `Stream<RawMessageStreamEvent>`) is a config input: the derived parity config sets no `stream_event_model`, so the documented default (the response schema) applies, and the reference's `RawMessageStreamEvent` is no component of the spec (task 223b; parity row `messages-create-overloads`). Owner: the real Stainless config (phase 2, `stainlex adopt`). No M3 task builds more here. Supersedes "Still open for M3" in the previous note. The three owed items are now all phase 2 (OM-1, OM-6); the page is `built` under ruling M74.

<!-- source: 02-spec/f14-streaming-and-websockets.md -->

## F14 — Streaming (SSE / JSONL) and WebSockets

**Area: runtime · Phase 1 · Stainless parity: full for SSE; JSONL and WebSockets partly UNCONFIRMED**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature turns a streaming endpoint into a typed iterator of events. Endpoints can stream
Server-Sent Events (SSE) or newline-delimited JSON (JSONL). The feature also turns a declared WebSocket
endpoint into a typed, reconnecting connection object. A **streaming handler** (one `streaming.on_event`
rule) decides what each SSE event means.

**Must do — streaming methods**
- A method becomes a streaming method when it has a `streaming` block.
  - `type` is `sse` or `jsonl`. It is inferred from the response media type and falls back to `sse`.
  - `param_discriminator` is required. It names the request parameter that switches streaming on (e.g.
    `stream`). `null` means the endpoint always streams.
- **Dual-mode endpoints** produce two request types:
  - `<params_type_name>NonStreaming` and `<params_type_name>Streaming`.
  - Without `params_type_name`, the name is inferred and `Streaming/CannotInferParamsName` (Note) is
    raised.
  - Union-typed params are `Streaming/UnsupportedParamsStructure` (Error).
- **Event type.**
  - `stream_event_model` (`<resource>.<model>`) types each event. Without it, the response schema is
    used.
  - `method_name` (a string, or a per-language map for `go` and `ruby`) names the separate streaming
    method in languages that need one.
  - `skip` disables streaming generation for the method.
  - `synthesize_event_and_data_properties` is a documented key whose effect is UNCONFIRMED. It is parsed
    and raises a "not yet honoured" Warning (P1).
- **Validate handlers at generation time.**
  - Two fallthrough handlers raise `Streaming/DuplicateFallthroughEvents` (Warning).
  - Overlapping handlers for one event type raise `Streaming/ConflictingEventTypeHandling` (Warning).
  - A handler list with no `yield` raises a Warning, because users would receive no data.

**Target contract — SSE and JSONL** (tested by [F20](f20-target-contract.md))
1. **SSE parsing** follows the WHATWG event-stream format:
   - `event`, `data`, `id` and `retry` fields;
   - multi-line `data` joined with `\n`;
   - comment lines ignored;
   - a blank line dispatches the event.
2. **Handler evaluation.** `streaming.on_event` handlers are evaluated in declared order, and the
   **first match wins**.
   - `event_type` matches the event name. It may be a string or a list. `null` matches only events with
     no `event:` line.
   - `data_starts_with` matches a prefix of the data.
   - `kind: fallthrough` matches anything.
3. **Actions.**
   - `yield` parses the data as JSON into the event type. If `error_property` is set and that property is
     present and truthy, the SDK raises an API error carrying it instead.
   - `done` ends iteration, keeps reading the connection to its end, and ignores the rest.
   - `error` parses the event as an error and raises it. The error body is `error_property` if set,
     otherwise the whole data.
   - `break` ends iteration and closes the connection **without** draining.
   - `continue` skips the event.
4. **No handler matches.** The event is skipped. This tolerates new event types (forward-compatible).
   Stainless's behaviour is UNCONFIRMED.
5. **No `on_event` config.** Stainlex behaves as if one `{kind: fallthrough, handle: yield}` handler
   were configured. Stainless's default is UNCONFIRMED.
6. **JSONL.** Each non-empty line is one event, parsed as JSON and yielded. Whether `on_event` applies
   to JSONL is UNCONFIRMED. Stainlex applies only `data_starts_with` and fallthrough matching.
7. **Errors before the stream.** A non-2xx status raises the normal error hierarchy ([F16](f16-errors.md))
   before any event is yielded. Connection failures before the response headers arrive are retried
   ([F12](f12-retries-timeouts-idempotency.md)). Nothing is retried once the first event has been read.
8. **Closing early.** Breaking out of iteration, or calling close or abort, releases the connection.
   No background read continues.

**Target contract — WebSockets** (`type: websocket`; TypeScript and Python only. Other targets emit
`Unsupported/WebSocketMethod`, a Note)
1. **Declaration.**
   - `path` is the handshake path, with path parameters.
   - `client_event_schema_uri` and `server_event_schema_uri` must both be discriminated unions:
     - not a union: `WebSocket/EventSchemaIsNotAUnion` (Error)
     - a union with no discriminator: `WebSocket/EventSchemaIsNotADiscriminatedUnion` (Error)
     - an event without the discriminator property: `WebSocket/EventMissingDiscriminator` (Warning), and
       the event is skipped
     - an event whose discriminator is not an enum: `WebSocket/EventDiscriminatorNotAnEnum` (Warning),
       and the event is skipped
   - `query_params_schema_uri` types the handshake query.
   - A resource may have at most one WebSocket method. A second is `WebSocket/MultipleMethodsOnResource`
     (Error).
2. **Surface.** The connection offers `send(event)`, server events by discriminator (handler
   registration *or* async iteration, never both), and `close()`.
3. **Reconnection.**
   - Reconnection happens only when the user supplies a reconnecting handler. That handler may abort, or
     override the query and headers.
   - Reconnect options: maximum retries, initial delay, maximum delay. The Stainless docs state no
     defaults. Stainlex uses 5, 0.5 s and 8 s (MB-8), which one Stainless-generated TypeScript SDK
     shows (`WS-M2b 4`); they stay UNCONFIRMED for Stainless in general.
   - The handler may return new query parameters or abort. Overriding headers is not observed
     (`WS-M2b 4`).
   - Automatic reconnect on close codes 1001, 1005, 1006, 1011, 1012, 1013 and 1015.
   - Sends made while reconnecting are queued in memory, up to 1 MB by default, and flushed after
     reconnecting. A send that would overflow the queue is discarded and reported as an `error` event
     (`WS-M2b 6`); it does not throw.
4. **Browser classes** (TypeScript) are generated only for unauthenticated, query-parameter or
   `Sec-WebSocket-Protocol` auth.
5. **Dependencies.**
   - Node needs `ws`, declared as an optional peer dependency only by SDKs that have a websocket
     method ([D23](../06-decisions/decision-log-phase-1.md)). Python needs `websockets`, through an extra whose name `targets.python.options.websockets_extra_name`
     controls ([F22](f22-python.md)).
   - `settings.require_websocket_dependencies` is a documented boolean that lists the WebSocket
     dependencies as required rather than optional ([config reference](../03-stainless-reference/config-reference-readme-openapi-settings.md)).
     In TypeScript, stainlex reads that as writing `ws` as a non-optional peer dependency (MB-6).
   - Requiring the dependencies with no WebSocket endpoint raises
     `WebSocket/DependenciesRequiredButNoEndpoints` (Warning).

**Per-language surface**
- **TypeScript:** a single method overload, `create({ ..., stream: true })`, returns an async-iterable
  `Stream`. WebSocket clients are one class per resource with separate Node and browser entry points.
- **Python:** a separate `create_streaming(...)`-style method, sync and async. WebSocket `connect()`
  returns a context manager, with `event_name_separator` helper namespaces.
- **Go:** a separate streaming method returning an iterator, named by `method_name.go` when set.

**Stainless behaviour honoured**
- The streaming method keys and handler schema come from S3. Handler semantics, first-match order and
  the per-language overload-versus-separate-method split come from S5. The WebSocket keys, reconnection,
  close codes, queue and browser rules come from S7. Codes come from S9.
- **Discrepancy.** The streaming guide (S5) mentions only SSE, while the config reference (S3) defines
  `type: jsonl`.
- WebSockets were early access in Stainless.
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).

**Out of scope**
- Stream accumulators and helpers such as OpenAI's `.finalMessage()`. These are customer code
  ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).
- WebSocket targets beyond TypeScript and Python until Stainless parity evidence exists.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S5: https://www.stainless.com/docs/sdks/configure/streaming/, retrieved 2026-10-28.
- S7: https://www.stainless.com/docs/sdks/configure/websockets/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- SSE format: https://html.spec.whatwg.org/multipage/server-sent-events.html, retrieved 2026-10-28.

**Acceptance** (conformance scenarios)
1. Handlers `[{data_starts_with: "[DONE]", handle: done}, {kind: fallthrough, handle: yield}]` over a
   stream of 3 JSON events followed by `[DONE]` yield exactly 3 typed events.
2. An `event: error` event matched by `{event_type: error, handle: error}` raises an API error carrying
   the event data.
3. `break` closes the socket immediately. `done` reads to EOF first.
4. A dual-mode `create` with `stream: false` returns the full response type, and with `stream: true`
   returns an iterator.
5. A WebSocket server closing with code 1006 triggers a reconnect only when a reconnect handler is
   given. A message sent during the reconnect is delivered after it.

**Status notes** (dated notes, rulings and fix rounds, moved 2026-11-10): [F14 status notes](f14-streaming-and-websockets-status.md).


---

**Depends on:** [F6](f06-resources-and-methods.md), [F7](f07-models-and-naming.md),
[F10](f10-client-and-environments.md), [F12](f12-retries-timeouts-idempotency.md), [F16](f16-errors.md)
**Applies:** [P1, P6, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, round 3, D86, ruling M74): status `built`.** Acceptance 1 to 5 pass in TypeScript as the scenarios `f14-acceptance-1` to `-5` (`streaming` row). Owned by phase 2 and not holding the page, with the notes in the [status page](f14-streaming-and-websockets-status.md):
- `streamingMethodShape` refusals: F14 (phase 2, OM-6);
- the WebSocket kinds `webSocketEventShape`, `webSocketTypeNameClash` and `webSocketPathParameter`: F14 (phase 2, OM-1);
- the WebSocket upgrade 401 replay under OAuth2: F14 (phase 2, OM-6);
- `stream_event_model` is built (the key resolves a model of the method's own resource). The parity row `messages-create-overloads`, `Stream<Message>` against `Stream<RawMessageStreamEvent>`, is a config input, not a stainlex gap: the derived parity config gives no `stream_event_model` and `RawMessageStreamEvent` has no spec component (task 223b; [parity report](../07-implementation/phase-1/m3-parity-report-v1.md)). Owner: the real Stainless config (phase 2, `stainlex adopt`).

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- `webSocketPathParameter`: **re-owned on provenance.** The only generated example (R5 §3) is OA-TS `src/resources/live/**`, whose banner reads Castiron, not Stainless; the docs say only that the path supports path parameters. Owner: phase 3.
- WebSocket upgrade 401 replay under OAuth2: NO SOURCE (R5 §4); F11 already calls its HTTP 401 replay a stainlex decision. No upgrade replay is shipped. Owner: phase 3.
- The four `streamingMethodShape` refusals: NO SOURCE (R5 §5). Dual-mode by a boolean `stream` (AN `messages.ts:58-70,102`) and the stand-alone JSONL method (AN `batches.ts:148-168`) are evidenced and already covered. The refusals stay. Owner: phase 3.

**2026-11-14 (M5 task 407, fix round 1): an empty `event_type` list is refused.** The config schema now requires
an `event_type` list to name at least one type (`Config/SchemaViolation`). An empty list would match nothing, and
both the TypeScript and the Python renderers would write a condition with no terms. The Stainless docs state no
rule for it, so the refusal is stainlex's reading (UNCONFIRMED).

<!-- source: 02-spec/f15-file-uploads.md -->

## F15 — File uploads, multipart and binary responses

**Area: runtime · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature covers file uploads in `multipart/form-data` requests, raw binary request bodies
such as `application/octet-stream`, and binary responses such as PDFs and audio. In each case the user
passes or receives a file in their language's native form, and the SDK handles encoding, filenames and
content types.

**Must do**
- **Detect file fields.**
  - A `multipart/form-data` request property with `format: binary` becomes a file parameter.
  - In OpenAPI 3.1, stainlex also treats `contentMediaType` on a string property as a file. This is a
    stainlex choice: Stainless's handling of 3.1 binary encodings is UNCONFIRMED.
  - An upload endpoint with an invalid body or file schema is `Method/InvalidBinaryUpload` (Error).
- **Binary request bodies.**
  - A non-JSON, non-multipart request body (e.g. `application/octet-stream`) becomes a single body
    parameter that accepts the native file types listed below.
  - An optional binary body is made required, with `Method/OptionalBinaryRequestBody` (Note).
- **Binary responses.**
  - A response whose content type is not JSON, and not a configured stream ([F14](f14-streaming-and-websockets.md)),
    returns a binary-response object. The object exposes the bytes, a stream and the headers, and has a
    helper to write to a file.
  - `text/*` responses need a `type: string` schema. Otherwise the SDK raises
    `Response/SchemaTypeNotValidForText` (Note).
  - Other unsupported response content types raise `Response/UnsupportedContentType` (Note).
- **Per-language media types.** `x-stainless-only` on a Media Type Object ([F8](f08-openapi-extensions.md))
  restricts that content type to the listed languages. When an operation offers both JSON and multipart,
  each language therefore gets exactly one request encoding.

**Target contract** (tested by [F20](f20-target-contract.md))
1. **Multipart encoding** follows RFC 7578.
   - Each file part carries a `filename` and a `Content-Type`.
   - Scalar fields are sent as text parts.
   - Nested values are sent as bracketed text parts, recursively: an object property as `key[name]`, an
     array entry as `key[]`, as the Anthropic SDK does (M2-Q19; `AN-M2b 2`). The fixed `key[]` form is the
     default for an unset `array_format` (contract 3).
   - The boundary is random per request, and no test asserts on it.
2. **Filename and type resolution.**
   - Use the explicit name and type the user gave.
   - Otherwise, derive them from the file path or file object.
   - Otherwise, fall back to the filename `unknown_file`, as the Anthropic SDK does (M2-Q19;
     `AN-M2b 1`). The SDK sets no media type of its own for that case, so the part's type is whatever the
     runtime's form encoder gives an untyped file (UNCONFIRMED).
3. **Arrays in multipart** are encoded according to `multipart_settings.array_format`, which TypeScript
   honours when it is set (M2-Q21; the Anthropic SDK fixes `brackets` and has no setting, `AN-M2b 2`):
   - `comma`: one part `tags=a,b`
   - `repeat`: one part per element, `tags`
   - `indices`: `tags[0]`, `tags[1]`
   - `brackets`: `tags[]`
4. **When `array_format` is unset**, each language keeps its Stainless default, so that existing SDKs do
   not change on the wire (P2). This is one of the contract's documented per-language exceptions:

| Language | Default `multipart_settings.array_format` |
|---|---|
| TypeScript, Python | `brackets` |
| Ruby, PHP | `repeat` |
| Go (v1 generator) | `indices`, dot-separated |
| Java, Kotlin, C#, Go (v2 generator) | inherits `query_settings.array_format` ([F19](f19-serialisation-and-presence.md)) |

   When it *is* set, every target encodes identically. A `null` value in a form is an error, not an
   empty part (the Anthropic SDK throws a `TypeError`, `AN-M2b 2`).
5. **Retries.**
   - A multipart upload is buffered into the form before the first attempt, so an upload built from
     bytes, a file path or a stream (an async iterable or a `Response`) can all be replayed. Every
     multipart upload is retried under [F12](f12-retries-timeouts-idempotency.md) (M2-Q20;
     `AN-M2b 2`).
   - This holds for multipart only. A raw non-multipart body given as a one-shot stream is sent as a
     stream, and whether it can be re-sent is UNCONFIRMED (`AN-M2b 8`).
6. **Memory.** Binary **responses** are not buffered unless the user asks for the bytes. Writing to a file
   streams the body. Multipart **request** uploads are buffered (contract 5), so "not buffered unless
   asked" is a rule for responses only.
   - NDJSON and JSONL request bodies are refused with `nonJsonRequestBody` until M3 (M2-Q22). Text and
     binary request bodies are written.

**Per-language surface**
- **TypeScript:**
  - Uploads accept `File`, `Blob`, a fetch `Response`, `fs.ReadStream`, or the result of
    `toFile(data, name, {type})`.
  - The Stainless README also mentions `toStreamingFile` ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).
  - A binary response is the fetch `Response`.
- **Python:** uploads accept `bytes`, a file-like object, an `os.PathLike`, or a
  `(filename, contents, media_type)` tuple. Binary responses offer `.read()`, `.iter_bytes()` and
  `.write_to_file()`. Those method names are UNCONFIRMED for the generator default.
- **Go:** uploads accept `io.Reader`, with a `File(reader, name, contentType)` helper. A binary response
  is the `*http.Response`.

**Stainless behaviour honoured**
- File parameters come from `format: binary` multipart properties, with per-language input types
  ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)). The Python types are confirmed in S34.
- `multipart_settings.array_format` values and per-language defaults come from S3. Codes come from S9.
  `x-stainless-only` comes from S1.
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md),
  [config reference](../03-stainless-reference/config-reference.md).

**Out of scope**
- Resumable or chunked uploads, and presigned-URL helpers. Those are custom code.
- `application/x-www-form-urlencoded` bodies. Their handling in Stainless is UNCONFIRMED. Stainlex
  encodes them with the [F19](f19-serialisation-and-presence.md) query rules and raises a Note.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S1: https://www.stainless.com/docs/openapi/extensions/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S34: https://raw.githubusercontent.com/openai/openai-python/main/README.md, retrieved 2026-10-28.
- RFC 7578: https://www.rfc-editor.org/rfc/rfc7578, retrieved 2026-10-28.

**Acceptance** (conformance scenarios)
1. Uploading a 1 MB file from a path sends one part named after the property, with
   `filename="report.pdf"` and `Content-Type: application/pdf`.
2. With `multipart_settings.array_format: repeat`, `tags: ["a","b"]` produces two `tags` parts in every
   target.
3. With the setting unset, TypeScript sends `tags[]` and Ruby sends `tags`. The difference is
   documented and expected.
4. An upload from bytes that receives 503 then 200 is retried and succeeds. The same upload from a
   one-shot stream also succeeds, because the upload was buffered into the form (M2-Q20).
5. A `GET` returning `application/pdf` is written to disk without the whole body being held in memory.

**M2b amendment** (2026-11-07, task 60; the decisions are M2-Q19 to Q22 and Q44). Contracts 1, 2, 3, 5 and 6
and acceptance 4 are changed in place as above, from the reads recorded in
[TypeScript output observed](../03-stainless-reference/typescript-output-observed.md#m2b-reads-2026-11-07)
(`AN-M2b 1`, `2`, `8`). What the reads settle and what they do not:
- Contract 1 (nested `key[name]` and `key[]`) and contract 2 (`unknown_file`) now match the Anthropic SDK.
  Stainless's own choice for those two is still UNCONFIRMED beyond that SDK's output.
- `multipart_settings.array_format` is a stainlex ruling for TypeScript (M2-Q21, modelled by M2-Q44); the
  Anthropic SDK has no such setting.
- The fallback media type is not observed in the SDK (it sets none).
- The order of buffered multipart parts follows buffering time in the Anthropic SDK (`AN-M2b 1`);
  conformance scenarios must not assert part order across buffered values (UNCONFIRMED).

**SDK-model rulings** (2026-11-07, M2b task 67 and its fix round 1). These are stainlex's own readings.
No source settles them, so each is UNCONFIRMED:
- **Expand, don't share, inside a multipart body.** A `$ref` to an undeclared object met inside a
  multipart body is expanded there, not shared under normalizer V2. A binary string is a file only in a
  multipart body, so the same schema is a different type at a JSON use. The rule covers every such
  `$ref`, whether or not it holds a file; narrowing it to file-bearing schemas is left for later.
- **A declared model holding a file** that a multipart body reaches is refused, not typed. The body can
  reach it through a property `$ref`, an `allOf` entry or a `deduplicate` match. The model is typed once
  for every use, so its file would otherwise be a `string`. The refusal is
  `UnmodelledShapeKind.fileInDeclaredModel`, owner F15 (M2).
- **Wildcard media types** (`*/*`, `application/*`) are binary, for request bodies and responses alike.
- **`contentMediaType` makes a file only in an OpenAPI 3.1 spec**, the version that defines it.
- **A multipart body with no schema** is `Method/InvalidBinaryUpload` (Error), and the method is left
  out. A schema-less JSON body is different: it becomes one `unknown` parameter (M2-Q46).

**Contract 2 amendment** (2026-11-07, M2b task 68). This narrows contract 2's last sentence; that text
stays as written above. The TypeScript runtime types a file that nothing types as
`application/octet-stream`. That covers a file whose value, explicit options and source (a `Blob` type,
a `Response` `Content-Type`, the first typed chunk of a stream) carry no media type. Its name still
falls back to `unknown_file`. The runtime sets the type in `makeFile` (`internal/uploads.ts`), so the
part's type no longer depends on the runtime's form encoder. This is the task 68 pin (M2-Q19). The
Anthropic SDK sets no media type of its own here (`AN-M2b 1`), so what Stainless itself sends is
UNCONFIRMED. A binary request body with an untyped file is unaffected on the wire, because the method's
`Content-Type` header wins over the file's own type (MB-3).

**Contract 5 amendment** (2026-11-07, M2b task 68 fix round 1). This narrows contract 5's second
bullet; that text stays as written above. In the TypeScript runtime, a raw non-multipart body that can
be read only once is no longer sent as a stream. That covers a `Response` or anything response-shaped,
a blob-shaped value that is not a real `Blob`, and an async iterable such as a Node read stream. Each
is read into a `File` with `toFile` once, before the first attempt, and every retry sends the same
bytes (MB-3). Only a `ReadableStream` body is still sent as a stream, half duplex, and it is never
buffered. Whether such a body can be re-sent is UNCONFIRMED, and stainlex does not re-send it: a
retried attempt finds the stream already read, `fetch` rejects it, and once the retries are spent the
call fails with a connection error rather than the status that caused the retry. The Anthropic SDK
behaves the same way (`AN-M2b 8`).
- **FormData support is not checked.** The Anthropic SDK checks that the client's `fetch` can send the
  global `FormData` before it builds a form (`AN-M2b 1`). The stainlex runtime does not, so a custom
  `fetch` that cannot (node-fetch v2, for example) sends a form it cannot encode. This is out of scope
  for M2b; whether Stainless needs the check is UNCONFIRMED.

**Writer status** (2026-11-07, M2b task 69). The TypeScript writer now writes F15's bodies and responses.
These are the task 69 pins (AN-M2b rows 1 and 9; MB-3):
- **Multipart:** the call is `multipartFormRequestOptions({ body, ...options }, this._client)`, with any
  `headers` inside the wrapped options. A file field is `Uploadable`. No `Content-Type` is set, because the
  `FormData` body carries its own boundary.
- **Form-urlencoded:** the body is sent as `new URLSearchParams(stringifyQuery(body, queryFormat))`, with
  `Content-Type: application/x-www-form-urlencoded`. It uses the SDK's query format; Stainless's own
  encoding of a form is UNCONFIRMED. AN instead converts such a body inside its client base (`AN-M2b 8`).
- **Binary and text bodies:** one positional `body: Uploadable` or `body: string`, with the spec's media
  type as `Content-Type`.
- **Binary response:** `APIPromise<Response>`, sending the spec's media type as `Accept` and
  `__binaryResponse: true`. A text response is `APIPromise<string>` with the same `Accept`.
- **Root export:** `src/index.ts` exports `toFile` and `type Uploadable` (AN `src/index.ts:5`).
- **Tests:** a generated test uploads `await toFile(Buffer.from('# my file contents'), 'README.md')`.
  The M2b plan pins this as AN's test form; it was not re-read at the tag (UNCONFIRMED).

The refusals left are these:
- `nonJsonRequestBody`, only for NDJSON (owner `F15 (M3)`, M2-Q22).
- `nonJsonResponse`, only for SSE and JSON Lines. The plan names owner `F14 (M2b)`; ruling R29 allows no
  `M2b` owner, so it is `F14 (M2)`, and task 73 lifts it.
- `excludedMediaType` and `excludedResponseMediaType`, only for MB-5's conflict (owner `F15 (phase 2)`).
- `fileInDeclaredModel` (owner `F15 (M2)`). Typing the model's file `Uploadable` would leak into its JSON
  uses.

The SDK-model ruling "expand, don't share" is narrowed. Inside a multipart body, only a `$ref` that
holds a file at any depth is expanded. Any other `$ref` is shared as at its JSON uses (still
UNCONFIRMED). The upload walk now also walks the keywords written beside a `$ref`.

**Writer status, after task 71** (2026-11-07, M2b task 69 rebase). Two additions:
- **A paginated multipart method is refused,** as `paginatedMultipartBody` (owner `F15 (M2)`). Its page
  is requested through `requestAPIList` with plain options, which `multipartFormRequestOptions` cannot
  wrap, so the body would go out as JSON (P1). A paginated binary, text or form-urlencoded body is
  written, because its plain options already carry it.
- **Streaming and binary responses (MB-2).** A `text/event-stream` response with no `streaming` block
  is still a binary response, written as `APIPromise<Response>`. One with a block is a streaming
  method; task 71 refuses it as `streamingMethod`, and `nonJsonResponse` refuses it too, until task 73.

**2026-11-07 (M2b task 70): conformance status.** The `uploads` row has thirteen scenarios over two
fixtures: `uploads`, with `multipart_settings` unset, and `uploads-repeat`, with `array_format: repeat`.
All of them pass against the TypeScript target:
- **Acceptance 1 to 5.**
  - `1` uploads a 1 MiB `report.pdf` from a path. Its part has that file name, `application/pdf` and
    the file's bytes. A read stream carries no media type, and the reference SDK derives none from a file
    name (`AN-M2b 1`), so the conformance driver opens a path argument that declares a `type` as
    `toFile(fs.createReadStream(path), name, { type })` (ruling OD-35). A path argument with no `type` is
    still passed as the bare stream.
  - `2` sends `tags: [a, b]` as two `tags` parts under `repeat`.
  - `3` sends two `tags[]` parts with the setting unset. The Ruby half is not M2.
  - `4` uploads once from bytes and once from a one-shot stream, each answered 503 then 200. The four
    requests carry equal parts in pairs, and both calls succeed (M2-Q20). These are `toFile` uploads,
    so `4` also proves that the SDK index exports `toFile` where the driver finds it.
  - `5` writes the first 1 MiB of a 32 MiB PDF download to disk while the server holds the rest back
    (MB-17).
- **Beyond the acceptance list.**
  - An object in a form is sent as `meta[k]`.
  - A `null` in a form is refused by the client, and no request is sent.
  - An octet-stream body built with `toFile` is sent as its bytes. A `text/plain` body is sent as its
    string, and a `text/plain` response comes back as a string.
  - A whole download is written to disk and its hash matches.
  - Two form-urlencoded cases follow.
- **Form-urlencoded bodies now match the reference SDK on the wire.** The body is the
  `stringifyQuery(body, queryFormat)` string itself, sent as it is under its `Content-Type`. Before, it
  was re-serialised through `URLSearchParams`. So a space is now `%20`, not `+`, and `~` is sent
  literally (`AN-M2b 8`). With the default query format (`array_format: comma`), `{ purpose: a, tags:
  [x] }` is `purpose=a&tags=x` (ruling OD-36). The plan's `purpose=a&tags[]=x` assumed `brackets`, and
  the brackets would be sent as `%5B%5D` in any case.
- **Still open.** A client subclass that overrides `stringifyQuery` changes the query string but not a
  form body, because the generated call uses the runtime's `stringifyQuery` directly. The reference SDK
  routes a form through the overridable method. This is left for task 86.

**2026-11-07 (M2a × M2b integration fix-ups): body options in form and multipart bodies.** An option
sent as a body property ([F10](f10-client-and-environments.md) contract 6, `send_as_body_param`) now
also joins a form-urlencoded or multipart body, as the first property, under the call's own value:
`stringifyQuery({ ...{ tenant: this._client.tenant ?? undefined }, ...body }, queryFormat)` for a form,
and `multipartFormRequestOptions({ body: { ...{ tenant: … }, ...body }, ...options }, this._client)`
for multipart. An unset option sends nothing, because both encoders skip `undefined`. With
`tenant: t`, a form call `{ name: n }` sends `tenant=t&name=n`, and a call that gives its own `tenant`
sends that value instead (`option-transports.acceptance.spec.ts`). Whether Stainless joins body options
to a form or multipart body is UNCONFIRMED. A binary or text body never takes them; see the F10 note of
the same date.
**Status note, 2026-11-07 (M2b close, part 1 of task 86).** Built and merged on the M2b branch at `ecb537d`: the SDK
model's multipart and binary shapes (task 67), the uploads runtime and `toFile` (task 68), the writer for uploads,
downloads and text bodies (task 69, two parity refusal cases retired) and the thirteen `uploads` scenarios (task 70),
which cover acceptance 1 to 5. Still owed:
- A client subclass's `stringifyQuery` override is ignored by the generated form-urlencoded call. No task owns it;
  recorded in [pending work](../05-roadmap/pending-work-m2b-close.md) (task 86).
- A form-urlencoded body together with `send_as_body_param` has no writer test: owner task 85.
- `fileInDeclaredModel` stays a documented refusal through M2: owner M2c task 116. Its walk covers only the
  property-`$ref` route; `allOf`, `deduplicate` and siblings of a `$ref` node have no owner.
- `nonJsonRequestBody` for NDJSON request bodies: owner F15 (M3).
- `excludedMediaType` and `excludedResponseMediaType` stay refused: owner F15 (phase 2).
- The runtime-matrix rerun is owed to task 87. The index status stays `specified` until then.

**Status note, 2026-11-07 (M2b close, part 2 of task 86).** The index status moves from `specified` to `in-progress`: acceptance 1 to 5 pass in the task 87 proof run. Still owed: NDJSON request bodies (F15, M3), `excludedMediaType` and `excludedResponseMediaType` (F15, phase 2), and the Bun stall of `uploads/f15-acceptance-5`, the 32 MiB download (owner M3, D72; cause not found). It passes on Node 24 and Node 22.

**2026-11-08 (M2c task 138): multipart parts the mock cannot read.** Prism 5.16.0 reads multipart part names as written, so a required body field the runtime sends as bracketed parts (an object as `key[name]`, an array as `key[]` or `key[0]` outside `array_format: repeat`; an empty object sends none) is never found, and Prism answers 422. Both endpoint tests of such an operation are generated skipped (`describeRenamedMultipartPart`). Cloudflare (benchmark config): `workerScript.workerScriptPutContent`, `workersForPlatforms.namespaceWorkerPutScriptContent`, `workerEnvironment.workerEnvironmentPutScriptContent`, `workerVersions.workerVersionsUploadVersion` (`metadata`, an object the spec encodes as `application/json`) and `workersAI.workersAIPostToMarkdown` (`files`). The runtime ignores a part's `encoding.contentType`, a gap tracked in [pending work](../05-roadmap/pending-work.md) §4; whether Stainless JSON-encodes such a part is UNCONFIRMED.

**Status note, 2026-11-10 (M3 task 240, CI run 4; [D72](../06-decisions/decision-log-phase-1-m2.md), D86): `built`.** CI run 4 (`42812253607`, commit `bd40f833`, ubuntu, all jobs green) printed the runtime matrix (`gates-lane-h/ci4-runtime-matrix.log`, 120 scenarios per runtime): Node 24.22.2 120/120, Node 22.23.4 120/120, Bun 1.4.4 120/120, Node 18.20.8 112/120, Deno 2.9.8 0/120. None is skipped. The Bun `uploads/f15-acceptance-5` stall (D72, a 60 s timeout on Bun 1.2.19) did not recur on Bun 1.4.4: all 120 pass, `f15-acceptance-5` included. Its cause was never found, so this is a recorded pass, not a fix.
- **Acceptance 1 to 5 pass:** scenarios `f15-acceptance-1` to `-5` on Node 24, Node 22 and Bun (CI run 4), and in the conformance suite since task 70 (task 87 proof run, `e66d194`).
- **Node 18 uploads gap, owner [F21](f21-typescript.md) acceptance 1 (phase 2).** Acceptance 1 to 4 fail on Node 18 because the runtime has no global `File` (Node 20 adds it), and the runtime refuses with a typed error that names Node 20. It is a runtime support floor, not a F15 behaviour, and Node 18 is the only runtime with the gap.
- **Owned elsewhere, not held against `built` (ruling M74):** NDJSON request bodies and `paginatedMultipartBody` (F15, phase 2, D86); `excludedMediaType` and `excludedResponseMediaType` (F15, phase 2).

---

**Depends on:** [F6](f06-resources-and-methods.md), [F8](f08-openapi-extensions.md),
[F12](f12-retries-timeouts-idempotency.md), [F19](f19-serialisation-and-presence.md)
**Applies:** [P2, P4, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- NDJSON request bodies: EVIDENCE FOUND for TS and Python, PARTIAL for Go (R5 §1; CF-TS `vectorize/indexes/indexes.ts:210-223`, CF-PY `indexes.py:416-470`, CF-GO `vectorize/index.go:209-226`). TS sends the raw body with `Content-Type: application/x-ndjson`; Python sends raw bytes and sets no content type (a stainlex choice there is UNCONFIRMED); Go sends multipart, which is UNCONFIRMED as intended. Owner: M5c (TS), M5a (Python), Go phase 3.
- Multipart `encoding.<part>.contentType`: EVIDENCE FOUND (R5 §2c; CF-PY `scripts.py:268,629` with `multipart_syntax="json"`, CF-GO `internal/apiform/encoder.go:32-35,178-230`). Python and Go send an `application/json` part as one JSON part; TS has no JSON option at that SHA and keeps the bracketed form. Owner: M5a (Python), M5b (Go).
- `paginatedMultipartBody`: PARTIAL (R5 §2a; OA-TS `client.ts:2034-2045`, AN-TS `client.ts:771-781`). The published runtime `getAPIList` takes a promise of options; no endpoint shows the case. Owner: M5c (runtime change; whether Stainless emits such a method stays UNCONFIRMED).
- A file inside a declared model: NO SOURCE (R5 §2b). The refusal stays. Owner: phase 3.

**2026-11-11 (M5c task 497): NDJSON request bodies written for TypeScript; the multipart-page runtime.**
- `application/x-ndjson` request bodies are written by the TypeScript target. The SDK model gives such a method one required positional `body` file parameter (the `binary` shape), the writer sends it untouched with the operation's media type as `Content-Type` (caller headers merge after it), and the other fields stay in the path and the query. Source: CF-TS `vectorize/indexes/indexes.ts:210-223` at `0eb9ef0e` (pinned SHA 0eb9ef0ea40c1fe38e4b19be92f41bd7466bc1d6), read through R5 §1 (the source file itself is not in this checkout; stainlex's tests pin the shape, not the file). Only a required NDJSON body is written: the four Cloudflare ones are required, and no source shows an optional one, so an optional NDJSON body keeps the `nonJsonRequestBody` refusal, with the reason in its message (fix round 1, ruling I1). The runtime already sends a `Blob`, buffer or one-shot stream verbatim and re-sends it on retry, as for `binary`; a native `ReadableStream` body is not re-sendable on retry (known, shared with binary, `bufferBinaryBody` in `client-base.ts`).
- The brief's "5 NDJSON methods" is 4 NDJSON (`application/x-ndjson`: vectorize insert and upsert, v1 and v2) plus 1 JSON Lines (`application/jsonl`: `pay-per-use.submitUsageReport`). Four build; the JSONL one stays refused.
- `application/jsonl` and `application/x-jsonl` request bodies keep the `nonJsonRequestBody` refusal (owner F15, M3): no source shows how Stainless sends them. The SDK model separates them as `RequestEncoding.jsonl`.
- Python (raw bytes, 413 on a content type) and Go (refused, §5) are not changed.
- `paginatedMultipartBody`: the runtime `getAPIList` already takes `PromiseOrValue<RequestOptions>` (OA-TS `client.ts:2034-2045`, AN-TS `client.ts:771-781`); task 497 pins it with a runtime test (`tests/pagination.test.ts`). The writer still refuses `paginatedMultipartBody`, because whether Stainless emits such a method stays UNCONFIRMED.

**2026-11-11 (M5c task 495).** A paginated list is requested through `getAPIList` with a `method` entry, not `requestAPIList` (OA `cf810ed5` `vector-stores.ts:113-118`), still with plain options: the `paginatedMultipartBody` refusal above holds, because `multipartFormRequestOptions` still cannot wrap them.

**2026-11-14 (M5a task 413): the Python target writes uploads and request bodies.** Sources: `OA` is openai-python 2.54.0 at `03b3ec4`, the newer vintage the Python runtime follows; `A` is the Anthropic SDK at `40155da`.
- **Multipart:** the body is copied along the file paths (`deepcopy_with_paths`), `extract_files` takes the files out, and the copy goes through the params transform with `files=`; `Content-Type: multipart/form-data` is set ahead of the caller's headers (`OA resources/files.py:127-136`, `A resources/beta/files.py:324-338`). A list of files is the path `[name, "<array>"]` (`A resources/beta/skills/skills.py:132`); a union of file and list gives both paths in annotation order (`OA resources/images.py:563,565`). A file is `FileTypes`, a list `SequenceNotStr[FileTypes]`.
- **Divergence from OA:** OA sets the header only `if files:` when every file field is optional (`OA resources/skills/skills.py:105-112`). Stainlex sets it always, because the conformance scenario `uploads/f15-nested-object` (`divergences: []`) sends no file and expects a multipart request. Whether Stainless guards for another reason is UNCONFIRMED.
- **Raw bodies:** binary and NDJSON are a positional `body: FileContent` sent as `content=read_file_content(body)`; binary sets the spec media type as `Content-Type`, NDJSON sets none (CF-PY, see the carry-over verdicts above). **Divergence from CF-PY** `vectorize/indexes/indexes.py` `insert` at `f9186cff`, which takes `body: FileTypes` and sends `body=maybe_transform(...)`: that form would JSON-dump a path or tuple file, so stainlex sends the raw bytes as `content=`. A text body is `body: str` sent as `content=body.encode()`; it and the binary `Content-Type` are UNCONFIRMED (no pinned SDK shows them).
- **Responses:** binary is the concrete response class (`BinaryAPIResponse`, async `AsyncBinaryAPIResponse`) with `Accept` set to the spec media type, and the four wrappers use the custom forms (`A resources/beta/files.py:215,232,646-715`, `OA resources/audio/speech.py:106`); text is `cast_to=str` with `Accept` (UNCONFIRMED, the runtime reads `str` at `_response.py:54`).
- **`multipart_settings.array_format`:** no pinned Python SDK sets it (`OA _base_client.py:633` fixes `brackets`). A value other than `brackets` is passed to `extract_files(array_format=)` (`OA _utils/_utils.py:41-47`, sourced) and, for the text fields, written as a `_serialize_multipartform` override in the generated `_client.py` of such an SDK only (UNCONFIRMED); the runtime keeps its observed shape.
- **Still refused:** form-urlencoded and JSON Lines bodies, an optional NDJSON body, a multipart body with no file or a file inside an object, a multipart field named `body`, and an upload beside a stream. A multipart part sent as JSON (`encoding.<part>.contentType`, `IMethodModel.jsonEncodedParts`) is refused for now; CF-PY `workers/scripts/scripts.py` `update` at `f9186cff` shows it (`multipart_syntax="json"`).

<!-- source: 02-spec/f16-errors.md -->

## F16 — Error hierarchy

**Area: runtime · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. Every generated SDK raises errors from one fixed hierarchy:
- a connection error, with a timeout subclass;
- a status error per common HTTP status;
- a catch-all for everything else.

User code catches these classes by name, so the class names and the status-to-class mapping are part of
the **public surface** (P2). They must be identical to the Stainless SDK being replaced. F16 owns no
config key: Stainless had no knobs for the hierarchy.

**Must do**
- Generate the hierarchy in every SDK target, using the client's name as the root prefix, e.g.
  `LithicError` or `AcmeError`.
- Export every class from the package's public entry point.
- Document every class in the README errors section ([F34](f34-readme-and-repo-scaffolding.md)).

**Target contract** (tested by [F20](f20-target-contract.md))
1. **Shape** (TypeScript names shown. Python differs slightly, and the other targets map the classes in
   the per-language notes):

```
<Client>Error
└── APIError
    ├── APIUserAbortError           user cancelled the request
    ├── APIConnectionError          no response received
    │   └── APIConnectionTimeoutError
    └── (status errors)
        ├── BadRequestError            400
        ├── AuthenticationError        401
        ├── PermissionDeniedError      403
        ├── NotFoundError              404
        ├── ConflictError              409
        ├── UnprocessableEntityError   422
        ├── RateLimitError             429
        └── InternalServerError        >= 500
```

   Any other non-2xx status raises the base status error. That is `APIError` in TypeScript and
   `APIStatusError` in Python.
   The *status-to-class mapping* is the cross-target contract. Class names and nesting are per language,
   and they are kept exactly as Stainless generated them (P2).
2. **Fields.** Every status error carries:
   - `status`
   - the response `headers`
   - the parsed JSON body (`error` / `body`), or the raw text when the body is not JSON
   - the request ID read from `x-request-id`

   Connection, timeout and abort errors carry no status, headers or body. Connection errors keep the
   underlying cause.
   - **Note, 2026-11-07 (M2a task 31, M2-Q15, D79).** The TypeScript `APIError` now has
     `readonly requestID: string | null | undefined`, read in its constructor from the response
     headers through the one runtime constant `requestIDHeader` (`runtime/src/internal/headers.ts`),
     which `withResponse()` and `_request_id` also use. It is `null` when the response sent no such
     header, and `undefined` when no response arrived (connection, timeout and abort errors).
     - **The header is `x-request-id`, UNCONFIRMED.** The READMEs cited above name `x-request-id`; the
       runtime reference, Anthropic 0.85.0, reads its own API's `request-id` (`core/error.ts:20`,
       `:35`); lithic-node v0.143.0 reads none. So the AN parity case
       `wire.models.retrieve.request-id` stays `needsRealConfig`.
     - Only `requestID` is added. AN's fifth constructor argument, `type`, is Anthropic's own and is
       not written. Every class name and message is unchanged (P2).
3. **Message.**
   - The message is the body's `message` field (stringified if it is not a string). If there is no such
     field, the whole body is serialised. If there is no body, the fallback message is used.
   - The message is prefixed with the status: `"<status> <message>"`.
   - A status with no body gives `"<status> status code (no body)"`. Neither gives
     `"(no status code or body)"`.
   - The fallback texts are `Connection error.`, `Request timed out.` and `Request was aborted.`
4. **Raised after retries.** A retryable failure surfaces only after [F12](f12-retries-timeouts-idempotency.md)
   retries are exhausted. The error raised is the last attempt's.
5. **Client-side errors** use the root class `<Client>Error`, never an `APIError`:
   - missing required options ([F10](f10-client-and-environments.md));
   - an ambiguous URL;
   - no next page ([F13](f13-pagination.md));
   - unsatisfiable auth ([F11](f11-authentication.md)).

   Webhook verification failures follow each language's existing class ([F17](f17-webhooks.md)). In
   Python that class is `APIWebhookValidationError`, under `APIError`.
6. **Response validation failure** is its own class, specified in [F19](f19-serialisation-and-presence.md).
7. **No secrets.** Error messages and string forms never include credential values
   ([F18](f18-escape-hatches.md)).

**Per-language surface**
- **TypeScript:** the shape above (S25).
- **Python** (S35): the tree is `<Client>Error`, then `APIError`, then:
  - `APIConnectionError`, with the subclass `APITimeoutError`. Note the name: it is not
    `APIConnectionTimeoutError`.
  - `APIStatusError`, the parent of all eight status classes. That includes the 409 `ConflictError`,
    which raw 02 §1 did not list for Python.
  - `APIResponseValidationError`.
  - `APIWebhookValidationError`.

  There is no `APIUserAbortError`.
- **Go:** a single `*<pkg>.Error` with `StatusCode`, the request and the response, plus `DumpRequest`
  and `DumpResponse`. Callers use `errors.As`. There is no per-status type, and Stainless's Go SDKs keep
  it that way.
- **Java and Kotlin** ([F24](f24-java.md), [F25](f25-kotlin.md)):
  - `<Client>ServiceException` subclasses `BadRequestException`, `UnauthorizedException`,
    `PermissionDeniedException`, `NotFoundException`, `UnprocessableEntityException`,
    `RateLimitException`, `InternalServerException` and `UnexpectedStatusCodeException`.
  - Also `<Client>IoException`, `<Client>RetryableException` and `<Client>InvalidDataException`.
  - **There is no 409 class.** A 409 is `UnexpectedStatusCodeException`, kept for parity.
- **Ruby, PHP, C#:** specified on their target pages. Stainless's Ruby and PHP SDKs include a 409
  `ConflictError` ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).

**Stainless behaviour honoured**
- The TypeScript class tree, the status mapping, the fields and the message format are confirmed in
  lithic-node (S25).
- The Python classes are confirmed in lithic-python `_exceptions.py` (S35, listed below; it postdates
  raw 05's source table).
- Java's classes come from S32.
- The cross-language table and Go's single error type come from
  [raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md).
- 401 is `AuthenticationError` in TypeScript and Python but `UnauthorizedException` in Java. Each name is
  kept per target.
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).

**Out of scope**
- Typed error bodies per operation, generated from each operation's 4xx schemas. Stainless did not
  generate these. Adding them would change the public surface, so it would need an edition (P9).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S25: https://raw.githubusercontent.com/lithic-com/lithic-node/main/src/core/error.ts, retrieved 2026-10-28.
- S32: https://github.com/lithic-com/lithic-java, retrieved 2026-10-28.
- S35: https://raw.githubusercontent.com/lithic-com/lithic-python/main/src/lithic/_exceptions.py, retrieved 2026-10-28.
- READMEs of openai-python, openai-go and lithic-go, retrieved 2026-10-28
  ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).

**Acceptance** (conformance scenarios)
1. For each status in {400, 401, 403, 404, 409, 422, 429, 500, 503, 418}, the mock returns that status
   and every target raises the class in its mapping table. 418 raises the base status error.
2. A 404 with body `{"message": "no such card"}` gives the message `404 no such card` (TypeScript),
   with `status` 404 and the request ID from `x-request-id`.
3. A refused TCP connection raises the connection error after 3 attempts. A hung server raises the
   timeout subclass.
4. Aborting an in-flight TypeScript request raises `APIUserAbortError`, and the request is not retried.

- **Note, 2026-11-07 (M2a task 31, Gate M2-Q15).** The four acceptance items are the conformance
  scenarios `f16-acceptance-1` to `-4` in `packages/conformance/scenarios/errors/`, on the `client-core`
  fixture. Two more cover contracts 3 and 4: `f16-message-forms` (`404 {"code":1}`, the whole body
  `404 {"detail":"x"}`, `404 status code (no body)` and `404 oops`) and `f16-last-attempt` (503, 503,
  404 raises `not_found`).
  - **The class is checked through a neutral key.** The harness's `IExpectedError` gained
    `errorClass?: string`, and each driver reports `errorClass` for a status error: `bad_request`,
    `authentication`, `permission_denied`, `not_found`, `conflict`, `unprocessable_entity`,
    `rate_limit`, `internal_server`, or `api` for the base status error. The TypeScript driver maps
    its class names to these keys, so acceptance 1 compares the status-to-class mapping (the
    cross-target contract) while the class names stay shape (F20 policy rule 5). Connection, timeout,
    abort and client errors report no key.
  - Acceptance 1 runs with `max_retries: 0`; acceptance 3's timeout half uses the request options
    `timeout: 200` and `max_retries: 0`; acceptance 4 aborts after 100 ms against a hung server.

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- **Built** for TypeScript: `<Client>Error` > `APIError` > the status classes, with
  `"<status> <message>"` messages. The rest lands in M2.
- **No request ID until M2** (G24). M0 follows the lithic-node v0.143.0 parity reference, whose status
  errors carry no request ID, so requirement 2's `x-request-id` field and that part of acceptance 2
  fail until then. Adding the field is non-breaking; M2 decides it with the rest of F16, after checking
  other Stainless SDKs.
  - **Note, 2026-11-07 (M2a task 31, D61).** The runtime reference is now Anthropic 0.85.0, not
    lithic-node v0.143.0. The request ID is added in M2a (contract 2's note, M2-Q15), so requirement 2
    and acceptance 2 hold for TypeScript.

---

**Depends on:** [F10](f10-client-and-environments.md), [F12](f12-retries-timeouts-idempotency.md)
**Applies:** [P2, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 4 pass as the conformance scenarios `f16-acceptance-1` to `-4` (`errors` row), in the M2b and M2c proof runs. Nothing the page owns is open.

<!-- source: 02-spec/f17-webhooks.md -->

## F17 — Webhook verification and unwrap

**Area: runtime · Phase 1 · Stainless parity: full · Free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. A **webhook unwrap** is a generated method that takes an incoming webhook request's raw body
and headers. It verifies the signature using the Standard Webhooks HMAC scheme, then parses the payload
into a typed event union. API consumers use it in their webhook handlers instead of hand-rolling
signature checks.

**Must do**
- **Declare the method.**
  - A method with `type: webhook_unwrap` can sit under any resource, and the customer chooses its name,
    e.g. `client.webhooks.unwrap`.
  - The keys are `event_types`, `webhook_key_opt`, `discriminator`, `description` and `summary`, plus
    `skip`, `only`, `deprecated` and `document` ([F6](f06-resources-and-methods.md)).
  - `description` and `summary` are documented for `websocket` methods as well. They are listed here
    once, to keep a single owner.
- **Event source.**
  - Events come from the OpenAPI 3.1 top-level `webhooks` section ([F1](f01-openapi-ingestion.md)).
  - `event_types` maps event names to webhook operations. When it is empty, names are inferred and every
    webhook operation is used.
  - Validation errors:
    - no `webhooks` section: `Webhook/OASWebhooksMissing` (Error), and the method is skipped;
    - a named operation that is missing: `Webhook/OperationNotFound` (Error);
    - a body that is not `application/json`: `Webhook/UnsupportedContentType` (Error).
- **Event union.**
  - `discriminator` (a field name, or an OpenAPI discriminator object) selects the variant.
  - The return type is a union of the event models ([F7](f07-models-and-naming.md)).
- **Key option.**
  - `webhook_key_opt` names a client option ([F10](f10-client-and-environments.md)), usually nullable
    and reading `<PREFIX>_WEBHOOK_SECRET` or similar.
  - The object form `{name, encoding}` sets `encoding` to `base64` (the default) or `utf-8`.
  - `null` or an omitted key produces an **unverified** variant that only parses. Stainless customers
    commonly declared both, e.g. `unwrap` and `unsafe_unwrap`.

**Target contract** (tested by [F20](f20-target-contract.md))
1. **Inputs.** The verified method takes the raw body (string or bytes) and the request headers.
   Re-serialised JSON is not accepted, because it breaks the signature.
2. **Required headers.**
   - `webhook-id`, `webhook-timestamp` and `webhook-signature` must all be present, matched
     case-insensitively.
   - A missing header raises a verification error naming it.
3. **Key resolution.**
   - The key is taken from the explicit argument, then the client option, then its environment variable.
   - No key raises a client error saying how to set one.
   - With `base64` encoding, an optional `whsec_` prefix is stripped and the rest is base64-decoded.
   - With `utf-8` encoding, the key's bytes are used as they are.
4. **Signature.**
   - The signed content is `<webhook-id>.<webhook-timestamp>.<raw body>`.
   - The signature is HMAC-SHA256 with the key, base64-encoded.
   - `webhook-signature` holds space-separated `v1,<sig>` entries. The webhook is accepted if **any**
     entry matches, which supports key rotation.
   - Comparison is constant-time.
5. **Timestamp.** The timestamp is Unix seconds and must be within **300 s** of the current time in
   either direction. Otherwise the SDK raises "too old" or "too new". The clock is injectable for tests.
6. **Errors.** Verification failures raise a dedicated webhook-verification error, and each language
   keeps its existing class ([F16](f16-errors.md)). Python's is `APIWebhookValidationError`, under
   `APIError`, confirmed in lithic-python `_exceptions.py`. Other targets root the class at `<Client>Error`
   until their Stainless class is confirmed.
7. **Parsing.**
   - After verification, the body is parsed as JSON into the event union by the discriminator.
   - An unknown discriminator value still parses as the union's unknown or base shape, so new event
     types do not crash the receiver ([F19](f19-serialisation-and-presence.md)).
8. **Unverified variant.** It performs step 7 only, and its docs state that it skips verification.
9. **Asymmetric `v1a` (ed25519) signatures** are out of scope until a Stainless SDK is shown to use them.

**Per-language surface**
- **TypeScript:** `client.webhooks.unwrap(body, { headers, key? })`, built on the `standardwebhooks`
  package. lithic-node delegates to that library (S27). **M2b note (2026-11-07):** lithic-node v0.143.0
  (`LI-M2b 1`) differs, and the generated form wins (P2): the verified method is
  `parse(body, { headers, secret? })`, synchronous, returning the event union; there is also
  `parseUnsafe(body)`, `verifySignature(body, headers, secret?)` and a positional
  `unwrap(payload, headers, secret?)`. See the amendment below.
- **Python:**
  - `client.webhooks.unwrap(body, headers=...)`, plus the unverified variant.
  - The `standardwebhooks` dependency sits behind an extra (`<pkg>[webhooks]`), named by
    `targets.python.options.standardwebhooks_extra_name` ([F22](f22-python.md)).
- **Go:** `client.Webhooks.Unwrap(body, headers)` returning `(Event, error)`.

**Stainless behaviour honoured**
- The method keys come from S3. Declaration, the 3.1 `webhooks` source, the key option, the `whsec_`
  prefix and the verified-plus-unverified pattern come from S6.
- Webhook helpers were a **paid** Stainless feature. In stainlex they are free (P10,
  [D6](../06-decisions/decision-log.md); [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md)).
- Customers chose their own method names: OpenAI uses `unwrap`/`verify_signature`, and Lithic uses
  `parse`/`parse_unsafe`/`verify_signature` ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).
- The 300 s tolerance, multi-signature matching and prefix handling are **not in the Stainless docs**.
  They come from the `standardwebhooks` library (S29) that Stainless-generated code delegates to (S27).
  The Standard Webhooks spec itself says only "some allowable tolerance" (S30).
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).

**Out of scope**
- Sending webhooks, retrying deliveries and de-duplicating by `webhook-id`. Those are receiver
  application logic.
- Non-Standard-Webhooks signature schemes, such as Stripe-style headers. They need custom code.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S6: https://www.stainless.com/docs/sdks/configure/webhooks/, retrieved 2026-10-28.
- S27: https://raw.githubusercontent.com/lithic-com/lithic-node/main/src/resources/webhooks.ts, retrieved 2026-10-28.
- S29: https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/libraries/javascript/src/index.ts, retrieved 2026-10-28.
- S30: https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md, retrieved 2026-10-28.

**Acceptance** (conformance scenarios, using the Standard Webhooks test vectors)
1. A correctly signed payload with a `whsec_` key returns the typed event whose discriminator matches.
2. A header holding two signatures, one stale and one valid, is accepted.
3. A timestamp 301 s old raises the verification error. One 299 s old passes.
4. A body altered by a single byte raises the verification error.
5. With `webhook_key_opt: null`, only the unverified method is generated, and it parses without headers.

**M2b amendment** (2026-11-07, task 60; M2-Q25, MB-12). lithic-node v0.143.0 and `standardwebhooks` 1.0.0 were read
([TypeScript output observed](../03-stainless-reference/typescript-output-observed.md#m2b-reads-2026-11-07),
`LI-M2b 1` to `3`). The library's behaviour (`whsec_` strip, base64 key, 300 s tolerance, first matching `v1`
entry) matches contracts 3 to 5. The generated TypeScript form differs from the line above and from MB-12 in
these ways, and tasks 79 and 80 follow this note:
1. **Surface.** The verified method takes `(body, { headers, secret? })`, with the per-call key named `secret`
   (whether the name comes from `webhook_key_opt` is UNCONFIRMED). The unverified variant is `parseUnsafe(body)`.
   Lithic also generates `verifySignature` (returns nothing) and a positional `unwrap(payload, headers, secret?)`
   returning an untyped object; which method is the declared `webhook_unwrap` is UNCONFIRMED. All are synchronous
   and take a string body.
2. **Skipped verification.** The verified `parse` skips verification when `headers` is `undefined`, as lithic does.
3. **Errors (changes contract 2 and contract 3 for TypeScript).** A missing key and a missing header each throw a
   plain `Error` from the generated code: the key error names the client option and the environment variable;
   the header error is `Could not find <header> header`. Neither is a `WebhookVerificationError` and neither is
   rooted at the client's error class. A bad signature or timestamp raises the library's
   `WebhookVerificationError`, which `LI-M2b 3` shows extends `Error` only.
4. **Key resolution.** Per-call `secret`, else the client option (`webhookSecret`, `string | null`, default `null`),
   which reads its environment variable. An explicit `null` throws.
5. **`encoding: utf-8`.** Lithic builds `Webhook` with no options, so it never uses the library's `{ format: 'raw' }`.
   How Stainless renders `utf-8` is UNCONFIRMED.
6. **Versions.** Lithic depends on `^1.0.0` and its lockfile resolves 1.0.0; 1.1.1 has the same verification rules
   (`LI-M2b 3`).

**M2b note** (2026-11-07, task 80; rulings OD-33 and OD-34). How the TypeScript writer applies the amendment above:
1. **One method per config method (OD-33).** Each `webhook_unwrap` method writes exactly one method under its
   configured name. A verified one takes lithic's `parse` shape, `(body, { headers, secret })`; an unverified one
   takes lithic's `parseUnsafe` shape, `(body)`. Lithic's extra positional `unwrap` and `verifySignature` are not
   written beside it.
2. **A verified method never skips verification (OD-34).** This deliberately diverges from amendment item 2:
   `headers` is required in the method's type, and a call without it throws a plain `Error` before the body is
   parsed. Lithic's `parse` only parses in that case. The unverified method stays `(body)`.
3. **Dependency.** `standardwebhooks` `^1.0.0` is declared in `dependencies` only when a verified method is written.
   A missing header raises the library's `WebhookVerificationError` (`verify` reads the headers itself), not lithic's
   plain `Could not find <header> header` (UNCONFIRMED choice).
4. **Headers type and `utf-8` keys** (appended 2026-11-07, task 80 fix round 1). `headers` is typed
   `Record<string, string>`, narrower than lithic's headers-like parameter: Node's `IncomingHttpHeaders` and a fetch
   `Headers` are not accepted, and a `Headers` object passed from JavaScript has no own keys, so it fails as missing
   headers (UNCONFIRMED; widening it is a follow-up). A `null` `headers` is the missing-headers error. A `utf-8` key is
   passed to the library as its UTF-8 bytes with `format: 'raw'`, so a non-ASCII key verifies.

**2026-11-07 (M2b task 81): conformance status.** The `webhooks` fixture (`packages/conformance/fixtures/webhooks/`, an
OpenAPI 3.1 spec with the webhooks `card.created` and `card.updated`, discriminator `type`, and no HTTP paths) gives
the `webhooks` resource three methods: `unwrap` (`webhook_key_opt: webhook_secret`, base64), `unwrap_raw`
(`webhook_raw_secret`, `encoding: utf-8`) and `unsafe_unwrap` (`null`). Eleven scenarios under
`packages/conformance/scenarios/webhooks/` pass against the TypeScript target. Each sends no request; the driver signs
the payload at run time (task 66's `webhook` directive).

| Id | Proves |
|---|---|
| `f17-acceptance-1` | A `whsec_` key and one valid signature give the `card.created` event (key from the client option) |
| `f17-acceptance-2` | `[stale, valid]` is accepted (key from the per-call `secret`, OD-12) |
| `f17-acceptance-3` | A timestamp 301 s old is the verification error; one 299 s old gives the event |
| `f17-acceptance-4` | A body altered after signing is the verification error |
| `f17-acceptance-5` | `unsafe_unwrap(body)`, with no headers, gives the event |
| `f17-missing-header` | A missing `webhook-id` header is the verification error (OD-34) |
| `f17-utf8-key` | A non-ASCII key without the prefix verifies as its UTF-8 bytes on `unwrap_raw` |
| `f17-unknown-event` | An undeclared `type` (`card.deleted`) still parses, as the union is open (F19) |
| `f17-no-key` | No key anywhere is a `client` error whose message names `CONFORMANCE_WEBHOOK_SECRET` |
| `f17-no-headers` | A verified call with a body and no headers at all throws before parsing (OD-34, appended after review) |
| `f17-wrong-key` | A signature made under a different key is the verification error (appended after review) |

- **The verification error's neutral key.** The TypeScript driver now reports `standardwebhooks`'
  `WebhookVerificationError` as kind `client` with `errorClass: webhook_verification`, from the same key table
  as the status keys of M2a client task 31 (task 74 keys client errors too). A missing key, a plain `Error`, has no
  key.
- **Acceptance 5's other half**, "only the unverified method is generated", is task 80's writer test (`unsafe_unwrap
  has one parameter`): one config method writes one method (OD-33), so a scenario cannot add to it.
- **Still UNCONFIRMED:** the harness signs a `whsec_` key as base64 and any other key as UTF-8 bytes (task 66), so
  the scenarios write base64 keys with their prefix.

**Status note, 2026-11-07 (M2b close, part 1 of task 86).** Built and merged on the M2b branch at `ecb537d`: the webhook
unwrap model (task 79), the TypeScript writer with `standardwebhooks` as a conditional dependency (task 80, OD-33,
OD-34) and the eleven `webhooks` scenarios (task 81, with the `webhook_verification` key from the driver's one key
table), which cover acceptance 1 to 5. Still owed:
- The `headers` type is `Record<string, string>`; widening it has no owner, and the Standard Webhooks test vector
  vendored from memory is unfetched (UNCONFIRMED, no owner). Both are recorded in
  [pending work](../05-roadmap/pending-work-m2b-close.md).
- A `concurrent` call with an expected `missing` cannot load; scenarios use `await` only (parked).
- The runtime-matrix rerun is owed to task 87. The index status stays `specified` until then.

**Status note, 2026-11-07 (M2b close, part 2 of task 86).** The index status moves from `specified` to `built`: acceptance 1 to 5 pass in the task 87 proof run, and under ruling M74 the open items listed above are not Must-dos of this page.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F6](f06-resources-and-methods.md), [F7](f07-models-and-naming.md),
[F10](f10-client-and-environments.md), [F16](f16-errors.md)
**Applies:** [P6, P7, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f18-escape-hatches.md -->

## F18 — Escape hatches

**Area: runtime · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. An **escape hatch** is any SDK facility that reaches beyond the typed surface. Escape hatches
mean users never have to abandon the SDK when the spec lags the API. This feature specifies:
- raw responses;
- undocumented endpoints and parameters;
- retention of unknown response fields;
- per-request options;
- custom HTTP clients and middleware;
- logging;
- async clients;
- the `X-Stainless-*` platform headers.

**Target contract** (tested by [F20](f20-target-contract.md))
1. **Raw response.** Every method can return the raw HTTP response alongside, or instead of, the parsed
   value. That includes status, headers and body, and the body can still be parsed afterwards. A
   streamed raw response does not buffer the body.
2. **Request ID.** Parsed responses expose the `x-request-id` header value.
3. **Undocumented endpoints.**
   - The client offers generic verb methods (get, post, put, patch, delete).
   - They accept a path, a body, a query and options, and return a caller-chosen type or raw JSON.
   - They go through the same auth, retry, timeout, header and error pipeline as generated methods.
4. **Undocumented parameters.**
   - Every method accepts extra headers, extra query parameters and extra body properties.
   - The extras are merged last, so they override generated values.
   - A typed field can be force-omitted, or replaced with an arbitrary JSON value.
5. **Extra fields retained.** Unknown response properties are kept and readable, never dropped
   ([F19](f19-serialisation-and-presence.md)). Re-serialising a response round-trips them.
6. **Per-request options.** Each call can override `timeout`, `max_retries`, headers, query, the
   idempotency key ([F12](f12-retries-timeouts-idempotency.md)) and, where the language allows it, the
   HTTP client. Per-request options never mutate the client.
7. **Custom HTTP client.**
   - The transport is replaceable: a fetch function, an httpx client, `*http.Client` and so on.
   - Proxies and TLS settings go through that transport, never through generated code.
   - Middleware, where the language offers it (Go), runs in the order given and sees every attempt,
     including retries.
8. **Logging.**
   - The `<PREFIX>_LOG` environment variable accepts `debug`, `info`, `warn` and `error`, plus `off` in
     languages that have it. A logger option overrides the variable.
   - Debug logs include method, URL, status, retry decisions and timing.
   - Values of `Authorization`, cookies, API-key headers and any header or field bound to an auth option
     ([F11](f11-authentication.md)) are always redacted.
   - Nothing is logged by default above `warn`.
9. **Platform headers.** Unless disabled, every request carries:
   - `X-Stainless-Lang`
   - `X-Stainless-Package-Version`
   - `X-Stainless-OS`
   - `X-Stainless-Arch`
   - `X-Stainless-Runtime`
   - `X-Stainless-Runtime-Version`

   Every attempt also carries `X-Stainless-Retry-Count`, plus the timeout header for the language
   (`X-Stainless-Timeout` in whole seconds, or `X-Stainless-Read-Timeout`). A caller-supplied value for
   any of these is never overwritten.

   The `User-Agent` is `<ClientClass>/<Lang> <version>`, e.g. `Acme/JS 1.2.3`.

   The value vocabularies match existing SDKs exactly, because API owners may already parse them:
   - OS: `MacOS`, `Linux`, `Windows`, `FreeBSD`, `OpenBSD`, `iOS`, `Android`, `Other:<x>`, `Unknown`
   - Arch: `x32`, `x64`, `arm`, `arm64`, `other:<x>`, `unknown`
   - Runtime: `node`, `deno`, `edge`, `browser:<name>`, `unknown`
10. **`client_settings.omit_stainless_headers: true`** removes every `X-Stainless-*` header from
    generated SDKs. The header *names* stay `X-Stainless-*`, never `X-Stainlex-*`, so API owners'
    analytics keep working (P2).
11. **Async clients.** Where the language distinguishes them, an async client mirrors the sync client
    method for method, with identical behaviour for every item above.

**Per-language surface**

| Facility | TypeScript | Python | Go |
|---|---|---|---|
| Raw response | `.asResponse()`, `.withResponse()` | `.with_raw_response`, `.with_streaming_response` | `option.WithResponseInto(&r)` |
| Undocumented call | `client.get/post(...)` | `client.get/post(..., cast_to=...)` | `client.Get/Post(ctx, path, params, &res)` |
| Extra params | per-request `headers`/`query`/`body` | `extra_headers`, `extra_query`, `extra_body` | `WithHeader`, `WithQuery`, `WithJSONSet`/`WithJSONDel` |
| Extra fields | properties on the object | `model_extra` | `.JSON.ExtraFields` |
| Per-request | options argument, `withOptions` | `with_options()` | functional `option.*` |
| HTTP client | `fetch`, `fetchOptions` | `DefaultHttpxClient`, `DefaultAioHttpClient` | `WithHTTPClient`, `WithMiddleware` |
| Logging | `logLevel`, `logger` | stdlib `logging` | `<PREFIX>_LOG` (UNCONFIRMED for Go) |
| Async | native | `Async<Client>` (+ `[aiohttp]` extra) | n/a (goroutines) |

Java, Kotlin, Ruby, PHP and C# equivalents are listed in [raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)
and specified on each target page.

**Stainless behaviour honoured**
- The per-language facilities come from [raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md),
  confirmed in code:
  - the Python retry, read-timeout and internal raw-response headers (S21, S22);
  - `logLevel`/`logger`, redaction, `defaultHeaders`/`defaultQuery`, `fetchOptions` and
    `X-Stainless-Timeout` (S23);
  - the platform-header value vocabularies (S28);
  - Go options (S31), Java (S32) and Python (S33, S34).
- `omit_stainless_headers` comes from S2 and S3. Its default is not stated. Stainlex defaults it to
  `false`, the behaviour of every SDK observed.
- **UNCONFIRMED:** `X-Stainless-Async`, listed in raw 02, does not appear in lithic-python's base client.
  It is emitted only once verified.
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).

**Out of scope**
- OpenTelemetry instrumentation. In Stainless SDKs this was customer code ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).
- Phoning home of any kind. Platform headers go only to the user's own API (P8).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S2: https://www.stainless.com/docs/sdks/configure/client/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S21, S22, S33, S34: lithic-python source and README, openai-python README, retrieved 2026-10-28.
- S23, S28: openai-node `client.ts`, lithic-node `detect-platform.ts`, retrieved 2026-10-28.
- S31: openai-go `option/requestoption.go`. S32: lithic-java README. Both retrieved 2026-10-28.

**Acceptance** (conformance scenarios)
1. A raw-response call to a 200 endpoint exposes status 200, the `x-request-id` header and a body that
   parses into the typed model.
2. `client.post("/undocumented", body)` against a mock that fails once with 503 is retried and
   authenticated like a generated method.
3. A response with an unknown property `foo` exposes `foo` through the language's extra-fields accessor.
4. With `debug` logging, an authenticated request's log contains no credential value.
5. With `omit_stainless_headers: true`, the mock sees no `X-Stainless-*` header. Without it, the mock
   sees all six platform headers plus the retry count.

---

**Depends on:** [F10](f10-client-and-environments.md), [F12](f12-retries-timeouts-idempotency.md),
[F16](f16-errors.md)
**Applies:** [P2, P4, P7, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**Status note, 2026-11-06 (M2a step 0).** TypeScript `defaultHeaders` and `defaultQuery` are confirmed:
Anthropic's TypeScript SDK 0.85.0 declares both as public client options and merges them into every request
([evidence rows 3 and 10](../03-stainless-reference/typescript-output-observed.md#m2a-runtime-evidence-2026-11-06)).
The open item for them in [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md) and the
[TypeScript target](../03-stainless-reference/targets/typescript.md) (a "raw 02 gap") is resolved, and the list in
"Stainless behaviour honoured" above stands as written.

**Status note, 2026-11-07 (M2a task 32, contracts 9 and 10, AN-M2a rows 3 and 8).** TypeScript sends the
platform headers, the `User-Agent` and honours `omit_stainless_headers`.
- **Platform headers.** The runtime's `internal/detect-platform.ts` reads them once, on the first request,
  from typed `globalThis` reads: Deno, an edge runtime, Node, then a browser's user agent.
  - `X-Stainless-Lang` is `js` and `X-Stainless-Package-Version` is `VERSION`.
  - The OS, arch and runtime values are contract 9's vocabularies. A Deno `windows` is `Other:windows`,
    as in the reference SDK.
  - The values are read at run time in the shipped SDK, so the generator stays deterministic (P3).
- **`User-Agent`.** It is `` `${this.constructor.name}/JS ${VERSION}` ``. `VERSION` is `0.1.0-alpha.1`
  in `src/version.ts` until F37 or F38 supplies a release version (ruling N3).
- **`omit_stainless_headers: true`** drops the six platform headers, `X-Stainless-Retry-Count` and
  `X-Stainless-Timeout`. The `User-Agent` stays. The default is `false`.
- **Not handled (UNCONFIRMED).**
  - A configured default header that names an `X-Stainless-*` header is still sent with
    `omit_stainless_headers: true`. Contract 10 says "every", but how Stainless treats a user's own
    header is not known, so none is dropped.
  - A configured `User-Agent` or `X-Stainless-*` default header replaces the client's value.
- **Acceptance 5** is split into `f18-acceptance-5-a` (fixture `client-core`) and `f18-acceptance-5-b`
  (fixture `client-quiet`, which adds `omit_stainless_headers: true`), as protocol X7 allows.

**Status note, 2026-11-07 (M2a task 32 fix round 1).**
- **`X-Stainless-Timeout`** is sent only for a call or method timeout, never the client's own (ruling
  OD-42; see the F12 note of the same date).
- **The `getPlatformHeaders` import** is written in the client's `clientImports` slot, and only when
  the platform headers are sent. An SDK with `omit_stainless_headers: true` does not import it.
- **Accepted:** with `omit_stainless_headers: true`, `buildHeaders` keeps its `retryCount` parameter,
  which is then unused. The signature is the reference SDK's, and a replay passes the count.

**Status note, 2026-11-07 (M2a task 33, contracts 3 to 7, acceptance 2 and 3).**
- **`fetchOptions`.** TypeScript has the `fetchOptions` client option and instance field, and a per-request
  `fetchOptions`. Both are typed `MergedRequestInit`, the reference SDK's name: a `RequestInit` without
  `body`, `headers`, `method` or `signal`. `buildRequest` lays the client's, then the call's, over the built
  request, as the reference SDK does, so `prepareRequest` sees them. `withOptions` carries them.
  - **UNCONFIRMED, deferred:** the reference SDK widens the type with each runtime's own `RequestInit`
    (undici, Bun, node-fetch). Stainlex uses the global `RequestInit` alone.
- **A custom `fetch`** is called with no `this` (since task 22; now tested).
- **Undocumented calls** are the client's `get`, `post`, `put`, `patch` and `delete` helpers, which go
  through `request()`. The conformance driver calls one for a target of that name with the args
  `{path, body, query}` when the name map has no such method.
- **Undocumented params.** A param the method does not declare reaches the body through the params rest
  spread on a method with a body, and the query on a GET that declares a query. `options.body` and
  `options.query` replace them. This already shipped; task 33 adds the tests.
- **Acceptance 2 and 3** are `f18-acceptance-2` and `-3`, on the `client-core` fixture.

**Status note, 2026-11-07 (M2a task 34, contract 8, acceptance 4).** TypeScript logs requests, with the
credentials redacted.
- **Options.** `logLevel` (`off`, `error`, `warn`, `info`, `debug`; default `warn`) beats `<PREFIX>_LOG`.
  A bad value is warned about and ignored. `logger` defaults to `console`. `withOptions` carries both.
  The prefix comes from the template's `logEnvName` value slot.
- **Lines.** The runtime's `internal/utils/log.ts` writes the reference SDK's lines: `sending request` at
  debug, then the response or connection failure at info and debug, with the retry decision and timing.
  A retry names the call's first attempt as `retryOf`. The calls live in log helpers, so `makeRequest`
  keeps its complexity (21).
- **Redaction.** The values of `authorization`, `cookie` and `set-cookie` are always `***`. So are the
  SDK's API-key header and query names, in headers and in the URL. The client's `#redactedLogNames`
  holds those names (N5). It is a private field, not a static, because the template's member ordering
  puts statics first. Per OD-32, the scheme names are the whole list. The options a line prints drop
  their `headers`, so the OAuth2 token request's `Basic` pair never shows (OD-37).
- **Deviation.** Unlike the reference SDK, no `response parsed` line with the body is written. A body
  can carry a credential, such as an OAuth2 `access_token`. `APIResponseProps` still has
  `requestLogID`, `retryOfRequestLogID` and `startTime`.
- **`client_settings.response_headers`** stays `Config/NotYetHonoured` (M2-Q42).
- **Acceptance 4** is `f18-acceptance-4` on `basic`. `f18-log-query-api-key` (`auth`) and
  `f18-log-oauth-token-request` (`auth-oauth`) cover the query key and the token request. A basic pair
  is covered by a generated-SDK test, because no conformance fixture has basic auth. The harness adds
  `client.captureLogs`, `expect.logs` with `present` and `absent`, the report's `logs`, and the
  neutral option `log_level`.
- **`fetchOptions` from JavaScript (task 33 review minor 1).** Leaving out `headers`, `body`, `method` and
  `signal` from `MergedRequestInit` holds at compile time only. A JavaScript caller's `headers` or `body`
  replaces the built value, as in the reference SDK.
- **Constructor names.** An option named `log_env_name`, `default_log_level`, `parse_log_level` or
  `console` would shadow a name the constructor reads. It is refused as `clientMemberCollision`.

**Status note, 2026-11-07 (M2a task 34 fix round 1).**
- **Own wording.** `log.ts` is re-expressed in stainlex's own structure.
  - `writeLog` checks the level on each line. Nothing is cached.
  - The levels are an ordered list, and attempt IDs are a counter, `log_<n>`.
  - The bad-level warning and the info and debug lines use stainlex's own wording, such as
    `[log_3, retry of log_1] GET <url>: 503 after 12ms, retrying (1 left)`.
  - Two names come from the reference SDK. One is the five level names (AN-M2a row 9). The other is
    `sending request`, which the brief's acceptance-4 scenario pins.
- **More redaction.** A redacted name in the call's own `query`, or in an object or form `body`, is
  `***`. So is a redacted query value inside an error message or a failed response's text.
- **`readEnv`** joins the constructor names an option may not take.

**Status note, 2026-11-10 (M3 task 236, deeper redaction; documented divergence).**
- **Reference check.** The Anthropic reference SDK's `formatRequestDetails` (0.85.0, `internal/utils/log`)
  drops the options' `headers` and redacts header values only. It redacts no `query`, `body` or message
  text, so every redaction of those is stainlex's own addition (see the 2026-11-07 fix round 1 note).
- **Divergence.** The walk of the options' `query` and object `body` now enters nested plain objects and
  arrays, to 8 levels. A subtree deeper than that is written as `***` whole, so a deep credential never
  reaches the log. Other values (dates, class instances) are kept. A redacted name in a message is also
  matched with any of its characters percent-encoded (`api%5Fkey=`), as `redactURL` already did.
- **Parity.** No parity case compares `log.ts` with the reference, so no row needed an entry. The
  conformance fixtures' copies of `log.ts` are build output, regenerated, never edited.

**Status note, 2026-11-10 (M3 task 236 fix round 1).**
- A top-level array body is walked like an object body.
- The walk keeps a memo of the objects it entered, so a shared reference is walked once and a cycle is
  written as `[Circular]` (chosen over `***`: it names why the value is missing and holds no credential).
  Its cost is the number of distinct objects, not the number of paths to them. The 8-level cap stays.
- A `__proto__` key of a parsed body is kept as an own entry.
- A space in a redacted name also matches `+` in message text, as the URL redaction already decodes it.

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 5 pass as the conformance scenarios `f18-acceptance-1` to `-5-b` (`escapeHatches` row); the deeper log redaction is task 236 (OM-3). `.asResponse()` and `_thenUnwrap` are phase 2 (OD-76) and do not hold the page.

**Status note, 2026-11-12 (M5c task 496): `.asResponse()` and `_thenUnwrap` are built.** They are no longer phase 2. The TypeScript runtime's `APIPromise` (`runtime/src/core/api-promise.ts`) has had both since task 495 wrote the file fresh from the pinned evidence (`typescript-output-observed.md` row 7: `core/api-promise.ts:38-42` for `_thenUnwrap`, `:55-57` for `asResponse`, `:71-74` for `withResponse`). `asResponse()` resolves the request's own `Response` without reading its body, and settles to the request's failure without parsing. `_thenUnwrap(transform)` is a new `APIPromise` over the same response promise whose parse step maps the parsed body and attaches the request ID, so `asResponse()` stays unread and `withResponse()` gives the mapped body. Task 496 adds the runtime unit tests for these (same `Response` object, status and headers, no parse, failure passthrough, a throwing transform, one parse per unwrapped promise). The writer output is unchanged, so no parity row or determinism hash moves.

<!-- source: 02-spec/f19-serialisation-and-presence.md -->

## F19 — Serialisation and field presence

**Area: runtime · Phase 1 · Stainless parity: full (response-validation defaults partly UNCONFIRMED)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature defines exactly what goes on the wire and what comes back. It covers:
- how query strings encode arrays and nested objects;
- the difference between a field set to `null` and a field left out;
- which schema fields are never sent;
- how unknown enum values and response shapes are tolerated;
- when responses are validated.

The `multipart_settings` keys are owned here, beside `query_settings`, because both pick from the same
array-format vocabulary ([key mapping](../04-migration/key-mapping-config.md)).
[F15](f15-file-uploads.md) applies the chosen format when it builds multipart bodies.

**Target contract** (tested by [F20](f20-target-contract.md))
1. **Query arrays.** `query_settings.array_format` sets how arrays are encoded:
   - `comma` (default): `ids=a,b`
   - `repeat`: `ids=a&ids=b`
   - `indices`: `ids[0]=a&ids[1]=b`
   - `brackets`: `ids[]=a&ids[]=b`
2. **Query nesting.** `query_settings.nested_format` sets how nested objects are encoded:
   - `brackets` (default): `filter[status]=open`
   - `dots`: `filter.status=open`
3. **Query details.**
   - Booleans are serialised as `true`/`false` and dates as ISO 8601.
   - A query value that is null or omitted is not sent.
   - Keys appear in schema property order (P3).
   - Bracket-named spec parameters such as `ids[]` are diagnosed:
     - mixing bracket and non-bracket forms: `Parameter/MissingBrackets` (Error)
     - a `[]` name without the brackets format: `Parameter/BracketsFormatNotSet` (Warning)
     - a trailing `[]` stripped from the SDK name: `Parameter/NameHasBrackets` (Note)
4. **Omitted vs null in requests.** These are three distinct states in every language:
   - **omitted:** the key is absent from the JSON;
   - **explicit null:** `"key": null`, allowed only where the schema is nullable;
   - **value.**

   No language may collapse omitted into null or null into omitted.
5. **Omitted vs null in responses.**
   - A missing key and an explicit `null` are distinguishable on every response model.
   - Path parameters marked optional or nullable are treated as required and non-nullable
     (`Parameter/PathIsOptional`, `Parameter/PathIsNullable`, Notes).
   - Nullable header parameters are treated as non-nullable (`Parameter/HeaderIsNullable`, Note).
6. **Defaults are never sent.** A schema `default` is treated as a server-side default:
   - The SDK does not fill it in. An omitted field stays omitted.
   - Exceptions:
     - `x-stainless-useDefault: true` on a top-level parameter sends the default when the caller omits
       the value ([F8](f08-openapi-extensions.md));
     - `x-stainless-const` single-value enums are filled automatically;
     - header defaults come from `client_settings.default_headers` ([F10](f10-client-and-environments.md)).
   - Defaults in response schemas are ignored.
7. **`readOnly` fields** are dropped from request types and kept in response types.
   - For `writeOnly`, Stainless's handling is UNCONFIRMED. Stainlex mirrors it: the field is kept in
     requests and dropped from responses.
8. **`x-stainless-soft-required`.** The parameter is required in the method signature, but the wire
   format does not enforce it.
9. **Open enums.**
   - An enum value the SDK does not know is accepted in responses and passed through unchanged, never
     rejected. That way, a server adding a value never breaks a deployed SDK.
   - Request types offer the known values but accept any value of the base type, through the language's
     escape hatch.
   - Unknown union variants, and unknown discriminators ([F17](f17-webhooks.md)), are likewise kept as
     raw data.
10. **Unknown fields** in responses are retained ([F18](f18-escape-hatches.md)).
11. **Response validation is lenient by default.**
    - A response that does not match its schema is still returned. Every field the SDK *can* read is
      readable.
    - A mismatch surfaces only when the user reads the mismatched field, in languages that type it
      strictly (Java and Kotlin), or not at all (TypeScript).
    - An opt-in strict mode validates the whole response eagerly. A failure raises a dedicated
      response-validation error ([F16](f16-errors.md)) carrying the response.
    - Strict mode is documented as not forwards-compatible.

**Per-language surface**
- **TypeScript:**
  - Omitted means the property is absent or `undefined`. Null is `null`.
  - Enums are string-literal unions widened with `string & {}`. Whether that is the generator default is
    UNCONFIRMED.
  - There is no runtime validation.
- **Python:**
  - Omitted means "not passed": a `NotGiven` sentinel default, with `Omit` to remove a default.
  - Response `None` covers both null and absent. `model_fields_set` tells them apart.
  - Enums are `Literal[...]`, which pass unknown values through.
  - Strict mode is the client flag `_strict_response_validation=True`, raising
    `APIResponseValidationError`. This is confirmed in code (S21) but undocumented by Stainless.
- **Go** (v2 generator):
  - Request optionals are `param.Opt[T]` with `omitzero`. Explicit null is `param.Null[T]()`.
  - Responses expose `.JSON.<Field>.Valid()` / `.Raw()` for presence.
  - Earlier Lithic-style SDKs used `F()`/`Null()`/`Raw()`. [F23](f23-go.md) decides which generation to
    emit per edition.
- **Java/Kotlin:** `JsonField` with `isMissing()`/`isNull()`, `JsonValue`, `JsonMissing`. Validation is
  lazy, with `validate()` or `responseValidation(true)` per request or per client.

**Stainless behaviour honoured**
- The query formats and their defaults come from S3.
- "Defaults never sent", header defaults through `default_headers`, response defaults ignored, and
  `readOnly` handling come from S11.
- `x-stainless-useDefault`, `x-stainless-soft-required` and `x-stainless-const` come from S1.
- Parameter codes come from S9.
- Open enums: Python `Literal` (S16), Ruby symbols ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).
- Java lazy validation and its forwards-compatibility warning come from S32. Python strict mode comes from
  S21.
- The presence models per language are in [raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md).
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md),
  [config reference](../03-stainless-reference/config-reference.md).

**Beyond Stainless (proposal, not contract)**
- *Large-integer fidelity.* Stainless's TypeScript SDKs parse JSON with the platform parser, which rounds
  integers outside the IEEE-754 safe range. Changing that would alter runtime behaviour for migrated
  users (P2), and would need a custom parser that still keeps TypeScript at zero dependencies. If it is
  adopted at all, it must ship behind an edition (P9).

**Out of scope**
- Client-side request validation, such as checking `minLength` or `pattern` before sending. Stainless did
  not do this, and adding it would change runtime behaviour (P2).
- The XML and form-urlencoded body formats beyond the Note in [F15](f15-file-uploads.md).

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S1: https://www.stainless.com/docs/openapi/extensions/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S11: https://www.stainless.com/docs/openapi/requirements/, retrieved 2026-10-28.
- S16: https://www.stainless.com/docs/sdks/python/, retrieved 2026-10-28.
- S21: lithic-python `_base_client.py`, retrieved 2026-10-28.
- S32: https://github.com/lithic-com/lithic-java, retrieved 2026-10-28.

**Acceptance** (conformance scenarios)
1. With the default settings, `ids: ["a","b"]` and `filter: {status: "open"}` produce
   `ids=a,b&filter[status]=open` in every target. With `repeat` and `dots`, they produce
   `ids=a&ids=b&filter.status=open`.
2. An update call with `nickname` omitted sends no `nickname` key. With an explicit null, it sends
   `"nickname": null`. Both behave identically in every target.
3. A parameter with `default: 10` and no caller value is not sent. With `x-stainless-useDefault: true`,
   `10` is sent.
4. A response enum value `"frozen"` that is not in the spec is returned as-is, without error, in every
   target.
5. A response missing a required field parses leniently by default. In strict mode it raises the
   response-validation error.

**M1b status** (2026-11-04, tasks 38 to 40, `in-progress`). Built in TypeScript: a query beside a body, and a path, query and body together, in one method; each field says where it travels when the params object mixes locations (task 37). A query object is sent as `metadata[key]=value`, depth first in key order, and an array as `ids=a,b` (task 38); a `style`, `explode` or `allowReserved` that says something else raises `Parameter/StyleNotHonoured` (stainlex-only, Warning, [F4](f04-diagnostics.md)). Whether Stainless reads `style` at all is UNCONFIRMED ([Q22](../06-decisions/open-questions.md)). Two readings are stainlex's own, UNCONFIRMED (D38): a `deepObject` with no `explode` counts as exploded (OpenAPI defines it only with `explode: true`), and `style: form` with no `explode` on an array is reported, because its OpenAPI default, `explode: true`, is not comma. A union is read by the shapes of its variants. A query parameter serialised with `content` instead of `style` is refused (`contentSerialisedParameter`, owner F19 (M2)); since the M1b final fix wave (I5) a path parameter serialised with `content` is refused the same way, rather than sent through `encodeURIComponent`. `query_settings.array_format: comma` and `nested_format: brackets`, the defaults, are honoured (ruling R22); every other value is `Config/NotYetHonoured`.

Task 39 adds presence:
- `x-stainless-empty-object` is a named empty interface, `<Parent>.<Property>` (`EveryoneRule.Everyone {}`), in request and response types alike (erratum 39-R1, ruling R18). Evidence CF ([typescript-output-observed](../03-stainless-reference/typescript-output-observed.md)): good evidence for the shape, compared against a nearby public spec, `cloudflare/api-schemas` at 37e7a4ae, though not for a name taken from a `title`; it is not `Record<string, never>`. On a parameter or property that `$ref`s a declared model, the reference keeps the model's name and sets `isEmptyObject` (M58); it is written as the model. An empty object with no nested name (a name that cannot start a type, an array response's item) is written inline as `{}`, which TypeScript accepts for any non-nullish value (UNCONFIRMED, D38).
- `x-stainless-useDefault` on a top-level query parameter sends its `default` when the caller omits the value, written as `key: <value> === undefined ? <default> : <value>`. Only `undefined` is omitted: an explicit `null` is sent as `null`, as the runtime encodes it (the written form is UNCONFIRMED, D38). The SDK model checks the default against the parameter's type (scalar kind, enum member, constant, array items, object keys); one that does not fit is `OAS/InvalidDefault` (Note, a Stainless code) at the `default`, and is ignored. A declared model, and an object that composes models, are not resolved, so any default fits them (UNCONFIRMED).
- A required or soft-required `x-stainless-const` parameter is filled in by the SDK and left out of the signature and of the generated tests. Any other required constant, a 3.1 `const` or an unmarked one-member enum, is a required literal-typed field the caller passes, as the reference SDK's `type: 'base64'`. A filled constant in a header is sent as its literal through `buildHeaders` (task 49, 2026-11-06); one in a cookie is refused (F19, phase 2).

Task 40 adds whole bodies and non-path positionals:
- A JSON body whose fields cannot be named one by one (an array, a union, a scalar, a map, an object with a part no object can merge, or an object with no property) is one positional argument, named by `body_param_name` or `body`, typed by its schema and sent whole: `createBatch(items: Array<Item>)`, sent as `{ body: items, ...options }`. A bare `{type: object}` is free-form, typed `Record<string, unknown>`. An `x-stainless-empty-object` body, or one closed by `additionalProperties: false`, is its named empty interface (`ping(body?: ItemPingParams)` with `export interface ItemPingParams {}`, after erratum 39-R1; it stays inline `{}` beside a params object). Beside params fields the whole body is the argument before them: `dryBatch(body?: Array<string>, query?)` sends `{ query, body, ...options }` (rulings T40-a, T40-b, T40-c). No whole body was observed in a published SDK, so every form is UNCONFIRMED (D38, ruling M48 stands).
- A query or body parameter that `positional_params` names is an argument after the path ones, sent beside the params argument's fields: `list(cursor?, query)` sends `query: { ...query, cursor }` (UNCONFIRMED, D38). A header that `positional_params` names is a local sent through `buildHeaders` the same way (UNCONFIRMED, D38; task 49). An optional positional argument followed by a required one is `T | undefined`.
- A JSON body that is still refused (`jsonBodyWithoutFields`, owner F19 (M2)): one with no schema (no type to send, the request-side sibling of [Q12](../06-decisions/open-questions.md)), and one with properties or composed models beside `additionalProperties`, which needs an index signature on the params type (ruling R34).
- Every positional argument, the whole body included, is a local the method declares, so a reserved or taken name is refused (`unsafeLocalName`), as are two params fields of one name (`duplicateParamsField`: a field renamed by `x-stainless-param` to another field's name).

Not built: `repeat`, `indices` and `dots`, the refused bodies above, and cookie parameters (owner F19 (phase 2)).

**M2c status** (2026-11-07, task 111, M2-Q30). A JSON body sent whole beside a path or header params field is no longer a positional argument. It is the last field of the params object, named by `body_param_name` or `body`, as Cloudflare's SDK writes it (CF-M2c 1, [typescript-output-observed](../03-stainless-reference/typescript-output-observed.md), read at `cloudflare-typescript@6dbe1fc4`). The method destructures it into its own local and sends it as the body: `const { account_id: accountID, body } = params` sends `{ body, ...options }`. The SDK model makes the move (`placeWholeBody`), so the signature, the params type, the generated tests, the README example and the conformance driver all read the same rule. The schema-less body beside a path field (M2-Q46) moves too: that ruling settled its type and its wire, not its argument position (accepted as OD-55).

An `anyOf` body whose variants are all plain inline objects, beside path or header fields only, is spread instead. The SDK model decides it (`IMethodModel.isBodySpread`), so the README example passes a variant's fields, not `body`. The params type is `export type <Params> = <Params>.<Variant> | …`, and `export declare namespace <Params>` holds one interface per variant: its required fields, then the other params fields, then its optional fields, each prefixed `Body param:` or `Path param:`. The method sends the `...body` rest, and the test passes the first variant's fields beside the path fields (CF-M2c 2).

Each of these stays in today's form, all UNCONFIRMED:
- a body beside query fields only (ruling T40-c);
- a binary, text, multipart or form body;
- a body `positional_params` names;
- a union that cannot spread, which is the one field `body: A | B`. That covers a dual-mode method, a nullable or optional body, a variant that is not a plain object, a variant field named like a params field, and a query field beside the body;
- a `oneOf` body, which also stays the one field: no spread `oneOf` was observed, since CF-M2c 3 was written flat from an older spec (fix round 1, OD-55).

**M1b status** (2026-11-04, task 48). The acme M1 fixture's mixed-location, query and body methods
build and pass their generated tests against Prism (`test/e2e/m1b-real-apis.e2e.spec.ts`). Left for M2, owner F19 unless named
([pending work](../05-roadmap/pending-work.md) §2): the `query_settings` formats `repeat`, `indices` and `dots`; query and path parameters
serialised with `content` (`contentSerialisedParameter`, refused); the
`jsonBodyWithoutFields` bodies; cookie parameters (owner F19 (phase 2));
`readOnly`/`writeOnly` inside a declared model used in a request and inside a normalizer-V2 shared
type; and sent defaults on declared-model and composed types, which are not checked against the
model. (Built 2026-11-06, M2a task 51: see the dated note at the end of this page.)

**M1b path parameter typing** (2026-11-04, task 47 fix rounds, UNCONFIRMED, D38). No Stainless source says how a path parameter that is nullable, has no type, or is a list or an object is typed and written, so stainlex chose, and each choice is its own:
- A path parameter's `nullable` is dropped, in the signature and the params type: a path parameter is always in the path and `null` cannot be encoded in a URL.
- A path parameter whose schema has no type stays `unknown` in the signature and is encoded as its text, `encodeURIComponent(String(value))`.
- A path parameter that is a list or an object is refused (`pathParameterType`, owner F19 (M2)), because a URL segment is one scalar and no source gives a serialisation. Proposed name for the kind, to confirm: `pathParameterType`.

**M1b close, after the benchmark fixes** (2026-11-04, task 48 fix round 1). The benchmark build's
generated `src/` did not compile: the five errors were path parameters, a nullable enum and an untyped
one, not query parameters (ruling P10). They are fixed, with the UNCONFIRMED choices the path-typing
note above records, and a list, object, list or object model, or union with such a variant as a path
parameter is refused as `pathParameterType`, owner F19 (M2) (ruling P10-a; merged as 01d2fd6). Add to
what the Task 48 note leaves: `pathParameterType` (M2). A `content`-serialised path parameter is still
neither reported nor refused. Since task 49 (2026-11-06) a header parameter is written; a `content` header is refused as `contentSerialisedParameter`, and an untyped, object, list-of-objects or object-variant header as `headerParameterType` (owner F19 (M2)) ([pending work](../05-roadmap/pending-work.md) §2).

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F7](f07-models-and-naming.md), [F8](f08-openapi-extensions.md),
[F16](f16-errors.md)
**Applies:** [P2, P3, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-05 (D2, T3; fix round 1, ruling 2026-11-05): `readOnly` beside a `$ref` leaves request types.**
Rule 7 above was applied only when `readOnly: true` sat on the property's own schema. It is now also
read on the property's `allOf` entries, which write it beside the `$ref` (`allOf: [{$ref: Id},
{readOnly: true}]`, or `allOf: [{$ref: Id, readOnly: true}]`), so a request body's params type and its nested inline types leave such a property out.
Before, the benchmark's rulesets params types had `id: string & string` and `version: string & string`
as required fields from that form. A `readOnly` reached only through a `$ref`'s target is **not** read
(user ruling 2026-11-05): a reused component such as `tunnel_tunnel_id` marked `readOnly` for its
responses keeps `tunnel_id` in `POST …/teamnet/routes` and the 30 other benchmark operations that need
such an id. This is a public-surface (P2) change to request types: the fields marked beside their
`$ref` leave the params types. The reading is stainlex's own, UNCONFIRMED against Stainless. A
declared model and a normalizer-V2 shared type still keep the property, typed for both sides, and mark
it `IPropertyModel.isReadOnly`; a generated test leaves an optional one out of what it sends, and keeps
one the model's type requires, because the test would not compile without it (left for later: such a
value can still be refused by a mock that closes the object with `additionalProperties: false`). The
mock spec (`scripts/mock-spec.json`) drops from each `required` list the names its sibling
`properties` mark `readOnly` by the same reading (`isRequestReadOnly`, one predicate for both),
following OpenAPI 3.0's reading that such a requirement holds for responses only; Stainless's
equivalent is UNCONFIRMED. Example values are copied as written.

**2026-11-06 (M2a task 51, M2-Q40, D79): one optional type for `readOnly` and `writeOnly` in shared types; `useDefault` checked on models.**
A declared model and a normalizer-V2 shared type are typed for both sides of the wire, so a property marked `readOnly` or `writeOnly` is written optional (`id?: string`, `password?: string`) in them, as one type; `IPropertyModel.isWriteOnly` joins `isReadOnly` to carry the mark. This is P2-visible: **a response field the schema requires becomes optional in the shared type** (a model with `required: [id]` and a `readOnly` `id` writes `id?: string`, so a caller reading a response must narrow it). A split into a request type and a response type is the alternative; it is revisited with D76 in M2c (M2-Q29, D2-a). Inline request types still drop `readOnly` properties, an inline response type still drops `writeOnly` ones and keeps the rest as the schema requires, and a generated test leaves an optional `readOnly` property out of a request, as before. A `x-stainless-useDefault` default is now checked against a declared model's own schema, typed as `ModelDefinitionService` types it, and against a composed object's properties merged with those of the models it composes; a default that does not fit raises `OAS/InvalidDefault` (Note) and is ignored, as for an inline type. A model that cannot be resolved, or a composition with a part no object can merge, still accepts any default. That Stainless checks defaults this way is UNCONFIRMED (D38).

**2026-11-07 (M2a tasks 47 and 48, M2-Q38, D80): every `query_settings` format is sent; contract 3 amended for `null`.**
- **Contract 3 amendment (D80, PR-1).** A `null` query value is sent as `key=`, following Anthropic 0.85.0's `stringifyQuery` and the M1 runtime; an omitted (`undefined`) value is still not sent. The contract text above ("a query value that is null or omitted is not sent") is read with this amendment.
- **Honoured (supersedes ruling R22).** Every `array_format` (`comma`, `repeat`, `indices`, `brackets`) and `nested_format` (`brackets`, `dots`) is honoured; none raises `Config/NotYetHonoured`. The SDK model carries them as `querySettings` (`IQuerySettingsModel`, defaults `comma` and `brackets`, CR:114-115).
- **The style check reads the format.** `comma` agrees with `style: form, explode: false`, `repeat` with `form, explode: true`, nested `brackets` with `deepObject, explode: true`. `indices`, array `brackets` and `dots` have no OpenAPI style, so any written `style` or `explode` on such a value raises `Parameter/StyleNotHonoured`, naming what is sent.
- **Bracket-named parameters.** A query parameter named `ids[]` is the SDK field `ids` under every format. Under the `brackets` array format its wire name loses the `[]` too, because the runtime adds it back (`Parameter/NameHasBrackets`, Note), and an array query parameter without `[]` beside one with it is `Parameter/MissingBrackets` (Error). Under any other format the wire name stays `ids[]` (`Parameter/BracketsFormatNotSet`, Warning). When Stainless raises each code is UNCONFIRMED (S9 names the codes only, D38).
- **The runtime encoder** (`internal/utils/query.ts`, M2-Q38: the runtime's own, no vendored `qs`; that departure from O7's `internal/qs/` is UNCONFIRMED surface) takes `{ arrayFormat, nestedFormat }`. Each pair is `encodeURIComponent(key)=encodeURIComponent(value)` joined by `&` in key order, as Anthropic's is, so a space is now `%20` where the M1 runtime's `URLSearchParams` wrote `+`, and `!'()~` are no longer escaped. `repeat` pairs are never collapsed (Review Focus 3). An object inside an array is encoded only under `indices` (`items[0][name]=x`); every other format throws the client's error. The format reaches the runtime through the query template's own slot set, `QueryFormatSlot` (`queryArrayFormat`, `queryNestedFormat`; ruling 21-a), filled from `querySettings`; a default config fills exactly the stand-ins, so its generated `client.ts` changes only in the `stringifyQuery` call and its import. Stainlex's own choices, UNCONFIRMED (D38):
  - a `null` array item is empty under `comma` and `key=` under the other formats;
  - an `undefined` array item is an empty slot under `comma` and dropped under the other formats;
  - an empty array is `key=` under `comma` (the M1 behaviour) and sends nothing otherwise, which differs from `qs`, which sends nothing under every format;
  - `indices` with `dots` writes `items[0].name`;
  - a nested array is flattened under `repeat` and written `k[][]=b` under `brackets`.
- **Review Focus 4, reworded.** For a default config the requests are semantically identical (the decoded pairs are equal), not byte-identical: a space is `%20` where it was `+`, and `!'()~` are now sent literally.
- **Fix round 1 (ruling OD-18).** Under the `brackets` array format, a `[]` name loses the brackets from its wire name only when its value is always an array. That is read from the resolved schema, so a `$ref` to an array component counts. A union counts only when every non-null variant is an array. Any other bracket-named parameter keeps its wire name exactly as the spec writes it, still with the `Parameter/NameHasBrackets` Note, so a string `ids[]` sends `ids[]=x`. `Parameter/MissingBrackets` uses the same reading. `positional_params` names a parameter as the spec writes it (`ids[]`) under every format. A bare `ids` beside an array `ids[]` under `brackets` gives two fields named `ids`, which the TypeScript writer refuses as `duplicateParamsField` (UNCONFIRMED corner).

**2026-11-07 (M2a task 52, M2-Q18, D79): acceptance 5's strict half does not apply to TypeScript.**
Acceptance 5 reads "in strict mode it raises the response-validation error". TypeScript has no runtime
validation (per-language surface above; F20 policy rule 5 and appendix D), so no strict mode exists to test
there. Only the lenient half is tested: a response missing a required field is the result as sent, with no
error (`f19-acceptance-5`). The strict half stays in the contract for the languages that validate; it is
tested when the first of them lands.

**2026-11-07 (M2a task 52): M2a status.** The conformance suite's `serialisation` row has thirteen scenarios
over two fixtures (`serialisation`, default formats; `serialisation-repeat-dots`, `repeat` and `dots`), and
all pass against the TypeScript target:
- **Acceptance 1 to 5.** `1-a` and `1-b` pin the exact raw query (`ids=a%2Cb&filter%5Bstatus%5D=open`, then
  `ids=a&ids=b&filter.status=open`). `2-a` and `2-b` pin an omitted and a `null` `nickname` in the body.
  `3-a` and `3-b` pin an unsent default and a sent `x-stainless-useDefault` default (`limit=10`). `4` returns
  an enum value outside the spec as sent. `5` is the lenient half only (above).
- **Beyond the acceptance list.** A boolean and an ISO 8601 date in a query; a `null` query value sent as
  `cursor=` beside an omitted `limit` that is not sent (PR-1, D80); a header parameter, overridden by a
  request-option header; an `x-stainless-const` field filled with no argument; an undeclared response
  field kept.
- **Formats.** `comma`, `repeat`, `indices` and `brackets` arrays and `brackets` and `dots` nesting are
  honoured (tasks 47 and 48); `indices` and `brackets` are proved by the runtime's own tests, not a fixture.
- **Header parameters** are written and sent (task 49). **Rulings.** M2-Q40 (task 51): a `readOnly` or
  `writeOnly` property of a shared declared model is one type, written optional. M2-Q46 (task 50): a schema-less
  JSON body becomes `unknown`, and a `content: application/json` query parameter is sent JSON-stringified.
- **Still refused or open.** A header or path parameter serialised with `content` is still refused
  (`contentSerialisedParameter`); only a query one is sent, JSON-stringified. Cookie parameters (phase 2), ruling R34's bodies (`jsonBodyWithoutFields` with
  properties beside `additionalProperties`; phase 2), and `pathParameterType` (a list or object path
  parameter, M2). Which of these Stainless supports is UNCONFIRMED (D38).

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 5 pass as the conformance scenarios `f19-acceptance-1-a` to `-5` (`serialisation` row); the strict half of acceptance 5 applies to a language that validates, which TypeScript does not (M2-Q18). Phase 2 and not holding the page: cookie parameters, ruling R34's bodies (`jsonBodyWithoutFields`), `pathParameterType`, `contentSerialisedParameter`, `headerParameterType` (OD-62) and the `+json` request body media type (OD-76).

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- Default query `style` and `explode`: PARTIAL (R5 §9). The docs say comma and brackets. Python's base default is repeat and brackets in all four SDKs read (CF-PY `_qs.py:26-27`), which contradicts the docs (UNCONFIRMED); Go v1's enum zero value is comma (LI-GO and OA-GO `internal/apiquery/query.go`); TS writes the configured setting. No SDK reads per-parameter `style`/`explode`. Owner: settled by W3 per language; M5a (Python) and M5b (Go) rows.

**2026-11-10 (M5c task 490, evidence triage).** Rule: [provenance appendix](../07-implementation/phase-2-plan-v1.md) (banner before any generator switch; a line in a generated file from a bot codegen commit; identical across independent SDKs). "Phase 3" means owner "phase 3, re-check on new evidence". Pins and citations: [M5 TypeScript pool](../07-implementation/phase-2/m5-typescript-pool-v1.md). 
- Path, header and cookie parameters still refused (`pathParameterType`, `contentSerialisedParameter`, `headerParameterType`, cookie parameters) and the `+json` request media type: **phase 3.** No spec was paired with a generated SDK (live spec URLs return 404), and no bannered SDK read has a cookie parameter or a `+json` body. The refusals stay.

<!-- source: 02-spec/f20-target-contract.md -->

## F20 — Target contract and conformance suite

**Area: target · Phase 1 · Stainless parity: full, with a declared divergence policy**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature defines the **target contract**: the runtime behaviours that every SDK target writer
must implement identically, whatever the language ([P7](../01-principles/principles.md)). It also
defines the **conformance suite**, a set of shared, language-neutral scenarios that every SDK target
runs to prove it meets the contract. No SDK target ships until it passes the suite. The suite also
records, per target, the places where Stainless's own SDKs behaved differently, so that a migrated SDK
keeps the behaviour its users already rely on ([P2](../01-principles/principles.md)).

**Must do**
- **`targets` map.** Each key under `targets` enables one target: `typescript`, `python`, `go`, `java`,
  `kotlin`, `ruby`, `php`, `csharp`, `terraform`, `cli`, `openapi` or `sql`.
  - `node` is read as `typescript` and raises `Migration/DeprecatedTarget` (Warning). Setting both is Fatal.
    Owned by [F21](f21-typescript.md).
  - An unknown target name raises `Config/UndocumentedKey` as an **Error** ([D18](../06-decisions/decision-log.md)) naming the key, and no output is
    produced for it ([P1](../01-principles/principles.md), [F2](f02-config-file.md)).
  - Enabling a target whose writer has not shipped yet raises `Config/NotYetHonoured` as a
    **Warning** naming the owning feature and phase. That target is skipped and every other target
    still builds. It never silently produces no output
    ([key mapping — targets](../04-migration/key-mapping-targets.md)).
  - `targets.<name>.skip: true` keeps the target's config valid but emits nothing for it.
  - A generated target's writer lists every shape of the SDK model it cannot write yet. Each one is
    `Unsupported/NotYetWritten` (**Error**), raised right after the SDK model is built, so `lint` and
    `build` report the same findings. Each names the target and the feature and milestone that write
    the shape, and is located at its spec node. That target is not written and is reported as failed;
    every other target still builds. A model field is either written or listed, never silently
    dropped ([P1](../01-principles/principles.md), M1 design §3C).
  - Target dependencies are checked up front: `terraform` and `cli` need `go`, and `sql` needs `python`.
    A missing dependency is an Error.
- **The contract is behaviour, not shape.** Two layers are kept apart.
  - **Behaviour** is what can be observed on the wire or by the caller's control flow: which requests are
    sent, with which headers and bodies; when they are retried and after what delay; when a call times
    out; how pages are followed; how streams end; which status maps to which error *kind*; and how
    webhooks are verified. This is identical in every SDK target.
  - **Shape** is the idiomatic surface: names, casing, sync or async, builders or keyword arguments,
    iterators or channels. This follows each language ([P4](../01-principles/principles.md)) and is
    specified on each target page.
- **Contract clauses.** Each clause is specified in detail by its runtime feature. The contract binds
  every target writer to that specification:

| Clause | Contract (defaults as numbers) | Specified in |
|---|---|---|
| Client and environments | Options from constructor, then environment variable, then default. First environment is the default. `*_BASE_URL` overrides. | [F10](f10-client-and-environments.md) |
| Authentication | Each security scheme becomes client options. Credentials are applied per request, or per endpoint under per-endpoint security. OAuth2 client credentials fetch, cache and refresh a token. | [F11](f11-authentication.md) |
| Retries | 2 retries (3 attempts). Retry connection errors, timeouts, 408, 409, 429 and ≥500. `x-should-retry` overrides. Honour `retry-after-ms`, then `retry-after`, when 0–60 s. Otherwise exponential from 0.5 s, capped at 8 s, with up to 25 % downward jitter. | [F12](f12-retries-timeouts-idempotency.md) |
| Timeouts | 60 s per attempt by default, configurable on the client and per call. A timeout is retried. | [F12](f12-retries-timeouts-idempotency.md) |
| Idempotency | When configured, one key per logical call, stable across its retries, sent on non-GET requests. | [F12](f12-retries-timeouts-idempotency.md) |
| Pagination | Auto-iteration across pages plus manual next-page access, for every scheme type. | [F13](f13-pagination.md) |
| Streaming | SSE and JSONL decoding. `streaming.on_event` handlers in order, first match wins. Closing a stream releases the connection. | [F14](f14-streaming-and-websockets.md) |
| Uploads and binary | Multipart encoding including arrays; binary responses delivered unparsed. | [F15](f15-file-uploads.md) |
| Errors | Connection error, timeout error and status error kinds. Status maps to 400, 401, 403, 404, 409, 422, 429, ≥500, other. A request id is exposed. | [F16](f16-errors.md) |
| Webhooks | Standard Webhooks HMAC-SHA256 verification, timestamp tolerance, `whsec_` prefix, typed unwrap. | [F17](f17-webhooks.md) |
| Escape hatches | Raw response, undocumented endpoint and parameter, extra headers/query/body, custom HTTP client, logging via `<PREFIX>_LOG`, platform headers unless omitted. | [F18](f18-escape-hatches.md) |
| Serialisation | Query `nested_format`/`array_format`, multipart `array_format`, explicit null vs omitted, unknown fields preserved, open enums. | [F19](f19-serialisation-and-presence.md) |

- **The conformance suite.**
  - **Scenarios are data, not code.** Each scenario is one file holding a small fixture spec and
    config, a scripted sequence of server responses, the calls to make, and the expected outcome: the
    request log (method, path, query, headers, body) plus the result or error kind.
  - **One scripted server.** A deterministic HTTP server replays the scripted responses and records
    every request. It is separate from the spec-driven mock server of
    [F35](f35-tests-and-mock-server.md), because conformance needs exact failure injection (connection
    reset, delay, malformed SSE) that a spec mock cannot express.
  - **One thin driver per target.** Each SDK target generates the fixture SDK and a small adapter that
    maps a scenario's calls onto that SDK's idiomatic API. Only the adapter is language-specific; the
    scenarios and their expectations are shared.
  - **Time is measured, not slept.** Backoff is checked from the server's request timestamps, within the
    jitter band. A scenario never depends on wall-clock sleeps for correctness.
  - **Coverage.** Every row of the contract table has at least one scenario. Every documented error
    status, pagination type, streaming handler action and serialisation format has its own scenario.
  - **Running it.** `stainlex conformance --target <name>` ([F42](f42-stainlex-cli.md)) runs the suite
    locally and in CI with no network access beyond localhost ([P8](../01-principles/principles.md)).
- **Divergence policy (proposal).** Stainless's own SDKs did not all behave identically. A migrated SDK
  must keep what its users rely on ([P2](../01-principles/principles.md)), changes to defaults go
  behind editions ([P9](../01-principles/principles.md)), and the contract says identical
  ([P7](../01-principles/principles.md)). These pull against each other, so the rule is:
  1. **Every known Stainless divergence is listed** in the table below, with its source.
  2. **Under every Stainless-defined edition of a target** (for example `go.2025-10-08` through
     `go.2026-04-15`; a migrated config with no edition gets the oldest, [F3](f03-editions.md)), the
     target writer reproduces the Stainless behaviour. The conformance suite accepts it as a declared
     exception for that target under those editions only.
  3. **A stainlex-defined target edition**, dated after every Stainless edition of that target, switches
     the target to the contract behaviour. Its edition notes list each change ([F3](f03-editions.md)).
  4. **Bugs are not divergences.** Behaviour that contradicts the SDK's own README or is plainly wrong
     (an inverted date calculation, for example) is fixed in every edition. It is recorded as a `fix`
     in the changelog ([F38](f38-versioning-and-release.md)).
  5. **Shape differences are not divergences.** An idiomatic difference, such as Go returning one error
     type with a status code rather than a class per status, satisfies the contract if the error *kind*
     and status are reachable.

  Parity is judged at public-surface level ([D15](../06-decisions/decision-log.md)), and this divergence policy is decided as
  [D17](../06-decisions/decision-log.md); C# retries timeouts.

**Known Stainless divergences** (sources in [raw 06 §1](../99-method/raw/06-spec-targets-workflow-research.md))

| Target | Divergence from the contract | Class | Behaviour under Stainless-defined editions |
|---|---|---|---|
| Ruby | 409 is not retried | divergence | not retried |
| Ruby | First backoff is 0 s (quadratic formula `0.5·n²`) | divergence | reproduced |
| Go | No default timeout; the caller's `context` deadline governs | divergence | reproduced |
| Go | `Retry-After` has no upper bound in the reproduced vintage (H and O honour any value, floored at 0; K caps it below one minute, the contract's 60 s) | divergence | reproduced; the Go scenario waits the 61 s it is sent (evidence: [F23](f23-go.md) retry values, `H requestconfig.go:273-326, :363-366@8dd4897`, `O :369-370@f279718`, `K :363@4b86a0d`) |
| Go | No logger and no log level: the observed Go output has no `logLevel`/`logger` option (observed absence; the debug-log middleware in `option/middleware.go` is not a logger option, and what it prints is UNCONFIRMED) | divergence | reproduced; the F18 logging scenarios expect no log line (evidence: [F18](f18-escape-hatches.md) options table, `<PREFIX>_LOG` UNCONFIRMED for Go; [Go output observed, part 2](../03-stainless-reference/go-output-observed-v1-2.md) `option/middleware.go`) |
| PHP | Timeout is declared but enforced only by the PSR-18 transport | divergence | reproduced, documented |
| PHP (older output) | Connection errors not retried; `retry-after` HTTP-date sign inverted | **bug** | fixed |
| C# | Whether a timeout is retried varied by generator vintage | divergence, **UNCONFIRMED** which is canonical | contract (retried) — an exception to rule 2, **pending decision**, because no single Stainless behaviour exists to reproduce |
| Kotlin | The async client exposes no streaming methods | divergence | reproduced; the stainlex-defined edition adds them |
| Go, Java, Kotlin, C# | No dedicated 409 error class | shape | allowed (status reachable) |

**Stainless behaviour honoured**
- The contract defaults (2 retries, 0.5 s initial delay, 8 s cap, 60 s timeout, retryable statuses,
  `x-should-retry`, `Retry-After` bounds) come from
  [client settings](https://www.stainless.com/docs/sdks/configure/client/) and the SDK READMEs inventoried in
  [raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md). Reference:
  [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).
- `targets` and `targets.*.skip` come from the
  [config reference](https://www.stainless.com/docs/reference/config/). Reference:
  [config reference](../03-stainless-reference/config-reference.md).
- Stainless had no published conformance suite. Its cross-language consistency is inferred from its
  identical documented defaults ([P7](../01-principles/principles.md)).

**Beyond Stainless**
- A public, runnable conformance suite. A third-party target writer can prove itself against it.

**Out of scope**
- The detailed behaviour of each clause, which is owned by [F10](f10-client-and-environments.md)–[F19](f19-serialisation-and-presence.md).
- Generated per-endpoint tests against a spec mock, which is [F35](f35-tests-and-mock-server.md).
- Non-SDK targets (Terraform, CLI, MCP, OpenAPI, SQL). They inherit the contract through the SDK they
  wrap and are not run against the suite directly.

**Evidence**
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/configure/client/, retrieved 2026-10-28.
- Divergence sources, each retrieved 2026-10-28: https://github.com/Increase/increase-ruby (Ruby retry and
  backoff), https://github.com/dodopayments/dodopayments-php and
  https://github.com/anthropics/anthropic-sdk-php (PHP timeout and retry), https://github.com/lithic-com/lithic-go
  (Go timeout), https://github.com/trycourier/courier-csharp (C# timeout), https://github.com/lithic-com/lithic-kotlin,
  https://github.com/dedalus-labs/dedalus-kotlin (Kotlin async streaming). Notes in
  [raw 06](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. Every contract row has at least one scenario, and `stainlex conformance --target typescript` passes
   with no network access beyond localhost.
2. A scenario scripting `503, 503, 200` produces exactly three requests, carrying the same idempotency
   key and `x-stainless-retry-count` of 0, 1 and 2, with gaps inside the 0.5 s and 1 s jitter bands.
3. A scenario scripting `409` then `200` passes for every target under the contract, and passes for Ruby
   under its Stainless-defined editions (today only `ruby.2025-10-08`) only because the divergence
   table declares it.
4. A Go SDK pinned to `go.2026-04-15` keeps having no default timeout; only the stainlex-defined Go
   edition introduces the 60 s default.
5. Adding a scenario changes no target's driver code except its adapter, when a new call shape is needed.
6. A config with `targets: {typescript: {...}, kotlin: {...}}` before F25 ships builds the TypeScript
   SDK and reports `Config/NotYetHonoured` (Warning) naming F25 and phase 4. No Kotlin output is written.

**Status note, 2026-11-07 (M2b close, part 1 of task 86).** Built and merged on the M2b branch at `ecb537d`: `targets.*.skip` honoured
on every target with `Config/TargetDependencyMissing` (task 82, acceptance 6 met by `f20-acceptance-6`), the
`stainlex conformance` command with the row audit (task 83, MB-14) and the `--runtime` matrix runner (task 84). The
scan of 2026-11-07 finds scenarios under ten of the twelve rows; `authentication` and `pagination` arrive with M2a
protocol tasks 46 and 55 at the second M2a merge, so acceptance 1 is not yet met. Still owed:
- Acceptance 2 (`503, 503, 200` retry scenario) and acceptance 5 (the audit assertions, with `IConformanceDirectories`):
  task 85.
- An undocumented key inside a skipped target with no writer (`targets.python.optoins`) raises nothing, which breaks
  P1: owner task 85, with a red-first test (OD-40).
- `f20-acceptance-6` should also assert the Kotlin warning's key path `targets.kotlin` and no Error: task 85.
- The runtime matrix above covered 2 of 12 rows; rerun it on Node 22.23.4 and Bun 1.2.19, and record the Node 18 and
  Deno gaps: task 87.
- The index status stays `specified` until task 87's proof run; part 2 of task 86 flips it.

---

**Depends on:** [F3](f03-editions.md), [F4](f04-diagnostics.md), [F10](f10-client-and-environments.md),
[F11](f11-authentication.md), [F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md),
[F14](f14-streaming-and-websockets.md), [F15](f15-file-uploads.md), [F16](f16-errors.md),
[F17](f17-webhooks.md), [F18](f18-escape-hatches.md), [F19](f19-serialisation-and-presence.md)
**Applies:** [P2, P4, P7, P8, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**Status note, 2026-11-07 (M2a harness task 19).** The minimal conformance harness is built: the scenario
format and loader, the scripted localhost server, the TypeScript driver, core's `runConformance`, the `basic`
fixture and the smoke scenario `harness/harness-smoke-1`, run by `test/e2e/m2a-conformance.e2e.spec.ts`
([M2a harness plan](../07-implementation/phase-1/m2a-harness-plan-v1.md)). The acceptance criteria above are
not yet met; they are checked in M2b, when the feature plans' scenarios cover every contract row.

**Status note, 2026-11-07 (M2b task 84, MB-15, D72).** `stainlex conformance --target typescript --runtime
<executable>` runs the conformance driver on another JS runtime; the report names it as `<name> <--version
output>` (the form is UNCONFIRMED). The runner never gates: it records, and a runtime failure is a note here.
Matrix, all 15 scenarios that exist today, run unfiltered:

| Runtime | Passed | Failed | Cause of each failure |
|---|---|---|---|
| Node 22.23.4 | 15/15 | 0 | none |
| Bun 1.2.19 | 15/15 | 0 | none |
| Node 18 | not run | not run | gap until M3 (D72): not installed |
| Deno | not run | not run | gap until M3 (D72): not installed |

Both runs exit `1` and print `UNCOVERED` for ten rows (`client`, `authentication`, `retries`, `timeouts`,
`idempotency`, `pagination`, `streaming`, `uploads`, `errors`, `webhooks`): their scenarios are authored by the
M2b feature tasks, so the row audit is expected red until then. That is not a runtime failure. The driver
compile still uses stainlex's own Node; only the driver run moves to the given executable.

**Status note, 2026-11-07 (M2b task 85).** Acceptance 2, 5 and 6 pass; acceptance 1 is asserted.
- **Acceptance 2** is the scenario `retries/f20-acceptance-2` (`client-core`). It is a `POST`, because the fixture
  sends no idempotency key on a `GET`. It checks three requests, one idempotency key, retry counts `0`, `1`, `2`,
  and backoff gaps of 0.5 s and 1 s.
- **Acceptance 5** is `conformance-runner.acceptance.spec.ts`. `createStainlexCore` takes an optional
  `conformanceDirectories` (`IConformanceDirectories`), defaulting to the package's own folders. The spec runs
  one new scenario, on `basic` in `await` mode, from a temporary scenarios directory with the driver unchanged.
- **Acceptance 6** also asserts that no Error or Fatal is raised beside the Kotlin warning.
- **Acceptance 1.** The e2e entry runs unfiltered and asserts that every contract row has a passing scenario.
  It also checks that every documented item has its own (ten statuses, five handler actions, four query
  formats, two multipart formats, eight pagination kinds). Both stay red until the second M2a merge brings the
  `authentication` and `pagination` rows (protocol tasks 46 and 55).
- The skipped-target undocumented key (OD-40 item 1) was already fixed by `8638c2f`. Its test was re-proved to
  bite.

**Status note, 2026-11-07 (M2b task 87, the proof run).** Run on branch `m2b-lane-c-87`, from `095fd58` and both
M2a merges (`283983c`, `40831a7`), on Node 24.16.0. The final figures are at `e66d194`, which adds the Bun fix below.
- `pnpm harness && pnpm lint && pnpm typecheck && pnpm build`: exit 0. These, the unit run and e2e are the parts of
  `pnpm check`, run one at a time.
- Unit and unit-process (`--maxWorkers=2`): 234 files, 3,106 tests passed (3,105 at `095fd58`, plus the Bun test).
- e2e: 4 files, 144 tests passed. `m2a-conformance` has 122 of them, Task 85's coverage assertions included.
- Parity, unfiltered, so `build.adapted` is included: **39 passed, 3 skipped**. That is M2a's 43/3 less the four
  refusals retired by tasks 69 and 73, and the second M2a merge did not change it. Passed: 19 M0 (with
  `build.adapted`), 6 M1, 3 M2a, 4 M2b, four expected failures (2 M2, 2 M3, `wire.models.list.page-result` among
  them), 2 workspace and 1 adaptations. Skipped: `request-id`, `auth-headers` and `api-headers`, which need the real
  config.
- `python tools/verify-wiki.py`: PASS.
- **Acceptance 1 is met.** `stainlex conformance --target typescript` exits 0 with 117 passed, 0 failed and rows
  covered 12/12. `retries/f20-acceptance-2` and `streaming/f14-acceptance-5` pass.
- The runtime matrix replaces the 15-scenario table above. It never gates.

| Runtime | Passed | Failed | Cause of each failure |
|---|---|---|---|
| Node 24.16.0 (default) | 117/117 | 0 | none |
| Node 22.23.4 | 117/117 | 0 | none, before and after the fix |
| Bun 1.2.19, first run | 112/117 | 5 | see the two causes below |
| Bun 1.2.19, at `e66d194` | 116/117 | 1 | `uploads/f15-acceptance-5`, as below |
| Node 18, Deno | not run | not run | gap until M3 (D72): not installed |

- Four websocket scenarios failed on Bun: `f14-acceptance-5`, `f14-websocket-exchange`, `f14-websocket-header-key`
  and `f14-websocket-no-reconnect-1000`. Bun's built-in `ws` passes the close reason as a string, which a probe
  confirmed, and `decoder.decode` threw. Fixed in the runtime's `internal/ws/node-socket.ts` by `e66d194`, red
  test first. All 20 streaming scenarios then pass on Bun and on Node 24.
- `uploads/f15-acceptance-5`, the 32 MiB download, times out after 60 s on Bun, and also when run alone. Only the
  first 64 KiB chunk reaches `download.bin`. A bare Bun `fetch` with `pipeline` against a server that holds back
  after 1 MiB writes the whole 1 MiB, with or without `content-length`, so the stall is somewhere in the SDK and
  driver path. Its cause is not found, and the fix is not small. Owner: the M3 runtime-matrix work (D72).
- The `internal/oauth.ts` exclusion is on the `tokenUrl` condition (`isClientCredentialsScheme`), as amendment 6
  asks.

**Status note, 2026-11-07 (M2b close, part 2 of task 86).** The index status moves from `specified` to
`in-progress`. Acceptance 1, 2, 5 and 6 pass in the task 87 proof run; the task 87 report records no evidence for
acceptance 3 and 4, so they are not claimed here. Still owed: an enabled target with no writer whose inner
undocumented keys go unreported (owner M3, F20; the skipped-target case of OD-40 is fixed), and the Bun
`uploads/f15-acceptance-5` stall above (owner M3, D72). **Benchmark:** M2b's benchmark (Task 88) is deferred to the
combined M2c run (OD-48), so the "at most 100 refused methods" bound is checked once, on the M2c-era tip. Owners are
in [M2b close: pending work](../05-roadmap/pending-work-m2b-close.md).

**Status note, 2026-11-10 (M3 task 230, [D86](../06-decisions/decision-log-phase-1-m2.md)).** Two changes.
- **No-writer typo (P1).** An enabled target with no writer still raises its one `Config/NotYetHonoured` Warning, and
  its block is now walked: an unknown key inside it, such as `targets.python.optoins`, raises `Config/UndocumentedKey`
  with `Did you mean targets.python.options?`. A documented key inside it raises nothing more, so a valid config such as
  `kotlin-target.yml` gains no Warning. Asserted in `unhonoured-key-report.service.spec.ts`.
- **Acceptance 3 reworded** to "TypeScript in phase 1, each target as its writer lands". It is met for TypeScript by
  the scenario `retries/f20-acceptance-3` (`client-core`, `409` then `200`: two requests, one idempotency key,
  retry counts `0` and `1`, one backoff gap of 0.5 s). The Ruby divergence clause is exercised once the Ruby writer
  lands (F23 and the later target features), so it is not claimed here.
- **Acceptance 4 is re-owned to F23 (phase 2).** The Go timeout default needs the Go writer, which is phase 2; it is
  not claimed in phase 1.

**Status note, 2026-11-10 (M3 task 240, CI run 4; D72, D86): settled, `in-progress` with one open criterion.** CI run 4 (`42812253607`, commit `bd40f833`, ubuntu, all jobs green) printed the runtime matrix (`gates-lane-h/ci4-runtime-matrix.log`, 120 scenarios per runtime): Node 24.22.2 120/120, Node 22.23.4 120/120, Bun 1.4.4 120/120, Node 18.20.8 112/120, Deno 2.9.8 0/120. None is skipped.
- **Acceptance 1, 2, 3 (TypeScript), 5 and 6 are met.** `stainlex conformance --target typescript` passes and the matrix's Node 24 run is 120/120 (CI run 4); the scenarios `retries/f20-acceptance-2` and `-3`, `conformance-runner.acceptance.spec.ts` (5) and the Kotlin warning case (6) are cited in the notes above.
- **Acceptance 4 stays open, owner F23 (phase 2)** ([D86](../06-decisions/decision-log-phase-1-m2.md), task 230). It is the page's `open_in_later_phase` entry.
- **The Bun stall is closed.** `uploads/f15-acceptance-5` passes on Bun 1.4.4; the 60 s stall of the task 87 proof run did not recur (cause never found).
- **The matrix gaps belong to the TypeScript target, [F21](f21-typescript-status.md) acceptance 1 (phase 2),** not to the contract: Node 18 (no global `File` or `WebSocket`, 8 scenarios) and Deno (driver module resolution, all 120). Every contract row passes on Node 24, Node 22 and Bun.
- The "enabled writerless target whose inner typos go unreported" item (owner M3) was built by task 230.

### Update, 2026-11-11: behaviours a writer does not write yet (M4 task 325, ON-25)

A writer may also raise `Unsupported/BehaviourNotWritten` (**Warning**) for a behaviour it leaves out. Two cases exist:
- an artefact its language profile does not provide, which core skips and reports;
- a client behaviour a preview writer always omits, which the writer lists among its inspection warnings.

Each one names the target, the behaviour and the feature and milestone that write it. The target is still written. A
preview writer moves to shipped only with none of these on its acceptance fixtures.


### Update, 2026-11-13: per-target exceptions, five outcomes and divergence selection (M5 task 401)

Stainlex-only conformance growth from the [M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.4 item 3
and decision 6. The Python and Go drivers need it.
- **`targetExceptions`.** A scenario may list `{target, kind, owner, reason}` entries beside `divergences`, with an
  optional `buildVariant`. Without one, the entry holds for every build variant. Go's v1-only refusals use it
  ([Go plan](../07-implementation/phase-2/m5-go-plan-v1.md), correction 4). `kind` is `notApplicable` or `notWritten`.
  - A `notApplicable` scenario is not run. Its fixture is not built for that target when every selected scenario on
    it is `notApplicable`.
  - A `notWritten` scenario's fixture is built. A build the writer refuses with `Unsupported/NotYetWritten` reports
    `notWritten`.
  - If the build succeeds and the scenario passes, the scenario fails with `Conformance/ExceptionNowPasses`
    ([F4](f04-diagnostics.md)), so a stale exception cannot linger.
- **Five outcomes.** Each result carries `outcome`: `pass`, `fail`, `divergence`, `notApplicable` or `notWritten`.
  This replaces `isPassed`.
  - The gate is zero `fail`.
  - A contract row whose every scenario is excepted is listed in the report's `exceptedRows`, not in
    `uncoveredRows`, and does not fail the run.
- **Divergence selection.** A divergence applies when its `target` is the run's target and its `editions` list the
  edition the fixture writes at `targets.<target>.edition`.
  - The edition registry has no per-target default. So when the fixture writes no edition for the target (none of
    the 20 does), the divergence applies only if `editions` lists every registered edition of that target.
  - An applied divergence's `routes` and `timeoutMs` (optional) replace the scenario's routes and the 60 000 ms
    limit, and its `expect` is compared.
  - A pass under a divergence reports `divergence`. This replaces the M2a refusal of any divergence naming the run's
    target.
- **Isolation audit.** At load time, for a fixture with a `notWritten` entry for a target and build variant, every
  scenario on that fixture must carry an entry (of either kind) that holds there. Otherwise loading fails with
  `scenarioInvalid`, naming the fixture, the target and the first scenario without one.

**Note, 2026-11-13 (M5 task 401 fix round, ruling ON-53).** The divergence-selection bullet above is corrected on
two points.
- **Which edition is used.** The update above says the edition registry has no per-target default. That is wrong.
  [F3](f03-editions.md) resolves a target with no edition to that target's oldest registered edition. So a
  divergence is selected when its `editions` list the edition the fixture builds under for the run's target:
  - the fixture's `targets.<target>.edition`, when it writes one;
  - otherwise the target's oldest registered edition.

  The "every registered edition" rule is withdrawn. The top-level `edition:` still never cascades. A target with no
  registered edition and none written selects no divergence.
- **Entries that can never be selected are refused at load (P1).** The loader refuses three cases with
  `scenarioInvalid`:
  - two divergences for one target that share an edition;
  - two target exceptions for one target that hold for one build variant (the same variant, or either one with
    none);
  - a divergence for a target that a variant-less `notApplicable` exception never runs.

  A `notWritten` exception, or one for a single build variant, may sit beside a divergence, because the divergence
  applies once the fixture builds.

### Update, 2026-11-13: driver port v2, the fixture overlay and the variants (M5 task 402)

Stainlex-only conformance growth from the [M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.4 items 1
and 2.
- **The driver port** (`IConformanceDriver`, writer-kit) has four changes:
  - `prepareCommands` replaces the one optional compile command. It is a list, run in order once per fixture build;
    the first that fails ends the build.
  - `runVariants`: each scenario is replayed once per run variant, each on a fresh scripted-server session.
  - `buildVariants`: each `{name, targetOptions}`, and each fixture is built once per variant.
  - `runCommand(directory, runVariant)`.

  TypeScript, Go and Python each have one run variant and one build variant, both `default`. Go's `v1`/`v2` and
  Python's `sync`/`async` come with the tasks that write them. A run command may name a program a prepare command
  built (`ToolchainKind.builtBinary`, ON-11).
- **Command environment.** A command (`IToolCommand`) may carry `env`, a list of `{name, value}`. The check runner,
  the README check, the prepare commands and the driver run each set it over the environment they give the child,
  and under their own per-run variables (a scenario's `client.env` wins).
- **The fixture overlay.** Before a build, the fixture is copied to
  `.fixtures/<target>-<buildVariant>/<fixture>/source/`. The copy's config gains:
  - `targets.<target>.package_name: acme` when it names none;
  - the build variant's options at `targets.<target>.options.<key>`.

  Keys are edited in place. A config the overlay does not change keeps its bytes, so the TypeScript SDKs (down to
  `.stats.yml`) are unchanged. The copy's workspace file names only the target, written to
  `.fixtures/<target>-<buildVariant>/<fixture>/<sdk>/`, where `<sdk>` is the driver's `sdkDirectoryName` (`sdk`, or
  Go's `sdk-go`). The fixtures under `fixtures/` are never written, so the determinism manifest is unchanged. An
  `--isolated` run stages the same way inside its own `run-<suffix>/`.
  - The `output_path`s in the committed `fixtures/*/.stainless/workspace.json` are not read by the conformance run.
    Only a plain `stainlex build` in a fixture, and `tools/hash-build-output.mjs`, follow them. Leave them as they
    are.
- **Result ids.** When a driver has more than one build or run variant, each result id gains
  `@<buildVariant>/<runVariant>`. A single-variant driver's ids are unchanged.
- **Exceptions by build variant.** A `targetExceptions` entry holds for the build variant its fixture is built under.
  The loader refuses a `buildVariant` that the target's driver does not build (`scenarioInvalid`).

**Note, 2026-11-13 (M5 task 402).** This corrects two of the unselectable-entry refusals in the task 401 note above.
Both now read the build variants each target's driver builds.
- **Target exceptions.** An exception is refused when, under every build variant it holds for, an earlier exception
  for the same target already answers. A variant-less exception holds for every variant the driver builds.
  - So `[go v1, go variant-less]` loads, because the variant-less entry holds for `v2`.
  - `[typescript default, typescript variant-less]` is refused, and so is `[go v1, go v2, go variant-less]` once Go
    builds `v1` and `v2`.
- **Divergences.** A divergence is refused only when a `notApplicable` exception answers for its target under every
  build variant. A `notApplicable` exception for `v1` alone leaves the divergence applying under `v2`.

<!-- source: 02-spec/f21-typescript-status.md -->

## TypeScript target status notes

Dated status notes, rulings and fix rounds moved out of [TypeScript target](f21-typescript.md) on 2026-11-10 (M3 task 200) to keep that page under the 400-line budget. Words such as "above" in these notes refer to the main page. Front matter and `stainless_keys` stay on the main page.

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- **Built:** `TypeScriptWriter`, its runtime files, the client, resource and type files, and Prettier
  formatting in-process. The runtime files are written fresh to lithic-node v0.143.0's public surface,
  not copied from it (G20); `src/core/api-promise.ts` is a plain `Promise` subclass until M2 (G23).
- **Parity divergence.** Generated tests import the client from `../../src/index`, not by package name,
  because the writer cannot see `package_name`. Target knowledge that sits in core and artefacts is
  reworked in the first M1 tasks (G47).
- **Pending confirmation.** The generated-file header,
  `// File generated from our OpenAPI spec by stainlex <version>.`, has no cited source and awaits the
  user's confirmation of its wording.

**M1b status** (2026-11-03, task 37, parameters from several locations). A params argument is named
`body` or `query` when every field travels there, as before, and `params` when its fields travel in
more than one place or any of them builds the path. A `params` argument is destructured in the
method (`const { customer_id: customerID, dry_run: dryRun, ...body } = params;`): path fields build
the path, query fields go in `query: { … }` and the rest is the `body`; with no body the rest is the
`query`; a params argument none of whose fields is required is read as `params ?? {}`. The
destructured key is the wire name and its local is the camelCased name the path template uses.
Each field's doc comment starts with `Path param:`, `Query param:` or `Body param:` when the object
mixes locations, followed by the description in the reference SDK
([observed](../03-stainless-reference/typescript-output-observed.md), AN). The SDK model carries no
parameter description yet, so the comment is the prefix alone: that bare form is not observed,
UNCONFIRMED (D38). A params field that would be a reserved word or a name the method already uses
(`params`, `options`, `body`, `query`, a positional parameter, another field's local) as its
destructured local is refused (`Unsupported/NotYetWritten`, owner F21 (M2)), not renamed: how Stainless
renames it is UNCONFIRMED (D38). A cookie parameter is still refused
(`Unsupported/NotYetWritten`, owner F19 (phase 2)). A header parameter is written (task 49).

**M1b status** (2026-11-03, task 43, pagination). Departures from the reference SDK's public
surface (`@anthropic-ai/sdk@0.85.0`), each forced by stainlex's own runtime:
- `<pkg>/core/pagination` holds `AbstractPage`, `PagePromise` and `PageRequestOptions` but not the
  per-scheme page classes, which the reference keeps there. The runtime owns that file (ruling R25),
  so the classes are generated into `src/pagination.ts`, which re-exports `./core/pagination`:
  `<pkg>/pagination` matches the reference's (ruling T43-b).
- `core/pagination.ts` also exports `PageConstructor`, the constructor type of a page class, which
  the reference spells `new (...args: any[]) => PageClass` inline.
- `APIResponseProps`, `sendRequest` and `defaultParseResponse(props)` live in
  `internal/request-options.ts`, where the reference keeps `defaultParseResponse(client, props)` in
  `internal/parse.ts`; stainlex has no `parse.ts` yet.
- A generated page constructor takes `body: unknown` and casts it; `PagePromise` sets
  `Symbol.species` to `Promise`, because the runtime's `APIPromise` is executor-based; `has_next_page`
  is checked in `nextPageRequestOptions()`, so `getNextPage()` raises on the last page (F13 contract 4).

**M1b status** (2026-11-04, task 48). M1b wrote in TypeScript the shapes its plans name (tasks 26–44), bar those its rulings moved to M2:
enums, unions, compositions, params models, index signatures, sub-resource models, naming overrides,
the array suffix, deprecation, target inclusion, parameters from several places, query styles,
presence extensions, whole bodies, authentication, pagination and spec-respecting test values. The
acme M1 fixture's `stainless.yml` builds with no Error, compiles under the SDK's flags and as a
plain-`strict` consumer (ruling R35), and its generated tests pass against Prism (`test/e2e/m1b-real-apis.e2e.spec.ts`). The
Anthropic 0.85.0 parity cases pass (40 passed, 2 skipped; task 45). No unwritable-shape kind is owned
by M1b any more, checked for every kind by `unwritable-shape-owners.constant.spec.ts` (ruling R29).
Task 48 wrote the last one, a declared model whose schema is another model, as a type alias
(UNCONFIRMED, D38, [Q33](../06-decisions/open-questions.md)), and removed the `nonObjectModel` kind. Left for M2: none of acceptance 1–6
is claimed yet; the shapes refused with owner F21 (M2) (`httpMethod`, `unsafeLocalName`,
`intersection`, `hiddenModel`, `excludedModelUsed`, `filePathCollision`, `clientMemberCollision`,
`nestingDepth`); and parameter descriptions after the `Path param:` prefix ([pending work](../05-roadmap/pending-work.md) §2).

**M1b close, review** (2026-11-04, task 48 fix round 1). A type alias cycle between declared models
(`type A = B; type B = A | null`, TS2456) is refused as `aliasCycle`, owner F21 (M2), name to confirm.
The lone-`allOf` alias form waits on the user's choice ([Q33](../06-decisions/open-questions.md)).

**Ruling 2026-11-05** (M1b names page, [D57](../06-decisions/decision-log-phase-1.md)). The kind
`unsafeLocalName` is split: it keeps a reserved or already used local name, and the new
`duplicateParamsField` takes two params fields of one name. Both are owned by F21 (M2), so the list of
F21 (M2) shapes above gains `duplicateParamsField`. In the second split the same day, `intersection`
keeps `allOf` parts that declare one property with different types, and the new
`indexSignatureConflict` takes a property or signature that does not fit a composed model's index
signature, and extra properties beside a part no object can merge. It is owned by F21 (M2), so the
list also gains `indexSignatureConflict`.

**2026-11-05 (D2, T2 and T3): request types.** Two changes to the TypeScript public surface (P2), both
from the SDK model:
- A params type, and the inline types nested in a request body, leave out a property marked `readOnly`
  in an inline `allOf` entry beside its `$ref`, as [F19](f19-serialisation-and-presence.md) rule 7 says;
  before, such a field was a required member (`id: string & string`). A `readOnly` reached only through
  a `$ref`'s target does not remove the field (ruling 2026-11-05, fix round 1). See the F19 note of the
  same date.
- A property a `required` names is now required (`?` dropped) when the `required` sits beside a lone
  `allOf` entry, beside a `oneOf` or `anyOf` (on every object variant, or the one entry it collapses
  to), or in a `$ref`'d `allOf` entry while another entry declares the property. A `required` name no
  entry declares adds no property (ruling 2026-11-05). Both readings are stainlex's own, UNCONFIRMED
  against Stainless. When the entry or a variant is a declared model or a shared type (normalizer V2),
  its type is unchanged: a use is written `Model`, and a declared model that is such an `allOf` stays
  D56's alias `type X = Model` (`| null` when nullable). Only the test value requires the names of it
  (fix rounds 1 and 2, I4 and N1).

**2026-11-06 (D5, T12 and T13): `Accept` and empty JSON bodies.** Both rules are stainlex's own,
UNCONFIRMED against Stainless.
- **`Accept` (T12).** A method whose success media type is not `application/json` in essence, such as
  `application/scim+json`, sends that media type, as the spec writes it, in `Accept`. It is merged under
  the caller's headers with `buildHeaders`, as the 40-R2 `Accept: '*/*'` is, on plain and paginated
  calls alike. Before, it sent the runtime default `application/json`, which a mock serving only
  `application/scim+json` refused with 406 (benchmark: "Unable to find content for application/json").
  The 40-R2 case still sends `*/*`. The `Content-Type` of such a body is still `application/json`,
  which Prism accepts.
- **Empty JSON body (T13).** The runtime's `parseResponse` resolves a JSON response to `undefined` when
  its `content-length` is `0` or its body is empty, instead of failing in `response.json()`. The exact
  code of Stainless's published runtime is UNCONFIRMED.

**Status note, 2026-11-06 (M2a step 0, D61).** The runtime reference is now **`@anthropic-ai/sdk` 0.85.0**,
not lithic-node v0.143.0, at three places on this page: the package layout ("matching lithic-node at v0.143.0"),
acceptance 3 (the structural checklist against lithic-node v0.143.0 and anthropic-sdk-typescript) and the M0
status line ("written fresh to lithic-node v0.143.0's public surface"). The layout and the checklist are read
against Anthropic 0.85.0; the M0 status line records what M0 did and stays as written. Evidence:
[TypeScript output observed](../03-stainless-reference/typescript-output-observed.md#m2a-runtime-evidence-2026-11-06).

**Status note, 2026-11-07 (M2b task 84, MB-15, D72).** The TypeScript runtime and driver were run on Node
22.23.4 and Bun 1.2.19 through `stainlex conformance --runtime`: **15/15 scenarios passed on each**, with no
failure and so no runtime fix needed. Node 18 and Deno are gaps until M3 (D72). The runtime-by-scenario record
is on [F20](f20-target-contract.md); the matrix covers only the scenarios that exist now (`escapeHatches`,
`harness`, `serialisation`), and it widens as the M2b feature tasks add the other rows.

**Status note, 2026-11-07 (M2c task 103, acceptance 5).** `targets.node` is read as `targets.typescript`.
Config validation renames the block after the schema passes and raises `Migration/DeprecatedTarget`
(Warning) at `targets.node`. When `targets.typescript` is also set, the same code is raised as a Fatal at
`targets.node`, nothing is renamed, and the run stops before the SDK model. `targets.node` and
`targets.node.package_name` are honoured. The block's other keys keep their owners' findings, judged as
their `targets.typescript` twins': `publish.npm` stays F39's and `options.mcp_server` stays F31's. The
unhonoured-key report reads the `node` name as `typescript` through `nodeTargetSynonyms`, which moved from
sdk-model into config. `targets.node.options.browser.state` moves to task 117 with the browser guard
(controller amendment 2).

The block's `edition` is not carried over. `node.2025-10-08` is not a `typescript` edition, so the target
resolves to the oldest `typescript` edition. Whether Stainless's `node` target built anything different is
UNCONFIRMED ([compatibility mode §5](../04-migration/compatibility-mode.md)). `test/e2e/m2-typescript-target.e2e.spec.ts`
builds the acme M1 fixture under each name. Every file is byte-identical except one line: the `.stats.yml`
`config_hash`, which hashes the config file's own bytes (D24).

**Status note, 2026-11-07 (M2c task 104, M2-Q34).** A missing `package_name` is now a config error, not a
shape the target cannot write. The schema requires `targets.node.package_name` unless the target is
skipped, as it already did for `targets.typescript`. The finding is `Config/SchemaViolation` (Error) with
key path `targets.node.package_name`, located at the `targets.node` line. The `noPackageName` unwritable-shape
kind and its F34 owner entry are deleted. Writers are picked only from the config's enabled targets, so no
config without `targets.typescript` or `targets.node` writes TypeScript (conformance builds from its own
`stainless.yml` too). Two guards stay as internal faults: the artefacts' `MissingPackageNameException`
and the endpoint test file's `UnwritableSdkModelException`, because no user input reaches either one.

**Status note, 2026-11-07 (M2c task 103, fix).** A `targets.node.edition` is still not carried over, but
it is no longer dropped silently (P1). The `Migration/DeprecatedTarget` Warning names the value, for
example "…read as targets.typescript, without its edition node.2025-10-08", and the fix asks the user
to delete it. The edition mapping itself stays UNCONFIRMED.
**Status note, 2026-11-07 (M2b task 87, MB-15, D72).** The matrix was rerun with all 117 scenarios and all 12
rows covered. Node 22.23.4 passed 117/117. Bun 1.2.19 passed 112/117 at first: Bun's built-in `ws` passes a
close reason as a string, so four websocket scenarios failed. `e66d194` fixed that in `internal/ws/node-socket.ts`
and Bun then passed 116/117. The one left, `uploads/f15-acceptance-5`, is a 32 MiB streamed download that stalls
after its first 64 KiB on Bun. Its cause is not found; owner: the M3 runtime-matrix work (D72). Node 18 and Deno
are gaps until M3. The full table is on [F20](f20-target-contract.md).

**Status note, 2026-11-07 (M2c task 117, acceptance 6; M2-Q26, TS-9).** The browser guard is built.
- `targets.typescript.options.browser.state`, `.message` and `.headers` are honoured, and so is
  `targets.node.options.browser.state`, through its `targets.typescript` twin once the node target is renamed
  (task 103). The SDK model holds them as `IClientModel.browser`. Unset is `disallow` (M2-Q26).
- `disallow` writes a private `#assertBrowserAllowed()` that the constructor calls; in a browser-like
  environment it throws `<Client>Error` with `message`, or stainlex's own text naming the risk (UNCONFIRMED:
  Stainless's default text is not known, and the reference SDK's is not copied). `dangerous_allow` adds the
  `dangerouslyAllowBrowser` option, and the check passes when it is `true`; the option is read from `opts`, so a
  `withOptions` copy keeps it. `allow` writes no check, no option and no import.
- Browser-like means a `window` holding a `document`, and a `navigator`, read on every call by the runtime's
  `isRunningInBrowser` (`internal/detect-platform.ts`). Node 21+'s `navigator` alone, and Deno 1's `window`
  without a `document`, are not browser-like.
- `headers` are sent only from a browser-like environment, as one spread after the platform headers in the
  client's own group, whatever `omit_stainless_headers` says. A default header or header option of the same
  name, written after it, wins (OD-24; UNCONFIRMED). A value that is not a string is `Config/NotYetHonoured`.
- Where `dangerouslyAllowBrowser` sits in `ClientOptions` is UNCONFIRMED: it follows the per-SDK options and
  `baseURL`, while the reference SDK declares it after `defaultQuery`.
- Proof: scenarios `client/f21-acceptance-6` (fixture `browser`) and `client/f21-browser-dangerous-allow`
  (fixture `browser-dangerous-allow`, name UNCONFIRMED), through the harness extension `client.browserLike`;
  and `browser-guard.acceptance.spec.ts`. The Anthropic parity config states `dangerous_allow`.

**Status note, 2026-11-07 (M2c task 120, acceptance 1; D72, TS-13).** The runtime matrix was rerun on task 105's
dual ESM/CommonJS build, through `stainlex conformance --target typescript --runtime <executable>`, one runtime
at a time. The suite now holds 119 scenarios (117 at M2b task 87; M2c added two). Nothing was installed or fetched.
`f21-acceptance-1` in `test/e2e/m2-typescript-target.e2e.spec.ts` records one entry per runtime, a gap when it is
absent, and asserts only that Node 24 (the runtime stainlex runs on) fails nothing (D64).

| Runtime | Passed | Failed | Cause |
|---|---|---|---|
| Node 24.16.0 (default) | 119 | 0 | none |
| Node 22.23.4 (nvm) | 119 | 0 | none |
| Bun | not run | not run | gap: not on `PATH`; M2b's 1.2.19 install is gone from this machine |
| Deno | not run | not run | gap: not on `PATH` |
| Node 18 | not run | not run | gap, as before |

No scenario regressed against the CommonJS-only build: Node 22 held 117/117 and now holds 119/119. The Bun
`uploads/f15-acceptance-5` stall (32 MiB download, owner M3) cannot be re-measured here, so it stays open. Bun,
Deno and Node 18 are held for M3's Linux CI (D72). No core change was made: the driver's compile step
was not extended to offer the ESM build, because no runtime that needs it (Deno) was present.

Flake note, same date: an earlier run of the same matrix, taken while other lanes loaded the machine, failed
3 scenarios on Node 24 (`f18-acceptance-1`, `f18-acceptance-4`, `harness-smoke-1`) and 1 on Node 22
(`f19-acceptance-1-b`). All four pass when rerun alone and the full matrix then passed 119/119 on both, so the
cause is load, not the dual build. The failure text was not captured on that run; the record now keeps it.

**Fix round 1, 2026-11-07 (M2c task 120).** The matrix code moved to `test/e2e/e2e-runtime-matrix.ts`. The rules:
- A timeout, an exit other than `0` or `1`, or output that is not a conformance result, on Node 22, Bun or Deno,
  is recorded as that runtime's `error` and never thrown, so it cannot fail the Node 24 gate (D64). Each full
  run has a 600 s ceiling (it was 240 s).
- The gate is Node of the running major alone, and it asserts an empty `failures` list, so the failure text shows
  in the message. A Node scenario that fails the first pass is rerun once on its own through `--scenario`. If it
  then passes, it is recorded as `flaky` with the first failure's text and does not fail the gate. If it fails
  again, the gate fails.
- Each run writes `matrix.json` to its own `mkdtemp` directory, `test/e2e/.tmp/m2-typescript-target/f21-acceptance-1-<random>/`,
  and the test prints the path. The directory is kept (git-ignored scratch) because the record is the run's evidence.
- Node 22 is found only through nvm-windows (`NVM_HOME` or `%LOCALAPPDATA%` + a backslash + `nvm`), so on Linux it
  is a recorded gap until M3 gives it a lookup.

**2026-11-08 (M2c task 116, status note): the "F21 (M2)" kinds are re-owned to phase 2.** M2 closes with these
shapes still refused as `Unsupported/NotYetWritten`; no source shows what Stainless writes for any of them, so
each keeps its refusal (P1) and waits for F21 in phase 2. Each is UNCONFIRMED (D38). Where a line above says
"owner F21 (M2)", read "F21 (phase 2)":
- `httpMethod`: a verb the client has no helper for.
- `unsafeLocalName`: a params field or argument with a reserved or reused local name (the `body` collision is
  separate and is written).
- `duplicateParamsField`: two params fields of one name that no rename separates (a query and a body field of
  one name are keyed apart already, TS-3).
- `intersection`: `allOf` parts that declare one property with different types.
- `indexSignatureConflict`: an index signature no widening satisfies. Cloudflare's 9 findings over 6
  cloudforce-one tag-category methods all reach `cloudforce-one-events_FieldDefinition.element`, an object with
  `additionalProperties: true` beside an `allOf` of its own recursive `$ref`. The pinned read (6dbe1fc4) holds no
  cloudforce-one resource, so no reference form exists to copy (OD-60).
- `aliasCycle`, `hiddenModel`, `excludedModelUsed`, `filePathCollision`, `clientMemberCollision`, `nestingDepth`:
  the layout and naming shapes TS-4 lists.
- `fileInDeclaredModel` goes to F15 (phase 2): typing the file as `Uploadable` inside a declared model was not
  attempted, and no source shows how Stainless writes a declared model that holds an upload.
- Name collisions: `Errors`, `JSONLDecoder` and `Stream` join the reserved type names, so a nested type never
  takes one, and a model or top-level resource named `Errors`, `JSONLDecoder`, `Stream` or `VERSION` is refused as
  `clientMemberCollision`, because the client file imports each of those names.
- A union that loses every variant to the `typescript` target is no longer refused: its holder (a property, a
  body field or a union variant) is omitted from the written model like an excluded member
  (`MemberExclusionService`). The kind `emptyUnion` is deleted. No observed instance exists.

**2026-11-08 (M2c task 116 fix round 1, OD-72): empty unions are omitted where a holder can be omitted, refused where not.**
This corrects the 2026-11-08 task 116 note above, which said the kind `emptyUnion` was deleted.
- A property, body field, parameter or union variant whose union loses every variant to `typescript`, or a list of
  such unions, is omitted from the written model, as an excluded member is.
- Where nothing can be omitted (a response type, `additionalProperties`, an unmerged part, or a declared model that is
  a union), the shape is refused as `Unsupported/NotYetWritten` of kind `emptyUnion`, owner F21 (phase 2), and is
  never written as an empty or stray `|` type (P1). No source shows what Stainless writes there (UNCONFIRMED, D38).
- A model or top-level resource named `Errors`, `JSONLDecoder`, `Stream` or `VERSION` is refused as
  `clientMemberCollision` with the text "collides with a runtime export of the SDK". It is refused wherever it is
  declared, whether or not that layout imports the name: conservative, UNCONFIRMED.

**M2c status (2026-11-08).** Branch `m2c-typescript`; the notes above for tasks 103, 104, 116, 117 and 120 are not repeated. Hashes are lane commits (the ledger `m2c-typescript-plan-v1/progress.md` gives merges; `task-NNN-report` is under `.superpowers/sdd/m2c-typescript-plan-tasks-*-v1/`).
- **Built.** Evidence rows and the Anthropic compile case (tasks 100, 101; OD-45, `1f7140c5`, `2d15160d`); packaging, `packageManager` and `MIGRATION.md` (105 to 107; `ec61fa5b`, `4c53dbfa`, `3314a183`, `b316d254`); `ModelWireUse` (108; OD-54, `07de5248`); `<Name>Param` variants (109; OD-58, `f16cc8fd`, merged `a6e930d9`), their index re-exports, nested namespaces and alias form (110; OD-64, `67992ff6`, merged `179b7ae2`); whole-body params (111; OD-55); `query_<name>` and `body_<name>` keys (112; OD-66, `de5f0724`, CF refusals 26 to 23); parameter descriptions as `<Location> param: <description>`, bare `<Location> param` without one (114; OD-67, OD-71, `25222189`); root exports and the client namespace, `Logger` and `LogLevel` from `client.ts` only (118, 119; OD-56, `ebe63e5b`).
- **Compile case at zero errors (task 135; OD-59).** 27 errors to 0 over 9 files, now must-pass (parity 49 passed, 3 skipped); `path` request option, `internal/builtin-types`, and a header the client always sends is left out of params (`c910a330`). Excluded: `MessageStream`, `BetaMessageStream` (TS-1), `completions` (OD-51.1).
- **Acceptance.** 1 partly met (Bun, Deno, Node 18 are M3 gaps, D72); 2 met (`f21-acceptance-2`); 3 and 4 not in M2c (M3, task-140-brief); 5 met (`m2-typescript-target`); 6 met (`client/f21-acceptance-6`). Proof run and benchmark: [parity gate plan](../07-implementation/phase-1/parity-gate-plan-v1.md) §15 and [M1b benchmark page](../07-implementation/phase-1/m1b-benchmark-v1.md).
- **UNCONFIRMED** (stainlex's own readings): the `node` target and edition mapping (103); the browser guard's message and placement (117); `tsc-multi`, `dist-deno`, `fix-index-exports` (105); `$client` types in the client namespace (118); task 111's forms; task 108's walk rules; task 112's wire form, where Cloudflare sends the prefixed body field and stainlex sends the plain name (OD-66); OD-59's client-managed header; the Cloudflare `tag_category` cause (OD-60).
- **Re-owned.** OD-60 (113) and task 116's kinds are above; OD-62 (139a, `08e048be`) names no F21 kind. **Open:** acceptance 3 and 4, `enable_treeshaking`, the deprecated-parameter form (OD-69), NDJSON bodies (task-140-brief); Bun, Deno, Node 18 and the Bun `uploads/f15-acceptance-5` stall (D72); a header sent by an auth scheme (`x-api-key`) stays a params field until the parity config has an auth block (OD-59 follow-up, M3); names awaiting the user: `ModelWireUseService`, `wireUse`, `toParamVariant`, `isPropertyWritten`, `resolveFieldScope`, `findModel`, `paramVariantTypeNameClash` (OD-58), `ParamsFieldNamingService`, `TestValueListService`; `client-file.service.ts` is at 297 of 300 lines (task-118-report).

**Status note, 2026-11-10 (M3 task 223b; OM-10, OM-12).** The runtime follows the published 0.85.0 shape in more places (TypeScript output observed (continued), AN-M3 1–9): `static toFile` on the client, `FilePropertyBag`, the `BunFile` upload type, `RequestOptions#method`, the inline request shapes, five new `internal/` modules (the utils barrel, `bytes`, `path`, `stream-utils` and `shim-types`), and an always-written `resources/top-level.ts`.
This is a **type-only break for an SDK generated at M2 when it is regenerated**: the runtime no longer exports `ParseResponse`, `APIResponseWithData`, `FinalizedRequest`, `RequestTarget` or `FileOptions`, and the `APIUserAbortError` and `APIConnectionTimeoutError` constructors take `{ message?: string }`, which under `exactOptionalPropertyTypes` no longer accepts an explicit `undefined`. Both match the reference SDK, and no runtime behaviour changes. The `path` tag ships but resources keep `encodeURIComponent`; switching is owned by F21 (phase 2), per OM-12.

**Status note, 2026-11-10 (M3 task 223d; OM-10 to OM-12, D86): acceptance 3 met, acceptance 4 re-owned.**
- **Acceptance 3's structural checklist holds** against `@anthropic-ai/sdk` 0.85.0 (the runtime reference since
  D61): all six rows hold (layout, client, error classes, paging, raw response, per-call options).
  `surface.check-2-diff` passes with 0 *fix* rows in 1706 classed differences (1021 config input, 685 phase 2;
  ruling OM-13 re-owned five rows, and its amendment had the page nullability fixed), so it is due at M2 and must
  pass. The record is the
  [M3 parity report](../07-implementation/phase-1/m3-parity-report-v1.md).
- **Acceptance 4** ("the last Stainless build of a migrated SDK") is re-owned to phase 2 with `stainlex adopt`,
  as D86 decided. Anthropic's package against a derived config is not a migration. The extractor, diff,
  classifier and cases built in M3 are what phase 2 runs against a migrated SDK.
- **Writer change, OM-13 amendment (fix round).** A page response field takes `| null` only when its fragment is
  nullable, or when the scheme does not mark it `required` (the page class stores an absent value as `null` and
  implements the interface). Before this, every response field was written nullable, so a required `has_more`
  read `boolean | null`. A regenerated SDK whose scheme marks a field `required` gets a narrower type.
- **Writer change, integration of tasks 223a and 223c.** A parent resource's namespace leaves a child's
  dual-mode `<Base>Base` out of its re-exports, as the reference's `Beta` namespace does
  (`resources/beta/beta.d.ts`).
- **Inherited by F21 (phase 2):** the error `type` field, the per-endpoint base URL, the typed forms, the runtime's
  own members, the page runtime departures (M1b task 43), the nullable-model alias and `InputSchema#required`
  (OM-13), two namespace omissions and the free-form object. The report's §7 has the rows.

**Status note, 2026-11-10 (M3 task 240, CI run 4; [D72](../06-decisions/decision-log-phase-1-m2.md), D86): the runtime matrix is recorded; `in-progress`, with the open criteria owned by phase 2.** CI run 4 (`42812253607`, commit `bd40f833`, ubuntu, all jobs green) printed the runtime matrix (`gates-lane-h/ci4-runtime-matrix.log`, 120 scenarios per runtime): Node 24.22.2 120/120, Node 22.23.4 120/120, Bun 1.4.4 120/120, Node 18.20.8 112/120, Deno 2.9.8 0/120. None is skipped.
- **Acceptance 1 is met on Node 24, Node 22 and Bun,** which pass all 120. The Bun `uploads/f15-acceptance-5` stall did not recur on Bun 1.4.4; its cause was never found.
- **Node 18 gap, 8 of 120, owner phase 2 (F21).** The 8 failures are `f15-acceptance-1`, `-2`, `-3`, `-4`, `f15-binary-body` and `f15-nested-object` (no global `File`: `File is not defined`, or the runtime's typed error "Uploading files needs the global `File` class, which this runtime does not have. On Node.js, use version 20 or later.") and `f14-websocket-browser-exchange` and `f14-websocket-browser-reconnect` (no global `WebSocket`: no connection is recorded and the close code is 1006). Every other Node 18 scenario passes. The global `File` arrives in Node 20 and the global `WebSocket` in Node 22, and the runtime's own message tells Node 18 users to use Node 20 or later. Phase 2 either adds a fallback for both or raises the declared floor to Node 20 and drops Node 18 from the criterion (the user's call).
- **Deno gap, 120 of 120, owner phase 2 (F21).** Deno fails every scenario before any SDK code runs: the compiled CommonJS driver exits 1 from `Module._resolveFilename` (`node:module`) at `build/conformance/src/driver.js:38:23`, a `require` of a module it cannot resolve. By import order that line is `require("./call-runner")`, but the log keeps only a capped tail of the driver output, so the module name and the reason are UNCONFIRMED. It is a driver or module-resolution gap, not an SDK result.
- **Acceptance 2, 3, 5 and 6 are met:** `f21-acceptance-2`; the six checklist rows and `surface.check-2-diff` (task 223d); `m2-typescript-target`; `client/f21-acceptance-6`.
- **Acceptance 4** is re-owned to phase 2 with `stainlex adopt` (F46), D86.
- **Page status.** Acceptance 1 is not met on two of its four runtimes and acceptance 4 is phase 2, so the page stays `in-progress` and lists both under `open_in_later_phase`, with `options.enable_treeshaking` (accepted, no writer; owned by phase 2, settled by D96) and NDJSON request bodies (D86). The deprecated-parameter form (OD-69) is built: the params type tags a deprecated parameter `@deprecated` (task 115); how Stainless marks it stays UNCONFIRMED.

**Status note, 2026-11-10 (M5c task 499, local run on Windows; [D72](../06-decisions/decision-log-phase-1-m2.md), D96): the runtime matrix after the Deno fix; `in-progress`.** `m2-typescript-target` `f21-acceptance-1` ran 120 scenarios per runtime:

| Runtime | Passed | Failed | Cause |
|---|---|---|---|
| Node 24.22.2 | 120 | 0 | none |
| Node 22.23.4 | 120 | 0 | none |
| Node 20.19.5 | 118 | 2 | `f14-websocket-browser-exchange` and `-reconnect`: Node 20 has no global `WebSocket` (added in Node 22), so no connection is recorded. The global `File` exists, so every upload scenario passes. Expected at the D96 floor |
| Deno 2.9.8 | 119 | 1 | `f14-websocket-browser-reconnect`: one request recorded of two, `closeCode` 0 and `reconnects` 0. Deterministic over three solo reruns; cause not found, UNCONFIRMED |
| Bun | not run | not run | gap: not installed locally; CI run 4 recorded Bun 1.4.4 at 120 of 120 |
| Node 18 | not run | not run | documented gap: no global `File` or `WebSocket`, 8 scenarios (CI run 4: 112 of 120); outside the D96 floor |

- **The Deno failure was never module resolution.** Run solo, a bare `deno driver.js` has no permissions, so the driver's first `require("./call-runner")` is refused with `NotCapable` (read access) from inside `Module._resolveFilename`, which CI's capped output tail showed as a resolution failure. The core driver runner now starts Deno as `deno run` with scoped permissions, computed from the run request (`resolveRuntimeLaunchArguments`): read on the fixture root, write on the run's own folder, net on the scripted server's host and port, and env. The 119 of 120 above was rerun on this scoped set and is unchanged. Node and Bun are unchanged. Specs: `runtime-launch-arguments.constant.spec.ts` and `child-process.driver-runner.spec.ts`.
- **Page status.** Acceptance 1's open part is now the Node 20 `WebSocket` pair (a runtime fact below the Node 22 line), the Deno reconnect scenario, and a Bun confirmation on the Node 20 floor; the entry under `open_in_later_phase` says so.

**Status note, 2026-11-11 (M5c task 495; M4 task 308 verdicts, R4 §6): the four runtime rows are built.** `runtime-typed-forms` (20), `page-runtime-departures` (6), `runtime-own-members` (5) and `per-endpoint-base-url` (3) close, and so does `request-options-own-keys` (1), whose condition no longer holds: the TypeScript parity list falls from 1666 to 1631 rows (0 fix, 1024 config input, 607 phase 2; 1666 is the list after task 493's 40 naming rows left it, from 1706 at task 495's start). Evidence: AN `43686025`, LI `a443d3c3` and OA v7.0.0 `cf810ed5`, all before Castiron; the files are written fresh.
- **Typed forms.** `APIError`'s `TError`, `APIError.generate` and `makeStatusError` take `Object`; `then` and `catch` take `reason: any`; `getAPIList` takes `new (...args: any[]) => PageClass`. The runtime's ESLint block turns off `no-explicit-any` and `no-wrapper-object-types` for these published signatures and nothing else: every `no-unsafe-*` rule stays on, and no `eslint-disable` is written. `makeStatusError`'s call site asserts `Object` for a body that is not JSON (`undefined`), as the reference's `any` hides.
- **Page runtime.** A page class takes its response interface as the body (`core/pagination.ts:148,230,295`), and the `PageConstructor` alias is gone: `requestAPIList` and `PagePromise` spell `new (...args: ConstructorParameters<typeof AbstractPage>) => PageClass`, through a `Pagination` namespace import. The client file imports `Pagination` from `./pagination` with page schemes and from `./core/pagination` without, so either has `AbstractPage`. A typed page class does not fit that constructor type, so a non-GET list now goes through `getAPIList(path, Page, { body, method: 'post', ...options })`, not `requestAPIList(Page, { method, path, ... })`: the call and the entry order are OA `cf810ed5` `resources/vector-stores/vector-stores.ts:113-118`; the place of `method` relative to a method's request defaults (`timeout`, `maxRetries`) is UNCONFIRMED. A top-level array page takes `Array<Item>`: no pinned SDK shows one, UNCONFIRMED.
- **Own members.** `[Symbol.species]` is not written (absent from every SDK; `then`, `catch` and `finally` are overridden, so nothing needs it). `defaultQuery()` returns `Record<string, string | undefined> | undefined`, with a query option sent as `option?.toString()`, as a header option is. `RequestOptions#__security` and `SecurityRequirement` are written only into an SDK that sends the option: per-endpoint security, an OAuth2 client-credentials scheme, or a WebSocket (`isSecuritySelectionWritten`, `ClientBaseTemplateService.fillRequestOptions`), so the Anthropic output has the reference's `RequestOptions`.
- **Per-endpoint base URL.** `RequestOptions#defaultBaseURL` and `buildURL(path, query, defaultBaseURL?)` are written. The call's URL replaces the client's unless the base URL is not the selected environment's: `this.baseURL !== environments[this._options.environment ?? '<first environment>']`, the form LI `a443d3c3` `client.ts:607-609` has for its one `production` environment (the `slot baseUrlOverridden`). A client with no environments is always overridden, and with server variables the environment's URL is unfilled so the base URL never equals it: both UNCONFIRMED, no pinned SDK has them with `defaultBaseURL`. No generated method passes `defaultBaseURL`, and the config trigger (`servers`) stays refused.

**Status note, 2026-11-12 (M5c task 507, M4 task 490 verdict): `options.enable_treeshaking` is built.** The row leaves `open_in_later_phase`. Evidence: the believe-typescript pins `253f2634` (before) and `e335bef3` (after the bot commit "enable tree shaking"), read from the hash-checked reference cache (D97); `src/tree-shakable.ts` is the same 102 lines in cloudflare `ce6485a4`, together `77acf0e5`, beeper `981b2579` and hubspot `4a7b39c0` (admission clause (a), banner and bot authorship). Every citation is `path:line@e335bef`. Off, or `false`, the output is what it was before the option, except one added function: the determinism manifest of all 24 fixtures differs before and after the task in `src/internal/utils/values.ts` alone, which gains `hasOwn` (see Runtime). Before that change the manifest was identical.
- **Resource classes.** `class Characters` becomes `BaseCharacters`, whose first member is `static override readonly _key: readonly ['characters'] = Object.freeze(['characters'] as const);` (`resources/characters.ts:13-15`), then `export class Characters extends BaseCharacters {}` (`:121-124`). Both carry the resource's doc comment. The sub-resource properties move to the subclass (`teams/teams.ts:23-24,143-148`: `Teams extends BaseTeams { logo = new LogoAPI.Logo(this._client) }`), so `BaseTeams` has none. `_key` is the client property path, camel-cased (`['teamMembers']`, `team-members.ts:15`; `['teams', 'logo']`, `teams/logo.ts:15`). The parent assigns the base class after the class (`Teams.BaseLogo = BaseLogo;`, `teams.ts:446`) and re-exports it from its namespace. Stainlex's namespace uses `export import` aliases (OD-56) where the reference uses `export { Logo as Logo, BaseLogo as BaseLogo }`, so the base class is added in stainlex's own form. Each `index.ts` export gains `BaseX` right after `X` (`resources/index.ts`, `teams/index.ts`).
- **Client.** `Base<Client>` and `<Client> extends Base<Client>` already existed (D62, D71). Under the option the statics (`static Acme = this;` and the error classes) leave the base and sit first in the subclass (`client.ts:875-882`), and so do the resource properties already there; `DEFAULT_TIMEOUT` stays on the base. `src/index.ts` already exported `Base<Client>`. The brief and the first plan read this as "the statics move"; the diff shows the properties were already on the subclass, so only the statics move.
- **Runtime.** `core/resource.ts` gains `static readonly _key: readonly string[] = []` only under the option (a block slot, so the file is unchanged otherwise), and a new runtime file `src/tree-shakable.ts` ships only under it (`RuntimeFilesService` decides, as for the WebSocket and OAuth files): `createClient({ resources })` and `Partial<Client>` (`tree-shakable.ts:1-102`). It is written fresh (G20) with the control flow of `tree-shakable.ts:36-48@e335bef` and carries no provenance comment, because the file ships into customer SDKs: the evidence is here. Admission clause (a): the same 102 lines, apart from the client name, are in cloudflare `ce6485a4`, together `77acf0e5`, beeper `981b2579`, hubspot `4a7b39c0` and believe `e335bef3`. The runtime's `internal/utils/values.ts` gains `hasOwn` (`values.ts:32-34@e335bef`; it is in the pre-option believe tree too, `253f2634`, so this adds one function to every SDK's `values.ts` and moves the determinism manifest by that file alone). Departures: `.at(-1)!` is `const [name = ''] = _key.slice(-1)` (the SDK `lib` is ES2020 and the lint forbids `!`), which differs from the source only for a resource class with no `_key`; the constraint `MaybeResource` (a recursive index signature) is `object`, which the repository's lint allows; the doc comment has no `@example`, because a runtime file cannot name the package. The signature uses a `const` type parameter, which needs TypeScript 5.0 (the SDK's devDependency is `^5.7.3`).
- **Tests.** A resource's test file runs twice, against the full client and against `createClient({ resources: [BaseX] })`, the second titled `resource <name> (tree shakable, base)` (`tests/api-resources/characters.test.ts:1-19,146-157`). The imports use the package name with a subpath (`<pkg>/resources/characters`, `<pkg>/tree-shakable`), as stainlex's other generated tests import the client (G47-I3). A sub-resource's test types its client `Partial<Client><{ teams: { logo: BaseLogo } }>`, derived from `createClient`'s `FromDeepEntry` (`tree-shakable.ts:67-80`); no pinned test shows one, UNCONFIRMED. The client's own methods (`top-level.test.ts`) test no resource and are not doubled, UNCONFIRMED.
- **README.** A `### Tree shaking` section comes first under Advanced usage (`README.md:199-275`), in stainlex's own words: `createClient` with the first top-level resource (full class) and the first sub-resource (base class), both read from the SDK model. A call is shown only when the `default` README example calls the first resource; the reference shows a call built from its own method example, which stainlex has no source for. The section is only written for a target whose language profile names base classes (`ILanguageProfile.toBaseClassName`).
- **Corrections to the reference.** [TypeScript target](../03-stainless-reference/targets/typescript.md) said the entry point exports `createClient(...).withResources({...})`; the pinned source has no `withResources`: the call is `createClient({ ...clientOptions, resources: [Characters, BaseLogo] })` (`tree-shakable.ts:29-31`, `README.md:204-211`), and the output is typed from `_key`.
- **Refused.** A resource, or a declared model, whose name is `Base` plus another resource's class name is `Unsupported/NotYetWritten` (kind `clientMemberCollision`, owner F21 (phase 2)), because the resource index and the client namespace would export it twice. The brief named `Name/Collision`, but that code is Stainless's, warning-only and owned by F7 (`stainless-diagnostics.constant.ts:80`), so it cannot refuse a build. What Stainless does is UNCONFIRMED; no source shows it.
- **Not written, UNCONFIRMED.** `tsc-multi.json` gains `"pureClassAssignment": true` in both targets (`tsc-multi.json:6-13@e335bef`, absent at `253f2634`), which makes the build mark `Teams.BaseLogo = BaseLogo` style assignments pure. Stainlex's build is `tsc` plus a post-process script (a spec asserts no `tsc-multi`), so no file reads it, and writing one would be dead output. Without the marks a bundler keeps those assignments, so it drops fewer sub-resources than a Stainless SDK does; the base classes themselves still tree-shake. Owner: phase 3, with the build scripts. `package.json` is unchanged in the reference because its `exports` has `./*`; stainlex enumerates its `exports` from the written paths, so `./tree-shakable` appears with the option and not without.

**Ruling, 2026-11-13 (M5c task 507, fix round 1): `hasOwn` stays in the runtime `values.ts` unconditionally.** Stainless ships it with the option off too (`values.ts:32-34@e335bef`, also in `253f2634`), and the runtime follows the published shape, so no template slot guards it. The TypeScript determinism manifest (`tools/hash-build-output.mjs`, 24 fixtures) was regenerated: against the manifest before the task, `src/internal/utils/values.ts` is the only file that changes, in all 24 fixtures, and a second run is byte-identical. The repository commits no manifest (CI uploads `determinism-<os>.json`), so there is no file to update.

<!-- source: 02-spec/f21-typescript.md -->

## F21 — TypeScript target

**Area: target · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the TypeScript target writer: it turns the SDK model into a TypeScript SDK that runs on
Node, Deno, Bun and edge runtimes with **zero runtime dependencies** and native `fetch`
([P4](../01-principles/principles.md)). It is the first target to ship, so it is also the reference
implementation of the [target contract](f20-target-contract.md).

**Must do**
- **Supported runtimes.** Emit code that runs on Node 20+ ([D96](../06-decisions/decision-log-phase-1-m2.md)), Deno 1.28+, Bun 1.0+, Cloudflare Workers,
  Vercel Edge and Nitro 2.6+, and compiles under TypeScript 4.9+ with `moduleResolution` `bundler` or
  `NodeNext`, as Stainless documented ([TS docs](https://www.stainless.com/docs/sdks/typescript/)).
  Stainless-generated SDKs in the wild state Node 20+ (lithic-node, anthropic-sdk-typescript) or 22+
  (openai-node), so the floor stainlex emits for a migrated SDK is the floor that SDK already
  advertises. Stainless documented 18+; stainlex's default for new SDKs is Node 20+ (D96), because the global
  `File` that uploads need arrives in Node 20.
- **Zero dependencies.** The SDK depends on nothing at runtime, with two conditional exceptions:
  - `standardwebhooks`, only when a `webhook_unwrap` method exists ([F17](f17-webhooks.md)), as
    Stainless output did ([lithic-node](https://github.com/lithic-com/lithic-node));
  - `ws` as an optional peer dependency, only when a `websocket` method exists ([D23](../06-decisions/decision-log-phase-1.md)).
- **Formatting.** Output is formatted with Prettier 3, run in-process at a pinned version, which is the
  formatter Stainless's own TypeScript SDKs use ([D24](../06-decisions/decision-log-phase-1.md)).
- **Package layout**, matching lithic-node at v0.143.0:
  - `src/client.ts` (the client class), `src/index.ts`, `src/resources/**` (one file or folder per
    resource), `src/core/*` (public runtime pieces: API promise, errors, pagination, uploads),
    `src/internal/*` (private helpers), `src/lib/` (custom code, never written by the generator).
  - `api.md`, `README.md` and repo scaffolding from [F34](f34-readme-and-repo-scaffolding.md); tests from
    [F35](f35-tests-and-mock-server.md).
  - Dual ESM (`.mjs`) and CommonJS (`.js`) output with an `exports` map, and a Deno tsconfig.
- **Idioms.**
  - `new Client({ apiKey, environment })`; each option falls back to its environment variable.
  - Every method takes its params object, then an optional per-call options object (`maxRetries`,
    `timeout`, `signal`, headers). `client.withOptions({...})` returns a configured copy.
  - Models are **types only** (interfaces and discriminated unions), never runtime classes. Property
    names keep their wire casing ([TS docs](https://www.stainless.com/docs/sdks/typescript/)).
  - Methods return an `APIPromise` that resolves to the parsed body and also exposes
    `.asResponse()` and `.withResponse()`.
- **Browser use.** `options.browser.state` controls browser support. `disallow` throws on construction in
  a browser. `dangerous_allow` requires the caller to pass `dangerouslyAllowBrowser: true`. `allow`
  permits it. `options.browser.message` customises the error text and `options.browser.headers` adds
  headers to browser requests.
- **Tree-shaking.** `options.enable_treeshaking: true` writes a base class per resource (`BaseCharacters`,
  with a `_key`), `BaseX` exports beside each class, `src/tree-shakable.ts` with `createClient({ resources })`,
  a README section and generated tests that also run against the base classes (M5c task 507; [status
  note](f21-typescript-status.md)). It is off unless set, and then the output is what it was before the option.
- **Package manager.** `options.package_manager` selects pnpm or yarn for the repo scripts. The default
  is yarn under `typescript.2025-10-08` and pnpm from `typescript.2025-10-10`
  ([F3](f03-editions.md)).
- **Migration from `node`.** `targets.node` is read as `targets.typescript` and raises
  `Migration/DeprecatedTarget` (Warning); setting both is Fatal. `options.node_migration.previous_version` and
  `migrated_version` generate `MIGRATION.md` describing the move.
- **Legacy naming.** The `x-stainless-typescript-use-array-suffix` extension, owned by
  [F8](f08-openapi-extensions.md), must be honoured exactly here, because SDKs that used it already
  export those names. M1b task 33 names an inline array item that carries it as its property's
  singular plus `Item` (Cloudflare's `Request.RequestItem`; erratum 33-R2). On a declared model it
  is `Config/NotYetHonoured`, because no source shows what it does to a name the config gives.
- **MCP server.** `options.mcp_server` adds `packages/mcp-server`; it is specified by
  [F31](f31-mcp-server.md).

**Runtime features in TypeScript**

| Feature | How it surfaces |
|---|---|
| [F10](f10-client-and-environments.md) Client and environments | Constructor options object; `environment: 'sandbox'`; `baseURL` and `<PREFIX>_BASE_URL` |
| [F11](f11-authentication.md) Authentication | `apiKey`-style options read from `<PREFIX>_API_KEY` and friends; OAuth client credentials cached in the client |
| [F12](f12-retries-timeouts-idempotency.md) Retries, timeouts, idempotency | `maxRetries`, `timeout` (ms) on client and call; idempotency header generated automatically when configured; per-call `idempotencyKey` (confirmed in lithic-node `RequestOptions`, [D24](../06-decisions/decision-log-phase-1.md)) |
| [F13](f13-pagination.md) Pagination | `for await (const item of client.x.list())`; `page.hasNextPage()`, `page.getNextPage()` |
| [F14](f14-streaming-and-websockets.md) Streaming and WebSockets | `stream: true` overload returns an async-iterable `Stream`; `break` or `AbortSignal` cancels |
| [F15](f15-file-uploads.md) Uploads | `toFile()`, `File`, `fetch` `Response`, `fs.ReadStream` |
| [F16](f16-errors.md) Errors | `APIError` with `BadRequestError` … `InternalServerError`, `ConflictError` for 409, `APIConnectionError`, `APIConnectionTimeoutError` |
| [F17](f17-webhooks.md) Webhooks | `client.webhooks.unwrap(body, headers)` and a verify-only method; names follow config |
| [F18](f18-escape-hatches.md) Escape hatches | `.asResponse()`, `.withResponse()`, `client.get/post(path, opts)`, `fetch` and `fetchOptions`, `logLevel` and `<PREFIX>_LOG` |
| [F19](f19-serialisation-and-presence.md) Serialisation | `undefined` omits, `null` sends null; unknown response fields kept on the object |

**Stainless behaviour honoured**
- `targets.typescript.package_name` (required) is the npm name, which is public surface
  ([config reference](https://www.stainless.com/docs/reference/config/)).
- `options.browser.{state, message, headers}`, `options.node_migration.{previous_version,
  migrated_version}`, `options.enable_treeshaking` and `options.package_manager` behave as above
  ([TS docs](https://www.stainless.com/docs/sdks/typescript/)).
- **Conflict, UNCONFIRMED:** the config reference allows only `pnpm` and `yarn` for `package_manager`,
  while the TypeScript page also mentions `npm`. Stainlex accepts all three and raises a Note for `npm`.
- **Conflict, UNCONFIRMED:** the TypeScript page calls `disallow` the default browser state for most
  SDKs, while anthropic-sdk-typescript behaves as `dangerous_allow`. Stainlex defaults to `disallow`;
  a migrated config states its value explicitly.
- Publishing to npm and JSR (`publish.npm`, `publish.jsr` and their sub-keys) is owned by
  [F39](f39-publishing.md).
- References: [TypeScript target](../03-stainless-reference/targets/typescript.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).
- `targets.node.package_name` and `targets.node.options.browser.state` are read as their
  `targets.typescript` equivalents ([machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json)).

**Known divergences** — none recorded for TypeScript. It is the baseline the
[F20 divergence table](f20-target-contract.md) compares the other targets against.

**Out of scope**
- React Native support beyond what polyfills allow, which Stainless also left to the user.
- A runtime validation layer (Zod or similar). Stainless SDKs did not validate responses at runtime.

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/typescript/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/editions/, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-node (tag v0.143.0), retrieved 2026-10-28.
- https://github.com/anthropics/anthropic-sdk-typescript, retrieved 2026-10-28.
- Notes: [raw 06 §2](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 02 §2](../99-method/raw/02-sdk-runtime-and-targets.md).

**Acceptance**
1. The generated SDK passes the [F20](f20-target-contract.md) conformance suite on Node 20, Node 22,
   Deno and Bun.
2. `npm ls --prod` on the built package lists no dependencies when no webhook method is configured.
3. **Public-surface parity, structural checklist** against lithic-node v0.143.0 and
   anthropic-sdk-typescript: the same `src/` layout; a default-exported client class taking one
   options object with `apiKey` read from `<PREFIX>_API_KEY`; the same error class names; `for await`
   auto-paging plus `hasNextPage()`/`getNextPage()`; `.asResponse()`/`.withResponse()`; a per-call
   options second argument.
4. The output-parity check ([output parity](../04-migration/output-parity.md)) passes against the last
   Stainless build of a migrated TypeScript SDK.
5. A config with `targets.node` alone builds the same output as the equivalent `targets.typescript` and
   raises `Migration/DeprecatedTarget`.
6. With `options.browser.state: disallow`, constructing the client in a browser-like environment throws
   the configured `message`.

**Status notes** (dated notes, rulings and fix rounds, moved 2026-11-10): [F21 status notes](f21-typescript-status.md).

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md),
[F11](f11-authentication.md), [F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md),
[F14](f14-streaming-and-websockets.md), [F15](f15-file-uploads.md), [F16](f16-errors.md),
[F17](f17-webhooks.md), [F18](f18-escape-hatches.md), [F19](f19-serialisation-and-presence.md),
[F20](f20-target-contract.md)
**Applies:** [P1, P2, P4, P7, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- `runtime-typed-forms` (20), `page-runtime-departures` (6), `runtime-own-members` (5) and `per-endpoint-base-url` (3): EVIDENCE FOUND (R4 §6). The runtime files carry the Stainless banner in AN (43686025, 2026-04-07), LI (a443d3c3, 2026-06-23) and OA v7.0.0 (cf810ed5, 2026-07-27), all before Castiron (banners checked 2026-11-10). Citations: `core/error.ts:11,61-63`, `core/api-promise.ts:33,87,93`, `core/pagination.ts:148,230,295`, `client.ts:784-790`, `internal/request-options.ts:77`, `client.ts:522-524`, bot commit 9be46a80. Of the five own-member rows, `[Symbol.species]` is absent from every SDK and `__security` belongs to per-endpoint security (OA only). The per-endpoint trigger (config `servers`) is unobserved. Owner: M5c build rows.
- `nullable-model-alias` (3): PARTIAL, one instance (R4 §6; AN `beta/messages/messages.ts:1163,1572,3027`). Owner: phase 3.
- `resource-namespace-omits-model` (2): PARTIAL, observed with no rule (R4 §6; AN `messages/messages.ts:2640`). Owner: phase 3.
- `error-type-field` (21) and `InputSchema#required` (1): hand-written (R4 §6; AN `core/error.ts:22-37` from human commit 4bf637d9, `beta/messages/messages.ts:2350` from human commit 2768590e). Moved to [F37](f37-custom-code-preservation.md); dropped from F21.
- NDJSON request bodies (the `open_in_later_phase` entry): owner M5c (TS); see [F15](f15-file-uploads.md).

**2026-11-10 (M5c task 490, evidence triage).** Rule: [provenance appendix](../07-implementation/phase-2-plan-v1.md) (banner before any generator switch; a line in a generated file from a bot codegen commit; identical across independent SDKs). "Phase 3" means owner "phase 3, re-check on new evidence". Pins and citations: [M5 TypeScript pool](../07-implementation/phase-2/m5-typescript-pool-v1.md). 
- `enable_treeshaking`: **ADMITTED, M5c task 507.** `src/tree-shakable.ts` is the same 102 lines in five independent bannered SDKs (cloudflare, together, beeper, hubspot, believe); the believe commit `e335bef3` (bot) is a clean before/after of the whole option (Base resource classes with `_key`, `BaseX` index exports, `tsc-multi.json` `pureClassAssignment`, README section, doubled generated tests).
- The F21 refusal kinds listed in the 2026-11-08 task 116 note and the OD-71 gaps (a 3.1 sibling `description` beside a `$ref`; only the first `$ref` hop checked): **phase 3.** Each needs a spec paired with its generated output; none was paired (live spec URLs return 404), and no bannered SDK read shows the shape.

<!-- source: 02-spec/f22-python-scripts.md -->

## Python target: scripts and the CI file (M5 task 420)

Dated notes of task 420, on their own page to hold [Python](f22-python.md) under its line budget. Evidence letters: O =
OneBusAway python-sdk `@b90fe1f`, A = anthropic-sdk-python `@40155da`, L = lithic-python `@a345491`.

**Update 2026-11-14 (task 420, fix round 1).**
- **What is written.** `scripts/bootstrap`, `format`, `lint`, `mock`, `test`, `scripts/utils/ruffen-docs.py` and
  `.github/workflows/ci.yml`. The Rye form is O's scripts and the uv form A's, chosen as `pyproject.toml` is. The CI file is L's
  lint, build and test jobs without the hosted parts (P8). `settings.file_header` heads each script after its shebang.
- **Pydantic v1 skip (A `scripts/test:67-69`).** The uv `scripts/test` runs the lowest and highest supported Python under
  both Pydantic majors and skips v1 on the highest only when that is 3.14 or later, where v1 is unsupported. A range capped
  below 3.14 runs v1 on every bound.
- **`scripts/mock` omissions (UNCONFIRMED).** Three things in O's script are not written. The `--install` branch (O
  `scripts/mock:7-10`) only pre-fetches Steady. The `STAINLESS_OPENAPI_SPEC_URL` fallback (`:15-16`) and the embedded,
  gzipped copy of the spec (`:18-23`) are how O gets a spec with no argument. stainlex has no spec URL to embed, and its
  `.stats.yml` carries no `openapi_spec_url` (`StatsFileService`), so the spec comes only from the first argument or an
  `openapi_spec_url` line the customer adds (A `scripts/mock:7-18`).
- **The generated CI `test` job fails out of the box.** `scripts/test` starts the mock through `scripts/mock`, which stops
  with "No OpenAPI spec path/url provided" when it has neither, and the job sets no `TEST_API_BASE_URL`. A generated
  SDK's CI test job is red until the customer adds `openapi_spec_url` to `.stats.yml` or points `TEST_API_BASE_URL` at a
  server. Open item.
- **The uv-form `ci.yml` is UNCONFIRMED.** No uv SDK's `ci.yml` is pinned. The uv installer step and `uv build` are
  stainlex's own, and the generated file says so in a comment. The uv installer is not version-pinned, while Rye is (0.44.0).
- **Executable bit (follow-up, owner task 520).** `IOutputFile` is `{path, content}`, so no script is written executable.
  Scripts that call each other, and the CI file, go through `bash`. Follow-up: writer-kit `IOutputFile` gains an optional
  executable flag, the output file writer applies it, and the scripts then run directly as in the references. Not built.
- **`ruffen-docs.py`.** Written from behaviour. It honours `-l` (O's accepts it and always uses 100) and has no `-S`.
  Tests in `python-scripts.process.spec.ts` cover `-l`, the `pycon` prompts and the exit codes.

<!-- source: 02-spec/f22-python-status.md -->

## Python target: headers, idempotency and logging (M5 task 415)

Dated notes of task 415 (headers, idempotency, logging, JSON Lines `on_event`), kept out of [Python](f22-python.md) to hold that page under the
400-line budget. Webhooks and WebSockets are on [their own page](f22-python-webhooks.md). The page is named for the companion convention, but holds only the task 415 notes: a later task with notes of its own takes its own page. Front matter and `stainless_keys` stay on the main page.

**Update 2026-11-14 (task 415).** Idempotency, timeouts, logging and the platform headers. Evidence letters: I =
isaacus-python `@12b6674`, A = anthropic-sdk-python `@40155da`, O = OneBusAway python-sdk `@b90fe1f`, L =
lithic-python `@a345491`, OA = openai-python 2.54.0 `@03b3ec4`.
- **Already in the runtime, now tested.** A non-GET call makes one `stainless-python-retry-<uuid>` key before its first
  attempt and every retry reuses it (`O _base_client.py:979-982`). Every attempt sends the six platform headers, the
  retry count and the read timeout (the call's own, else the client's `60`) (`O _base_client.py:450-457,2058-2067`), the
  `User-Agent` and a JSON `Content-Type` on a call with a body. The two omitted-behaviour warnings for them are gone.
- **Idempotency header (UNCONFIRMED shape).** `client_settings.idempotency.header` is lifted from the refusals. The
  client sets `self._idempotency_header = "<header>"` after the base constructor, and a method that is not a GET takes
  `idempotency_key: str | None = None` after the keyword tail and passes it to `make_request_options`. The attribute is
  `None` in I, O, L and A and no pinned SDK sets it or shows the keyword (`O _base_client.py:1950-1978` is the
  runtime's end of it), so both follow F12 contract 7. A caller's key or explicit header is never replaced.
- **`<PREFIX>_CUSTOM_HEADERS`.** Both constructors read it, one `Name: value` per line, the `default_headers` argument
  winning (`O _client.py:158-166,520-528`, `L _client.py:211-218,647-654`).
- **`<PREFIX>_LOG`.** The package root calls `_setup_logging()` (`O __init__.py:40,89`): `debug` and `info` turn the
  package and httpx loggers on; any other value leaves them alone.
- **Redaction (UNCONFIRMED, F18 contract 8).** `Authorization`, `Proxy-Authorization` and the cookie headers, and the
  header and query names the client's schemes send a key in, are logged as `***`: in the request options line, in
  both URLs the client and httpx log, and in the response headers. A filter in `_utils/_logs.py` does it; the generated
  client registers its names. OA's `SensitiveHeadersFilter` redacts three header names as `<redacted>` and is a lead
  only. The `<redacted>` text is not followed, because the F18 TypeScript status note, the TypeScript target and the shared scenarios write `***`.
- **`omit_stainless_headers` (UNCONFIRMED).** No Python SDK shows it. The client sets `_omit_stainless_headers = True`,
  which the base client reads to send no `X-Stainless-*` header and gives `{}` for the platform headers, and the client
  leaves out its own `X-Stainless-Async`. A header the caller names is still sent. The `User-Agent` stays.
- **Known gap (UNCONFIRMED).** `with_raw_response` and `with_streaming_response` still send the internal
  `X-Stainless-Raw-Response` header under `omit_stainless_headers` (`runtime/templates/_response.py`), because the base
  client reads it back from the request. F18 contract 10 says every `X-Stainless-*` header, so this is open; no Python
  source shows whether Stainless strips it. A later task owns it. No scenario tests it.
- **JSON Lines `on_event` (F14 contract 6, ruling ON-62).** `_decoders/jsonl.py` is a template. Each line is a
  `ServerSentEvent` with no event name, so only the `data_starts_with` and fallthrough handlers apply, with the same
  actions as `_streaming.py`; `error` raises the status-less `APIError`. The connection is closed however the loop ends.
  A JSON Lines method is still refused (task 407), so no SDK ships the decoder yet. The Python conformance driver maps
  a status-less `APIError` to `errorClass: api`.
- **Not yet.** A method's `default_request_options` (`timeout`, `max_retries`) and a client's `default_headers` stay
  refused, and no stainlex `log_level` client option exists (F18 acceptance 4 and `f18-log-query-api-key` name one, so
  they need a Python divergence). `f12-acceptance-5` expects `stainless-node-retry-`, which Python never sends.
  Specs: `python-client-options.process.spec.ts`, `client-headers.service.spec.ts`, `test_logs.py`, `test_streaming.py`.

**Task 434 notes (2026-11-14): paginated methods.** The resource writer reads `method.pagination`. The method-level
`pagination` refusal is gone, and `ResourcePagePartsService` reads the page (shapes and citations on
[F13](f13-pagination.md), update 2026-11-14).
- `basic` and `pagination-single` are no longer refused for Python.
- `pagination` keeps five scheme refusals: `link_page` (`cursor_url`), `offset_page` (`offset`), `numbered_page` (a
  `page_number` scheme without a current page field), `single_page` (a top-level-array body) and `continuing_page`
  (`continue_on_empty_items`). No pinned Python SDK shows any of them, so each is re-owned on F22 (ON-65).
- The whole `pagination` fixture stays `notWritten` for Python, which covers its 13 scenarios. Seven of those exercise
  schemes that are written.
- Specs: `resource-file.service.spec.ts`, `pagination-file.service.spec.ts`, `python-paginated-methods.process.spec.ts`,
  `test_paginated_methods.py`, `test_paginated_single.py`.

<!-- source: 02-spec/f22-python-webhooks.md -->

## Python target: webhooks and WebSockets (M5 task 416)

Dated notes moved out of [Python target](f22-python.md) to keep that page under the 400-line budget, as the F21 status
notes were. Front matter and `stainless_keys` stay on the main page. Evidence letters: L = lithic-python v0.130.0
(`a345491`), P = openai-python (`5e36cd3`); cites are `key path:line@sha7`, from
[Python output observed, part 3](../03-stainless-reference/python-output-observed-v1-3.md).

### Update 2026-11-14 (task 416): webhooks written, WebSockets refused

**The ruling.** [ON-49](../06-decisions/overnight-decisions-2026-11-11.md) makes task 416 follow L, not P:
`standardwebhooks` behind the extra, no `tolerance`, an untyped `unwrap`, and `parse`/`parse_unsafe`. This supersedes the
2026-11-13 controller note on [F22](f22-python.md). ON-49's dated correction says an unset extra name is an
`Unsupported/NotYetWritten` refusal, not `Config/NotYetHonoured`: a target writer's only refusal channel is the
`Unsupported/NotYetWritten` shape (`ITargetInspection`), and the conformance `notWritten` exceptions need that code.

**Written** (a resource with one verified, base64-keyed `webhook_unwrap` method and no HTTP methods):
- **The resource**, `resources/<name>.py`, sync and async classes with plain `def` methods (`L resources/webhooks.py:22,88@a345491`):
  - the config's method name, untyped: it verifies, then returns `json.loads` of the payload (`:23-32`);
  - `verify_signature`: a lazy `from standardwebhooks import Webhook`; a missing package raises the package's base error
    naming the extra (`:34-59`); no `tolerance` argument;
  - `parse` verifies and builds the event union with `construct_type`; `parse_unsafe` builds it without verifying
    (`:61-85`).
- **The client:** a cached `webhooks` property that imports its class in its body, and a `TYPE_CHECKING` import
  (`L _client.py:84,430-433@a345491`); the key as an optional `str | None` option read from its environment variable
  when not given, and kept by `copy` as `x or self.x` (`L _client.py:138,181-183,467,503@a345491`). The option is named
  by `webhook_key_opt`; the raw and streaming wrapper classes list no `webhooks`, as in L.
- **The package files:** the extra under `standardwebhooks_extra_name`, `standardwebhooks >= 1.0.1, < 2`
  (`L pyproject.toml:45@a345491`), and, in the Rye form, `standardwebhooks` last among the dev dependencies
  (`L pyproject.toml:63@a345491`).
- **The events:** `types/parsed_webhook_event.py` with `ParsedWebhookEvent: TypeAlias = Union[...]`
  (`L types/parsed_webhook_event.py:435@a345491`), and one class module per object event, named after the variant. The
  union is `Annotated[Union[...], PropertyInfo(discriminator=...)]` when the method sets `discriminator`, the general
  union writer's form (`P`, [part 2](../03-stainless-reference/python-output-observed-v1-2.md) §15.2); L's is plain.
- **The strings** follow L with the option name and the client's name substituted: both docstrings and the missing-secret
  `ValueError` (`L resources/webhooks.py:30,41,51@a345491`). The base-error text names `<project>[<extra>]`.

**Refused**, owner "phase 3, re-check on new evidence", as `Unsupported/NotYetWritten`:
- an unset `targets.python.options.standardwebhooks_extra_name`, because the default extra name is UNCONFIRMED;
- a second webhook-unwrap method on the resource, an unverified method (no key), and a `utf-8` key: L shows none;
- a webhook method beside HTTP methods, and a second webhooks resource (the event module has one name);
- an event that is neither an object nor a declared model;
- **every WebSocket method.** The one instance, P's Realtime file, is vendor-specific in its URL, headers and event
  helpers, and the generic form is UNCONFIRMED (part 3 §3). `websockets_extra_name` therefore writes nothing yet.

**Conformance.** Python holds `notWritten` exceptions on the 11 `webhooks/*` scenarios and on `f14-acceptance-5`,
`f14-websocket-exchange`, `f14-websocket-no-reconnect-1000` and `f14-websocket-header-key`. Their fixtures set no extra
name, or have a WebSocket method, so they stay refused and the loader's isolation audit holds.

**UNCONFIRMED choices** (recorded, not Stainless behaviour):
- whether `verify_signature`, `parse` and `parse_unsafe` are fixed output or come from method config (part 3 §7.2);
- the class names: L writes `Webhooks` and `AsyncWebhooks`, while the other observed SDKs add a `Resource` suffix, so the
  writer's one resource naming is used;
- the union module's name, and the event modules' names (L names them `<event>_webhook_event`, for example
  `CardCreatedWebhookEvent`; stainlex uses the spec's variant name);
- whether `resources/__init__.py` exports the webhooks classes and whether `types/__init__.py` re-exports
  `ParsedWebhookEvent`: the pin holds neither file. The output exports the event union from `types/` and nothing from
  `resources/`;
- `APIWebhookValidationError` (`L _exceptions.py:57@a345491`, exported at `L __init__.py:38,62`) is declared but never
  raised in the files read, so it is not written;
- the uv form's dev dependency list, which has no webhook instance.

**Tests.** The generated code is run under pytest (Pydantic v1 and v2) against a stand-in for `standardwebhooks`, which
the offline wheelhouse does not hold. The real-signature tests (real `whsec_` keys, a real timestamp window, the library's
own failure type) are skipped until the package is seeded. **Owner: task 404's seed list** (`pnpm seed:python`, run
online by the user): it needs `standardwebhooks >= 1.0.1, < 2` and its transitive wheels, each with the hash the seed
file requires, which cannot be computed offline. The tests need no change once the seed is present.

**Not yet.** The Python language profile still lists no webhook method, so `api.md` and the README omit
`client.webhooks.*` (`L api.md:642-649@a345491`): task 422's, with the profile.

<!-- source: 02-spec/f22-python.md -->

## F22 — Python target

**Area: target · Phase 2 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the Python target writer: it turns the SDK model into a typed Python package built on
**httpx** and **Pydantic**, with a synchronous and an asynchronous client
([P4](../01-principles/principles.md)). It is one of the three v1 SDK targets
([D3](../06-decisions/decision-log.md)).

**Must do**
- **Supported Python.** Emit `requires-python` from `options.python_version_range` when set. Stainless
  did not document its default range (**UNCONFIRMED**); baseline repos show `>=3.9` (lithic-python,
  older Rye-based output) and `>=3.10` (openai-python, uv-based). Stainlex defaults to the lower bound
  the migrated SDK already declares, and to `>=3.9` for a new SDK until the Stainless default is
  confirmed.
- **Dependencies:** httpx, pydantic (v1.9 to below v3, both majors supported), anyio, distro, sniffio and
  typing-extensions. Optional extras: `aiohttp` (an aiohttp-backed async transport) and a webhooks extra
  when a `webhook_unwrap` method exists ([lithic-python](https://github.com/lithic-com/lithic-python)).
- **Package layout**, matching lithic-python:
  - `src/<package_name>/` with `_client.py`, `_base_client.py`, `_models.py`, `_types.py`,
    `_exceptions.py`, `_streaming.py`, `_files.py`, `_response.py`, `_qs.py`, `_utils/`, `pagination.py`,
    `py.typed`, `resources/`, `types/`, and `lib/` (custom code, never written by the generator).
  - Hatchling build; wheel contains `src/<package_name>`.
- **Tooling.** `options.use_uv` forces uv on or off. Without it, the edition decides: Rye under
  `python.2025-10-08`, uv from `python.2025-11-20` ([F3](f03-editions.md),
  [Python docs](https://www.stainless.com/docs/sdks/python/)).
- **Idioms.**
  - `Client()` and `AsyncClient()`, with identical method sets; `client.with_options(...)` returns a
    configured copy.
  - Request params are `TypedDict`s; responses are Pydantic models with `to_dict()` and `to_json()`.
  - Enums are `Literal` types, not `Enum` classes, so new server values do not break old clients
    ([Python docs](https://www.stainless.com/docs/sdks/python/)).
  - Omitted arguments use the `NOT_GIVEN` / `omit` sentinels; `None` sends an explicit null.
- **Connection limits.** `client_settings.python.default_http_limits.{max_connections,
  max_keepalive_connections, keepalive_expiry}` set the httpx connection-pool defaults.
- **Licence classifier.** `settings.python.license_classifier` sets the PyPI trove classifier written to
  `pyproject.toml`.
- **README.** `readme.example_requests.raw_streaming_response` is the Python-only README example for
  `.with_streaming_response` ([F34](f34-readme-and-repo-scaffolding.md)).
- **Extras names.** `options.websockets_extra_name` and `options.standardwebhooks_extra_name` name the
  optional extras. The extra's name is public surface (`pip install pkg[name]`).

**Runtime features in Python**

| Feature | How it surfaces |
|---|---|
| [F10](f10-client-and-environments.md) Client and environments | Keyword arguments to `Client(...)`; `environment="sandbox"`; `base_url` and `<PREFIX>_BASE_URL` |
| [F11](f11-authentication.md) Authentication | `api_key=` and friends, read from environment variables; OAuth token cached on the client |
| [F12](f12-retries-timeouts-idempotency.md) Retries, timeouts, idempotency | `max_retries`, `timeout` (float or `httpx.Timeout`) on client, `with_options` or per call |
| [F13](f13-pagination.md) Pagination | Iterating the page auto-paginates (`for x in client.x.list()`, `async for` on async); `has_next_page()`, `get_next_page()` |
| [F14](f14-streaming-and-websockets.md) Streaming and WebSockets | `stream=True` returns `Stream` / `AsyncStream`; separate streaming methods where the endpoint always streams |
| [F15](f15-file-uploads.md) Uploads | `bytes`, `PathLike`, file objects, or `(filename, contents, media_type)` tuples |
| [F16](f16-errors.md) Errors | `APIError` → `APIConnectionError` (`APITimeoutError`) and `APIStatusError` with per-status subclasses incl. `ConflictError` |
| [F17](f17-webhooks.md) Webhooks | `client.webhooks.unwrap(body, headers)` and a verify-only method, names from config |
| [F18](f18-escape-hatches.md) Escape hatches | `.with_raw_response`, `.with_streaming_response`, `client.get/post(..., cast_to=)`, `extra_headers`/`extra_query`/`extra_body`, `http_client=`, `<PREFIX>_LOG` |
| [F19](f19-serialisation-and-presence.md) Serialisation | `model_fields_set` distinguishes null from missing; unknown fields in `model_extra` |

**Stainless behaviour honoured**
- `package_name` (required) is the import name; `project_name` is the distribution name and defaults to
  `package_name` ([config reference](https://www.stainless.com/docs/reference/config/)).
- `options.use_uv`, `options.python_version_range`, `options.websockets_extra_name`,
  `options.standardwebhooks_extra_name` as above ([Python docs](https://www.stainless.com/docs/sdks/python/)).
- `client_settings.python.default_http_limits` and `settings.python.license_classifier` come from the
  [config reference](https://www.stainless.com/docs/reference/config/).
- PyPI publishing (`publish.pypi` and its sub-keys, including the OIDC requirement for uv and
  `python.2025-11-20`) is owned by [F39](f39-publishing.md).
- References: [Python target](../03-stainless-reference/targets/python.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).
- `options.use_eager_iterables` generates an eager iterable type so that Pydantic validates list
  items up front. It appears only in the [machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json), so its exact effect is **UNCONFIRMED**;
  stainlex accepts it and implements that description.

**Known divergences** — none recorded for Python in the [F20 divergence table](f20-target-contract.md).

**Out of scope**
- Customer-specific additions seen in openai-python (a custom HTTP stack, cloud-provider clients).
  They are custom code, not generator features ([raw 06](../99-method/raw/06-spec-targets-workflow-research.md)).
- Strict response validation; whether Stainless offered it in Python is **UNCONFIRMED**.

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/python/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/editions/, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-python, retrieved 2026-10-28.
- https://github.com/anthropics/anthropic-sdk-python, retrieved 2026-10-28.
- https://github.com/openai/openai-python (customised; used only for idioms), retrieved 2026-10-28.
- Notes: [raw 06 §3](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 02 §2](../99-method/raw/02-sdk-runtime-and-targets.md).

**Acceptance**
1. The generated SDK passes the [F20](f20-target-contract.md) conformance suite with both the sync and
   the async client, on the lowest and highest Python version in its declared range, and with Pydantic
   v1 and v2.
2. **Public-surface parity, structural checklist** against lithic-python and anthropic-sdk-python: the
   same `src/<pkg>/` module names; `Client` and `AsyncClient` reading `<PREFIX>_API_KEY`; the same
   exception class names; iteration auto-paging; `.with_raw_response` and `.with_streaming_response`;
   `with_options` and the `extra_*` keyword arguments.
3. The output-parity check ([output parity](../04-migration/output-parity.md)) passes against the last
   Stainless build of a migrated Python SDK.
4. With no `edition` and no `use_uv`, the repo scripts use Rye; with `edition: python.2025-11-20` they
   use uv.
5. `pyright` and `mypy` report no errors on the generated package.

**Note, 2026-11-10 (task 311, open list update).** The [observed-output page, section 15](../03-stainless-reference/python-output-observed-v1-2.md)
reads openai-python (surface only, provenance rule applied). It settles part of what was open here:

- **Webhooks.** `webhooks.unwrap(payload, headers, secret=)` and `verify_signature(..., tolerance=300)` are plain methods on a
  lazily built `webhooks` resource. The failure type derives from `ValueError`, and openai-python has no `standardwebhooks`
  extra. The config keys that name the methods, and the extra's presence in a stock SDK, stay **UNCONFIRMED**.
- **WebSockets.** A `connect(model=..., extra_query=, extra_headers=, websocket_connection_options=)` call returns a context
  manager over a connection with `recv`, `recv_bytes`, `send`, `close` and `parse_event`, backed by the `websockets`
  library in a feature-named extra. No evidence for reconnect behaviour or for a path-parameter WebSocket.
- **Environments.** No evidence for named environments in any of four Python references. The `environment="sandbox"`
  argument in the table above rests on the config docs alone.
### Update, 2026-11-10: settled from the observed output

Source: the observed Python SDKs (A anthropic-sdk-python `40155da`, I isaacus-python `12b6674`, O OneBusAway
python-sdk `b90fe1f`), as recorded in [part 1](../03-stainless-reference/python-output-observed-v1.md) and [part 2](../03-stainless-reference/python-output-observed-v1-2.md), retrieved 2026-11-10. A bannered file
counts directly. A bannerless runtime file counts only where I and O agree
([design §3.4](../07-implementation/phase-2/m4-design-v1.md), controller note of 2026-11-10). The text above is
left as written; this section supersedes it where they differ.

**Settled**
- **Streaming is `stream=True` overloads, not separate methods.** One method carries three `@overload` signatures
  (`stream: Literal[False] | Omit` returning the model, `Literal[True]` returning `Stream[...]`, `bool` returning the
  union) and one implementation, in the sync class and again in the async class, with `AsyncStream` on the async side
  ([part 2](../03-stainless-reference/python-output-observed-v1-2.md), topic 7, `A resources/completions.py:48,154,260,366@40155da`; bannered). The params file splits into
  a base type, `...NonStreaming`, `...Streaming` and their union (`A types/completion_create_params.py:26-136@40155da`).
  The runtime tail of the [F14](f14-streaming-and-websockets.md) row above, "separate streaming methods where the
  endpoint always streams", is withdrawn. A's `messages.stream()` helper is hand-written
  (`A resources/messages/messages.py:1031@40155da`, over tier-3 `lib/`), so it is not generated shape.
  [targets/python.md](../03-stainless-reference/targets/python.md) is corrected to match.
- **`python_version_range` default.** `requires-python` is `>= 3.9` in all three SDKs, with classifiers 3.9 to 3.14
  ([part 1](../03-stainless-reference/python-output-observed-v1.md), topic 2, `A pyproject.toml@40155da`, same in I and O). The documented schema default is `>= 3.9`
  ([targets/python.md](../03-stainless-reference/targets/python.md) line 129, `[SCH]`), and the observed value agrees,
  so the stainlex default for a new SDK is `>=3.9`. Not observed: a pinned config with the key unset.
- **Retry values.** Defaults are 2 retries, a 0.5 s first delay and an 8 s cap
  (`A _constants.py:10,13-14@40155da`, equal in I; bannered). The delay is `min(0.5 * 2**n, 8.0)` times
  `1 - 0.25 * random()`, so jitter only shortens it. `retry-after-ms` is read first, then `retry-after` (seconds or
  an HTTP date), and a value above 0 and up to 60 s is used as is. A request retries on a timeout, a transport error,
  `x-should-retry`, 408, 409, 429 and 5xx. The loop is `max_retries + 1` attempts. I and O have the same logic
  (`I _base_client.py:725,767,771,984@12b6674`, `O _base_client.py:729,771,775,988@b90fe1f`), so this passes the
  I-and-O test ([part 1](../03-stainless-reference/python-output-observed-v1.md), topic 4). It agrees with [F12](f12-retries-timeouts-idempotency.md).
- **Timeout values.** Stock default is 60 s with a 5 s connect timeout, and a pool of 100 connections with 20 kept
  alive (`I _constants.py:6-11@12b6674`; bannered). A's 600 s, 1000 and 100 are customer-tuned
  (`A _constants.py:8-11@40155da`). The README text reads the constant.
- **Idempotency header: generated, never sent.** A key `stainless-python-retry-<uuid>` is generated once per non-GET
  request, and it is sent only when `_idempotency_header` is set. That attribute is `None` in all three SDKs
  (`A _base_client.py:396,456,839@40155da`, `I _base_client.py:391@12b6674`, `O _base_client.py:391@b90fe1f`). So no stock SDK sends an idempotency
  header. How the header name is configured stays UNCONFIRMED.
- **Query default.** The runtime `Querystring` defaults to `array_format="repeat"` and `nested_format="brackets"`
  (`I _qs.py:30-31@12b6674`, `O _qs.py:26-27@b90fe1f`, and `A _qs.py:23-31@40155da`; the three agree, so the bannerless file passes the I-and-O test; [part 2](../03-stainless-reference/python-output-observed-v1-2.md), topic 11). This contradicts the docs' comma default. An API can override
  it in the client: the client's `qs` property sets it: I and A emit `comma`
  (`I _client.py:139-140@12b6674`, `A _client.py:152-153@40155da`; bannered) and O emits `repeat`
  (`O _client.py:362-363@b90fe1f`; bannered). `indices` is implemented in A and O and raises `NotImplementedError` in I
  (`I _qs.py:103-104@12b6674`), so it is a newer-vintage feature and stainlex implements it.

**Checked and unchanged: the Rye or uv edition rule.** The rule above is Rye under `python.2025-10-08` and uv from
`python.2025-11-20`. No fixture names an edition: `.stats.yml` carries no edition key in A and I and only the endpoint
count in O ([part 1](../03-stainless-reference/python-output-observed-v1.md), drift row 8), and the configs are not in the evidence. The observations do not contradict
the rule. I and O (Feb and Aug 2026) use Rye and A uses uv (switched at 0.52.2, `A CHANGELOG.md:829@40155da`). This is
consistent with "no edition and no `use_uv` gives Rye", provided A's config sets an edition or `use_uv`, which is
unknown. The rule is therefore not corrected and not confirmed by a fixture.

**Still UNCONFIRMED**
1. What a fixture's config sets for edition or `use_uv`. Needs the isaacus config (pinned, task 303) read against I's
   Rye output.
2. How the idempotency header name is configured.
3. Webhooks, WebSockets and generated `environments`: no observed SDK has any ([part 2](../03-stainless-reference/python-output-observed-v1-2.md), topic 10).
4. Offset and limit pagination classes, and what triggers the JSONL decoder (A only).
5. What config decides the `Resource` class-name suffix (I and O have it, A does not).


### Update, 2026-11-10: the skeleton's own wording (ruling ON-27)

The Python walking skeleton (M4 task 325) emits a few strings that stainlex wrote itself, because the observed pages
record no generated text for them. Under ruling ON-27 such wording is allowed only as a recorded divergence. These are
the recorded divergences:

| Where | Stainlex's wording | Why it is not the observed text |
|---|---|---|
| `_client.py`, the constructor's docstring | Builds the client. An option not given falls back to its environment variable, else its default. | The observed docstring names the environment variables (topic 3), but its text is not recorded |
| `_client.py`, a missing required credential | The `<option>` client option must be set, by the argument or `<VARIABLE>`. | A missing key raises the package's error at construction (`I _client.py:76-80@12b6674`); its text is not recorded |
| `resources/<name>.py`, an empty path parameter | `<param>` must be a non-empty string, not `<value>` | The guard raises `ValueError` with a fixed message (part 2, topic 6); its text is not recorded |
| `_base_client.py`, `max_retries=None` | max_retries cannot be None; give 0 to turn retries off | `None` raises `TypeError` in the constructor (part 1, topic 4); its text is not recorded |
| `resources/<name>.py`, the comment before the keyword tail | Extra request parameters, for anything the arguments above do not cover. | The observed comment is paraphrased, not recorded (part 2, topic 6) |

`Request timed out.` and `Connection error.` are not on this list: they are observed (part 2, update of 2026-11-10).
M5 replaces each row once the observed text is recorded on an evidence page.


### Update, 2026-11-13: M5 evidence (task 400)

Source: [Python output observed, part 3](../03-stainless-reference/python-output-observed-v1-3.md). lithic-python
v0.130.0 (`a345491`, 2026-08-03, bannered, pre-stlc) is now pinned as a surface-only fixture. This updates
UNCONFIRMED item 3 above. Environments now have one observed instance. Webhooks have two, which disagree on
verification. WebSockets still have one.

**Task 407 builds:**
- `_models.py` and `_response.py` as planned.
- The `_streaming.py` template, made of two parts:
  - The stock loop. L and O are identical here (clause (a)), and neither has an event dispatch.
  - The `on_event` slot, written to the F14 contract.
  Whether A's dispatch is codegen is **UNCONFIRMED**, because the cache has no history. Nothing is recorded as codegen.
- `_decoders/jsonl.py`. Its names are admitted by rule (c), and its body is written fresh to F14.

**Task 411** writes environments from L's shape (part 3 §1):
- a module-level `ENVIRONMENTS` map, exported from the package;
- a `Literal`-typed `environment=` argument before `base_url`;
- the order: `base_url`, then `environment`, then `<PREFIX>_BASE_URL`, then the first entry;
- "Ambiguous URL" and "Unknown environment" `ValueError`s;
- `copy(environment=...)`.

**Task 416 builds:**
- **The webhook surface that L and P share:**
  - `Webhooks` and `AsyncWebhooks`, with plain `def` methods;
  - `unwrap(payload, headers, *, secret=None)` and `verify_signature(...)`;
  - the `webhook_secret` option, read from `<PREFIX>_WEBHOOK_SECRET`;
  - the three `webhook-*` headers through `get_required_header`;
  - a `ValueError` when no secret is set.

  **Open for the controller:** the two instances verify differently.
  - L delegates to `standardwebhooks` behind a `webhooks` extra, with no `tolerance` argument and an untyped `unwrap`.
  - P checks the HMAC by hand with `tolerance=300`, has no extra and returns a typed `unwrap`.

  The plan's line for 416 names P's shape. The documented `standardwebhooks_extra_name` key matches L's.
- **The WebSocket `connect(...)` manager and connection**, from P's single bannered instance (part 2 §15.3). The extra
  name comes from `websockets_extra_name`. Its default when the key is unset is **UNCONFIRMED**.

**Stays "phase 3, re-check on new evidence":**
- the config that chooses library delegation or a hand-written check;
- the default name of the webhooks extra and of the WebSocket extra;
- whether `unwrap`/`verify_signature` are fixed output or come from method config;
- WebSocket reconnect, ping or backoff, and naming for spec-generated or multiple WebSocket methods;
- `{var}` server variables and per-environment variables;
- the shape of OAuth client credentials. Neither L nor P has it, and task 414 writes to the F11 contract;
- who wrote A's `_streaming.py` dispatch and `_decoders/jsonl.py`.

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md),
[F11](f11-authentication.md), [F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md),
[F14](f14-streaming-and-websockets.md), [F15](f15-file-uploads.md), [F16](f16-errors.md),
[F17](f17-webhooks.md), [F18](f18-escape-hatches.md), [F19](f19-serialisation-and-presence.md),
[F20](f20-target-contract.md), [F34](f34-readme-and-repo-scaffolding.md),
[F35](f35-tests-and-mock-server.md)
**Applies:** [P1, P2, P4, P7, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**Update 2026-11-13 (controller).** The "open for the controller" point above is settled by [ON-49](../06-decisions/overnight-decisions-2026-11-11.md): task 416 follows lithic-python 0.130.0 (`standardwebhooks` behind the extra, no `tolerance`, untyped `unwrap`, `parse`/`parse_unsafe`), and an unset `standardwebhooks_extra_name` is an `Unsupported/NotYetWritten` refusal owned by phase 3, per ON-49's 2026-11-14 correction (it was first written as `Config/NotYetHonoured`; WebSockets are refused whole, see [the webhooks notes](f22-python-webhooks.md)).

**Update 2026-11-13 (task 405).** The runtime core now ships `_types`, `_compat`, `_qs`, `_files` and the `_utils`
package, written fresh to O (`b90fe1f`). `Querystring` defaults to `repeat` and `brackets`, and implements all four
array formats. `deepcopy_with_paths` is written to O's shape and wired to no option. Each file's evidence and
admission clause are in `pythonRuntimeProvenance` (`packages/targets/python/src/constants/python-runtime-provenance.constant.ts`),
not in the shipped files (ON-53). The diff table is in
[part 3](../03-stainless-reference/python-output-observed-v1-3.md). The runtime now imports `typing-extensions`, `anyio`
and `sniffio`, so `pyproject.toml` declares O's ranges for them.

**Update 2026-11-13 (task 405, ON-56).** Docstrings and comments in the shipped runtime files are a permitted class
of divergence. stainlex writes them fresh (G20) and adds no provenance to them (ON-53), so none needs its own row in
the table above. Caller-visible text stays as the reference has it, which is what ON-27 keeps verbatim: exception and
error messages, warning text, and the sentinel docstrings already ruled on. Every `timeout` argument also changed. The
runtime's `make_request_options`, the generated resource methods and the generated client constructor now take O's
`float | httpx.Timeout | None | NotGiven` (`O _base_client.py:1957`, `O resources/agencies_with_coverage.py:50`,
`O _client.py:123@b90fe1f`), so `timeout=5.0` type-checks.

**Update 2026-11-13 (task 406).** The runtime core now ships the base client, written fresh to O (`b90fe1f`): the
retries, the platform and retry headers, request building, the page bases and `AsyncPaginator`, the sync and async
httpx clients, `DefaultAioHttpClient`, and the idempotency slot, `None` by default. `_models.py` gains the request
options the base client needs. The stream, raw-response, cast-override and response-class paths need `_response.py`
and `_streaming.py`, so they wait for task 407. Until then a response is parsed as JSON into the model, with no
nested construction. `pyproject.toml` now declares `distro` and the `aiohttp` extra, `_constants.py` declares the
connection limits, and the generated client passes `_strict_response_validation`, `False` by default. The details
read alongside are in [part 3](../03-stainless-reference/python-output-observed-v1-3.md).

**Update 2026-11-13 (task 412).** `pagination.py` is generated output (bannered like the other generated modules, no stainlex
provenance, docstrings and comments written fresh under ON-56) and exists only in an SDK with a scheme. The rules, the refusals and
the evidence are in [F13](f13-pagination.md). The `_resource.py` template gains `self._get_api_list = client.get_api_list`
(`O _resource.py:24@b90fe1f`), which a list method calls. Until task 407 builds a page's items as their model, the
`cursor_id` page cannot read an id from the dict items the 406 interim leaves; its process test stands in for that step.

**2026-11-13 (M5 task 407): runtime 3.** `_models.py` is now O's whole module, written fresh: models are built
from responses without validation, nested values included, and keep unknown fields under Pydantic v1 and v2;
`EagerIterable` ships unwired, as in O. `_response.py` (the parsed, raw and streamed responses and their wrappers)
and `_streaming.py` ship bannerless, as in I and O, and the base client's stream, raw-response, cast-override and
response-class paths are restored, replacing the interim parser. `_streaming.py`'s event loops are written from
`streaming.on_event` to the F14 contract: the default list writes the stock loop byte for byte. The task 400 check on
A's dispatch stays UNCONFIRMED (no history read), so the slot is contract-written and its provenance UNCONFIRMED, not
recorded as codegen. The error class and messages of the `error` action and of `error_property` are UNCONFIRMED: the
stock loop has none, A raises a status error and openai-python an `APIError`; stainlex raises `APIError` with no
status, taking the message from the error's `message` (a recorded ON-27 divergence). `_decoders/jsonl.py` ships only
when a JSON Lines method is written (clause (c), names only), with `_response.py`'s JSON Lines branch; a blank line is
skipped, per contract 6, where A's decoder would fail on it. On-event rules are not applied to a JSON Lines stream in
Python. Details: [part 3](../03-stainless-reference/python-output-observed-v1-3.md).

**2026-11-14 (M5 task 407, fix round 1).** With 407 on top of 412, a `cursor_id` page's items are built as its model
by `construct_type`, so 412's stand-in fixture in `test_pagination.py` is removed. An empty `event_type` list is now
refused by the config schema (see [F14](f14-streaming-and-websockets.md)), so no target writes a handler with no
condition. With task 410 in, its interim seam is gone: resource modules declare the four response wrappers and the
`with_raw_response`/`with_streaming_response` properties, and streaming methods are no longer refused by the scope
check. A JSON Lines method is still refused by the resource writer (`resource-stream-parts.service.ts`), so
`_decoders/jsonl.py` ships in no real build yet.

**Update 2026-11-14 (task 411).** The generated client writes both classes from one renderer: the sync class and
`AsyncX`, each with `copy` and `with_options = copy`, the `X-Stainless-Async` header (`"false"` or `async:<library>`),
`Client` and `AsyncClient` aliases, and the observed missing-credential message (`I _client.py:73-80@12b6674`).
- **Base URL.** `<PREFIX>_BASE_URL` is read when `base_url` is not given, the prefix being the model's
  `environmentVariablePrefix` (`I _client.py:84@12b6674`, `L _client.py:187@a345491`; O's `ONEBUSAWAY_SDK_BASE_URL` is the
  part 1 UNCONFIRMED item 9). One environment writes the observed single-environment shape (the URL as a literal).
  Two or more write lithic-python's: the `ENVIRONMENTS` map, the `environment` literal and the four-step resolution
  (`L _client.py:129-209@a345491`). That one environment writes no map is inferred from I and O having neither, and is
  UNCONFIRMED as a rule. Server variables stay refused.
- **`qs`** writes both `array_format` and `nested_format` from `query_settings` (comma and brackets when unset).
  `I _client.py:140@12b6674` writes only `array_format="comma"`, which is the same behaviour, since the runtime's
  `nested_format` default is `brackets`.
- **Constants.** The timeout is written as `timeout=60` (O), so the read-timeout header says `60`. The three
  `client_settings.python.default_http_limits` keys are now honoured: each limit set replaces its stock value
  (100 and 20), and `keepalive_expiry`, which I and O do not write, appears only when set (its Python spelling is UNCONFIRMED).
- **Package root.** Re-exports `AsyncX`, `AsyncClient`, `Timeout`, `Transport`, `ProxiesTypes`, `RequestOptions`, the
  three constants, the three default httpx clients, `types`, the lazy `resources`, and the `__module__` rewrite
  (`O __init__.py@b90fe1f`, `I __init__.py:81-91@12b6674`); `ENVIRONMENTS` only with two or more environments.
- **Wrappers (rebased on 407).** Each client class has `with_raw_response` and `with_streaming_response`, and the four
  wrapper classes behind them (`<Client>WithRawResponse`, `<Client>WithStreamedResponse`, async twins), each giving a
  resource's wrapper (`I _client.py:128-135,439-583@12b6674`). The package root also re-exports `Stream`, `AsyncStream`,
  `APIResponse`, `AsyncAPIResponse` and `APIResponseValidationError` (`I __init__.py:8,11,27,62-63@12b6674`).
- **Not yet.** `<PREFIX>_CUSTOM_HEADERS` and `<PREFIX>_LOG` (task 415). `_exceptions.py` stays a template: it has
  nothing that varies but the client's name.

**Update 2026-11-14 (task 414).** The generated client writes authentication to the F11 contract. Evidence letters: I =
isaacus-python `@12b6674`, A = anthropic-sdk-python `@40155da`, O = OneBusAway python-sdk `@b90fe1f`.
- **Credentials.** Any credential option of a bearer, basic, header API key, query API key or OAuth2 scheme is written,
  required or `nullable`. A required one raises the package's error at construction (`I _client.py:73-80`); a nullable
  one is `str | None`, read from its variable and left `None` (`A _client.py:55-56,92-98`). One bearer scheme with a
  required token keeps I's two-line `auth_headers` (`I _client.py:143-146`). Otherwise each header scheme is a helper
  property returning `{}` while a credential of it is unset, merged by `auth_headers` (`A _client.py:157-172`). The
  helper is named after its scheme, `_bearer_auth` for `BearerAuth` (agrees with A's two helpers, but A's scheme names are
  not cached: UNCONFIRMED). The scheme keyword replaces `Bearer` and `Basic`.
- **Query key.** The `default_query` override puts the key before the caller's own query (`O _client.py:378-386`), and
  leaves it out while a nullable key is unset. O's `_get_api_key_query_param` hook (`O _client.py:439`) is not written:
  nothing in the runtime calls it.
- **Basic.** `Basic base64(username:password)`, unencoded under `disable_base64`, nothing while either part is unset. No
  Python SDK shows it (UNCONFIRMED); it follows the F11 contract in the helper shape.
- **`_validate_headers`.** Written when every credential is nullable, with no per-endpoint security and at least one
  header-writing scheme, an OAuth2 token's `Authorization` included (the token is added before the check, so a client
  given only `client_id` and `client_secret` passes). A's three conditions fold into two, with its message verbatim,
  including the quotation marks it carries (`A _client.py:185-198`). Its option and header lists generalise A's
  two-credential wording, and a set query key also passes: both UNCONFIRMED.
- **Per-endpoint security (edition 2026-01-30, F11 contract 5).** No admitted Python source shows it, so the shape is
  private (UNCONFIRMED). Each resource method passes its alternatives as the call's `security` option
  (`make_request_options(security=[{...}, ...])`; `{}` alone for an operation with no security), a private field of
  `FinalRequestOptions` and `RequestOptions` that the runtime files carry as a recorded delta. `_prepare_options`, the
  hook the base client runs once per attempt (`I _base_client.py:915,986@12b6674`), leaves out the credentials the first
  satisfiable alternative does not name. `{}` sends none. With no alternative met, the client raises its error before
  sending. A request with no `security` (a custom `client.get`, a next-page URL) sends every credential set, as contract
  4 has it. openai-python 2.54.0 shows a per-request `security` option set by its resource methods, but it is
  Castiron-bannered, so it is a lead only. An earlier version of this task matched the endpoint from the method and URL;
  it was replaced because an id equal to a literal sibling, an absolute URL and an overlap of equal specificity chose the
  wrong endpoint.
- **OAuth2 client credentials (contract 6).** `runtime/oauth/_oauth.py`, shipped with the banner and only with a
  `tokenUrl`, holds `OAuthTokens` and `AsyncOAuthTokens`: lazy fetch, one token per sorted scope set, single-flight,
  replaced 30 s before `expires_in` (a non-numeric `expires_in` means no expiry; 30 or less is always stale), a failed
  fetch forgotten. The token request is a form `POST` through the client's own pipeline (retries included) with `Basic`
  over the form-encoded pair, and omits the client's other credentials. The token is attached in `_prepare_options`
  unless the caller gave an `Authorization` header. A 401 to a call that sent a token discards it and sends the call
  once more, with the call's remaining retries and the retry count of the rejected attempt, keeping its idempotency key
  (as the TypeScript target does); a second 401 is `AuthenticationError`. The backoff of a replay's own retries
  restarts its schedule (UNCONFIRMED). It is in the manifest under the `contract` clause; the `security` option is a
  recorded delta on the three clause (a) files it touches. Specs: `python-auth.process.spec.ts`.
- **Refused.** A digest scheme, an API key in a cookie, two schemes that write one header, and a credential no option
  supplies. The two-schemes-one-header refusal is a Python gap, not TypeScript parity: TypeScript lifted
  `duplicateAuthHeader` under per-endpoint security (F11 note of 2026-11-13, ON-5), and keeps it only without
  per-endpoint security or for an alternative that needs both schemes. The skeleton's former rules (a required bearer
  token only, one option for one scheme, security equal to every credential) are lifted.
- **Not yet.** (The idempotency header is written since task 415: see the F22 task 415 notes.) The tests build the conformance fixtures with two changes: the
  `auth-oauth` model has no idempotency header, and the `list` and `search` methods of `auth`, which answer arrays the
  skeleton does not write, answer the `Record` model like `retrieve`. So the real `auth` and `auth-oauth` fixtures are
  still refused for Python.

**Update 2026-11-14 (task 416): webhooks written, WebSockets refused.** Task 416 writes one verified webhook-unwrap method
from lithic-python 0.130.0 (ON-49) and refuses every WebSocket method and an unset `standardwebhooks_extra_name` as
`Unsupported/NotYetWritten`, owner phase 3. The detail, citations and UNCONFIRMED choices are on
[Python target, webhooks and WebSockets notes](f22-python-webhooks.md).

**Task 415 notes** (headers, idempotency, logging and JSON Lines `on_event`, in their own page): [F22 status notes](f22-python-status.md).
**Task 420 notes** (scripts, the CI file and their open items, in their own page): [F22 scripts notes](f22-python-scripts.md).

<!-- source: 02-spec/f23-go.md -->

## F23 — Go target

**Area: target · Phase 2 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the Go target writer: it turns the SDK model into a Go module that uses functional options,
`context.Context` on every call, and iterators for pages and streams ([P4](../01-principles/principles.md)).
It is one of the three v1 SDK targets ([D3](../06-decisions/decision-log.md)), and the
[Terraform](f29-terraform.md) and [CLI](f30-cli-target.md) targets are built on its output.

**Must do**
- **Supported Go.** Emit the `go` directive from `options.go_language_version` when set. Stainless did
  not document a default on its Go page (**UNCONFIRMED**); lithic-go declares `go 1.22`, openai-go
  `go 1.26` under its own policy. Stainlex defaults to the version the migrated SDK already declares,
  and to `1.22` for a new SDK.
- **Module path.** `options.go_module_path_override` sets the module path; otherwise it is derived from
  the production repo URL. From major version 2 the `/vN` suffix is appended
  ([Go docs](https://www.stainless.com/docs/sdks/go/)). The Go docs' examples also show a
  `module_path` key that the config reference does not list (**UNCONFIRMED**). Stainlex accepts both;
  if both are set they must agree, otherwise it is the Error `Go/ModulePathConflict` naming both keys
  ([F4](f04-diagnostics.md)). Written (M5b task 443): `module_path`, else the override, else
  `github.com/<org>/<repo>` from `production_repo` (all four observed SDKs, no `/vN`; the `/vN` suffix is not
  added and stays UNCONFIRMED), per [Go output observed](../03-stainless-reference/go-output-observed-v1.md).
- **Two surface generations.** Stainless shipped a v1 and a v2 Go surface
  ([Go changelog](https://www.stainless.com/changelog/products/go)). Both must be reproducible exactly,
  because existing SDKs export one or the other:
  - **v1** (lithic-go): request fields wrapped as `param.Field[T]` set with `F()`, `Null[T]()`, `Raw[T]()`;
    response metadata via `.JSON.X.IsNull()` / `IsMissing()`.
  - **v2** (openai-go): optional fields as `param.Opt[T]` with `omitzero`; unions as structs with
    `OfX` fields and `AsAny()`; `.JSON.X.Valid()`.
  - `options.enable_v2` (default false) and `options.code_style` (`v1`, `v2_migration`, `v2`) select
    the generation. Their exact interaction is not documented; the mapping is inferred from the two
    baseline repos (**UNCONFIRMED**).
  - Written (M5b task 444, `SurfaceSelectionService`): `enable_v2: true` selects v2 and anything else, no option
    included, selects v1. The [config reference](../03-stainless-reference/config-reference-targets.md) (retrieved
    2026-11-10) states that `enable_v2` turns on the V2 generator with default `false`, and states no effect for
    `code_style` ("Undocumented; its meaning is UNCONFIRMED"), so `code_style` selects nothing and still reports
    `Config/NotYetHonoured`. The one rule on it is stainlex-only and a literal reading of the names: `enable_v2: true`
    with `code_style: v1`, or an explicit `enable_v2: false` with `code_style: v2`, is the Error
    `Go/ConflictingSurfaceOptions` ([F4](f04-diagnostics.md)). `code_style: v2_migration` and a string `enable_v2` select
    nothing and are `Unsupported/NotYetWritten`, as is the v1 surface until its writer lands.
- **Package layout**, matching lithic-go: a flat root package (`client.go`, `aliases.go`, `field.go`, one
  `<resource>.go` with `<resource>_test.go` per resource), plus `option/`, `internal/`, `shared/`,
  `packages/pagination/`, `lib/` (custom code) and `examples/`. The v2 surface adds
  `packages/{param,respjson,ssestream}`.
- **Other options** (all from the [config reference](https://www.stainless.com/docs/reference/config/)):
  - `option_package_name` renames the `option` package; `client_name` renames `Client` and `NewClient`.
  - `union_property_getters` adds getters on unions; `subtle_union_naming` drops the `Union` suffix and
    `Of` prefix.
  - `remove_params_suffix` (v2 only) drops `Params` from parameter type names.
  - `path_param_encoding` controls escaping of path parameters.
  - `escape_html_in_json` (default true) controls HTML escaping in encoded JSON.
  - `nullable_map_items` makes nullable map and array items pointers; it defaults to true from
    `go.2026-04-15` ([F3](f03-editions.md)).
  - `back_compat_options_field_name: false` makes the legacy options field private.
- **Editions.** Accept every documented Go edition string verbatim, including `go.2026-2-3`, which the
  config reference spells that way and which looks malformed. Stainlex does not normalise it. What
  `go.2026-2-3` and `go.2026-03-10` changed is **UNCONFIRMED**.
  Written (M5b task 444): all four are accepted verbatim; `go.2026-2-3` and `go.2026-03-10` raise
  `Config/UnverifiedEdition` and switch nothing on, so they behave as `go.2025-10-08`; `go.2026-04-15` raises it too (its
  other changes are UNCONFIRMED) and switches on `nullable_map_items` by default (`nullable_map_items: false` opts out),
  carried on the Go target model. No Go edition sets a default timeout.
- **Enum nominal types.** `x-stainless-nominal`, owned here and parsed by [F8](f08-openapi-extensions.md), makes an
  enum a distinct Go type.

**Runtime features in Go**

| Feature | How it surfaces |
|---|---|
| [F10](f10-client-and-environments.md) Client and environments | `NewClient(opts ...option.RequestOption)`; `option.WithEnvironmentSandbox()`; `option.WithBaseURL` and `<PREFIX>_BASE_URL` |
| [F11](f11-authentication.md) Authentication | `option.WithAPIKey(...)` and friends, read from environment variables by default |
| [F12](f12-retries-timeouts-idempotency.md) Retries, timeouts, idempotency | `option.WithMaxRetries`, `option.WithRequestTimeout` (per attempt); **no default timeout**, the `context` deadline governs |
| [F13](f13-pagination.md) Pagination | `iter := client.X.ListAutoPaging(ctx, p); for iter.Next() { iter.Current() }; iter.Err()`; `page.GetNextPage()` |
| [F14](f14-streaming-and-websockets.md) Streaming and WebSockets | `stream := client.X.NewStreaming(ctx, p)` with the same `Next/Current/Err` shape |
| [F15](f15-file-uploads.md) Uploads | `io.Reader`, plus a `File(reader, name, contentType)` helper |
| [F16](f16-errors.md) Errors | One `*Error` type (via `errors.As`) carrying `StatusCode`, `DumpRequest`, `DumpResponse`; transport errors returned as is |
| [F17](f17-webhooks.md) Webhooks | `client.Webhooks.Unwrap(body, header)` (or the configured names) |
| [F18](f18-escape-hatches.md) Escape hatches | `option.WithResponseInto`, `client.Get/Post`, `option.WithJSONSet`/`WithQuerySet`/`WithHeader`, `option.WithHTTPClient`, `option.WithMiddleware` (applied left to right) |
| [F19](f19-serialisation-and-presence.md) Serialisation | v1 `Null[T]()` / v2 `param.Null`; unknown response fields in `ExtraFields` |

**Stainless behaviour honoured**
- `package_name` (required) names the root package ([config reference](https://www.stainless.com/docs/reference/config/)).
- Every `options.*` key above, with its documented default.
- Go has no registry: merging the release PR creates a `vX.Y.Z` tag and the module proxy serves it
  ([Go docs](https://www.stainless.com/docs/sdks/go/)). Tagging is owned by
  [F38](f38-versioning-and-release.md).
- References: [Go target](../03-stainless-reference/targets/go.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).
- `x-stainless-go-rename-response-model` (on a schema) keeps a param-only model's previous Go name
  once the model also appears in responses. It is advised by the `Go/AddedParamsSuffix` Warning and
  documented only on the [diagnostics page](https://www.stainless.com/docs/reference/diagnostics/),
  so its exact semantics are **UNCONFIRMED** ([OpenAPI extensions](../03-stainless-reference/openapi-extensions.md)).

**Known divergences** — the [F20 divergence table](f20-target-contract.md) records two for Go:
- no default timeout (reproduced under every Stainless-defined Go edition, `go.2025-10-08` through
  `go.2026-04-15`);
- no dedicated 409 error type (a shape difference; the status is reachable on `*Error`).

**Out of scope**
- A "V3" Go generator, mentioned only inside one option's description in the config reference
  (**UNCONFIRMED** that it existed).

**Evidence**
- https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/go/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/changelog/products/go, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-go, retrieved 2026-10-28.
- https://github.com/openai/openai-go, retrieved 2026-10-28.
- Notes: [raw 06 §4](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 02 §2](../99-method/raw/02-sdk-runtime-and-targets.md).

**Acceptance**
1. The generated SDK passes the [F20](f20-target-contract.md) conformance suite in both the v1 and the
   v2 surface, on the declared Go version and the latest Go release.
2. **Public-surface parity, structural checklist:** with the v1 surface against lithic-go, and with the
   v2 surface against openai-go. The same package layout; `NewClient` with functional options reading
   `<PREFIX>_API_KEY`; the `*Error` type with `DumpRequest`/`DumpResponse`; `ListAutoPaging` iterators;
   `option.WithResponseInto`; per-call `option.*` arguments.
3. The output-parity check ([output parity](../04-migration/output-parity.md)) passes against the last
   Stainless build of a migrated Go SDK.
4. `go vet ./...` and `go build ./...` succeed with no warnings.
5. Setting `module_path` and `go_module_path_override` to different values fails with an Error naming
   both keys.

### Update, 2026-11-10: settled from the observed output

Source: the observed Go SDKs (A anthropic-sdk-go `80df704`, H hypeman-go `8dd4897`, K knock-go `4b86a0d`, O OneBusAway
go-sdk `f279718`), as recorded in [Go output observed](../03-stainless-reference/go-output-observed-v1.md), retrieved 2026-11-10. Only bannered files
(`internal/requestconfig`, `client.go`, `option/`), `go.mod` and `.stats.yml` are cited, plus the README where named.
The v1 fixed runtime is **not** used: K and O are different generator vintages, and only `internal/param` is shown
identical, so the rest of it is not admissible yet ([design §3.4](../07-implementation/phase-2/m4-design-v1.md)).
The text above is left as written; this section supersedes it where they differ.

**Settled**
- **v1 and v2 are told apart by shape only.** No `.stats.yml` or README in any of the four carries an edition or
  version key, and the `X-Stainless-*` headers are identical across editions (`go-output-observed-v1`, "What decides
  v1 against v2"). The tell is the shape: v1 is `param.Field[T]` from `internal/param` with no `packages/param`, and
  v2 is `param.Opt[T]` from `packages/param` and `packages/respjson`. The `/vN` suffix does not predict it (next
  item). The mapping from `options.enable_v2` and `options.code_style` to a shape is still not observed.
- **No default timeout.** The README says requests do not time out and points callers at a context
  (`K README.md:226-228@4b86a0d`). `option.WithRequestTimeout` applies per attempt and only when earlier than the
  context deadline. The `X-Stainless-Timeout` header is deleted when no timeout is set.
- **Retry values.** `MaxRetries` defaults to 2 (`K internal/requestconfig/requestconfig.go:162@4b86a0d`). A request
  is not retried when its body cannot be replayed. It is retried on a transport error, on `x-should-retry` true, and
  on 408, 409, 429 and 5xx, and `x-should-retry` false stops it
  (`A internal/requestconfig/requestconfig.go:247-270@80df704`). The delay is `Retry-After-Ms`, then `Retry-After`
  (seconds or an HTTP date), else `0.5 s * 2^n` capped at 8 s, minus a random jitter of up to a quarter
  (`A requestconfig.go:364-376@80df704`). `WithMaxRetries` panics below zero. The `Retry-After` cap is by vintage:
  K honours a value only in 0 to below one minute with `time.Sleep` (`K requestconfig.go:363@4b86a0d`), and O honours
  any value floored at 0 with a context-aware sleep and the body closed first
  (`O requestconfig.go:369-370@f279718`). A parity fixture pins the vintage it came from.
- **Module path.** None of the four has a `/vN` suffix, including A at v1.31.0, which is already the v2 surface
  (`A go.mod:1@80df704`; its changelog puts "migrate to v2" at 0.2.0-beta.1, `A CHANGELOG.md:727@80df704`). All four
  are `github.com/<org>/<repo>`. The docs' rule that `/vN` is appended from major version 2 is neither confirmed nor
  contradicted: no observed SDK is at v2.x. The rule above stays as the documented behaviour, labelled UNCONFIRMED
  by observation.
- **`go` directive per fixture.** K 1.21, O 1.22, A 1.23.0 with a `toolchain` line, H 1.24.0 (`go.mod` in each; page
  "Module and dependencies"). The values follow generator vintage or the SDK's own setting, so there is no single
  observed default. The "`1.22` for a new SDK" above is kept only as the stainlex choice, and the Stainless default
  stays UNCONFIRMED. A migrated SDK keeps the version it declares.
- **Query format is set per params struct, not by one default.** Each params struct's `URLQuery()` passes its own
  `apiquery.QuerySettings{ArrayFormat, NestedFormat}` to the encoder. Observed in each SDK's own root files (bannered):
  K brackets and brackets (`K message.go:1407-1409@4b86a0d`), O repeat and brackets
  (`O arrivalanddeparture.go:767-769@f279718`), H comma and brackets (`H build.go:305-307@8dd4897`). The observed
  page counts A as comma and brackets (7 uses); that was not re-read here. So Stainlex has no fixed Go default and
  takes the format per params struct. Which input drives it (the `stainless.yml` or the OpenAPI `style` and
  `explode`) is UNCONFIRMED.

**Still UNCONFIRMED**
1. The `enable_v2` and `code_style` to shape mapping (no config is in the evidence).
2. The Stainless default `go` directive for a new SDK, and what `go.2026-2-3` and `go.2026-03-10` change.
3. Whether `/vN` is appended at major version 2 (no v2.x module observed).
4. The newer template's 10-minute `ResponseHeaderTimeout` on a cloned default transport
   (`H default_http_client.go:7-30@8dd4897`, also in O). It is a bannerless file in a v2 and a v1 SDK, so its
   admissibility is not shown. It does not change "no default request timeout".
5. The v1 fixed runtime shape (`field.go`, `apijson`, `apiquery`, `apiform`, `testutil`): not identical across K and
   O, so no shape item is settled from a single SDK.
6. The v1 streaming shape (K and O have none), `remove_params_suffix` in Go, path-parameter escaping, and the
   pagination type naming rule.

### Update, 2026-11-12: `default_http_client.go` carries the banner

Item 4 above is corrected, and the text above is left as written. `default_http_client.go` opens with the generated-file
banner in H (`H default_http_client.go:1@8dd4897`) and in O at v1.16.0. It is therefore admitted under the banner rule,
not unshown. The 10-minute `ResponseHeaderTimeout` on a cloned default transport, and
`WithHTTPClient(defaultHTTPClient())` as the first client default (`H client.go:35@8dd4897`), are both observed v2
behaviour. A's older `client.go` lacks them, a vintage difference. The Go walking skeleton writes both (M4 task 326).
It still sets no default request timeout. The skeleton's per-file runtime evidence is in
[Go output observed, continued](../03-stainless-reference/go-output-observed-v1-2.md).

### Update, 2026-11-13: the common runtime (M5 task 445)

The Go target's common runtime (`packages/targets/go/runtime/common/`) is written fresh to H and O, which agree on
these lines ([Go output observed, part 3](../03-stainless-reference/go-output-observed-v1-3.md), update of 2026-11-13).
The text above is left as written.
- **Retries.** `MaxRetries` 2 (`H internal/requestconfig/requestconfig.go:173@8dd4897`; `O :170@f279718`). The delay is
  `Retry-After-Ms`, then `Retry-After` in seconds or as an HTTP date, used as it is and floored at 0, with **no upper
  bound** (`H :273-326, :363-366@8dd4897`). Without one, it is `0.5 s * 2^n` capped at 8 s, less a random jitter of up
  to a quarter (`H :369-377`). A request is retried on a transport error, on `x-should-retry: true`, and on 408, 409,
  429 and 5xx; `x-should-retry: false` stops it; a body that cannot be read again is never sent again (`H :246-271`).
- **Timeouts.** No default request timeout; `X-Stainless-Timeout` is deleted when none is set (`H :188-194`). The
  default client sets a 10-minute `ResponseHeaderTimeout` on a copy of the standard transport
  (`H default_http_client.go:7-30@8dd4897`, identical in O).
- **The `"window"` OS comparison** is reproduced as observed in A, H and O (`H :41@8dd4897`, `O :42@f279718`): on
  Windows, `X-Stainless-OS` is `Other:windows`. A Go unit test in the runtime tree pins it.
- **Where the files differ by surface** (`requestconfig.go`, `apierror.go`, `requestoption.go`, `aliases.go`), they
  are written to H's v2 shape, the only surface the writer emits yet. The v1 lines are task 453's.
- **Provenance** of every runtime file the writer ships is in
  `packages/targets/go/src/constants/go-runtime-provenance.constant.ts` (path, citation, admission clause), and
  `runtime-provenance.spec.ts` fails on a shipped file without an entry (review focus 5). The shipped files carry the
  Stainless banner where H has it and no provenance comment.

### Update, 2026-11-13: the v1 runtime (M5 task 453)

The v1 runtime (`packages/targets/go/runtime/v1/`) is written fresh to O's vintage: `field.go` (`F`, `Null`, `Raw`
and the typed helpers), `internal/param`, and the v1 `apijson`, `apiquery` and `apiform` codecs, with
`internal/apierror` in v1's own shape. The text above is left as written; the bullet on surface lines in the update
before this one is superseded as follows.
- **Layers by surface.** An SDK ships `runtime/common/` plus the layer of its surface, `v1/` or `v2/`. `apierror.go`
  moved from `common/` to `v2/`, because it differs throughout (`respjson` in v2, `errorJSON` in v1,
  `O internal/apierror/apierror.go:17-36@f279718`).
- **Surface lines in the common files** are template slots each surface fills: v2's `URLQuery` returns an error
  (`H internal/requestconfig/requestconfig.go:118-122@8dd4897`), v1's does not (`O :119@f279718`); v1 adds
  `UseDefaultParam` (`O :196-202`). O's `interface{}` in some signatures (`O :91, :229, :571`) stays `any`: the two
  are one type, and O itself spells `any` elsewhere (`O field.go:23@f279718`). On v1, `aliases.go` holds only `Error`
  (`O aliases.go:10@f279718`).
- **Behaviour admitted under ON-50**, kept as O has it: `EscapeSJSONKey` on extra-field keys and union discriminators,
  and the `indices` query format as `key[i]` (`O internal/apiquery/encoder.go:234-240@f279718`). The strict-mode guard
  before the lenient time layouts is O's (`O internal/apijson/decoder.go:617-619@f279718`), not L's.
- **Go 1.22.** The v1 `go.mod` declares `go 1.22`, and the runtime builds and vets under it with the installed Go
  1.27.3. A run on a real Go 1.22 toolchain waits for task 465's toolchain seed.

### Update, 2026-11-13: v1 types and params (M5 task 454)

On v1 each written top-level resource's file holds its declared models, then each method's params; its service is
task 455's. The per-shape evidence is on [Go output observed, part 4](../03-stainless-reference/go-output-observed-v1-4.md). What v1 writes:
- response structs with their `xxxJSON` metadata, params structs of `param.Field[T]` with `apijson.MarshalRoot`;
- string enums, inline or declared, with `IsKnown()`; digit-leading values take the v1 form of ON-50;
- response unions as interfaces registered with `apijson.RegisterUnion`, when at least one variant is a primitive
  carried by `shared.Union*` and the rest are declared object models; `shared/union.go` holds those types;
- the params form of a declared union of primitives, `…UnionParam`, and of a declared object model, `…Param`;
- `format: uuid` as a `string` and `format: date-time` as a `time.Time`, each with its `format` tag;
- fields required first, then optional, with `id` and `token` leading each group (UNCONFIRMED beyond the pins).

What v1 refuses (`Unsupported/NotYetWritten`): a union of objects only (L writes a flattened struct whose rule is
UNCONFIRMED), a discriminated union, an inline union in a method's params, a params field of a `shared`-package model,
anything nullable in params, `allOf` compositions (so no embedded field is written), and formats other than `uuid`
and `date-time`.

### Update, 2026-11-13: v1 services and client (M5 task 455)

The v1 surface is written whole, so `inspect` no longer refuses it as a shape. Each resource file now leads with its
service, a pointer `*XService` built by `NewXService`, and its methods in O's vintage: `slices.Concat` for the
options, an empty path argument refused, `return res, err`. `client.go` is shared by both surfaces; on v1 its
`Client` holds pointer services and `NewClient` returns `*Client`. A method's response is written when it is an
object model, a list of them or a string; any other is refused. The evidence is on
[Go output observed, part 4](../03-stainless-reference/go-output-observed-v1-4.md#the-v1-services-and-client-task-455).

- **The options idiom.** The plan named K's `append(r.Options[:], opts...)`. O and L, the vintage reproduced, use
  `slices.Concat`, so that is what is written; K's form is a vintage difference.
- **One renderer for both surfaces** (fix round 1, 2026-11-14). The service and its methods are the same text on v1
  and v2 but for the pointer and each surface's result-type rule, so one renderer writes both.
- **`retrieve` is `Get`** on both surfaces (O agency.go:37-38, H device.go:50, L card.go:64), as `create` is `New`.
- **Excluded, read-only and write-only properties.** On both surfaces, a response struct drops write-only
  properties, a params form drops read-only ones, and a property or body field Go skips is dropped everywhere.
- **`Go/NameNotAllowed`.** On v1, `inspect` lists it for an enum value no pin names, next to the refused shape. It
  does not reach the collector yet. `ITargetWarning` has no severity, so core would raise it at Warning, which the
  catalogue forbids for this code. Core also raises no warning for a target with any refused shape, and this
  finding always comes with one.
- **Conformance.** `client/f10-acceptance-1-a` is replayed as a Go test against the v1 SDK. The conformance driver
  builds v2 only until task 461 gives it a v1 build variant.

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md),
[F11](f11-authentication.md), [F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md),
[F14](f14-streaming-and-websockets.md), [F15](f15-file-uploads.md), [F16](f16-errors.md),
[F17](f17-webhooks.md), [F18](f18-escape-hatches.md), [F19](f19-serialisation-and-presence.md),
[F20](f20-target-contract.md), [F34](f34-readme-and-repo-scaffolding.md),
[F35](f35-tests-and-mock-server.md)
**Applies:** [P1, P2, P4, P7, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f24-java.md -->

## F24 — Java target

**Area: target · Phase 4 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the Java target writer: it turns the SDK model into a multi-module Gradle project with
immutable builders, a synchronous and a `CompletableFuture`-based client, and a pluggable HTTP layer
defaulting to OkHttp ([P4](../01-principles/principles.md)).

**Must do**
- **Supported Java.** Emit bytecode for **Java 8** (`release=8`), built with a modern JDK toolchain, as
  every observed Stainless Java SDK does ([lithic-java](https://github.com/lithic-com/lithic-java)).
  Stainless did not document a generator minimum (**UNCONFIRMED** beyond observation).
- **Jackson.** Depend on Jackson with a compatibility floor of 2.13.4 and a runtime check that fails
  fast on an older version; the check can be disabled by the caller.
- **Implementation language.** Stainless wrote its Java SDKs' sources in Kotlin, compiled to a
  Java-friendly API. Stainlex may do the same and share one JVM target writer core with
  [F25](f25-kotlin.md); target writers use a typed code model plus static runtime files ([D12](../06-decisions/decision-log.md)). The public
  surface must be Java-idiomatic either way.
- **Module layout**, matching lithic-java (`<n>` is the artifact prefix):
  - `<n>-java` (umbrella, no code), `<n>-java-core` (all logic, no OkHttp; ships ProGuard rules and
    GraalVM metadata), `<n>-java-client-okhttp` (`XOkHttpClient`, `XOkHttpClientAsync`),
    `<n>-java-example`, `<n>-java-lib` (custom code), `<n>-java-proguard-test`.
  - `<n>-java-spring-boot-starter` when `publish.spring_boot_starter` is set.
  - `buildSrc/` convention plugins; `settings.gradle.kts` includes every directory with the prefix.
- **Idioms.**
  - `XOkHttpClient.fromEnv()` (system properties override environment variables) or
    `.builder()...build()`; `client.withOptions(o -> ...)` shares the connection pool.
  - Params are immutable `XParams.builder()...build()` objects.
  - Optional response fields return `Optional<T>`; `_field()` returns a `JsonField` that can be missing,
    null or present; unknown fields are in `_additionalProperties()`.
  - Responses validate lazily on access; `.validate()` or `responseValidation(true)` validates up front.
  - All exceptions are unchecked.
- **Publish extras** (all booleans): `publish.docs` (HTML docs in the published jar), `publish.proguard`,
  `publish.graalvm_metadata`, `publish.spring_boot_starter`
  ([Java docs](https://www.stainless.com/docs/sdks/java/), [Kotlin changelog](https://www.stainless.com/changelog/products/kotlin)).
- **Gradle memory.** `options.gradle_properties.jvm_min_memory` (default 2g) and `jvm_max_memory`
  (default 8g) are written to `gradle.properties`.

**Runtime features in Java**

| Feature | How it surfaces |
|---|---|
| [F10](f10-client-and-environments.md) Client and environments | Builder or `fromEnv()`; `.sandbox()` style environment methods; `baseUrl` |
| [F11](f11-authentication.md) Authentication | Builder methods such as `.apiKey(...)`, read from env or system properties |
| [F12](f12-retries-timeouts-idempotency.md) Retries, timeouts, idempotency | `.maxRetries(n)`, `.timeout(Duration)` (default 1 minute) on client or `RequestOptions` |
| [F13](f13-pagination.md) Pagination | `page.autoPager()` (an `Iterable`, with `.stream()`); `hasNextPage()`, `nextPage()`; async `autoPager().subscribe(...)` |
| [F14](f14-streaming-and-websockets.md) Streaming | `xStreaming(params)` returns closeable `StreamResponse<T>`; async returns `AsyncStreamResponse<T>` with `subscribe`; dual-mode endpoints get `create` and `createStreaming` |
| [F15](f15-file-uploads.md) Uploads | `Path`, `InputStream`, `byte[]`, or `MultipartField` with a filename |
| [F16](f16-errors.md) Errors | `XServiceException` subclasses per status, plus `XIoException`, `XRetryableException`, `XInvalidDataException` |
| [F17](f17-webhooks.md) Webhooks | `client.webhooks().unwrap(...)` or the configured names |
| [F18](f18-escape-hatches.md) Escape hatches | `withRawResponse()` → `HttpResponseFor<T>`; `putAdditionalHeader/QueryParam/BodyProperty`; custom `HttpClient` in `-core`; `.logLevel()` and `<PREFIX>_LOG` |
| [F19](f19-serialisation-and-presence.md) Serialisation | `JsonField`, `JsonValue`, `JsonMissing.of()` to omit; open enums with an unknown value |

**Stainless behaviour honoured**
- `targets.java.reverse_domain` (required) is the package namespace, which is public surface
  ([config reference](https://www.stainless.com/docs/reference/config/)).
- The publish extras and `options.gradle_properties.*` as above.
- Maven Central coordinates and credentials (`publish.maven.*`) are owned by [F39](f39-publishing.md).
- **Placement UNCONFIRMED:** raw 01 lists `docs`, `proguard`, `graalvm_metadata` and
  `spring_boot_starter` beside `maven` without a path; raw 02 and the key mapping place them under
  `publish`. Stainlex reads them under `publish` ([key mapping — targets](../04-migration/key-mapping-targets.md)).
- References: [Java target](../03-stainless-reference/targets/java.md),
  [config reference](../03-stainless-reference/config-reference.md).

**Known divergences** — the [F20 divergence table](f20-target-contract.md) records one shape difference:
no dedicated 409 exception class (the status is reachable on the service exception).

**Out of scope**
- A non-OkHttp default client. Others plug in through the `-core` `HttpClient` interface.

**Evidence**
- https://www.stainless.com/docs/sdks/java/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/changelog/products/kotlin, retrieved 2026-10-28.
- https://www.stainless.com/changelog/java-kotlin-supports-query-param-streaming-discriminators, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-java, retrieved 2026-10-28.
- https://github.com/openai/openai-java, retrieved 2026-10-28.
- Notes: [raw 06 §5](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. The generated SDK passes the [F20](f20-target-contract.md) conformance suite with the sync and the
   async client on Java 8 and the latest LTS.
2. **Structural parity** with lithic-java: the same module names, `fromEnv()` and builder construction,
   the same exception class names, `autoPager()`, `withRawResponse()`, `RequestOptions`.
3. The output-parity check ([output parity](../04-migration/output-parity.md)) passes against the last
   Stainless build of a migrated Java SDK.
4. The `-proguard-test` module passes with ProGuard enabled when `publish.proguard: true`.
5. With Jackson 2.12 on the classpath, client construction fails with the compatibility error unless the
   check is disabled.

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md), [F11](f11-authentication.md),
[F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md), [F14](f14-streaming-and-websockets.md),
[F15](f15-file-uploads.md), [F16](f16-errors.md), [F17](f17-webhooks.md), [F18](f18-escape-hatches.md),
[F19](f19-serialisation-and-presence.md), [F20](f20-target-contract.md),
[F34](f34-readme-and-repo-scaffolding.md), [F35](f35-tests-and-mock-server.md), [F39](f39-publishing.md)
**Applies:** [P2, P4, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f25-kotlin.md -->

## F25 — Kotlin target

**Area: target · Phase 4 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the Kotlin target writer: it produces the same multi-module Gradle shape as the
[Java target](f24-java.md), with a Kotlin-native surface — nullable types instead of `Optional`,
`suspend` functions for the async client, `Sequence` and `Flow` for paging
([P4](../01-principles/principles.md)).

**Must do**
- **Supported versions.** Target JVM 1.8 with Kotlin language and API version 1.8, built with a modern
  JDK toolchain and `kotlinx-coroutines-core`, as observed in
  [lithic-kotlin](https://github.com/lithic-com/lithic-kotlin). Stainless did not document a minimum
  (**UNCONFIRMED** beyond observation).
- **Shared JVM core.** The configuration keys are identical to Java's
  ([config reference](https://www.stainless.com/docs/reference/config/)). Stainlex may share one JVM
  code model with F24 ([D12](../06-decisions/decision-log.md)); the surfaces still differ as below.
- **Module layout**, matching lithic-kotlin: `<n>-kotlin` (umbrella), `<n>-kotlin-core`,
  `<n>-kotlin-client-okhttp`, `<n>-kotlin-example`, `<n>-kotlin-lib` (custom code),
  `<n>-kotlin-proguard-test`, plus the Spring Boot starter when enabled.
- **Idioms.**
  - Same builder, `fromEnv()` and `withOptions { it.maxRetries(3) }` shapes as Java, with lambdas.
  - Optional fields are nullable Kotlin types; `JsonField` / `JsonMissing` are as in Java.
  - `client.async()` exposes `suspend` functions, not `CompletableFuture`.
  - Sync `autoPager()` returns a `Sequence<T>`; async `autoPager()` returns a `Flow<T>`.
- **Streaming (source-read, not documented).** The sync client's `xStreaming(...)` returns a
  `StreamResponse<T>` that is `AutoCloseable`, exposes `asSequence()`, and is annotated
  `@MustBeClosed`; a stream the caller forgets is closed when it becomes unreachable. The raw variant
  returns `HttpResponseFor<StreamResponse<T>>` ([lithic-kotlin](https://github.com/lithic-com/lithic-kotlin)).
  **Observed in three repos, undocumented:** the Kotlin async client generates no streaming methods,
  and no `Flow`-based stream type exists ([dedalus-kotlin](https://github.com/dedalus-labs/dedalus-kotlin),
  [llama-stack-client-kotlin](https://github.com/ogx-ai/llama-stack-client-kotlin)).
- **Publish extras and Gradle memory** behave exactly as in [F24](f24-java.md).

**Runtime features in Kotlin**

| Feature | How it surfaces |
|---|---|
| [F10](f10-client-and-environments.md) Client and environments | Builder or `fromEnv()`; environment methods on the builder |
| [F11](f11-authentication.md) Authentication | Builder methods read from env or system properties |
| [F12](f12-retries-timeouts-idempotency.md) Retries, timeouts, idempotency | `maxRetries`, `timeout` (default 1 minute) on client or `RequestOptions` |
| [F13](f13-pagination.md) Pagination | `autoPager()` → `Sequence` (sync) or `Flow` (async); `hasNextPage()`, `nextPage()` |
| [F14](f14-streaming-and-websockets.md) Streaming | Sync `StreamResponse<T>` with `use { it.asSequence() }`; async: none under Stainless-defined editions (see divergences) |
| [F15](f15-file-uploads.md) Uploads | `Path`, `InputStream`, `ByteArray`, `MultipartField` |
| [F16](f16-errors.md) Errors | Same unchecked exception tree as Java |
| [F17](f17-webhooks.md) Webhooks | `client.webhooks().unwrap(...)` or the configured names |
| [F18](f18-escape-hatches.md) Escape hatches | `withRawResponse()`, `putAdditional*`, custom `HttpClient`, `logLevel` and `<PREFIX>_LOG` |
| [F19](f19-serialisation-and-presence.md) Serialisation | Nullable types plus `JsonField`, `JsonMissing`; open enums |

**Stainless behaviour honoured**
- `targets.kotlin.reverse_domain` (required), the publish extras (`docs`, `proguard`, `graalvm_metadata`,
  `spring_boot_starter`) and `options.gradle_properties.{jvm_min_memory, jvm_max_memory}` (2g / 8g), key
  for key as in Java ([Kotlin docs](https://www.stainless.com/docs/sdks/kotlin/)). The same placement
  caveat applies: stainlex reads the extras under `publish` (**UNCONFIRMED** placement).
- Maven coordinates and credentials (`publish.maven.*`) are owned by [F39](f39-publishing.md).
- References: [Kotlin target](../03-stainless-reference/targets/kotlin.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).

**Known divergences** — the [F20 divergence table](f20-target-contract.md) records:
- **No async streaming methods.** Reproduced under every Stainless-defined Kotlin edition (today only
  `kotlin.2025-10-08`); a stainlex-defined Kotlin edition adds `suspend`-friendly streaming (for
  example a `Flow<T>`) as the contract behaviour ([F3](f03-editions.md)). The new method shape is a stainlex design, specified when that edition is
  defined.
- No dedicated 409 exception class (shape difference).

**Out of scope**
- Kotlin Multiplatform. Every observed Stainless Kotlin SDK is JVM-only.

**Evidence**
- https://www.stainless.com/docs/sdks/kotlin/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/changelog/products/kotlin, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-kotlin, retrieved 2026-10-28.
- https://github.com/dedalus-labs/dedalus-kotlin, retrieved 2026-10-28.
- https://github.com/ogx-ai/llama-stack-client-kotlin, retrieved 2026-10-28.
- Notes: [raw 06 §5](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. The generated SDK passes the [F20](f20-target-contract.md) conformance suite, with the async-streaming
   scenarios accepted as a declared exception under Stainless-defined Kotlin editions only.
2. **Structural parity** with lithic-kotlin: the same module names, `Sequence`/`Flow` pagers,
   `StreamResponse<T>` with `asSequence()` and `@MustBeClosed`, and the same exception class names.
3. The output-parity check ([output parity](../04-migration/output-parity.md)) passes against the last
   Stainless build of a migrated Kotlin SDK.
4. A stream that is opened and dropped without `close()` releases its connection once garbage-collected.

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md), [F11](f11-authentication.md),
[F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md), [F14](f14-streaming-and-websockets.md),
[F15](f15-file-uploads.md), [F16](f16-errors.md), [F17](f17-webhooks.md), [F18](f18-escape-hatches.md),
[F19](f19-serialisation-and-presence.md), [F20](f20-target-contract.md), [F24](f24-java.md),
[F34](f34-readme-and-repo-scaffolding.md), [F35](f35-tests-and-mock-server.md), [F39](f39-publishing.md)
**Applies:** [P2, P4, P7, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f26-ruby.md -->

## F26 — Ruby target

**Area: target · Phase 4 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the Ruby target writer: it turns the SDK model into a gem with keyword-argument methods,
model classes that support pattern matching, and type signatures for both Sorbet (RBI) and RBS, using
only the standard library's `net/http` plus a connection pool ([P4](../01-principles/principles.md)).

**Must do**
- **Supported Ruby.** Stainless did not document a generator minimum (**UNCONFIRMED**). Observed
  `required_ruby_version` is `>= 3.3.0` in increase-ruby (raised from 3.2 in 2026-06) and openai-ruby,
  and `>= 3.2.0` in older output (anthropic-sdk-ruby). Stainlex keeps the floor a migrated gem already
  declares and uses `>= 3.3.0` for a new gem.
- **Dependencies:** `connection_pool` and `cgi` (moved out of the default gems for Ruby 4), plus a
  Standard Webhooks gem when a `webhook_unwrap` method exists. No `sorbet-runtime` dependency
  ([increase-ruby](https://github.com/Increase/increase-ruby)).
- **Package layout**, matching increase-ruby:
  - `lib/<gem>/` with `client.rb`, `errors.rb`, `file_part.rb`, `request_options.rb`, `version.rb`,
    `models.rb`, `models/`, `resources/`, and `internal/` (transport, the type system, pages).
  - `rbi/<gem>/` (Sorbet) and `sig/<gem>/` (RBS) mirroring `lib/`; YARD comments throughout.
  - `bin/publish-gem`.
- **Names.** `gem_name` (required) is the gem's name. `package_name` sets the root module and defaults to
  the PascalCase gem name. `options.client_name` renames the client class (default `Client`)
  ([config reference](https://www.stainless.com/docs/reference/config/)).
- **Idioms.**
  - `Gem::Client.new(api_key:, environment:, base_url:, max_retries:, timeout:, ...)`; each credential
    reads its environment variable by default.
  - Every method takes keyword arguments, or a params object splatted in, plus an optional
    `request_options:` hash.
  - Models subclass an internal `BaseModel`: hash-style access, pattern matching, structural equality,
    `to_h`, `deep_to_h`, `to_json`. Enums are tagged symbols. Field names that collide with Ruby keywords
    get a trailing underscore.
  - Clients are thread-safe; each holds a pool of up to `max(nprocs, 99)` connections.
- **Streaming method names.** A streaming endpoint gets a separate method whose name can be set with
  `streaming.method_name` (string, or a map with a `ruby` entry). That key is owned by
  [F14](f14-streaming-and-websockets.md).
- **README overrides.** Per-language README examples under `readme.ruby` are owned by
  [F34](f34-readme-and-repo-scaffolding.md).

**Runtime features in Ruby**

| Feature | How it surfaces |
|---|---|
| [F10](f10-client-and-environments.md) Client and environments | `Client.new(environment:, base_url:)`; `<PREFIX>_BASE_URL` |
| [F11](f11-authentication.md) Authentication | Keyword credentials defaulting to environment variables |
| [F12](f12-retries-timeouts-idempotency.md) Retries, timeouts, idempotency | `max_retries:` (2), `timeout:` (60 s, `nil` disables), `initial_retry_delay:`, `max_retry_delay:`; `request_options: {idempotency_key:}`; generated key prefix `<gem>-ruby-retry-` |
| [F13](f13-pagination.md) Pagination | `page.auto_paging_each { }`; `page.next_page?`, `page.next_page` |
| [F14](f14-streaming-and-websockets.md) Streaming | Separate streaming method returning an `Enumerator` that closes the connection when exhausted or collected |
| [F15](f15-file-uploads.md) Uploads | `String`, `Pathname`, `StringIO`, IO, or `FilePart.new(content, filename:, content_type:)`; a raw IO disables retries |
| [F16](f16-errors.md) Errors | `Errors::APIError` → `APIConnectionError` (`APITimeoutError`) and `APIStatusError` with 400–429 subclasses incl. `ConflictError` |
| [F17](f17-webhooks.md) Webhooks | `client.webhooks.unwrap(body, headers:)` |
| [F18](f18-escape-hatches.md) Escape hatches | `client.request(method:, path:, ...)`; `request_options: {extra_query:, extra_headers:, extra_body:}`; `obj[:undocumented]`; raw-response access **UNCONFIRMED** (`last_response` seen only in openai-ruby) |
| [F19](f19-serialisation-and-presence.md) Serialisation | Omitted keyword vs explicit `nil`; exact serialisation rules **UNCONFIRMED** |

**Stainless behaviour honoured**
- `gem_name`, `package_name`, `options.client_name` as above
  ([Ruby docs](https://www.stainless.com/docs/sdks/ruby/)).
- RubyGems publishing (`publish.rubygems`) is owned by [F39](f39-publishing.md).
- References: [Ruby target](../03-stainless-reference/targets/ruby.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).

**Known divergences** — the [F20 divergence table](f20-target-contract.md) records two for Ruby, both
reproduced under every Stainless-defined Ruby edition (today only `ruby.2025-10-08`):
- 409 is not retried;
- the first retry waits 0 s unless the server sends a retry header (quadratic backoff).

**Out of scope**
- Fiber-scheduler cooperation, documented only in openai-ruby (**UNCONFIRMED** as a generator feature).

**Evidence**
- https://www.stainless.com/docs/sdks/ruby/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/changelog/products/ruby, retrieved 2026-10-28.
- https://github.com/Increase/increase-ruby, retrieved 2026-10-28.
- https://github.com/openai/openai-ruby, retrieved 2026-10-28.
- https://github.com/anthropics/anthropic-sdk-ruby, retrieved 2026-10-28.
- Notes: [raw 06 §6](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. The generated gem passes the [F20](f20-target-contract.md) conformance suite, with the two Ruby
   divergences accepted only under Stainless-defined Ruby editions.
2. **Structural parity** with increase-ruby: the same `lib/`, `rbi/` and `sig/` layout, client
   constructor keywords, error class names, `auto_paging_each`, and `request_options:` keys.
3. The output-parity check ([output parity](../04-migration/output-parity.md)) passes against the last
   Stainless build of a migrated Ruby SDK.
4. `srb tc` and `steep check` (or `rbs validate`) pass on the generated signatures.

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md), [F11](f11-authentication.md),
[F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md), [F14](f14-streaming-and-websockets.md),
[F15](f15-file-uploads.md), [F16](f16-errors.md), [F17](f17-webhooks.md), [F18](f18-escape-hatches.md),
[F19](f19-serialisation-and-presence.md), [F20](f20-target-contract.md),
[F34](f34-readme-and-repo-scaffolding.md), [F35](f35-tests-and-mock-server.md), [F39](f39-publishing.md)
**Applies:** [P2, P4, P7, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f27-php.md -->

## F27 — PHP target

**Area: target · Phase 4 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the PHP target writer: it turns the SDK model into a Composer package with named-argument
methods and immutable value objects, which sends requests through any **PSR-18** HTTP client the
user installs ([P4](../01-principles/principles.md)).

**Must do**
- **Supported PHP.** Emit `"php": "^8.1"`, as every observed Stainless PHP SDK declares
  ([dodopayments-php](https://github.com/dodopayments/dodopayments-php),
  [anthropic-sdk-php](https://github.com/anthropics/anthropic-sdk-php)). The docs state no version
  (**UNCONFIRMED** as a generator default).
- **HTTP layer.** Discover a PSR-18 client and PSR-17 request, URI and stream factories through
  `php-http/discovery`. Each can be overridden per client and per request. The SDK bundles no HTTP
  client; the README tells users to install one (Guzzle is the documented suggestion).
- **Package layout**, matching dodopayments-php:
  - `src/Client.php`, `src/RequestOptions.php`, `src/Version.php`.
  - `src/<Resource>/` for models and params; `src/Services/<X>Service.php` and `<X>RawService.php`;
    `src/ServiceContracts/` interfaces; a page class per pagination scheme.
  - `src/Core/` for the base client, file params, type conversion, exceptions and the raw-response and
    streaming implementations.
  - PSR-4 autoloading; tests with Pest/PHPUnit; PHPStan and php-cs-fixer in the scripts.
- **Names.** `package_name` (required) is the root namespace (`acme` → `Acme\Client`).
  `composer_package_name` is the Packagist name (`vendor/package`)
  ([config reference](https://www.stainless.com/docs/reference/config/)).
- **Idioms.**
  - `new Client(apiKey: ..., environment: ..., requestOptions: [...])`.
  - Every method takes named arguments, or a params object, plus `requestOptions:` (an array or a
    `RequestOptions`). A request-level option replaces the client-level value.
  - Value objects build with `X::with(...)` or `->withFoo()`, and implement `ArrayAccess`.
  - An omitted property is unset on the object; reading it returns null.
- **No async.** No asynchronous API was observed in Stainless PHP output (**UNCONFIRMED** that none
  existed); stainlex emits none.

**Runtime features in PHP**

| Feature | How it surfaces |
|---|---|
| [F10](f10-client-and-environments.md) Client and environments | Constructor named arguments; `environment:`; `baseUrl:` |
| [F11](f11-authentication.md) Authentication | Named credential arguments with environment-variable defaults |
| [F12](f12-retries-timeouts-idempotency.md) Retries, timeouts, idempotency | `maxRetries` (2), `initialRetryDelay` (0.5), `maxRetryDelay` (8.0); `timeout` declared but enforced by the PSR-18 transport; idempotency key prefix `stainless-php-retry-` |
| [F13](f13-pagination.md) Pagination | Pages implement `IteratorAggregate`; `getItems()`, `hasNextPage()`, `getNextPage()`, `pagingEachItem()` |
| [F14](f14-streaming-and-websockets.md) Streaming | A separate method with a `Stream` suffix returning an iterable stream that cleans up its resource |
| [F15](f15-file-uploads.md) Uploads | `FileParam::fromResource(...)`, `FileParam::fromString(...)` |
| [F16](f16-errors.md) Errors | Root `<Name>Exception` → `APIException` → `APIConnectionException` (`APITimeoutException`) and `APIStatusException` with 400–429 subclasses incl. 409, plus `InternalServerException` |
| [F17](f17-webhooks.md) Webhooks | `$client->webhooks->unwrap($body, $headers)` and `unsafeUnwrap($body)`, both throwing `WebhookException` |
| [F18](f18-escape-hatches.md) Escape hatches | `$client->x->raw->create(...)` returns a raw response; `$client->request(...)`; `extraHeaders`, `extraQueryParams`, `extraBodyParams`; custom PSR-18 transport |
| [F19](f19-serialisation-and-presence.md) Serialisation | Unset vs explicit null; unknown fields readable as `$model['key']` |

**Stainless behaviour honoured**
- `package_name` and `composer_package_name` as above ([PHP docs](https://www.stainless.com/docs/sdks/php/)).
- Packagist publishing (`publish.packagist`, public repo, `PACKAGIST_USERNAME` and
  `PACKAGIST_SAFE_KEY`) is owned by [F39](f39-publishing.md).
- References: [PHP target](../03-stainless-reference/targets/php.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).
- `composer_repository_url` (the repository URL used by Composer and Packagist) appears only in the
  [machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json); it is written to `composer.json`. `options` is an empty object with no documented keys.

**Known divergences** — the [F20 divergence table](f20-target-contract.md) records:
- **Timeout enforced by the transport, not the SDK.** Reproduced and documented in the generated README.
- **Retry bugs in older output** (connection errors not retried, an inverted HTTP-date
  `retry-after` calculation, a 0 s first backoff). These are bugs, so stainlex fixes them in every
  edition and follows the newer behaviour seen in anthropic-sdk-php: retry on no response, honour
  `x-should-retry`, `retry-after-ms` then `retry-after`, exponential backoff with jitter.

**Out of scope**
- Bundling a default HTTP client. PSR-18 discovery is the contract.

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/php/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/changelog/products/php, retrieved 2026-10-28.
- https://github.com/dodopayments/dodopayments-php, retrieved 2026-10-28.
- https://github.com/anthropics/anthropic-sdk-php, retrieved 2026-10-28.
- Notes: [raw 06 §7](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. The generated package passes the [F20](f20-target-contract.md) conformance suite on PHP 8.1 and the
   latest PHP, with two different PSR-18 clients (for example Guzzle and Symfony HttpClient).
2. **Structural parity** with dodopayments-php: the same `src/` layout, service and raw-service classes,
   exception class names, `pagingEachItem()`, and `requestOptions:` keys.
3. The output-parity check ([output parity](../04-migration/output-parity.md)) passes against the last
   Stainless build of a migrated PHP SDK.
4. PHPStan at the configured level reports no errors.

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md), [F11](f11-authentication.md),
[F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md), [F14](f14-streaming-and-websockets.md),
[F15](f15-file-uploads.md), [F16](f16-errors.md), [F17](f17-webhooks.md), [F18](f18-escape-hatches.md),
[F19](f19-serialisation-and-presence.md), [F20](f20-target-contract.md),
[F34](f34-readme-and-repo-scaffolding.md), [F35](f35-tests-and-mock-server.md), [F39](f39-publishing.md)
**Applies:** [P2, P4, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f28-csharp.md -->

## F28 — C# target

**Area: target · Phase 4 · Stainless parity: partial (several runtime behaviours UNCONFIRMED)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the C# target writer: it turns the SDK model into a NuGet package of records and services,
`Task`-based throughout with `CancellationToken` support, using `System.Text.Json` and an injectable
`HttpClient` ([P4](../01-principles/principles.md)). Stainless's C# generator went GA in January 2026
([C# GA](https://www.stainless.com/changelog/c-sdk-generator-is-generally-available/)), and its runtime
behaviour is the least verified of any SDK target.

**Must do**
- **Supported .NET.** Target .NET Standard 2.0, as Stainless documented, plus a modern .NET target;
  observed `TargetFrameworks` are `net8.0;netstandard2.0`
  ([courier-csharp](https://github.com/trycourier/courier-csharp)) and `net8.0;net9.0;netstandard2.0`
  ([anthropic-sdk-csharp](https://github.com/anthropics/anthropic-sdk-csharp)).
- **C# language version.** `options.language_version` is `"10"` or `"12"`. Its default is
  **UNCONFIRMED**; observed output uses 12. Nullable reference types are enabled.
- **.NET Framework tests.** `options.dotnetStandardTests: true` also runs the unit tests on .NET Framework
  4.6.2 ([config reference](https://www.stainless.com/docs/reference/config/)).
- **Strong naming.** `strong_name.originator_key` (a base64 `.snk`) and `strong_name.public_key` sign the
  assembly. Stainless's docs note strong naming is not a security feature
  ([C# docs](https://www.stainless.com/docs/sdks/csharp/)).
- **Package layout**, matching courier-csharp:
  - `<Pkg>.sln`, `src/Directory.Build.props`.
  - `src/<Pkg>/`: `<Name>Client.cs`, `I<Name>Client.cs`, `Core/` (options, HTTP request and response,
    pages, model base, enums, binary content, multipart, SSE/JSONL when used), `Exceptions/`,
    `Models/<Resource>/`, `Services/<Resource>/`.
  - `src/<Pkg>.Tests/` with xUnit. Runtime dependencies are Microsoft packages only.
- **Idioms.**
  - `new XClient()` reads `<PREFIX>_API_KEY` and `<PREFIX>_BASE_URL`, or use an object initialiser.
  - `client.WithOptions(o => o with { Timeout = ..., MaxRetries = ... })` returns a copy sharing the
    `HttpClient`.
  - Params and models are records backed by raw JSON; unset properties are absent. Validation is lazy:
    `InvalidDataException` on access, or `.Validate()` / `ResponseValidation = true` up front.
  - Every call is `async` with a `CancellationToken` and uses `ConfigureAwait(false)`.
- **Package id.** `package_name` (required) is both the root namespace and the NuGet id.

**Runtime features in C#**

| Feature | How it surfaces |
|---|---|
| [F10](f10-client-and-environments.md) Client and environments | `ClientOptions` record; `BaseUrl`; environment variables; `<PREFIX>_CUSTOM_HEADERS` adds default headers |
| [F11](f11-authentication.md) Authentication | `ApiKey`-style properties defaulting to environment variables |
| [F12](f12-retries-timeouts-idempotency.md) Retries, timeouts, idempotency | `MaxRetries` (2) and `Timeout` (1 minute, per attempt); retries on I/O errors, 408, 409, 429, ≥500 with `Retry-After(-Ms)` 0–60 s, else `min(0.5·2^(n−1), 8)` s with jitter |
| [F13](f13-pagination.md) Pagination | `IPage<T>` with `Items`, `HasNext()`, `Next()`; `page.Paginate()` returns `IAsyncEnumerable<T>` |
| [F14](f14-streaming-and-websockets.md) Streaming | Methods suffixed `Streaming` return `IAsyncEnumerable<T>` for `await foreach`; errors after a 200 raise an SSE exception |
| [F15](f15-file-uploads.md) Uploads | `BinaryContent` with implicit conversion from `Stream` and `byte[]` |
| [F16](f16-errors.md) Errors | `<X>Exception` → `<X>ApiException` → `<X>4xxException` subclasses (BadRequest, Unauthorized, Forbidden, NotFound, UnprocessableEntity, RateLimit), `<X>5xxException`, `<X>UnexpectedStatusCodeException`; plus `<X>IOException`, `<X>InvalidDataException`, `<X>SseException` |
| [F17](f17-webhooks.md) Webhooks | **UNCONFIRMED**: no unwrap method observed. Stainlex emits one per the contract, named from config |
| [F18](f18-escape-hatches.md) Escape hatches | `client.WithRawResponse.<Service>.<Method>()` returns `HttpResponse<T>`; custom `HttpClient`; `<PREFIX>_LOG=debug`. The undocumented-request mechanism is **UNCONFIRMED** |
| [F19](f19-serialisation-and-presence.md) Serialisation | Absent vs explicit null in the backing JSON; exact semantics **UNCONFIRMED** |

**Stainless behaviour honoured**
- `package_name`, `strong_name.*`, `options.language_version`, `options.dotnetStandardTests` as above
  ([C# docs](https://www.stainless.com/docs/sdks/csharp/)).
- NuGet publishing (`publish.nuget`, `NUGET_API_KEY`) is owned by [F39](f39-publishing.md).
- References: [C# target](../03-stainless-reference/targets/csharp.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).

**Known divergences** — the [F20 divergence table](f20-target-contract.md) records:
- **Timeout retry varied by generator vintage** (courier-csharp does not retry a timeout;
  anthropic-sdk-csharp does). Which is canonical is **UNCONFIRMED**. Stainlex follows the contract
  (retried) and records the difference in the migration report for SDKs whose last build did not.
- No 409 exception subclass (shape difference; 409 surfaces through the 4xx type).

**Out of scope**
- A dependency-injection extension (`IServiceCollection`); none was observed (**UNCONFIRMED**).

**Evidence**
- https://www.stainless.com/docs/sdks/csharp/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/changelog/c-sdk-generator-is-generally-available/, retrieved 2026-10-28.
- https://github.com/trycourier/courier-csharp, retrieved 2026-10-28.
- https://github.com/anthropics/anthropic-sdk-csharp, retrieved 2026-10-28.
- https://github.com/ArcadeAI/arcade-dotnet (old beta), retrieved 2026-10-28.
- Notes: [raw 06 §8](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 02 §2](../99-method/raw/02-sdk-runtime-and-targets.md).

**Acceptance**
1. The generated package passes the [F20](f20-target-contract.md) conformance suite on .NET 8 and on
   .NET Framework 4.6.2 via .NET Standard 2.0.
2. **Structural parity** with courier-csharp: the same project layout, `ClientOptions` and `WithOptions`,
   exception class names, `Paginate()`, `WithRawResponse`, and the `Streaming` method suffix.
3. The output-parity check ([output parity](../04-migration/output-parity.md)) passes against the last
   Stainless build of a migrated C# SDK.
4. With `strong_name` set, the built assembly is signed with the given public key.
5. The project builds with `TreatWarningsAsErrors` and nullable warnings enabled.

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md), [F11](f11-authentication.md),
[F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md), [F14](f14-streaming-and-websockets.md),
[F15](f15-file-uploads.md), [F16](f16-errors.md), [F17](f17-webhooks.md), [F18](f18-escape-hatches.md),
[F19](f19-serialisation-and-presence.md), [F20](f20-target-contract.md),
[F34](f34-readme-and-repo-scaffolding.md), [F35](f35-tests-and-mock-server.md), [F39](f39-publishing.md)
**Applies:** [P2, P4, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f29-terraform.md -->

## F29 — Terraform provider target

**Area: target · Phase 5 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature generates a **Terraform provider** in Go, built on the
[Go SDK](f23-go.md) and the HashiCorp plugin framework. Each API resource that behaves like CRUD becomes a
Terraform resource, a singular data source and a plural list data source, with generated docs, examples
and acceptance-test scaffolding. It serves API owners whose customers manage infrastructure as code.

**Must do**
- **Prerequisites.** The `go` target must be enabled; without it the build is an Error. The production
  repo must be named `terraform-provider-<name>` ([Terraform docs](https://www.stainless.com/docs/terraform/)).
- **Provider identity.** `provider_name` is the name users write in `required_providers`. The
  Terraform guide shows `targets.terraform.package_name` instead, which the config reference does not
  list (**UNCONFIRMED**). Stainlex owns `provider_name`, reads `package_name` as an alias, and raises a
  Warning.
- **Service inference.** `options.infer_all_services: true` maps every eligible resource; when false or
  absent, only resources with an explicit `terraform` block are generated
  ([config reference](https://www.stainless.com/docs/reference/config/)).
- **Resource mapping.** `resources.*.terraform` is `true`/`false` or an object with `name`, `timeouts`,
  `resource` (bool), `data_source` (bool or the filtering/response-items object),
  `unsupported_delete_behavior` (`warning` or `no_warning`), `skip_tests_reason`, and `version` (the
  schema version, which drives state migrations).
- **Method mapping.** `resources.*.methods.*.terraform.method` is `create`, `read`, `list`, `update`,
  `upsert`, `delete` or `skip`. `id_property` names the id in the create response; `id_path_param` names
  the id parameter for read, update and delete. `update_behavior` is `put` or `json_merge_patch`
  (default: merge-patch for PATCH, put otherwise). `default_timeout` sets the operation timeout.
- **Attribute configurability.** `x-stainless-terraform-configurability` is `required`, `optional`,
  `computed` or `computed_optional`. When absent it is inferred: required in the create request means
  required; present only in responses or `readOnly` means computed; otherwise optional. The guide and the
  extensions page describe `optional` slightly differently (**UNCONFIRMED** which is exact; stainlex
  follows the extensions page) ([extensions](https://www.stainless.com/docs/openapi/extensions/)).
- **Collections.** `x-stainless-collection-type` is `list` (default) or `set` for array attributes.
  `x-stainless-terraform-always-send` sends a computed value on every update, falling back to state.
- **Data sources.** `options.data_source.filtering.find_one_by_property_name` configures singular
  lookups; `options.data_source.response_items.{collection_property_name (default items),
  default_max_rows, max_rows_property_name}` configures list data sources, which auto-paginate up to a
  `max_items` limit.
- **Timeouts.** `options.timeouts` (bool, or `{name, default}` in ms or ISO 8601) adds Terraform operation
  timeouts. It does not change SDK request timeouts.
- **Go plumbing.** `options.go_sdk_package`, `go_sdk_version`, `go_module_path_override` and
  `go_language_version` point the provider at the Go SDK and set its own module.
- **Layout**, matching the Cloudflare provider: `main.go`; `internal/services/<svc>/` with `resource.go`,
  `schema.go`, `model.go`, `data_source*.go`, `list_data_source*.go`, `migrations.go` and tests;
  shared `internal/` runtime packages; `docs/`, `examples/` and `templates/`. Import is supported, with
  composite ids parsed from `a/b` strings.
- **Docs.** `options.generate_docs` runs tfplugindocs to produce registry docs.
- **Tests.** Generate acceptance-test scaffolding with sweepers, run with `TF_ACC=1` against a real
  environment, plus schema tests that run offline. Stainless left acceptance-test bodies to the
  customer; stainlex does the same ([Terraform docs](https://www.stainless.com/docs/terraform/)).
- **Runtime behaviour.** The provider calls the Go SDK, so retries, timeouts, errors and pagination
  follow the [target contract](f20-target-contract.md) as implemented in F23.

**Stainless behaviour honoured**
- Every key and extension listed in the front-matter, as above. Maturity: the docs call the target
  experimental while a May 2025 Stainless blog post called it GA (conflict noted in
  [raw 02 §2](../99-method/raw/02-sdk-runtime-and-targets.md)).
- Publishing to the Terraform Registry (`publish.hashicorp_registry`, GPG keys, GoReleaser) is owned by
  [F39](f39-publishing.md). Tags come from [F38](f38-versioning-and-release.md).
- References: [Terraform target](../03-stainless-reference/targets/terraform.md),
  [OpenAPI extensions](../03-stainless-reference/openapi-extensions.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).
- Operation timeouts are `options.timeouts.{name, default}` for the whole provider and
  `resources.*.terraform.timeouts.{name, default}` per resource (attribute name default `timeouts`).
  Per-resource `data_source.filtering.find_one_by_property_name` and
  `data_source.response_items.{collection_property_name, default_max_rows, max_rows_property_name}`
  override the target-level `options.data_source` values (defaults `find_one_by`, `items`, 1000,
  `max_items`) ([machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json)).

**Out of scope**
- OpenTofu-specific behaviour (**UNCONFIRMED** whether Stainless addressed it). The provider protocol is
  shared, so it is expected to work.
- Writing acceptance-test bodies for a customer's real environment.

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/terraform/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/openapi/extensions/, retrieved 2026-10-28.
- https://github.com/cloudflare/terraform-provider-cloudflare, retrieved 2026-10-28.
- Notes: [raw 06 §9](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. A CRUD fixture API produces a provider whose schema tests pass and whose `apply`, `import` and
   `destroy` cycle succeeds against a stateful fixture server for that API (a spec mock cannot hold
   state, so [F35](f35-tests-and-mock-server.md) alone is not enough here).
2. A property marked `x-stainless-collection-type: set` is a set attribute; reordering it causes no diff.
3. Raising `resources.x.terraform.version` from 1 to 2 generates a state-migration stub.
4. Enabling `terraform` without `go` fails with an Error naming the missing target.
5. `tfplugindocs validate` passes on the generated docs.

---

**Depends on:** [F6](f06-resources-and-methods.md), [F20](f20-target-contract.md), [F23](f23-go.md),
[F34](f34-readme-and-repo-scaffolding.md), [F38](f38-versioning-and-release.md), [F39](f39-publishing.md)
**Applies:** [P1, P2, P4](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f30-cli-target.md -->

## F30 — CLI target

**Area: target · Phase 5 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature generates an **end-user command-line tool** for the API: a Go binary that wraps
the [Go SDK](f23-go.md), with one command per method, JSON or YAML input, several output formats, an
interactive explorer, shell completion and man pages. It is distinct from the generator's own CLI,
[F42](f42-stainlex-cli.md).

**Must do**
- **Prerequisites.** The `go` target must be enabled, with a public production repo
  ([CLI docs](https://www.stainless.com/docs/cli/)).
- **Command shape.** `<binary> <resource> [<subresource> ...] <method> --flag value`, kebab-cased.
  `$client` methods become top-level commands.
- **Input.** Flags for parameters; a JSON or YAML body on stdin; `@path` loads a file (also inside
  JSON/YAML values), `@file://` forces text and `@data://` forces base64; `\@` escapes a literal `@`.
- **Output.** `--format` is `auto`, `json`, `jsonl`, `yaml`, `raw`, `pretty` or `explore` (a terminal UI
  with vim-style keys). `--transform` applies a GJSON expression. Errors have their own format and
  transform flags. Lists paginate lazily into the pager, honouring 429 and rate-limit headers.
- **Defaults.** `default_format`, `default_json_get_format` and `default_error_format` take the same
  enum and set the default output for normal output, single-object reads and errors
  ([config reference](https://www.stainless.com/docs/reference/config/)).
- **Per-method control.** `resources.*.methods.*.cli.enabled` hides a method; `cli.filter` (GJSON)
  pre-filters its output; `cli.format` sets its default format.
- **Name.** `binary_name` defaults to the repo name; it is public surface.
- **Global flags:** `--help`, `--version`, `--base-url`, `--format`, `--transform`, `--debug`.
  Credentials come from the same environment variables as the SDK (`client_settings.opts.*.read_env`,
  owned by [F10](f10-client-and-environments.md)).
- **Extras.** bash, zsh and fish completion; man pages under `man/man1/`; both produced at build time.
- **Layout:** `cmd/<binary>/` (so `go install .../cmd/<binary>@latest` works), `pkg/cmd/` with one file
  per resource, `scripts/run`, `.goreleaser.yml`.
- **Go plumbing.** `options.go_sdk_package`, `go_sdk_version`, `go_module_path_override` and
  `go_language_version`, as for [Terraform](f29-terraform.md).
- **Runtime behaviour** follows the [target contract](f20-target-contract.md) through the Go SDK.

**Stainless behaviour honoured**
- Every key listed in the front-matter, as above ([CLI docs](https://www.stainless.com/docs/cli/)).
- **Conflicts, each UNCONFIRMED:**
  - The method-level `cli.format` enum lacks `jsonl`, which the target-level enum includes. Stainlex
    accepts `jsonl` at both levels.
  - The docs name the error-transform flag `--transform-error`, while the config reference mentions
    `--format-error` and a `--filter` flag. Stainlex provides `--format-error` and `--transform-error`,
    and documents `--filter` as an alias of the method's `cli.filter`.
  - The config reference describes a Homebrew formula; the published Stainless CLI uses a Homebrew cask.
    Owned by [F39](f39-publishing.md), which emits a cask.
- Publishing (`publish.homebrew.*`, `publish.macos`, `publish.release_environment`, GoReleaser to GitHub
  Releases) is owned by [F39](f39-publishing.md).
- References: [CLI target](../03-stainless-reference/targets/cli.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).

**Out of scope**
- Linux packaging (deb, rpm, apk). Seen in Stainless's own `stl` CLI but **UNCONFIRMED** as generator
  output ([stainless-api-cli](https://github.com/stainless-api/stainless-api-cli)).

**Evidence**
- https://www.stainless.com/docs/cli/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://github.com/stainless-api/stainless-api-cli, retrieved 2026-10-28.
- Notes: [raw 06 §10](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. `<binary> accounts list --format jsonl` against the F35 mock server prints one JSON object per line
   across several pages.
2. `echo '{"name":"Jane"}' | <binary> accounts create` sends that body.
3. `<binary> files create --file @./a.png` uploads the file as multipart.
4. A method with `cli.enabled: false` has no command, and `--help` does not list it.
5. Completion scripts and man pages are generated and identical across two runs ([P3](../01-principles/principles.md)).

---

**Depends on:** [F6](f06-resources-and-methods.md), [F20](f20-target-contract.md), [F23](f23-go.md),
[F34](f34-readme-and-repo-scaffolding.md), [F38](f38-versioning-and-release.md), [F39](f39-publishing.md)
**Applies:** [P1, P3, P4](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f31-mcp-server.md -->

## F31 — MCP server

**Area: target · Phase 5 · Stainless parity: full · Remote hosting free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature generates a **Model Context Protocol server** that lets AI agents call the API
through the [TypeScript SDK](f21-typescript.md). It is an option of the TypeScript target, not a target
of its own: setting `targets.typescript.options.mcp_server` adds `packages/mcp-server`, published to npm
next to the SDK at the same version.

**Must do**
- **Package.** `packages/mcp-server` inside the TypeScript SDK repo; npm name from `package_name`
  (default `<sdk-package>-mcp`); versioned with the SDK; an MCPB bundle attached to each GitHub release;
  install deeplinks for common MCP clients in its README ([MCP docs](https://www.stainless.com/docs/mcp/)).
- **Two tools ("code mode").**
  - **Code tool** (`enable_code_tool`): the agent submits TypeScript that runs against the SDK.
  - **Docs tool** (`enable_docs_tool`): searches the SDK's documentation in LLM-friendly Markdown.
  - Disabling both is `MCP/NoToolsEnabled` (Error).
- **Code execution runs locally by default.** Stainless's generated server defaulted to a hosted
  sandbox at `api.stainless.com`, which its own docs now describe as deprecated and returning HTTP 410
  ([MCP docs](https://www.stainless.com/docs/mcp/),
  [stainless-api-typescript](https://github.com/stainless-api/stainless-api-typescript)). Stainlex has
  no hosted sandbox ([P8](../01-principles/principles.md)): the only execution mode is a local Deno
  subprocess with read access limited to the SDK's files, network access limited to the API host, and
  no write or subprocess permissions.
- **Docs search runs locally.** The docs index is built at generation time from the SDK's
  [SDKJSON](f45-docs-site.md) and shipped inside the package. No request leaves the machine except calls
  to the API itself.
- **Method permissions.** `code_exec_permissions.{allow_http_gets, allowed_methods, blocked_methods}`
  restrict which SDK methods submitted code may call. `allowed_methods` and `blocked_methods` are
  regular expressions over dotted method names (`users.messages.list`). The allowed set is the allowed
  methods plus GET methods if enabled, minus blocked ones; with neither allow option set, everything not
  blocked is allowed. Checks are static analysis of the submitted code and are **not a security
  boundary**; the generated README says so ([MCP permissions](https://www.stainless.com/docs/mcp/permissions/)).
  These keys appear only on that guide page, not in the config reference.
- **Instructions.** `instructions` is sent to the client at MCP initialisation.
- **Transports.** stdio by default; Streamable HTTP with `--transport=http --port <n>` (or a Unix
  socket). Over HTTP, the client authenticates with the same headers as the SDK, or the server holds a
  key from its environment ([MCP remote](https://www.stainless.com/docs/mcp/remote/)).
- **OAuth.** `oauth_resource_metadata.{authorization_servers, scopes_supported}` publishes OAuth
  protected-resource metadata over HTTP. `oauth_authorization_flow.{token_url, authorization_url,
  scopes}` supports providers without dynamic client registration; the server runs the code exchange
  and refreshes tokens ([MCP OAuth](https://www.stainless.com/docs/mcp/oauth/), a guide-only key). Where
  Stainless stored those tokens is **UNCONFIRMED**; stainlex stores them only in memory unless the
  operator configures a store.
- **Docker.** A `Dockerfile` and image workflow when `publish.docker` is set (owned by
  [F39](f39-publishing.md)). The Docker image is the supported way to run code execution remotely.
- **Cloudflare Worker.** `generate_cloudflare_worker: true` adds `packages/mcp-server/cloudflare-worker/`:
  a Worker that acts as its own OAuth server, with a consent page that collects the user's API
  credentials. It has no code execution ([MCP remote](https://www.stainless.com/docs/mcp/remote/)).
- **Resource and method tags.** `resources.*.mcp` and `resources.*.methods.*.mcp` (bool or `{tags,
  tool_name, description}`) are accepted. Under code mode their effect is **UNCONFIRMED**; stainlex uses
  `false` to exclude a method from the code tool's permitted set and from the docs index, and keeps
  `tags`, `tool_name` and `description` as docs-index metadata.
- **Runtime behaviour** follows the [target contract](f20-target-contract.md) through the TypeScript SDK.

**Hosted Stainless pieces and their replacement** ([P8](../01-principles/principles.md))

| Stainless piece | Stainlex replacement |
|---|---|
| Hosted code sandbox (`api.stainless.com/api/ai/code-tool`) | Local Deno subprocess, the only mode |
| Hosted docs search (`api.stainless.com/api/projects/<p>/docs/search`) | Index bundled in the package |
| Hosted servers at `*.stlmcp.com` (paid, deprecated) | The user runs the Docker image, the HTTP server or the Cloudflare Worker |
| Install redirector `vscode.stainless.com` | Direct client deeplinks in the README |

**Stainless behaviour honoured**
- Every key in the front-matter, as above. Maturity: experimental
  ([MCP docs](https://www.stainless.com/docs/mcp/)).
- `options.mcp_server.publish.github` and `publish.release` follow [F38](f38-versioning-and-release.md)
  and [F39](f39-publishing.md).
- References: [MCP target](../03-stainless-reference/targets/mcp.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [publishing handover](../04-migration/publishing-handover.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).
- Schema-only, deprecated keys: `enable_get_agentic_help_tool` (the tool was removed) and
  `host.stainless` (Stainless hosting) raise a Warning naming their replacement and have no effect
  ([P1](../01-principles/principles.md)). `targets.node.options.mcp_server` is read as the TypeScript
  key. `options.mcp_server.publish.github.release_assets` and `publish.release.{branch, prerelease}`
  behave as for any target ([machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json)).

**Out of scope**
- The legacy one-tool-per-endpoint server and its client-capability schema rewriting
  ([changelog](https://www.stainless.com/changelog/mcp-server-supports-client-capabilities)). Current
  Stainless output no longer generates them.
- Any LLM inside the server; the agent is the client's ([D13](../06-decisions/decision-log.md)).

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/mcp/, retrieved 2026-10-28.
- https://www.stainless.com/docs/mcp/remote/, retrieved 2026-10-28.
- https://www.stainless.com/docs/mcp/permissions/, retrieved 2026-10-28.
- https://www.stainless.com/docs/mcp/oauth/, retrieved 2026-10-28.
- https://www.stainless.com/docs/mcp/docker/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://github.com/stainless-api/stainless-api-typescript (packages/mcp-server), retrieved 2026-10-28.
- Notes: [raw 06 §11, §19](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. With networking disabled except to the fixture API, an MCP client lists exactly two tools, runs a
   code-tool script that calls `client.accounts.list()`, and gets a docs-search result.
2. With `blocked_methods: ["accounts\\.delete"]`, a script calling `accounts.delete` is rejected before
   execution.
3. `enable_code_tool: false` and `enable_docs_tool: false` together fail the build with `MCP/NoToolsEnabled`.
4. The server works over stdio and over `--transport=http`, and `/.well-known/oauth-protected-resource`
   returns the configured metadata.
5. No generated file references `stainless.com`, `stlmcp.com` or `api.stainless.com`.

---

**Depends on:** [F6](f06-resources-and-methods.md), [F20](f20-target-contract.md), [F21](f21-typescript.md),
[F34](f34-readme-and-repo-scaffolding.md), [F38](f38-versioning-and-release.md), [F39](f39-publishing.md),
[F45](f45-docs-site.md)
**Applies:** [P1, P8, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f32-openapi-target.md -->

## F32 — OpenAPI target (decorated spec)

**Area: target · Phase 4 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature writes **decorated copies of the OpenAPI spec** into their own repository: the
spec after `openapi.transforms` have run, and the spec with per-language code samples added. Docs tools
such as ReadMe, Mintlify or Redocly then read that file, so their pages show the same SDK snippets as the
SDKs' own docs.

**Must do**
- **Outputs.** By default, write up to three files on every build
  ([generate-repo docs](https://www.stainless.com/docs/openapi/generate-repo/)):
  - the input spec, unchanged (`openapi.json` or `openapi.yml`);
  - `openapi.with-transforms.yml`, when `openapi.transforms` is non-empty ([F5](f05-openapi-transforms.md));
  - `openapi.with-code-samples.yml`, when `openapi.code_samples` is set ([F36](f36-code-samples.md)).
- **Custom files.** `options.files.<filename>.with` is a list containing `code-samples`, `transforms` or
  both. Each entry writes one file with those decorations applied, replacing the defaults
  ([config reference](https://www.stainless.com/docs/reference/config/)).
- **Repository.** Output goes to the target's own repo and branch model ([F37](f37-custom-code-preservation.md)).
  It has nothing to publish to a registry and needs no secrets.
- **Determinism.** Key order, formatting and sample order are stable, so an unchanged input produces no
  commit ([P3](../01-principles/principles.md)).
- **Delivery to docs tools.** The decorated spec is also written as a build artefact (the CLI's output
  directory, and the CI action's `documented_spec_path` output in [F40](f40-preview-builds-and-ci.md)),
  so a docs pipeline can read it without a repo.

**Hosted Stainless pieces and their replacement** ([P8](../01-principles/principles.md))

| Stainless piece | Stainlex replacement |
|---|---|
| A hosted, auto-updating "documented spec" URL on `app.stainless.com` ([docs integrations](https://www.stainless.com/docs/docs-integrations/)) | The file in the openapi target repo (a raw-file URL from the user's own Git host) or a CI artefact |
| Staging repo `stainless-sdks/<project>-openapi` | None; the user's own repo |

**Stainless behaviour honoured**
- `targets.openapi` and `options.files.*.with` as above. Like every target it also takes the shared keys
  (`production_repo`, `skip`, `keep_files`, `edition` `openapi.2025-10-08`), owned by
  [F37](f37-custom-code-preservation.md), [F20](f20-target-contract.md) and [F3](f03-editions.md).
- References: [OpenAPI target](../03-stainless-reference/targets/openapi.md),
  [docs platform](../03-stainless-reference/docs-platform.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).

**Out of scope**
- Choosing which samples and which docs tool format to write; that is [F36](f36-code-samples.md).
- Serving the spec over HTTP.

**Evidence**
- https://www.stainless.com/docs/openapi/generate-repo/, retrieved 2026-10-28.
- https://www.stainless.com/docs/docs-integrations/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- Notes: [raw 06 §12](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §6](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. With transforms and `code_samples: mintlify` configured, a build writes the input spec,
   `openapi.with-transforms.yml` and `openapi.with-code-samples.yml`, and the last contains `x-codeSamples`
   for every configured language.
2. `options.files: {docs.yml: {with: [code-samples, transforms]}}` writes only `docs.yml`, with both
   applied.
3. Two builds from the same inputs produce byte-identical files.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F5](f05-openapi-transforms.md), [F36](f36-code-samples.md),
[F37](f37-custom-code-preservation.md), [F40](f40-preview-builds-and-ci.md)
**Applies:** [P1, P3, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f33-sql-target.md -->

## F33 — SQL target (Postgres extension)

**Area: target · Phase 5 · Stainless parity: full (Stainless marked it experimental)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature generates a **PostgreSQL extension** that lets SQL users call the API from inside
the database. It wraps the [Python SDK](f22-python.md) with PL/Python functions, so a query such as
`select * from acme.accounts_list()` returns rows fetched from the API.

**Must do**
- **Prerequisites.** The `python` target must be enabled; without it the build is an Error. The
  extension needs PostgreSQL 14+ with `plpython3u` ([SQL docs](https://www.stainless.com/docs/sdks/sql/)).
- **Mapping** ([SQL docs](https://www.stainless.com/docs/sdks/sql/)):
  - each resource becomes a Postgres schema;
  - each response object becomes a composite type;
  - each operation becomes a SQL function (retrieve, list, create, update, delete);
  - a paginated list becomes a set-returning function that follows pages as rows are consumed
    ([F13](f13-pagination.md)).
- **Credentials.** The API key is a database setting, `ALTER DATABASE <db> SET <extension>.api_key = ...`,
  read at call time; it takes effect from the next session.
- **Timeouts.** The extension sets no HTTP timeout of its own; callers bound calls with Postgres's
  `statement_timeout`. Retries and errors follow the [target contract](f20-target-contract.md) through the
  Python SDK, with SDK errors raised as Postgres errors.
- **Name.** `extension_name` (required, a lowercase identifier) names the extension, its control file
  and its settings prefix.
- **Files.** A `<extension>.control` file, versioned SQL install scripts and the packaged Python SDK,
  installable into `pg_config --sharedir`/extension.

**Stainless behaviour honoured**
- `targets.sql` and `extension_name` as above; edition `sql.2025-12-08`; options empty
  ([config reference](https://www.stainless.com/docs/reference/config/)).
- Publishing to PGXN (`publish.pgxn`) is owned by [F39](f39-publishing.md). Which PGXN credentials
  Stainless used is **UNCONFIRMED**; the docs do not name them.
- References: [SQL target](../03-stainless-reference/targets/sql.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).

**Out of scope**
- Databases other than PostgreSQL.
- Write-through foreign data wrappers; the extension exposes functions only, as Stainless's did.

**Evidence**
- https://www.stainless.com/docs/sdks/sql/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- Notes: [raw 06 §13](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. `CREATE EXTENSION <name>` succeeds on PostgreSQL 14 and the latest release.
2. With the API key set, `select count(*) from <schema>.<resource>_list()` against the F35 mock server
   returns rows from every page.
3. Enabling `sql` without `python` fails with an Error naming the missing target.
4. An API 404 surfaces as a Postgres error carrying the status and request id.

---

**Depends on:** [F6](f06-resources-and-methods.md), [F13](f13-pagination.md), [F20](f20-target-contract.md),
[F22](f22-python.md), [F38](f38-versioning-and-release.md), [F39](f39-publishing.md)
**Applies:** [P1, P4, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f34-readme-and-repo-scaffolding.md -->

## F34 — README, `api.md` and repo scaffolding

**Area: artefact · Phase 1 · Stainless parity: full · Removing attribution free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature writes everything in an SDK repository that is not SDK code: the README with
runnable examples, `api.md`, the contributor and security documents, the licence, the developer scripts,
the CI workflows, and `.stats.yml`. Every file is generated deterministically and lands on the
`generated` branch ([F37](f37-custom-code-preservation.md)).

**Must do**
- **README.**
  - Title from `targets.<lang>.readme_title` (rendered as "<Title> API Library"); an optional video from
    `targets.<lang>.screencast` (mp4, webm or mov under 10 MB)
    ([config reference](https://www.stainless.com/docs/reference/config/)).
  - Sections for installation, usage, every runtime feature the SDK has (errors, retries, timeouts,
    pagination, streaming, uploads, raw responses, logging, undocumented requests), requirements and
    versioning.
  - Every code example is rendered from `readme.example_requests`
    ([README docs](https://www.stainless.com/docs/sdks/configure/readme/)). Each entry is `{type: request,
    endpoint, params, response_property, assign_to}`; `file_uploads` also takes `file_param` and
    `file_path`; `errors` also takes `example_properties`. The slots are `default` (inherited by the
    others), `headline`, `pagination` (required when pagination is configured), `errors`, `retries`,
    `nested_params`, `http_agent`, `raw_response`, `timeouts`, `default_headers`, `streaming` and
    `file_uploads`. The Python-only `raw_streaming_response` is owned by [F22](f22-python.md).
  - Per-language overrides under `readme.<lang>` are accepted; their exact shape is **UNCONFIRMED**.
  - `readme.example_types` names models used to show building and reading types.
  - The client variable name in examples is `client_settings.default_client_example_name` (default
    `client`).
  - `readme.include_stainless_attribution` controls the attribution line. Stainless required a paid plan
    to turn it off; that is free in stainlex ([P10](../01-principles/principles.md)). Its default is
    `true`, as the config reference cites (M2-Q31, amended 2026-11-07, M2c task 128; it was
    **UNCONFIRMED**). A migrated config keeps whatever the SDK's README already shows; stainlex never adds
    a Stainless or stainlex attribution line to a migrated SDK unless the config asks for one.
  - *Amended 2026-11-07 (M2c task 128).* The SDK model reads every slot above into
    `ISdkModel.readmeExamples`, `default` first. A slot is its own keys over `default`'s, key by key, and
    `params` is replaced whole rather than merged (**UNCONFIRMED**: the config reference says only that a
    slot inherits `default`). A slot left with no endpoint is `ReadmeExample/EndpointNotConfigured`. The
    settings (`readme_title`, `screencast`, the client variable, attribution, `example_types`) are in
    `ISdkModel.readme`, for the TypeScript target only (`targets.typescript.readme_title` and
    `screencast`). The example's own `name` holds the slot; there is no separate `slot` field. These keys
    are carried, and each is honoured as the README writer renders it: task 132 (2026-11-07) renders `readme_title`,
    `screencast`, the client variable, attribution, and the `default`, `headline`, `errors`, `retries`,
    `timeouts`, `pagination`, `raw_response`, `default_headers`, `nested_params` and `http_agent` slots (a slot's
    `assign_to` and `response_property` only where its section assigns or logs the result), and
    `errors.example_properties`. The README's browser-support wording and its attribution line are stainlex's own, **UNCONFIRMED** against Stainless (D38). A `pagination` slot on an SDK with no paginated method is `Config/KeyNotApplicable`, and one naming a method that is not paginated is `ReadmeExample/MethodNotPaginated` (task 132 fix round 1). A request example drops a read-only field of a model used on both sides, reporting `ReadmeExample/UnknownProperty` (a caller does not send it; Task 110 makes the request type omit it). Task 133a (2026-11-08) renders `streaming` and `file_uploads`. The streaming section iterates the
    slot's call with `for await`, and passes `stream: true` to a dual-mode method, read from its
    streaming model (OD-61 point 7). The file-uploads section writes the file into the parameter
    `file_param` names, read from disk at `file_path` (default `my/file.txt` [S]) and made from bytes
    by `toFile`. A `file_uploads` slot with no `file_param` is `ReadmeExample/MissingParam`
    at the slot, a `file_path` beside it included (OD-70). A `file_param` that is no parameter of the
    method is `ReadmeExample/UnknownProperty`, and one whose type is not itself a file is
    `ReadmeExample/InvalidParameter`: only a top-level file parameter is supported, not a file nested
    in an object or list. All three are Notes, and the README writes no file. A spread body's variant
    fields count as parameters. A `streaming` slot is checked as `pagination` is: `Config/KeyNotApplicable` on an SDK with
    no streaming method, `ReadmeExample/MethodNotStreaming` when it names a method that does not
    stream. A streaming method counts only when a generated target writes it as a stream: one whose
    `skip` lists `node` does not, for the section, the slot check and the Warning below (OD-70).
    An SDK with paginated or streaming methods whose config leaves the slot key out gets
    `Readme/MissingPaginationSnippet` or `Readme/MissingStreamingSnippet` (Warning; only when the key
    is absent, OD-61 point 5). The stainlex-only `Readme/MissingPaginationExample` is retired.
    `streaming.assign_to` is not read and stays `Config/NotYetHonoured`, and so does `example_types`
    until task 133a2. **UNCONFIRMED:** whether `readme_title` holds "Acme" or the full
    "Acme API Library" (carried as written), and the default `file_path` (`my/file.txt`, a schema-capture
    value; the model carries `null` and the writer chooses). `readme.example_types.*.type` is
    shape-derived: the config reference gives the value form `{type: model, ...}` (lines 72-76) but no
    row for the key.
  - Every example is type-checked against the generated SDK during the build; a failing example is a
    diagnostic, never a broken README ([P6](../01-principles/principles.md)).
    *Built 2026-11-08 (M2c task 133b, OD-61).* After a passing lint step, each TypeScript block of
    the shipped README becomes a unit `readme/<n>.ts` in the check-only directory (never in the SDK),
    behind a preamble: the package import when the block has none, and `declare const client` when
    the block does not create the client. One tsc run over every unit, under a check-only
    `tsconfig.readme.json` that extends the check tsconfig and sets `module: es2022` for top-level
    `await`. Each failing block is one `ReadmeExample/TypeCheckFailed` (Error) naming the block, its
    heading and the `README.md` line of each error. Like `TestCommandError`, the build reports
    failing; unlike it, the SDK and its README are still written.
- **`api.md`.** Grouped by resource and sub-resource. Each group lists its types, then its methods; each
  method line shows the HTTP verb and path and links to its source file
  ([openai-python api.md](https://raw.githubusercontent.com/openai/openai-python/main/api.md)).
  `resources.*.methods.*.docs.response_property` documents a method as returning one property of its
  response. The `document: false` flags on resources and methods (owned by
  [F6](f06-resources-and-methods.md)) remove entries. A method's `document: false` is already carried
  on the SDK model as `IMethodModel.isDocumented` (M1a task 18), and the snippet and `api.md` writer must
  honour it.
- **Organisation documents.** `CONTRIBUTING.md`; `SECURITY.md` from `organization.security_contact`
  (defaults to `organization.contact`), `security_policy_url` and `security_policy_terms`; documentation
  links from `organization.docs`.
- **Licence.** `settings.license` is `Apache-2.0` (default), `MIT`, or a custom `{name, contents,
  extension}`, written to `LICENSE`. `settings.file_header` is a comment placed at the top of every
  generated source file.
- **Developer scripts.** `scripts/bootstrap`, `scripts/format`, `scripts/lint`, `scripts/build`,
  `scripts/test` and `scripts/mock` ([F35](f35-tests-and-mock-server.md)), each working on a fresh clone
  with only the language toolchain installed. Optional `.devcontainer/` and `Brewfile`.
- **CI workflows.** `.github/workflows/ci.yml` (lint, build, test), plus the publish, release-doctor and
  breaking-change workflows whose content is owned by [F39](f39-publishing.md) and
  [F41](f41-breaking-change-detection.md). CI never references the `stainless-sdks` staging org,
  `pkg.stainless.com` or `STAINLESS_API_KEY` ([P8](../01-principles/principles.md)).
- **CODEOWNERS.** `codeflow.code_owners` (a map of path to owners) is rendered into `CODEOWNERS`.
- **`.stats.yml`.** Records `configured_endpoints`, `openapi_spec_url`, `openapi_spec_hash` and
  `config_hash`. The hashes are MD5 hex digests of the input files' raw bytes, taken before transforms
  ([D24](../06-decisions/decision-log-phase-1.md)), so they are stable across machines
  ([P3](../01-principles/principles.md)). Several customer repos now carry only `configured_endpoints`;
  whether Stainless itself shrank the file is **UNCONFIRMED**. `openapi_spec_url` is written only when the
  config names a spec URL the user controls.
- **Files never touched.** `examples/`, `src/lib`-style custom directories, and anything listed in
  `keep_files` ([F37](f37-custom-code-preservation.md)). Release-please files are owned by
  [F38](f38-versioning-and-release.md); `MIGRATION.md` for the TypeScript move from `node` by
  [F21](f21-typescript.md).

**Stainless behaviour honoured**
- Every key in the front-matter, as above. References:
  [config reference](../03-stainless-reference/config-reference.md),
  [repo and release](../03-stainless-reference/repo-and-release.md),
  [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md),
  [key mapping — config](../04-migration/key-mapping-config.md).
- Repository layout observed in lithic-node at v0.143.0: `.devcontainer/`, `Brewfile`, `CHANGELOG.md`,
  `CONTRIBUTING.md`, `LICENSE`, `SECURITY.md`, `README.md`, `api.md`, `.stats.yml`, release-please files,
  `bin/`, `scripts/`, `examples/`, `tests/` ([lithic-node](https://github.com/lithic-com/lithic-node)).
- Generated commits that change only metadata are titled "codegen metadata", and CI lint and build skip
  them (lithic-node).
- `readme.example_types.{object, nullable, enum, union, intersection}` each name a `model` (a dotted
  path) and a `property`, or for `enum` an `option`. `readme.example_requests.python.raw_streaming_response`
  is the per-language form of the Python example also described in [F22](f22-python.md).
  Stainlex requires only `organization.name` at the top level ([D21](../06-decisions/decision-log-phase-1.md)); the
  [machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json)
  also required `environments`, `resources` and `readme`.

**Out of scope**
- `CHANGELOG.md` content ([F38](f38-versioning-and-release.md)).
- Code samples written into the spec ([F36](f36-code-samples.md)) and the docs site ([F45](f45-docs-site.md)).

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/configure/readme/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/configure/custom-code/, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-node (tag v0.143.0), retrieved 2026-10-28.
- https://raw.githubusercontent.com/openai/openai-python/main/api.md, retrieved 2026-10-28.
- Notes: [raw 06 §14](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 02 §3](../99-method/raw/02-sdk-runtime-and-targets.md).

**Acceptance**
1. Every README code block for every enabled target compiles or type-checks against the generated SDK.
2. Omitting `readme.example_requests.pagination` while pagination is configured raises a diagnostic.
3. `settings.license: MIT` writes the MIT text to `LICENSE`, and `settings.file_header` appears at the top
   of every generated source file and nowhere else.
4. Two builds from the same inputs produce byte-identical scaffolding, including `.stats.yml`.
5. `scripts/bootstrap && scripts/lint && scripts/test` succeed on a fresh clone of each shipped target's repo (TypeScript in phase 1).
6. No generated file contains `stainless-sdks`, `pkg.stainless.com` or `STAINLESS_API_KEY`.

---

**Depends on:** [F6](f06-resources-and-methods.md), [F10](f10-client-and-environments.md),
[F20](f20-target-contract.md), [F21](f21-typescript.md)
**Applies:** [P3, P6, P8, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**M2c status (2026-11-08).** Branch `m2c-typescript`. F34 stays `in-progress`. The README model, the README sections,
the per-block compile check, `api.md`, the licence, the organisation files, `MIGRATION.md`, the developer scripts and CI
are built, and acceptance scenarios 1 to 6 exist and pass. `readme.example_types` is not rendered yet, so the page still
owns an open item (ruling M74). Hashes are lane commits, with the merge hash where the ledger
(`m2c-typescript-plan-v1/progress.md`) gives one; a bare task report is `task-NNN-report.md` under
`.superpowers/sdd/m2c-typescript-plan-tasks-*-v1/`.

**Built, by task**
- **README model and attribution default (task 128).** The config reads every `example_requests` slot, `example_types`,
  `include_stainless_attribution` (default true), `default_client_example_name`, `readme_title` and `screencast`, and the
  SDK model carries them as `ISdkModel.readme` (`5dc85802`, fix `9c956b48`; task-128-report).
- **`api.md` (task 129).** Written by `ApiMdFileService`; `resources.*.document` is honoured (`494803c6`, fix `4b091602`;
  m2c `0ab95756`; task-129-report). A dual-mode method shows its non-stream type, and `document: false` hides the
  resource's sub-resources (ledger, task 129 review).
- **`LICENSE` and `settings.file_header` (task 130).** `LICENSE` follows `settings.license`; the header is stamped on every
  source file the writer produces, and on `jest.config.ts` and `scripts/*` (`21075383`, fix `0ef1a312`; task-130-report).
  Per OD-50 an MIT file names `organization.name` with no year, and no placeholder ever ships.
- **`CONTRIBUTING.md`, `SECURITY.md`, `CODEOWNERS` (task 131).** `OrganisationFilesService`, wired into the target build by
  the fix round (`23b736d3`, `9e703dc5`; m2c `68b22b61`; task-131-report). Task 132 made it render install and script
  commands from `IClientModel.packageManager` (task-132-report).
- **`MIGRATION.md` (task 106), `scripts/bootstrap`, `scripts/format`, `scripts/lint` and `.github/workflows/ci.yml`
  (task 107).** CI has jobs `lint`, `build` and `test`, and names none of `stainless-sdks`, `pkg.stainless.com` or
  `STAINLESS_API_KEY` (`b316d254`; `3314a183`, `4b3606e5`; task-106-report, task-107-report).
- **README sections I (task 132; OD-63, OD-65).** `readme-file.service.ts` assembles the README, with the sections in three
  services: usage, errors, retries, timeouts, pagination, versioning, requirements and attribution; raw responses, default
  headers, nested params, `http_agent`, logging, undocumented requests and browser support; and the shared snippet
  builder. The README writes a slot's own keys over `default`, and keys that cannot render stay `Config/NotYetHonoured`
  (P1). Commit `b8ec24e2`, fix rounds to `3d539dd9`, merged `7c8d7d33`, `a135c8ce`, `c5d97393` (task-132-report; ledger).
  The review's three problems (pagination keys, the compile deferral, copied prose) were ruled in OD-63, and
  `ReadmeReadOnlyService` stays a service of its own (OD-65).
- **Per-block README check (task 133b; OD-61).** Every TypeScript block of the shipped README is type-checked in one tsc
  run, and each failing block is one `ReadmeExample/TypeCheckFailed` (details in the inline note above). Commit
  `e7c03734`, rebased `92f8a1a1`, review round `386d4981` (task-133b-report; task-134-report).
- **README sections II (task 133a; OD-61, OD-70).** The streaming and file-upload sections, `file_param` resolution
  (`ReadmeExample/UnknownProperty`, `InvalidParameter`, `MissingParam`), and the slot rules for `pagination` and
  `streaming` (`Config/KeyNotApplicable`, `MethodNotPaginated`, `MethodNotStreaming`, `Readme/MissingPaginationSnippet`,
  `Readme/MissingStreamingSnippet`). Commit `825d10e4`, rebased `3d4651fb`, `a6ff6a77`, with the minors `79e79ed1`
  (task-133a-report; task-134-report). The fixture shipped by task 134 renders 15 blocks.
- **Acceptance scenarios and the offline clone (task 134; OD-73).** The `readme` fixture and
  `test/e2e/m2-readme-scaffolding.e2e.spec.ts`, commit `a5ff4e76` (task-134-report). Acceptance 5 first failed because
  pnpm 11 stops on the build script of `@scarf/scarf` (pulled in by Prism); the generated SDK now ships a
  `pnpm-workspace.yaml` whose `allowBuilds` declines it, because pnpm 11 no longer reads the `pnpm` field of
  `package.json` (`73e397ca`; OD-73, amended). Merged with the README lane.

**Acceptance status at this note**
| # | Acceptance | Evidence | State |
|---|---|---|---|
| 1 | Every README block compiles | e2e `f34-acceptance-1`: 15 blocks, no `TypeCheckFailed`; a broken variant raises exactly one | Met (task-134-report) |
| 2 | Missing pagination snippet is a diagnostic | `f34-acceptance-2`: `Readme/MissingPaginationSnippet` Warning at `readme.example_requests` | Met (task-134-report; OD-61.5) |
| 3 | MIT text and the file header only on source files | `f34-acceptance-3`; unit and core specs in task 130 | Met (task-134-report) |
| 4 | Two builds are byte-identical, `.stats.yml` included | `f34-acceptance-4`: equal `.stats.yml` bytes and equal `hashTree` | Met (task-134-report) |
| 5 | `scripts/bootstrap && lint && test` on a fresh clone | `f34-acceptance-5`, offline per M2-Q33, after OD-73 | Met locally, with a precondition below |
| 6 | No hosted-Stainless string in any output | `f34-acceptance-6`: `check-no-hosted-stainless.mjs` on the main, broken and clone outputs | Met (task-134-report) |

The offline clone in acceptance 5 depends on a pnpm store that already holds the packages, and part of what this machine's
store holds came from an unplanned fetch during task 134's experiments (ledger, task 134 review). A CI run must seed the
store, and the test should say so in a precondition hint (carried to task 139 and M3). The M2c proof run is recorded in
the [parity gate plan](../07-implementation/phase-1/parity-gate-plan-v1.md) §15, not here.

**UNCONFIRMED** (all stainlex's own wording or reading)
- Slot inheritance and the attribution default (task-128-report). Whether `readme_title` holds "Acme" or "Acme API Library".
- The README's section order, prose, browser-support wording and the default `my/file.txt` (OD-63, OD-70; task-132-report,
  task-133a-report).
- The `api.md` layout choices: where `$client` methods and models-only groups sit, WebSocket methods unlisted, the
  streamed return form (task-129-report).
- That Stainless fills an MIT licence this way (OD-50); that `file_header` is comment content and not user-written comment
  markers; the leading dot added to a custom licence extension (task-130-report).
- The headings and prose of `CONTRIBUTING.md`, `SECURITY.md` and `MIGRATION.md`, and writing no `SECURITY.md` when no
  contact is configured (task-131-report, task-106-report). CI triggers and action versions (task-107-report).
- Declining `@scarf/scarf`'s build script is stainlex's own choice for the generated SDK (OD-73); no Stainless source.

**Re-owned past M2.** OD-60 and OD-62 name no F34 kind. Task 104 deleted the `noPackageName` kind and its F34 owner entry
(F21 note above). Not in M2c: `enable_treeshaking` (M2-Q28) (task-140-brief); built in M5c task 507 (2026-11-12): with the option on, the README gets a `### Tree shaking` section first under Advanced usage ([F21 status note](f21-typescript-status.md)).

**Open, with owners**
- `readme.example_types` and its dotted-path resolver (OD-61, the part called 133a2) still raise `Config/NotYetHonoured`
  (OD-61.6). The ledger has no 133a2 entry, so it is not built; no owner is recorded.
- `streaming.assign_to` stays `Config/NotYetHonoured` (task-133a-report).
- `docs.response_property` stays `Config/NotYetHonoured`: task 129 needs an `IMethodModel` field and a ruling on a missing
  property (task-129-report). No owner is recorded in the report or the ledger.
- `ci.yml` and the new scripts carry no executable bit, so CI runs them through `bash` (task-107-report).
- `@stoplight/prism-cli` declares `node >=24.18.0`, which makes a Yarn 1 install fail on an older Node; the default Yarn
  edition cannot bootstrap there, and no owner is recorded (task-134-report, gap 2).

**M3 status (2026-11-10, task 233).** Two of the three open keys above are closed; the third is re-owned.
- `docs.response_property` is honoured. A method's `docs.response_property` is read into `IMethodModel.docsResponseProperty`
  (a name, `false` for the whole response, `null` when unset; `true` is read as unset). Before any build, a name that is not
  on the method's response (its `responseType`, composed models included; a union, `unknown` or open object accepts any name)
  raises the catalogued `ReadmeExample/UnknownResponseProperty` (Note) at the key. A README slot's own `response_property` is
  checked the same way at its slot key, and a bad name is dropped, so the example logs the whole response and the README still
  type-checks instead of failing late as `ReadmeExample/TypeCheckFailed`. A slot with no `response_property` of its own falls
  back to the method's valid `docs.response_property`. **UNCONFIRMED:** which snippets Stainless applies the method's value to
  (README usage, code samples (F36) or `api.md`); the fallback is the smallest defensible effect, and stainlex's own.
- `readme.example_requests.streaming.assign_to` is honoured as the name of the stream variable (`const <name> = await …`,
  `for await (const event of <name>)`); the default stays `stream`. **UNCONFIRMED:** whether Stainless applies it to the stream
  or to each event. The reference says only that it is the variable the result is assigned to
  (`config-reference-readme-openapi-settings.md`), so a wrong guess costs one variable name. As with every slot, the `streaming`
  slot inherits `default`'s `assign_to` when it sets none.
- `readme.example_types` stays `Config/NotYetHonoured` and is **re-owned to phase 2** (D86): no source shows the rendered types
  section or what an unresolved `model` path should raise, so building it would invent README prose.

*Added 2026-11-10 (task 233, fix round 1).*
- A `response_property` a slot inherits from `default` is reported once, at `default`'s key, where it was written; a slot's own
  is reported at the slot's key.
- Only methods under `resources` are validated: WebSocket and webhook-unwrap methods are not.
- `assign_to` is not checked as an identifier. No catalogued diagnostic fits an invalid variable name (`ReadmeExample/InvalidParameter`
  is about an example's param values), and a new code is not invented, so a name such as `my-stream` is kept as written and
  fails late as `ReadmeExample/TypeCheckFailed`. **UNCONFIRMED** whether Stainless validates it; the same holds for the
  `pagination` and `errors` slots' `assign_to`.

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 6 pass (`f34-acceptance-1` to `-6`, task 134). `docs.response_property` and `streaming.assign_to` are honoured (task 233); `readme.example_types` is re-owned to phase 2 (D86, above). Acceptance 5 meets its offline precondition in CI through the pnpm store seed (commit `4f9955e7`); its first green run on CI is recorded with the M3 proof (task 241).

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- `readme.example_types`: NO SOURCE for the rendering (R5 §6). No README shows a section built from a configured model (OA-GO, CF-GO and LI-GO use canned placeholder names). The key stays `Config/NotYetHonoured`. Owner: phase 3.

<!-- source: 02-spec/f35-tests-and-mock-server-status.md -->

## Generated tests and mock server status notes

Dated status notes, rulings and fix rounds moved out of [Generated tests and mock server](f35-tests-and-mock-server.md) on 2026-11-10 (M3 task 200) to keep that page under the 400-line budget. Words such as "above" in these notes refer to the main page. Front matter and `stainless_keys` stay on the main page.

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- **Built:** two tests per method, the Prism adapter, `scripts/test` and `scripts/mock` with the bundled
  `scripts/mock-spec.json` (G28), and `LinterCommandError` and `TestCommandError` naming the target.
- **Test values respect the spec (M1b, D41).** Test values come from the SDK model, from a valid spec
  example first (M2c task 123, below), but the model carries each scalar's format, bounds, lengths and `pattern`, and each list's
  `minItems`/`maxItems`, so a value satisfies them. These are stainlex's own values; test literals are not
  public surface (D15). The parity gate's `dropBoundsExcludingZero` adaptation is gone.
  - **Numbers:** `0` when in bounds, else the nearest bound that holds: an inclusive bound itself, an
    exclusive bound plus 1 for an integer, the midpoint for a number (the bound plus 1 with one bound).
  - **Strings:** the parameter name, padded with `x` to `minLength` and cut to `maxLength`. A `format` of
    `uri`, `email`, `uuid`, `date` or `date-time` gives `https://example.com`, `user@example.com`,
    `00000000-0000-4000-8000-000000000000`, `2024-01-01` or `2024-01-01T00:00:00Z`; a format of `hostname`,
    `ipv4`, `ipv6` or `byte` is covered below; any other format falls back to the name. A `pattern` wins
    over a format, with two rules that are stainlex's own, UNCONFIRMED against Stainless (T9):
    - When the format is one stainlex fills and the pattern accepts its value, the value is the format's, so
      a sibling `format` is never broken. When the format has no value of ours (or none the pattern accepts),
      the pattern's match is used.
    - When the schema has no such format and the pattern accepts the name within the lengths, the value is the
      name. Otherwise the generator takes the first alternative, the first member of each class (a negated
      class gives the first printable ASCII outside it) and each quantifier's minimum, then raises the first
      unbounded quantifier until `minLength` holds (when the pattern has none, the bounded quantifiers toward
      their maximum, in order), and keeps the value only if the pattern itself accepts it.
    - A match that would be empty is raised once instead, so a path parameter is not empty. It stays `''`
      when that raise gives nothing longer that the pattern accepts, when `maxLength` is `0`, or when the
      pattern's first alternative is empty (`^(|[a-z]+)$`), because the walk never leaves the first
      alternative.
  - **Unions:** the first variant that can be filled without a `testValue` refusal (T10, stainlex's own
    rule, UNCONFIRMED against Stainless). A variant that records any `testValue` refusal is skipped for the
    next variant, not only one that needs a model already being filled: a required list of such a model, a
    pattern no value can match, or lengths that cross. For a recursive group the next variant may be the leaf
    the recursion ends in. When no variant is clean, the first with a value is written and records the
    refusal. A recursive schema that is not a declared model is typed `unknown` by the SDK model
    (`Schema/RecursiveMustBeModel`), and its slot still takes the property name. The ruling (D1-a) is that
    such a slot becomes a no-derivable-value case, handled like the other T11 cases in batch D4; users are
    not asked to declare the model.
  - **Lists:** `max(minItems, 1)` copies of the item's value, cut to `maxItems`; `maxItems: 0` gives `[]`.
  - **Compositions of scalars:** the primitive parts take the strictest bounds and lengths of them all, and
    their format (an integer part makes the value an integer).
  - **Compositions of lists** (an `allOf` of arrays, written `A[] & B[]`): one list whose items are the
    compositions of the parts' scalar items, with the largest `minItems` and the smallest `maxItems` of the
    parts. Items that share no value, or that differ and are not all scalars, are refused as `unsatisfiableComposition`; items of one and the same type are one list (2026-11-10, task 500, below).
  - **Refused, never guessed**, as `Unsupported/NotYetWritten` findings of kind `testValue` (owner F35, M2),
    located at the schema's parameter or model, so `lint` and `build` report them alike: a `pattern` with a
    lookaround (a back-reference and a Unicode property are derived since 2026-11-10, task 500, below), or lengths the generator cannot reach; crossed
    bounds, lengths or item counts (`minItems` above `maxItems`); a format whose value is outside the
    lengths; and a list that needs items whose item has no finite value (a required recursive list). A
    composition of scalars with two formats or two patterns is refused as `unsatisfiableComposition` (also F35, phase 2).
  - **2026-11-05 (D1, T9):** the pattern refusals above no longer apply when the property's name matches the
    pattern, because the name is tried first (the `u`-flag `RegExp` accepts a lookaround, so a name can match
    one the generator cannot walk). They still apply when the name does not match.
  - **Not modelled:** `multipleOf` and `uniqueItems`. A spec using either can make the
    mock reject a generated test, so `build` fails with `TestCommandError`, never silently. A format outside the five above and the four below falls back to the name, and a
    `uri` or `email` with lengths its value is outside is refused although a longer or shorter one exists.
    The values are stainlex's own, UNCONFIRMED against Stainless: `hostname` is `example.com`, `ipv4` is
    `192.0.2.1` (TEST-NET-1, RFC 5737), `ipv6` is `2001:db8::1` (RFC 3849), and `byte` is `A` repeated to whole
    groups of four, at least one group and at least `minLength` long, so it is valid base64. A `byte` whose
    `maxLength` is below its length is refused. Prism validates `byte`, `hostname`, `ipv4`, `ipv6` and `uri` on
    path, query and body (confirmed against the benchmark spec, 2026-11-05); whether it validates `time` is
    still UNCONFIRMED. A union of formatted strings (`anyOf` of `ipv4` and `ipv6`) takes its first variant. An
    enum or constant part of a composition ignores a sibling primitive's bounds and pattern.
- **The build's own test step** runs Prism on an OS-assigned free port, so it never collides with a
  mock already running. The generated SDK's own scripts keep `127.0.0.1:4010` (G36).
- **`scripts/mock` passes `--multiprocess=false`** to Prism, a deliberate divergence from Stainless's
  script: `scripts/test` stops Prism by its PID, which needs Prism to be one process. Scripts are not
  public surface (G50).
- **Working in the generated SDK** (`scripts/test`, an install, a build) leaves files the next
  `stainlex build` refuses to replace. In M0, build into a directory you do not work in; see the M0
  contract on [F42](f42-stainlex-cli.md).

**M1b status** (2026-11-04, task 48). Test values respect the spec (task 44, above), and the acme M1
SDK's 18 generated tests pass against Prism (`test/e2e/m1b-real-apis.e2e.spec.ts`). No `f35-acceptance-N` test exists yet. Left,
owner F35: the shapes refused as `unsatisfiableComposition` (phase 2) and `testValue` (M2); test values from examples
(M2); a required property that refers back to a model being filled, which is left out of the test
value with no finding (M2); a scalar composition that only a request body composes (M2).
Since M2c task 124 the last two and a scalar composed with an object, array, union or model part are handled: see the note below.

**M1b composition refusals** (2026-11-04, task 47 fix rounds, UNCONFIRMED, D38). The test-value rule for an `allOf` is stainlex's own, since no Stainless source gives one. Besides scalars, a composition of lists only is one list (merged items, largest `minItems`, smallest `maxItems`); and a composition no object literal can satisfy is refused, never written as `{}`: a list beside own properties, two unions of non-objects, a list beside a union, lists whose items share no value or are not all scalars. All are recorded as `scalarComposition` (owner F35 (M2) then; `unsatisfiableComposition`, F35 (phase 2), since task 124), a name that now covers more than scalars and is to be renamed once the user picks one.

**M1b close, after the benchmark fixes** (2026-11-04, task 48 fix round 1). The array and composition
test values the pruned benchmark build wrote as `{}` are fixed (rulings P9 and P9-a, merged as
01d2fd6), as the composition note above records: a composition of lists is one list, and one no value
satisfies is refused as `scalarComposition`. The benchmark's TypeScript lint step passes since. Still
left for M2, owner F35: the kinds above, test values from examples, the required self-reference and
the body-only scalar composition ([pending work](../05-roadmap/pending-work.md) §2); and, with F11 and F20, a client whose credential options
are all `nullable` sent nothing in its generated tests (ruling P12-c, [pending work](../05-roadmap/pending-work.md) §2); fixed in M2c task 122.

**Ruling 2026-11-05** (M1b names page, [D57](../06-decisions/decision-log-phase-1.md)). The kind the
2026-11-04 entries above call `scalarComposition` is renamed `unsatisfiableComposition`, since it covers
lists and non-object parts too (owner F35 (M2), unchanged).

**2026-11-05 (D2, T2 to T7): object keywords in test values.** Each rule is stainlex's own, UNCONFIRMED
against Stainless (D41), and a fixed function of the schema in spec order (P3):
- **Keywords beside compositions (T2).** A lone `allOf` entry keeps the scalar keywords beside it, the
  strictest of each bound winning (`{allOf: [{maxLength: 32}], minLength: 32}` is 32 characters), by the
  one strictest-wins rule `mergeStrictestConstraints` that an `allOf` of scalars also uses. A `pattern`
  or `format` beside an entry with a different one, and a scalar keyword beside a declared model, are
  not applied and raise `Schema/SiblingKeywordNotApplied` (stainlex-only Warning, F7). A `required`
  beside a lone `allOf`, a `oneOf` or an `anyOf`, or in any `allOf` entry, makes the property required,
  of a declared model or shared type too (through the test value only). A `required` name no entry
  declares adds no property: the object's value is refused as `testValue` (an Error until T11), and a
  union takes its next variant instead, as for any `testValue` refusal. Whether a union variant
  declares a name is decided from that variant's own entry, so a variant that lacks it is skipped
  (fix round 1, I3).
- **`readOnly` (T3).** A request value leaves out an optional property marked `readOnly` on itself or
  beside its `$ref`, never through it; see the F19 note of the same date for the type and the mock-spec
  change.
- **`minProperties` / `maxProperties` (T4).** Below the minimum, unfilled properties are added in spec
  order, skipping a `readOnly` one and one that would complete a forbidden set; above the maximum,
  optional ones are left out from the last. Too few properties, or more required ones than the maximum,
  is refused as `testValue`. The rule also applies to a request body whose fields are params fields.
  Only an object's own properties are counted, not its composed models' entries.
- **Alternative required sets (T5).** A `oneOf` or `anyOf` whose entries only list `required` names
  (model field `requiredAlternatives`) fills the first set whose properties exist and, for a `oneOf`,
  that does not complete another set; each other set of a `oneOf` becomes a forbidden set.
- **`not` (T6).** Only `not: {required: [...]}` is modelled (beside at most `type: object`, `properties`,
  `description` and `title`): when the value would hold every listed property, the last optional one in
  spec order is left out; a set of required properties alone is refused. The reading is conservative:
  the `not`'s `properties` may forbid less than all the names being present. A `not` whose body is an
  `anyOf` of such forbidden sets is modelled too (2026-11-06, ruling R2): `not (A or B)` is `not A and
  not B`, so each alternative becomes its own forbidden set and the value leaves those properties out
  (a `not` of a `oneOf` allows both together, a different meaning, and is not modelled). Any other `not` raises
  `Unsupported/NotKeyword`, a stainlex-only Warning owned by F35 ([F4](f04-diagnostics.md)), and is not
  applied, so a generated test may still match it.
- **Own property wins (T7).** A union of objects an object composes beside its own fields is merged into
  the value as one variant: the first whose entries record no `testValue` refusal, else the first. Its
  properties come first; an own property of the same name replaces the variant's entry, takes a value
  that satisfies both (two scalars are composed as an `allOf`; a variant enum or constant narrows the
  own type), and is written even when it is optional. The variant's keywords (its `not` above all) apply
  to the whole value, and a discriminated union sets the variant's discriminator value. The value is one
  object literal, no longer a spread of the variant (`{ ...{ url: 'url' } }`). A composed declared
  model's entry is likewise replaced by an own property of the same key even when that property is
  optional.

**2026-11-05 (D3, T8a, T8b, D2-e, m6): structured test values and exclusive unions.** Each rule is
stainlex's own, UNCONFIRMED against Stainless (D41), and a fixed function of the schema in spec order
(P3):
- **Structured values (T8a).** A test value is derived as structured JSON (scalar, list, object with
  ordered entries keyed by wire name) and written as TypeScript last. The written text is unchanged,
  except that a part no object can merge whose value is an object is merged in by key rather than
  spread.
- **One derivation per variant (m6).** Each variant of a union is derived once, against a scratch
  findings collector, and the chosen variant's findings are replayed rather than derived again, so
  nested unions whose variants all refuse cost one derivation per variant and level, not 2^depth.
- **`oneOf` (T8b).** A `oneOf`'s value must match exactly one variant, as the mock validates it. Of its
  variants in spec order, the value is the first candidate that may match its own variant (and the
  object it is merged into) and certainly matches no other. The candidates of a variant are its value
  as derived (so a value already exclusive is unchanged), then: an object's required entries only;
  those plus one optional enum or constant property; for a map, one entry `key`; for a string, padded
  with `x` to one past another variant's `maxLength`; for a string, one character appended that may fall
  outside another variant's pattern (a space first, never `/`, `?`, `#` or `%`). The check is
  structural and ignores `discriminator`, as Prism does. It only calls a value refused when it certainly
  is: an unknown format, a pattern that does not compile, a model not found and a nested `oneOf` (read
  as an `anyOf`) all accept; `additionalProperties: false` reads as open, because the SDK model does not
  carry it; a `readOnly` property is not required, as in the mock spec (T3). An `anyOf` is unchanged.
- **No exclusive value (U1).** When no candidate matches one variant alone, the value is the one an
  `anyOf` would take, marked ambiguous (the variants it matches, and where it is) and never refused;
  D4 turns the mark into `Test/ValueOmitted`, leaving the property out or skipping the test. Whether
  Steady refuses such a value is UNCONFIRMED; Prism does.
- **Untyped alternatives (D2-e).** An object whose `oneOf` or `anyOf` lists untyped `{required: [x]}`
  entries is filled as its properties with the first set (see the F7 note of the same date); it no
  longer blocks the target.
- **Fix round 1 (D3 review).** A `oneOf` value merged into an object from a part (a union of declared
  models beside the fields) keeps its entries when it is ambiguous, and the object carries its mark,
  as does an object a declared model composes (I1, m4). A path, query, header or cookie parameter is
  judged as the text the mock receives: Prism 5.16.0 validates parameters with ajv's `coerceTypes`
  and bodies without it, so `0` for `oneOf[integer, string]` matches both and the string variant's
  value is taken instead (I2); Steady's coercion is UNCONFIRMED. A closed object
  (`additionalProperties: false`, F7 `isClosed`) refuses a property it does not declare, so a value
  a closed variant refuses can be exclusive (I3). The character appended to leave another variant's
  pattern is now a dot first and a space last (a header loses a trailing space), and lengths are
  counted by code point.

**2026-11-06 (D4a, T11, D2-c): values with no valid derivation.** Each rule is stainlex's own,
UNCONFIRMED against Stainless (ruling T11, 2026-11-05).
- **Omit or skip.** A test value that nothing valid satisfies is left out with its nearest optional
  property or params field, in the test with optional params. When every holder up to the parameter is
  required (a path parameter, a required field, the body as a whole), the test is generated as skipped:
  a `// skipped: <reason>` comment above `test.skip('<title>', async () => {});`, with no body. Whether
  this matches what Stainless writes for `skip_test_reason` is UNCONFIRMED.
- **Warning.** Each left-out entry and each skipped test raises the stainlex-only Warning
  `Test/ValueOmitted` (F4), once per subject, at the value's spec node. It never blocks the target: a
  target writer reports it from `ITargetWriter.inspect`, the same pass that lists its unwritable
  shapes; a target blocked by a shape reports none.
- **What has no derivation.** A `oneOf` value no candidate makes match one variant alone (U1, the D3
  mark), and, by ruling D2-c, an object whose `required` names a property it does not declare, whose
  `minProperties` it cannot reach, or whose required properties outnumber `maxProperties`. Inside a
  union, such a variant is skipped for the next one, as a refused variant is (T2); when every
  variant is such, the union takes the first variant's value, which is then left out or skips the
  test. Every other `testValue` refusal still blocks the target.
- **Limits.** A list holds no optional entry, so a value in a list blocks its holder, unless the list
  may be empty: then it is sent as `[]`. A field the object's keywords need (a chosen required
  alternative, or one that reaches `minProperties`) counts as required, so it blocks its object
  rather than being left out of it. A `oneOf` value is judged exclusive as it is sent, after what has
  no derivation is taken out. (D4a review, 2026-11-06.)

**2026-11-06 (D4b; rulings D1-a, D4-a, D4-b; T15, T16, T17): more values with no valid derivation.**
Each rule is stainlex's own, UNCONFIRMED against Stainless. All use the D4a omit/skip mechanism and
the Warning `Test/ValueOmitted`; no new code was added.
- **Recursion cut (D1-a).** A recursive schema that is not a model is cut to `unknown` where it
  recurs (`Schema/RecursiveMustBeModel`, F7). The SDK model now marks that `unknown`
  (`isRecursionCut`), and its test value has no valid derivation. In a union, the variant holding it is
  skipped for the next one, so the live-tail filters get a leaf filter and no warning. A schema that is
  its own `$ref` (`Schema/DirectlyReferencesSelf`) and a dangling `$ref` are not marked. The generated
  types do not change. The cut is marked wherever the cycle closes: through a property or `items`, on
  a union variant, or on an `allOf` `$ref`, each keeping a `nullable` beside the `$ref` (review I2,
  fix round 1).
- **Never silent (D4-a).** An optional property whose type has no finite value (a declared model that
  contains itself, cut at its second appearance) was left out with no warning. It now raises the
  warning. A recursive model with an optional property of its own type therefore warns once,
  however many operations send it: warnings are kept once across a target's methods (review M1).
- **No more whole-target refusals (D4-b).** A set of required alternatives that no property gives
  (T5), required properties that a `not` forbids together (T6), `minItems` above `maxItems`, a list
  that needs items whose item has no finite value, and a required property with no finite value now
  have no valid derivation instead of blocking the target. A pattern or lengths that no value is
  derived for still block it: that is a limit of the generator, not proof that no value exists.
- **Query lists of objects (T15).** The runtime refuses an object inside an array in a query string,
  and that refusal stays. A query parameter whose value lists objects, at any depth, has no valid
  derivation. An optional one is left out; a required one skips the test.
- **Operations no mock answers with success (T16).** An operation that declares responses, none of
  them a `2xx`, `2XX` or `default`, has both its tests generated as skipped: only error responses, or
  a `101` WebSocket upgrade. The SDK model carries the declared statuses (`responseStatuses`).
- **No authentication (T17, F11; user ruling I1, 2026-11-06).** An operation whose only security
  alternative is `{}` (`security: [{}]`) has both its tests generated as skipped: the test client
  sends the configured credentials, which the mock refuses. An operation that also accepts
  credentials (`[{}, {bearer: []}]`) keeps its tests. The runtime is unchanged in both cases.
- **Skips name the operation.** An operation-level skip reads
  `// skipped: the operation is <reason>`. It warns once, at the operation's pointer.

**2026-11-06 (D5, T14): the mock spec has no GET or HEAD bodies.** `scripts/mock-spec.json` drops the
`requestBody` of every `GET` and `HEAD` operation, which the SDK never sends
([F6](f06-resources-and-methods.md), `Method/RequestBodyNotSupported`). Prism 5 answers a request
without a body that the spec marks `required` with 422 "Body parameter is required" (checked
2026-11-06). The endpoint tests of such a method pass no body. Stainless's equivalent is UNCONFIRMED.

**2026-11-06 (D6, ruling 6): the mock spec has no `readOnly` on a component schema.**
`scripts/mock-spec.json` drops `readOnly` from the top level of every `components.schemas` entry. A
`readOnly` reached only through a `$ref` target is ignored for requests (T3), but Prism reads it as the
referencing property's own, drops the property from the request schema, and `additionalProperties: false`
then refuses it with 422 ("found 'id'"). The markers the SDK honours (on the property, beside its `$ref`,
in an `allOf` entry beside it) stay. Responses are unaffected. Stainless's equivalent is UNCONFIRMED.

**2026-11-07 (M2c task 121; TS-7, TS-12): the test keys are honoured.** Each wording and precedence
below is stainlex's own, UNCONFIRMED against Stainless.
- **`disable_tests` raises a Note, not a Warning (TS-7).** The sentence above saying stainlex "raises a
  Warning" for `settings.disable_tests` is amended: it raises `Config/Deprecated` at its catalogued
  severity, a Note ([F4](f04-diagnostics.md)), and is read as `settings.disable_mock_tests`.
- **`skip_test_reason`.** The string, or the per-language map's `typescript` entry, else its `node`
  entry, writes both of the method's endpoint tests as skipped, in the D4a form: `// skipped: <reason>`
  above `test.skip('<title>', async () => {});`. A reason over several lines is joined onto one. A map
  naming neither language skips nothing in TypeScript, and a `default` key is not read (no source
  documents one). An alias reads its own `skip_test_reason`, not its target's.
- **`disable_mock_tests`** (or `disable_tests`) writes every `tests/api-resources/**` test as skipped,
  with the reason `mock server tests are disabled`; client-core unit tests are never skipped by it (TS-8).
  A method's own reason wins over it.
- **A configured skip derives no test value**, so it raises no `Test/ValueOmitted` and no `testValue`
  finding for that method; it wins over a D4 or operation-level skip. Every skip, configured or not, is
  written by one renderer, so one marker form is used (M2b's stream skips included). Removing the key
  brings the method's `testValue` findings and `Test/ValueOmitted` Warnings back, since its values are
  derived again.
- **Only `http` and `alias` methods take `skip_test_reason`** (OD-52). On a `websocket` or
  `webhook_unwrap` method it raises `Config/KeyNotApplicable` (D49), because stainlex writes no endpoint
  test for one. Whether Stainless tests such methods is UNCONFIRMED; if it does, the code becomes
  `Config/NotYetHonoured`.
- **`mock_server: steady`** raises `Config/MockServerSubstituted` (Note): stainlex runs upstream Prism
  behind `scripts/mock` (D11).
- **`organization.upload_spec`** is honoured as "bundle the spec" whatever its value (TS-12, P8):
  `scripts/mock-spec.json` is written either way. Because the key was tied to Stainless's hosted spec
  storage, it also raises `Migration/HostedServiceKey` (Note) stating that local meaning (OD-52). The
  substituted `mock_server` does not: it names a local mock command, not a hosted service.
- **2026-11-07 (M2c task 122, M2-Q17, D79, P12-c):** `client_settings.opts.*.required_in_tests` is honoured
  (`IClientOptionModel.isRequiredInTests`, `false` when unset). The generated test client sets every
  required option, every `required_in_tests` option and every option named by
  `IClientModel.testCredentialOptionNames`, so a client whose credential options are all `nullable` now
  sends one satisfiable alternative in its tests. Each is set to its placeholder (`'My Api Key'`). That
  Stainless fills one alternative in its own tests, and the rule for choosing it, stay UNCONFIRMED (D38).
- **2026-11-08 (task 138): more operation skips (Prism 5.16.0).** A success body of a media type Prism serves only as JSON, XML or `text/*`, whose schema is not a string (`isResponseSchemaMaybeString`), gets 500 "Cannot find serializer" (`prism-http-server` `serialize.js`); and a required form body with no required field is sent empty, which Prism refuses (422 "Body parameter is required"), so only that test is skipped. A `Content-Type` or `Content-Length` header parameter is left out (D4). F15 has the multipart skip.
- **2026-11-08 (task 138, amends the above):** the test client now sets, per root list and written operation in order, the first suppliable alternative's options unless one is already met (`{}` needs none), so every operation passes Prism's security check (one alternative left about 540 Cloudflare tests at 401 before Prism crashed; task-138-fix3-report). Stainless's Cloudflare tests set only `apiKey` and `apiEmail` (`cloudflare-typescript@6dbe1fc4`): a deliberate deviation, UNCONFIRMED (D38).
- **2026-11-07 (M2c task 123, M2-Q43, D3):** a test value takes a valid spec example first.
  `IParameterModel.example` and `IPropertyModel.example` are the Parameter Object's `example`, else the
  schema's `example`, else the first of a 3.1 schema's `examples` (a parameter also reads the schema its
  `$ref` chain ends at; a property reads its own schema, else the schema its bare `$ref` chain ends at, OD-57:
  for a property naming a declared model that is the model's own example, a whole-model value the match check still
  guards). A literal `null` example reads as none. The example is the value when the
  exclusive-match check accepts it for the type (bounds, lengths, format, pattern, enum), a `oneOf` accepting
  it only when exactly one variant matches; else the value is derived from the type as before. A `oneOf`
  nested inside an example's object is judged the same way, as strictly as the match check can judge (a variant it cannot
  judge counts as a match). A Parameter Object's `examples` map is not read yet (follow-up). The match check does not
  model `multipleOf`, `uniqueItems` or a format missing from `formatShapePatterns`, so an example that breaks one of
  them is still taken; whether Prism rejects it is UNCONFIRMED. Examples never reach the mock spec or a generated type. That Stainless takes examples into its tests
  at all, and this precedence, stay UNCONFIRMED (D38).

**2026-11-07, M2c task 124 (UNCONFIRMED, D38; each rule is stainlex's own, as D4a's).** A scalar composed with an
object, array, union or model part has no valid derivation: it is a value left out of the test with its nearest
optional holder, or it skips the test, with the stainlex-only Warning `Test/ValueOmitted` (D4a's mechanism), and
no longer blocks the target as `unsatisfiableComposition`. That frees the Cloudflare `saved_queries` and `shared`
methods. `unsatisfiableComposition` keeps what still blocks (scalars of different types or formats, enums with no
common value, list compositions, parts that are not all objects, lists or scalars), owner F35 (phase 2). A required
property that refers back to a model being filled is left out with the same warning (it is not silent), and a scalar
composition that only a request body composes is written the same way as any other (its warning names `body`).

**M2c status (2026-11-08).** Branch `m2c-typescript`; the notes above for tasks 121 to 124 are not repeated. Hashes are lane commits; `task-NNN-report` is under `.superpowers/sdd/m2c-typescript-plan-tasks-*-v1/`. **Built:** `TestValueListService` split (102; UNCONFIRMED name); client-core tests I, `index` and `buildHeaders` (125; TS-8, `42a2529d`, 54 of 54); II, `retries`, `stringifyQuery`, `idempotency`, `pagination` and `logging` (126; `ed49274f`, 109 tests over 5 suites, `responses.test.ts` renamed `pagination.test.ts`); strict-compile and e2e harness fixes (`85ab4334`, OD-68). **Acceptance** `f35-acceptance-1` to `-5` pass (127; `d4f23ada`, 60 tests with 58 passed and 2 pending; acceptance 3 is fail-closed on 54 unit tests; `test/fixtures/endpoints-30`); proof run and the 3 Prism-422 tests of the compile case (OD-51.5, unmeasured in task-122-report): [parity gate plan](../07-implementation/phase-1/parity-gate-plan-v1.md) §15 and [M1b benchmark page](../07-implementation/phase-1/m1b-benchmark-v1.md).
**UNCONFIRMED:** the client-core test contents are paraphrased from the Anthropic reference tests (task-126-report); the earlier rulings above stand. **Re-owned:** `unsatisfiableComposition` and `testValue` to F35 (phase 2; task-124-report, OD-62); OD-60 names none. **Open:** whether a shared required-option predicate landed (task 126 left a one-line `length > 0` inline; nothing else is recorded); names `EndpointTestSkipService`, `testSettings`, `resolveScalarRefusal`.

**2026-11-10 (M5c task 500): the remaining `testValue` refusals, derived or kept.** Every rule below is
stainlex's own, UNCONFIRMED against Stainless, and a fixed function of the schema (P3). Measured on the
pinned Cloudflare spec (`37e7a4ae`) with `stainlex lint` over the full derived config: 23
`Unsupported/NotYetWritten` errors before, 21 after. Both F35-owned ones (kind `unsatisfiableComposition`;
the benchmark had no `testValue`-kind refusal) are gone: `worker_script.worker_script_patch_settings` and
`workers_for_platforms.namespace_worker_patch_script_settings`. No other benchmark refusal is F35's.
- **Derived: lists that declare the same item type.** An `allOf` of arrays whose items are one and the same
  type (`A[] & A[]`, Cloudflare's `bindings`) is one list of `A`, with the largest `minItems` and the
  smallest `maxItems`. An item that satisfies one of two identical schemas satisfies both. Lists whose items
  differ and are not all scalars stay refused as `unsatisfiableComposition`.
- **Derived: a back-reference** (`\1`, `\k<name>`) writes the text its group wrote, groups numbered by their
  opening parenthesis. A reference to no group stays refused. The value is still checked against the whole
  pattern, so a wrong guess is never written.
- **Derived: a Unicode property** (`\p{...}`, `\P{...}`, also inside a class) writes the first printable ASCII
  character it matches, else the first code point above ASCII (not a surrogate). An unknown property stays
  refused. The refusal's wording now names only a lookaround or a construct the generator writes no value for.
- **Derived: a `uri` or an `email` with a `minLength` above its value.** A `uri` takes a path of `a` after its
  first slash (`https://example.com/aaaa`), an `email` takes `x` at the end of its local part. A `maxLength`
  below the value stays refused (a shorter value needs a format-specific minimal form no rule here picks), as
  does an `email` that would need a local part above the 64 characters RFC 5321 allows.
- **Kept, with the reason:** a lookahead or lookbehind (the value must be searched for, not walked); crossed
  `minLength`/`maxLength`, `minimum`/`maximum`, or `minItems`/`maxItems` (no value exists); lists whose items
  share no value, a list beside own properties (no JSON value is both); an `allOf` of two unions of scalars
  (satisfiable by intersecting the variants, no spec in the fixtures or the benchmark needs it); a `byte`
  whose `maxLength` is below four; a pattern whose lengths no raise reaches. A group repeated no times writes
  no text for a back-reference to it (`^x(a)?\1$` is `x`). A required list of a model that
  contains itself and an undeclared `required` name are not refusals since T11: they are omitted or skipped
  with `Test/ValueOmitted`.

<!-- source: 02-spec/f35-tests-and-mock-server.md -->

## F35 — Generated tests and mock server

**Area: artefact · Phase 1 · Stainless parity: full · Mock-server tests free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature generates each SDK's **test suite** and the **mock server** it runs against: unit
tests for the client core and a test for every endpoint, served by an HTTP mock built from the OpenAPI
spec. The tests run in the generated repo's CI and as part of every stainlex build, so a broken SDK never
reaches the `generated` branch unnoticed.

**Must do**
- **Unit tests** for the client core of each target: construction from options and environment variables,
  retries, timeouts, header handling, pagination helpers and error mapping.
- **Per-endpoint tests.** For every method, a test calling it with only required parameters and one with
  every parameter, in both the sync and the async client where the target has both
  ([generated tests](https://www.stainless.com/docs/sdks/test/generated-tests/)). Request and response
  bodies come from spec examples where present, otherwise from schema-derived values. Generation is
  deterministic ([P3](../01-principles/principles.md)).
- **Skipping.** `resources.*.methods.*.skip_test_reason` (a string, or a per-language map) generates the
  test as skipped with that reason. `settings.disable_mock_tests: true` marks every mock-server test as
  skipped. `client_settings.opts.*.required_in_tests` makes an option mandatory in generated test setup.
- **Mock server.** `scripts/mock` starts a mock built from the spec on `127.0.0.1:4010`, with a daemon
  mode that waits for a health check. `scripts/test` starts it unless `TEST_API_BASE_URL` points at a
  server already running, and stops it afterwards.
- **Spec source.** The mock reads the spec from an argument, else from a spec file bundled in the repo
  (Stainless used a gzipped `scripts/mock-spec.json.gz`). Stainlex never fetches the spec from a hosted
  location it does not control; `organization.upload_spec` is honoured as "bundle the spec into the repo
  so CI can run mock tests" ([P8](../01-principles/principles.md)).
- **Which mock server.** `settings.mock_server` accepted only `steady` in Stainless, whose generated
  scripts ran Steady (`@stdy/cli`); earlier output used a Stainless fork of Prism
  ([anthropic-sdk-python](https://github.com/anthropics/anthropic-sdk-python),
  [lithic-node](https://github.com/lithic-com/lithic-node)). Stainlex runs upstream Prism behind `scripts/mock`,
  swappable for a stainlex-native server later ([D11](../06-decisions/decision-log.md)). It must accept `steady` as a value and must validate query and form arrays and objects in the
  `brackets` style the Steady scripts passed.
- **Build integration.** A stainlex build runs each target's formatter, linter and tests. Failures raise
  `FormatterCommandError`, `LinterCommandError` or `TestCommandError`, Stainless's Misc codes, which
  carry no category prefix ([F4](f04-diagnostics.md)).

**Stainless behaviour honoured**
- Every key in the front-matter, as above ([config reference](https://www.stainless.com/docs/reference/config/)).
- Mock-server tests were a paid feature in Stainless; free in stainlex ([P10](../01-principles/principles.md)).
- **Contradiction, UNCONFIRMED:** the generated-tests page says endpoint tests are off by default, yet
  also describes `disable_mock_tests` as the way to turn them off. Stainlex generates them by default
  and honours `disable_mock_tests`.
- References: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md),
  [key mapping — config](../04-migration/key-mapping-config.md).
- `settings.disable_tests` is a deprecated, schema-only name for `disable_mock_tests`; stainlex reads
  it as that key and raises a Warning ([machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json)).

**Hosted Stainless pieces and their replacement** ([P8](../01-principles/principles.md))

| Stainless piece | Stainlex replacement |
|---|---|
| Spec served to CI from a Stainless-managed URL (`STAINLESS_OPENAPI_SPEC_URL`) | Spec bundled in the repo |
| Mock tests run on Stainless's build servers | The same scripts run in the user's CI and in `stainlex build` |

**Out of scope**
- The runtime-behaviour conformance suite, which uses scripted responses rather than a spec mock
  ([F20](f20-target-contract.md)).
- Acceptance tests against real APIs (for example Terraform's, [F29](f29-terraform.md)).

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/test/generated-tests/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://github.com/anthropics/anthropic-sdk-python (`scripts/mock`, `scripts/test`), retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-node (tag v0.143.0), retrieved 2026-10-28.
- Notes: [raw 06 §14](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 02 §3](../99-method/raw/02-sdk-runtime-and-targets.md).

**Acceptance**
1. For a fixture spec with 30 endpoints, each shipped target's repo (TypeScript in phase 1) contains 60 endpoint tests (required-only
   and all-params) per client flavour, and `scripts/test` passes offline.
2. A method with `skip_test_reason: needs fixtures` produces a skipped test showing that reason.
3. `settings.disable_mock_tests: true` reports every mock test as skipped, and unit tests still run.
4. With `TEST_API_BASE_URL` set, `scripts/test` does not start the mock.
5. A deliberately failing test makes `stainlex build` report `TestCommandError` naming the target.

**Status notes** (dated notes, rulings and fix rounds, moved 2026-11-10): [F35 status notes](f35-tests-and-mock-server-status.md).

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F4](f04-diagnostics.md), [F6](f06-resources-and-methods.md),
[F20](f20-target-contract.md), [F21](f21-typescript.md), [F34](f34-readme-and-repo-scaffolding.md)
**Applies:** [P3, P6, P8, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, D86): status `built`.** Acceptance 1 to 5 pass (`f35-acceptance-1` to `-5`, task 127). `unsatisfiableComposition` and `testValue` are F35's own phase 2 items (OD-62, task 124) and do not hold the page (ruling M74, D86).

<!-- source: 02-spec/f36-code-samples.md -->

## F36 — Code samples and docs integrations

**Area: artefact · Phase 4 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature generates a **usage snippet for every endpoint in every SDK language** and writes
the snippets back into the OpenAPI spec in the format a third-party docs tool expects. API owners who
publish their reference with ReadMe, Mintlify, Redocly, bump.sh or GitBook get SDK examples on every
endpoint page without writing them.

**Must do**
- **Snippet generation.** For each endpoint and each enabled language, generate a short, runnable
  snippet: client construction, the call with representative parameters, and use of the result. The
  snippet is type-checked against the generated SDK, like README examples
  ([F34](f34-readme-and-repo-scaffolding.md)).
- **Provider formats.** `openapi.code_samples` is a provider name, or a map of provider → boolean
  ([config reference](https://www.stainless.com/docs/reference/config/),
  [docs integrations](https://www.stainless.com/docs/docs-integrations/)):

| Value | Written into the spec as |
|---|---|
| `mintlify`, `redocly`, `bump.sh`, `gitbook`, `x-codeSamples` | `x-codeSamples` entries of `{lang, source}` |
| `readme` | `x-readme.samples-languages` |
| `stainless` | `x-stainless-snippets` |

  - **Conflict, UNCONFIRMED:** the ReadMe, Mintlify and GitBook sub-pages call the field
    `x-code-samples` (hyphenated). Stainlex writes `x-codeSamples`, which those tools also read, and
    accepts either spelling on input.
- **Languages.** `openapi.code_sample_languages` maps language → boolean. Default: every configured
  target on, `curl` and `powershell` off. The language value `http` (from the `skip`/`only` language list)
  applies to raw-HTTP samples.
- **Hand-written overrides.** An `x-stainless-snippets` block already in the input spec replaces the
  generated snippet for that operation and language ([extensions](https://www.stainless.com/docs/openapi/extensions/)).
- **Delivery.** The decorated spec is written by the [OpenAPI target](f32-openapi-target.md) and as a CI
  artefact ([F40](f40-preview-builds-and-ci.md)); it replaces the hosted documented-spec URL Stainless
  offered ([P8](../01-principles/principles.md)).
- **Determinism.** Snippets are ordered by language then operation, so an unchanged input produces an
  unchanged spec ([P3](../01-principles/principles.md)).

**Stainless behaviour honoured**
- Every key and extension in the front-matter, as above. References:
  [docs platform](../03-stainless-reference/docs-platform.md),
  [OpenAPI extensions](../03-stainless-reference/openapi-extensions.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — extensions](../04-migration/key-mapping-extensions.md).
- `openapi.code_samples.bump.sh` names the YAML key `bump.sh` under `openapi.code_samples`; the dot is
  part of the key's own name, and the wiki writes the path unescaped, as the
  [config reference](../03-stainless-reference/config-reference-readme-openapi-settings.md) does
  ([machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json)).

**Out of scope**
- Hosting a docs site ([F45](f45-docs-site.md)).
- Snippets for languages that are not enabled as targets (other than `curl` and `powershell`).

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/docs-integrations/ (and its readme, mintlify, bumpsh and gitbook
  sub-pages), retrieved 2026-10-28.
- https://www.stainless.com/docs/openapi/generate-repo/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/openapi/extensions/, retrieved 2026-10-28.
- Notes: [raw 06 §12](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §6](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. `code_samples: mintlify` with TypeScript and Python enabled writes two `x-codeSamples` entries on every
   configured operation and none on unconfigured ones.
2. `code_samples: readme` writes `x-readme.samples-languages` instead.
3. `code_sample_languages: {curl: true}` adds a curl sample; without it there is none.
4. An operation carrying a hand-written `x-stainless-snippets.python` keeps that text verbatim.
5. Every generated snippet type-checks against its SDK.

---

**Depends on:** [F8](f08-openapi-extensions.md), [F21](f21-typescript.md), [F22](f22-python.md),
[F23](f23-go.md), [F24](f24-java.md), [F25](f25-kotlin.md), [F26](f26-ruby.md), [F27](f27-php.md),
[F28](f28-csharp.md), [F34](f34-readme-and-repo-scaffolding.md)
**Applies:** [P1, P3, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f37-custom-code-preservation.md -->

## F37 — Repo model and custom-code preservation

**Area: workflow · Phase 2 · Stainless parity: full · Unlimited custom code free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature defines **where generated code goes and how hand-written code survives
regeneration**. Generated output is committed to a `generated` branch that nobody edits; it is then
carried onto the integrated branch, where SDK owners keep their customisations, by cherry-pick, then an
AST-aware merge, then a conflict pull request for a human. Custom code is never lost
([P5](../01-principles/principles.md)).

**Must do**
- **One repo per target, owned by the user.** `targets.<lang>.production_repo` is `org/repo`, optionally
  `org/repo#branch` to set the release branch (default `main`), or `null` for a target with no repo yet.
  `organization.github_org` is the default org. There is **no staging repo**: Stainless's
  `stainless-sdks` copies have no stainlex equivalent ([P8](../01-principles/principles.md)), so the
  `generated` branch lives in the production repo itself.
- **Branches** ([custom code](https://www.stainless.com/docs/sdks/configure/custom-code/)):

| Branch | Holds |
|---|---|
| `generated` | Pure generator output. Never edited by hand |
| `next` | Integrated: generated plus custom code. Before a first release, `main` plays this role |
| `main` (or the `#branch`) | Release target ([F38](f38-versioning-and-release.md)) |
| `codegen/<B>` | Generated output for config branch `<B>` ([F40](f40-preview-builds-and-ci.md)) |
| `integrated/<B>` | `codegen/<B>` plus the custom code inherited from `next` |
| `<B>` | `integrated/<B>` plus custom code specific to that branch |
| `generated--merge-conflict`, `integrated--merge-conflict` | Exist only while a conflict PR is open |

- **The merge chain.** When a build's output differs from `generated`:
  1. commit it to `generated`, with a trailer naming the spec hash, config hash and generator version;
  2. cherry-pick that commit onto the integrated branch;
  3. if the cherry-pick conflicts, try an **AST-aware merge** per file;
  4. if that fails, push the two conflict branches and open a **conflict PR**, whose body explains how to
     resolve it in the forge UI or locally.
- **AST merge coverage.** Stainless's semantic merge resolved "repetitive, low-risk" conflicts and listed
  no languages ([changelog](https://www.stainless.com/changelog/semantic-custom-code-conflict-resolution)).
  Stainlex specifies AST merge per target, starting with the v1 targets, and falls back to a conflict PR
  for any file type it does not support. It never resolves a conflict by dropping either side.
- **Pause semantics.** Generated commits apply in order. While a conflict PR is open, integration and
  release-PR updates for that repo stop, and each new generated commit queues on `generated`. Merging the
  conflict PR resumes integration and cherry-picks the queue. A second pause trigger, a release PR open
  more than 60 days, comes only from a bot note seen in one SDK repo (**UNCONFIRMED**); stainlex does not
  implement it unless confirmed.
- **Replay on branch merge.** When a config branch merges into its parent, earlier conflict resolutions
  are replayed with git's rerere so the same conflict is never resolved twice. **Phase 3**
  ([ON-59](../06-decisions/overnight-decisions-2026-11-11.md)): in phase 2 every conflict opens a
  conflict PR, and stainlex replays no recorded resolution.
- **The invariant.** `git diff generated..next` always equals exactly the custom code. Stainlex checks it
  after every integration and refuses to continue if it does not hold.
- **Never force-push** the integrated branch. Never write to `examples/` or to paths in
  `targets.<lang>.keep_files` (repo-relative paths that regeneration never deletes or overwrites).
- **Codegen identity.** Commits and PRs are made by whatever identity the user's CI runs as: a
  user-owned GitHub App, a bot account, or a token. Stainless's `stainless-app[bot]` has no equivalent.

**Stainless behaviour honoured**
- The branch model, the merge order, the conflict-PR pause, the rerere replay (phase 3, ON-59), the guidance to keep
  custom code in new files, and `keep_files`, all from the
  [custom code](https://www.stainless.com/docs/sdks/configure/custom-code/) and
  [publish](https://www.stainless.com/docs/sdks/publish/) docs.
- Stainless limited custom code to some files on its free tier; unlimited here ([P10](../01-principles/principles.md)).
- References: [repo and release](../03-stainless-reference/repo-and-release.md),
  [repo adoption](../04-migration/repo-adoption.md), [key mapping — targets](../04-migration/key-mapping-targets.md).

**Beyond Stainless**
- **Loop guard.** The generated-commit trailer lets CI recognise its own commits and avoid trigger loops.
  The same idea was used by one customer's post-wind-down pipeline (raw 06 §20); the trailer name is a
  stainlex choice.
- **LLM-assisted conflict resolution** is not part of v1. It could only ever come through the optional,
  off-by-default assist plugin, always behind human review ([D13](../06-decisions/decision-log.md)).

**Out of scope**
- Releasing ([F38](f38-versioning-and-release.md)) and adopting an existing Stainless repo
  ([F46](f46-stainless-migration.md), [repo adoption](../04-migration/repo-adoption.md)).

**Evidence**
- https://www.stainless.com/docs/sdks/configure/custom-code/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/publish/, retrieved 2026-10-28.
- https://www.stainless.com/changelog/semantic-custom-code-conflict-resolution, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- Notes: [raw 06 §15, §20](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §3](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. A custom method added in `src/lib/` survives ten regenerations with spec changes, and
   `git diff generated..next` shows only it.
2. Editing a generated line on `next` that the next build also changes produces a conflict PR; until it
   merges, two further builds land on `generated` only; after it merges, both reach `next` in order.
3. A path in `keep_files` that the generator would delete is left untouched.
4. Resolving a conflict on config branch `feature-x`, then merging that branch, does not reopen the same
   conflict on `next`. **Phase 3** ([ON-59](../06-decisions/overnight-decisions-2026-11-11.md)).
5. No stainlex command ever force-pushes `next` or `main`.

**M0 status** (2026-10-29, `specified`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- **Not built.** Until this feature lands, `stainlex build` refuses an `output_path` that holds `.git`
  or anything the build does not write, rather than replace it (G41, G50). Build into a directory you
  do not work in; the M0 contract is on [F42](f42-stainlex-cli.md).

---

**Depends on:** [F4](f04-diagnostics.md), [F34](f34-readme-and-repo-scaffolding.md),
[F42](f42-stainlex-cli.md)
**Applies:** [P3, P5, P8, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- Three rows move here from F7 and F21, because the sources show custom code that `stainlex adopt` preserves, not generator output: `nested-deprecated-model-alias` (AN `messages/messages.ts:2521-2528`, human commit b88834fc, #706), `error-type-field` (AN `core/error.ts:22-37`, human commit 4bf637d9, #790) and `InputSchema#required` (AN `beta/messages/messages.ts:2350`, human commit 2768590e, 2025-09-15). Each passes the line-level test (R4's `git log -S` shows a human commit, not a `stainless-app[bot]` codegen commit), so none counts as generator evidence. Owner: F37, as adopt fixtures.

**2026-11-11 (M6 task 555, ON-35): stainlex's own commits run without the user's git hooks.** The commit stainlex makes on its branch (the `generated` branch) is built in a scratch `git worktree`, with the repository's hooks suppressed through an empty `core.hooksPath` set in the git environment, never `--no-verify`. The generated commit must be byte-deterministic (P3), and a user hook (a pre-commit linter, a husky install) could rewrite or block it. The hooks still run on every commit the user makes. Git also runs with `LC_ALL=C`, so the push-rejection check and failure messages do not depend on the machine's locale. A team that wants its hooks on generated commits needs an opt-in, which no task has yet. No status change.

**2026-11-11 (M6 task 556): the generated commit.** Trailers are `Stainlex-Generator`, `Stainlex-Spec-Hash` and `Stainlex-Config-Hash` (names are a stainlex choice). A build whose tip already records the same three values commits nothing, and so does one whose staged tree equals the tip's: that is a documented no-op, not an empty commit, because the tree's `.stats.yml` carries the hashes (D24). `Repo/KeepFileKept` is raised only when the generator would have deleted or overwritten a kept path; an unchanged `examples/` raises nothing. No status change.

**2026-11-11 (M6 task 558): cherry-pick integration and the trailer queue.** A generated commit reaches the integrated branch (`next`, or `main` before a first release) by git's own 3-way cherry-pick (with `rerere.enabled=true` as first built; since task 565 rerere is off on every git command, ON-59), made in a scratch worktree with the user's hooks suppressed and the branch moved only from the tip it started at. The integrated commit keeps the generated commit's message and trailers and adds `Stainlex-Generated-Commit: <sha>` (the name is a stainlex choice). A pick that changes nothing still commits, empty, so its trailer records the integration (stainlex-own). A conflict moves nothing and reports the unmerged paths for the AST merge and the conflict PR; it is never resolved by guessing. The queue is every commit on `generated`'s first-parent chain after the one named by the newest `Stainlex-Generated-Commit` on the integrated branch's first-parent chain, so a resolution that changed the patch still dequeues. When no first-parent commit carries the trailer (a new SDK), the base is `git merge-base <integrated> generated` ([ON-37](../06-decisions/overnight-decisions-2026-11-10.md)); stainlex refuses (`integrationBaseNotFound`, exit 1) only when the two branches share no history, rather than replay the whole `generated` history: a stainlex choice, UNCONFIRMED against Stainless. No status change.

**2026-11-11 (M6 task 557): `build --integrate`, and the D37 change.** With `--integrate` a target's `output_path` must be a clone of its `production_repo`, so the `.git` refusal of M0 (G41) does not apply there; a plain `build` keeps it. The build runs in a scratch directory and the result is committed onto the clone's local `generated` branch (task 556), through a scratch `git worktree`: the clone's checkout, index, `main` and every other branch are never written (P5). Choices below are stainlex's own and UNCONFIRMED against Stainless.
- **What counts as a clone.** The path holds its own `.git` (a parent repository does not count); its `origin` URL ends in `production_repo`'s `org/repo` (`#branch` ignored, an optional `.git` and trailing `/` ignored, case-insensitive, any host, `host:` or directory before it, so a local bare repository named `org/repo.git` matches); and a local `generated` branch exists. A target with no `production_repo`, or a bare `repo` with no org (its org would come from `organization.github_org`, not honoured yet), is refused. Every refusal is `IntegrateRepoInvalid` (exit 2), raised before anything is built.
- **No `generated` branch yet.** Creating the first one is not part of this task, so a clone without a local `generated` is refused. An existing `origin/generated` has to be checked out as a local branch first.
- **Flags.** `--push` pushes to `origin`, fast-forward only (never forced); since task 564 it runs after the merge chain. `--push` and `--resume` without `--integrate` are usage errors (exit 2); `--integrate --resume` resumes from a merged conflict review and fails while the review is open (task 564). The cherry-pick onto the integrated branch is task 558.
- **Keys honoured.** `targets.*.production_repo` and `targets.*.keep_files`; a plain `build` has nothing to keep and does not read them. The JSON result is unchanged (schema v3 stays): a written target is reported at its clone's path, and a build identical to `generated`'s tip counts as written and commits nothing.

**2026-11-12 (M6 task 557, fix round, ON-39): the `generated` branch is bootstrapped.** This replaces the "No `generated` branch yet" bullet of the 2026-11-11 note. When the clone has no local `generated`, `build --integrate` creates it from `origin/generated` when that remote-tracking branch exists, and otherwise the first generated commit is the parentless root of a new `generated` branch (ADR ON-39; adoption still writes its own first commit for an existing Stainless repo). An existing local `generated` is never moved or reset, nothing is forced (a root commit is recorded with `update-ref <ref> <new> ""`, which fails when the ref exists), and the integrated branch is never written. A clone whose `generated` is checked out is refused with `IntegrateRepoInvalid` (exit 2), because committing onto a checked-out branch would desync it. Stainlex-own, UNCONFIRMED. Under `--integrate`, the pretty output now says `Committed <target> to the 'generated' branch of <clone> ... the working tree is untouched`, instead of the plain build's "Wrote ... to <path>"; the JSON result is unchanged.

**2026-11-12 (M6 task 557, re-review minor): `origin/generated` is read without a fetch.** The bootstrap looks only at the remote-tracking branch the clone already has, and `build --integrate` never fetches. A clone whose `origin/generated` is stale, or was never fetched, therefore starts `generated` from that older commit, or from a root commit when there is none; fetch first (`git fetch origin`) when the remote's `generated` matters. A later `--push` is fast-forward only, so a root commit pushed over a different remote `generated` is rejected rather than overwriting it. Stainlex-own, UNCONFIRMED.

**2026-11-12 (M6 task 559): the custom-code invariant.** After an integration, stainlex compares the custom-code patch before it, `diff(G_prev, I)`, with the one after it, `diff(G_new, I')`, as zero-context diffs without rename detection. Each hunk is reduced to its `git patch-id --stable`, which ignores line numbers and whitespace, so a hunk survives the generated code around it moving and a CRLF custom file compares equal to itself; a change with no hunk (binary, mode) is compared by a hash of the change. `CHANGELOG.md`, `.release-please-manifest.json` and the configured `extra-files` are left out. A path whose hunk set differs raises `Repo/CustomCodeChanged` (Fatal, naming the paths), and both local branches are set back to their previous commits with a compare-and-swap `update-ref`; nothing is pushed. Paths the AST merge or a human resolved are listed and exempt: the exemption is per path rather than per hunk, because a resolved hunk has a new patch by design. The always-excluded list, the path-level exemption and the zero-context comparison are stainlex's own choices, UNCONFIRMED against Stainless. The process port gained an optional `stdin` so `git patch-id` can be fed. No status change.

**2026-11-12 (M6 task 559, fix round, ON-40): the invariant exempts hunks, and absorbs adopted edits.** This replaces the path-level exemption in the note above. A custom hunk missing after an integration is *absorbed* when `diff(G_prev, G_new)` holds a hunk with the same patch-id on that path (the generator now makes the same change): it is listed and raises no `Repo/CustomCodeChanged`, so a generator that adopts a custom edit never locks the repository in a permanent Fatal. On a path the AST merge or a human resolved, a missing custom hunk is exempt only when its older-side lines overlap or touch (one line of margin) a hunk of `diff(G_prev, G_new)` there; every other custom hunk on the path is still checked, as is any hunk that newly appears on an unresolved path. The outcome lists the exempt and the absorbed hunks. The reset of both local branches is one `update-ref --stdin` transaction with the user's hooks suppressed (ON-35), and the Fatal is raised before it, so it is raised even if the reset fails. Stainlex-own, UNCONFIRMED against Stainless: the always-excluded list, the overlap rule and its margin, the zero-context comparison, and three blind spots of `patch-id --stable`: whitespace-only differences (lost Python indentation inside a kept hunk would pass), binary and other hunkless changes (compared by post-image blob), and a hunk moved within its file. The process port's `stdin` is piped only when a request sets it; every other child still gets the null device. No status change.

**2026-11-12 (M6 task 564): the conflict review, the pause and the resume.** `build --integrate` now runs the whole merge chain after the generated commit: it cherry-picks the queue onto the integrated branch (task 558), checks the custom-code invariant (task 559), and opens a conflict review when a pick conflicts. Choices below are stainlex's own and UNCONFIRMED against Stainless, whose exact pull-request shape is unpublished.
- **The integrated branch.** It is `next` when the clone or `origin` has one (a local branch is created from `origin/next`), else the release branch: `production_repo`'s `#branch`, else `main`. It is found before anything is built. When neither exists, the release branch is started at the new `generated` commit (ON-42, see the 2026-11-13 note). It is refused with `IntegrateRepoInvalid` (exit 2) when it is checked out.
- **The review.** On the first conflicting pick, the queue stops there and two branches are created, only where none exists. `integrated--merge-conflict` is a merge commit with the integrated tip's tree. Its first parent is the integrated tip, and its second is the generated commit that tip carries. It carries `Stainlex-Generated-Commit: <the conflicting commit>` and one `Stainlex-Conflicting-Path: <path>` per unmerged path (the trailer name is a stainlex choice). `generated--merge-conflict` is the conflicting commit. The review goes from the second into the first, so its merge base is the previous generated commit. `Repo/ConflictPrOpened` (Warning) names the files, and its fix gives the local route. The AST merge (tasks 560–563) is not wired yet (ON-36), so every conflict goes to review.
- **The pause.** A review is read from the local branch, else `origin`'s remote-tracking one. It is open until its base branch contains the conflicting commit. While it is open, a build commits to `generated` only and raises `Repo/IntegrationPaused` (Note). A squash or rebase merge of the review never contains the commit, so it keeps integration paused: merge it with a merge commit.
- **The resume.** Every `build --integrate` resumes from a merged review. `--resume` also fails the run with `conflictReviewNotResumable` (exit 1) while the review is still open. The resume:
  1. refuses while a review branch is checked out;
  2. fast-forwards the integrated branch to the merged review, compare-and-swap, and refuses when the integrated branch has commits the review lacks;
  3. picks the queue in order. The trailer on the opening merge means the resolved commit is never picked again;
  4. checks the invariant over the whole run, exempting the paths the opening merge lists;
  5. only when the invariant holds, deletes both review branches: locally in one transaction, and on `origin` with `push --delete`, where a branch the forge already deleted counts as gone. They are deleted and recreated, never forced.
- **The invariant across a queue.** `G_new` is now the generated commit the integrated branch carries after the run (its newest `Stainlex-Generated-Commit`), which is behind `generated`'s tip when the queue stops partway. A failed check resets `generated` to its tip before this build, never further, so queued commits are kept. The configured `extra-files` join the excluded paths with task 572.
- **Pushing changes (task 557's behaviour).** `--push` now runs after the chain, fast-forward only. It pushes `generated` and the integrated branch, then deletes the old review's branches, then pushes the new review's branches. A pause pushes `generated` alone. A Fatal, or a refusal such as `integrationBaseNotFound`, pushes nothing; a target whose invariant failed is reported as not written, so the run fails whatever `--fail-on` says. A `generated` branch just started as a root (ON-39) shares no history with the integrated branch, so its first integration refuses with `integrationBaseNotFound` (ON-37) after committing `generated` locally.

No status change.

**2026-11-13 (M6 task 564, fix round, ON-42): a new SDK's integrated branch, and what to know before integrating.** This replaces the last sentence of the 2026-11-12 task 564 note (a root `generated` refusing with `integrationBaseNotFound`). Stainlex-own, UNCONFIRMED against Stainless.
- **A new SDK.** When neither `next` nor the release branch exists (locally or on `origin`), the first `build --integrate` starts the release branch (`production_repo`'s `#branch`, else `main`) at the new `generated` commit and runs no merge chain, because there is no custom code to carry. It raises `Repo/IntegratedBranchStarted` (Note), and under `--push` pushes both branches.
- **Unrelated history.** When the integrated branch exists but shares no history with `generated`, the build still refuses with `integrationBaseNotFound`. The message names `stainlex adopt` ([F46](f46-stainless-migration.md)), which is how an existing repository joins.
- **A checked-out integrated branch** is still refused (P5: a checkout's working tree is never written behind its back), and that includes an unborn one in an empty clone. Detach first: `git switch --detach`, or `git switch --orphan <another-branch>` in a clone with no commits yet. A CI checkout should be detached.
- **Merge the conflict review with a merge commit.** A squash or rebase merge never contains the conflicting generated commit, so integration stays paused.
- **Fetch before building.** `build --integrate` never fetches. The review's state, `origin/next` and `origin/generated` are read from the clone's remote-tracking refs, so run `git fetch origin` first when the remote has moved, for example after a review merged on the forge.
- **`--push` pushes the local integrated branch as it is.** Any commits on it that were never pushed go too, fast-forward only.

**2026-11-13 (M6 task 564, fix round 2): the resume always checks the resolution, and review branches are deleted only from the tip read.** This supersedes, in the 2026-11-12 task 564 note, step 5 of the resume (`push --delete`) and the pause's "a build commits to `generated` only". The task 557 flags bullet and the task 564 "integrated branch" bullet above were corrected to match ON-42 and the shipped `--resume`. Stainlex-own, UNCONFIRMED against Stainless.
- **The resume's baseline is the opening merge.** Whenever a merged review is resumed or closed, the invariant compares against the opening merge's first parent (the integrated tip the review was opened on) and second parent (the generated commit that tip carried), exempting the paths it lists. It never uses the integrated tip as it is now, and it always runs. A run interrupted after fast-forwarding to the resolution and before closing the review therefore re-checks the resolution on the rerun: a resolution that dropped custom code still raises `Repo/CustomCodeChanged`, resets the integrated branch to the opening merge's first parent, and leaves the review open.
- **Remote review branches are deleted with a lease.** Each is deleted only if `origin` still has it at the tip the clone read (`push --force-with-lease=refs/heads/<b>:<tip> --delete`: a compare-and-swap delete, never a blind force, never an overwrite). A branch the remote has moved since (a newer review, or commits pushed onto it) is left alone. One the remote no longer has counts as deleted, and its stale remote-tracking ref is dropped.
- **A paused build under `--push`** also pushes the integrated branch and any review branch that exists only locally (one opened by a run without `--push`), all fast-forward only (F37 merge chain, step 4), so the forge has the review to merge.
- **A branch named `integrated--merge-conflict` that holds no stainlex merge** is not a review: every `build --integrate` stops with `conflictReviewNotResumable` (exit 1) and asks to rename or delete it.

**2026-11-13 (M6 task 564, fix round 3, [ON-44](../06-decisions/overnight-decisions-2026-11-11.md)): a review's identity and its recorded baseline.** This supersedes the first bullet of the fix round 2 note above (the opening merge's first parent as the baseline) and its "left alone" delete. Stainlex-own, UNCONFIRMED against Stainless.
- **The baseline is recorded.** Before a resume fast-forwards the integrated branch to a merged review, it records the branch's tip in the local ref `refs/stainlex/review-baseline`, in the same ref transaction as the fast-forward. The custom-code invariant compares against that tip, so custom commits that reached the integrated branch while the review was open count as accepted. A rerun after an interruption (the branch already contains the review) uses the recorded tip; with no valid record the build refuses rather than guess. A resolution that does not contain the current tip is refused with "merge `next` into `integrated--merge-conflict` first". A Fatal resets the integrated branch to the recorded tip, never further back. The ref is deleted with the local review branches when the review closes cleanly.
- **A review is identified by its opening merge.** The local and the remote-tracking `integrated--merge-conflict` are used together only when both lead back to the same opening merge (the newest commit on each first-parent chain carrying `Stainlex-Generated-Commit`); otherwise the build stops with `conflictReviewMismatch` (exit 1), naming both, and nothing moves, is pushed or is deleted. A paused `--push` run pushes a local review branch only when `origin` lacks it or its tip descends from `origin`'s, compared by commit.
- **A moved remote review branch is never skipped.** Under `--push`, before the review is read, each review branch's remote-tracking ref is brought up to `origin` with `ls-remote` and a fast-forward-only fetch of that one ref (or dropped when `origin` no longer has it). A base branch moved within the same review is the newer resolution and is used; one leading to a different opening merge is refused as above. A review counts as merged only once its base contains the conflicting commit and every tip of `generated--merge-conflict`, so commits pushed onto the review's head after it merged keep integration paused. A branch that moves between that read and its leased delete fails the run, naming both tips.

**2026-11-13 (M6 task 564, fix round 4, [ON-45](../06-decisions/overnight-decisions-2026-11-11.md)): a review is closed only once `origin` is closed, and a human commit is never reset away.** This supersedes, in the fix round 3 note above, "the ref is deleted with the local review branches when the review closes cleanly" and "with no valid record the build refuses rather than guess", and in the 2026-11-12 task 564 note the order of the push ("then deletes the old review's branches"). Stainlex-own, UNCONFIRMED against Stainless.
- **Closing needs `--push`.** A review is closed only by a `--push` run, in this order: `generated` and the integrated branch are pushed; the review's branches are deleted on `origin`, each with a lease on the tip read; then the local review branches and `refs/stainlex/review-baseline` are deleted in one transaction. A run without `--push` still fast-forwards, picks the queue and checks the invariant, but keeps both review branches and the record and raises `Repo/ConflictPrCloseDeferred` (Note), whose fix names `stainlex build --integrate --push`. The clone therefore never forgets a review `origin` still holds.
- **The record says whether the resolution was checked.** Before the check, `refs/stainlex/review-baseline` names the integrated tip from just before the fast-forward (ON-44). As soon as the invariant holds, it is pointed at the resolution itself. A later run that finds it there treats the review as checked: it runs as an ordinary build, so custom commits made on the integrated branch since are ordinary custom code, and it only finishes the close under `--push`.
- **Recovery without a record.** A resolution also counts as checked when the remote-tracking `origin/<integrated>` contains it, because stainlex pushes the integrated branch only after the invariant held. That covers a fresh clone, and a run that pushed and then failed to delete the review: the next `--push` run deletes the review's branches on `origin` with a lease and continues. A stale remote-tracking ref only lags, and a build never pushes an unchecked resolution (see the fix round 5 note), so the signal means a build checked it or someone pushed it there by hand.
- **A human commit is never reset away.** When the integrated branch contains a resolution that is not yet checked (an earlier run stopped between the fast-forward and the check), the build lists the first-parent commits after the resolution. If any carries no `Stainlex-Generated-Commit` trailer (every pick carries one), it stops with `customCommitAfterResolution` (exit 1), naming them, before it checks, resets or moves anything. The resolution and everything merged into it are never listed, so a good resolution is never refused.
- **No refusal asks for a rewind.** When the integrated branch contains a resolution that nothing shows as checked and no valid baseline is recorded, `conflictReviewNotResumable` now says to run `git fetch origin` and build again, and, if the resolution is right as it stands, to delete both review branches (here and on `origin`) and run `git fetch --prune origin`, which drops the stale remote-tracking refs that would otherwise keep the review alive; `customCommitAfterResolution` gives the same last steps. Deleting the branches is the user's own decision to accept the resolution unchecked, and it is the documented way out ([ON-46](../06-decisions/overnight-decisions-2026-11-11.md)).
- **A new conflict while the earlier review is kept.** A run without `--push` cannot open a second review while the first one's branches are kept. After the picks before the conflict have landed and passed the invariant, it stops with `conflictReviewNotResumable`, naming `stainlex build --integrate --push`; that run closes the first review and opens the second.
- **A force-pushed review branch.** When the fast-forward-only fetch of a review branch under `--push` is rejected as a non-fast-forward, the build stops with `remoteBranchRewound` (exit 1), which says to run `git fetch origin` and check the branch. Nothing has moved.
- **A stale record is harmless.** A record left by an abandoned review (its branches deleted by hand) is not read while no review exists, and the next resume overwrites it compare-and-swap.
- **Known limit.** After an interrupted resume, a new resolution pushed onto the review that contains the integrated tip starts a fresh resume from that tip, so the first resolution's own changes are not compared against the tip recorded before it. [ON-46](../06-decisions/overnight-decisions-2026-11-11.md) accepts this double failure as a recorded limit.

**2026-11-13 (M6 task 564, fix round 5, [ON-48](../06-decisions/overnight-decisions-2026-11-11.md)): only a checked resolution is pushed, the newest tip of a review wins, and picks are matched by commit.** This supersedes, in the fix round 4 note above, "a resolution also counts as checked when the remote-tracking `origin/<integrated>` contains it" (it now needs the record to be absent) and the trailer test of "a human commit is never reset away"; and in the fix round 2 note, the pause pushing the integrated branch unconditionally. Stainlex-own, UNCONFIRMED against Stainless.
- **Only a checked resolution is pushed.** A build pushes the integrated branch only when every resolution in it has passed the invariant, in this run or according to the record. A paused `--push` run therefore leaves the integrated branch local while it contains the review's opening merge and `refs/stainlex/review-baseline` does not name a resolution of that review; it still pushes `generated` and the unpublished review branches.
- **A recorded baseline wins over `origin`.** When the integrated branch contains a resolution and the record is a baseline of this review (between the tip the review was opened on and the resolution), the build checks the resolution against it, whatever `origin` holds. `origin/<integrated>` containing the resolution counts as checked only when there is no record for this review (a fresh clone, or a record left by another review).
- **The newest tip of a review wins.** When the local and the remote-tracking `integrated--merge-conflict` lead back to the same opening merge, the review's tip is the one that contains the other, so a colleague's follow-up on `origin` is used instead of an older local base. When neither contains the other, the build stops with `conflictReviewMismatch` (exit 1), naming both tips, and says to merge `origin`'s branch into the local one and push. Nothing moves.
- **Nothing is deleted that is not integrated.** Before a close deletes anything, every review branch tip, here and on `origin`, must be contained in the integrated branch; otherwise the build stops with `conflictReviewNotResumable` and deletes nothing. The remote delete keeps its lease on the tip read.
- **A follow-up that adds code outside the conflict is a visible Fatal.** Under task 559's rule, a hunk that newly appears on a path the conflict did not list raises `Repo/CustomCodeChanged`. The integrated branch is reset to the recorded tip, and the follow-up stays on `origin`'s review branch. Keep a resolution to the conflicting paths, and commit other changes on the integrated branch.
- **Picks are matched by commit.** While a resume picks the queue onto a resolution that is not checked yet, it records the integrated tip after each pick in the local ref `refs/stainlex/review-picks` (the name is a stainlex choice). On a rerun, every first-parent commit of the integrated branch that this ref does not contain is a custom commit, whatever trailer it carries, so a pick someone amended stops the build with `customCommitAfterResolution` instead of being reset away. The ref is dropped by the next fresh resume and deleted with the record when the review closes.
- **Known limit.** A pick and its record are two ref updates. A run that stops between them leaves the pick unrecorded, and the rerun refuses it as a custom commit: a refusal with the [ON-46](../06-decisions/overnight-decisions-2026-11-11.md) way out, never a reset.

**2026-11-13 (M6 task 564, adjudication, [ON-52](../06-decisions/overnight-decisions-2026-11-11.md) and [ON-51](../06-decisions/overnight-decisions-2026-11-11.md)): while a review is open, only its close pushes the integrated branch.** This supersedes, in the fix round 5 note above, the bullet "only a checked resolution is pushed" (its test, "the record names a resolution of that review", took an older checked resolution as proof for a newer one), and in the fix round 2 note, a paused `--push` run pushing the integrated branch. Stainlex-own, UNCONFIRMED against Stainless.
- **A pause never pushes the integrated branch.** A paused `--push` run pushes `generated` and the review branches that exist only locally, and nothing else. When the integrated branch holds commits `origin` lacks, it raises `Repo/IntegratedBranchHeldBack` (Note), so the skip is not silent.
- **Only the close pushes it.** While a review is open, the integrated branch reaches `origin` only from the run that goes on to close the review. That run pushes after the custom-code check passed in the same run, or, for a resolution an earlier run of this clone checked without `--push`, when `refs/stainlex/review-baseline` names exactly that resolution (compared by commit, never by ancestry). ON-45's recovery for a clone with no record is unchanged: `origin` already holds the resolution there.
- **The cost.** During a review, `origin`'s integrated branch lags behind the clone's until the close.
- **What the Fatal says during a resume.** `Repo/CustomCodeChanged` raised while a review is resumed now says that a conflict review resolves conflicts only and that any other change belongs on the integrated branch. Its fix names both ways on: take the change out of `integrated--merge-conflict` and commit it on the integrated branch; or use the [ON-46](../06-decisions/overnight-decisions-2026-11-11.md) way out (delete both review branches here and on `origin`, then `git fetch --prune origin`), which accepts the resolution without the check. The invariant is not widened to accept hunks a resolution adds.
- **An unrecorded pick and another review's record.** Both limits of fix round 5 stand as ruled in ON-51: a pick whose record was not written is refused on the rerun, never reset; and a record left by another review does not block ON-45's recovery.
- **The mismatch reasons.** `conflictReviewMismatch` carries a reason, `differentReviews` or `divergedTips`, which selects its message and remedy.

**2026-11-13 (M6 task 565, [ON-59](../06-decisions/overnight-decisions-2026-11-11.md)): automatic resolution replay is phase 3; task 565 keeps the safety hardening.** This replaces the task 565 notes written during its fix rounds (ON-54, ON-55, ON-57), which described a rerere replay that no longer exists: three rounds of narrowing each opened a new way to lose custom code, and under ON-57's guards a replay could land only in a file nobody had reviewed. Stainlex-own, UNCONFIRMED against Stainless.
- **No replay in phase 2.** Stainlex does not train rerere and replays no recorded resolution. Every conflicting cherry-pick opens a conflict review, exactly as before task 565, and its generated commit stays queued. `Repo/ResolutionReplayed` is removed from F4. Automatic replay and acceptance 4 move to phase 3, owned by F37; users resolve a repeated conflict again until then.
- **Rerere and automatic gc are off on every git command.** Every git command stainlex runs, in any repository, carries `-c rerere.enabled=false -c gc.auto=0`. So the cherry-pick no longer runs with rerere on, and stainlex never creates, reads, prunes or writes the user's `.git/rr-cache`: git turns rerere on by itself once that directory exists, so creating it would change how the user's own merges behave. `gc.auto=0` keeps a stainlex fetch or commit from starting `git gc --auto`; maintenance tasks the user enabled still run, and cannot touch the cache while rerere is off.
- **The invariant compares bytes (P5).** The custom-code invariant reads its diff byte for byte and never decodes it as UTF-8, so a change between two bytes that are not valid UTF-8 (for example `0xE9` to `0xE8` in a Latin-1 comment) is a changed custom hunk, not a match. This defect predated task 565.
- **No scratch clone.** Nothing makes a throwaway clone any more, so no cleanup Warning exists either.

**2026-11-13 (M6 task 569, [ON-59](../06-decisions/overnight-decisions-2026-11-13.md), [ON-61](../06-decisions/overnight-decisions-2026-11-13.md), [ON-63](../06-decisions/overnight-decisions-2026-11-13.md)): config branches.** `ConfigBranchService` builds and merges a config branch `<B>` on the branch table above. The CLI and the F40 action do not call it yet. Stainlex-own, UNCONFIRMED against Stainless.
- **Fork points.** On first sight of `<B>`, `codegen/<B>` starts at the generated commit the parent (`next`, or the release branch) carries, and `integrated/<B>` at the parent's tip, so the first queue of `integrated/<B>` is exactly the config branch's own generated commits. A branch the clone lacks is taken from `origin` when `origin` has it. Each is created once and never reset. `<B>` is created at `integrated/<B>`'s tip and fast-forwarded only while it holds no commit of its own and is not checked out; otherwise it is never moved. A name stainlex owns (`generated`, the parent, `next`, `main`, a review branch, or one starting `codegen/` or `integrated/`) is refused with `configBranchRefused` (exit 1).
- **A build.** The generated commits on `codegen/<B>` are cherry-picked onto `integrated/<B>` as on `next` (task 558; the pick loop is the merge chain's own, shared with `next`), and the custom-code invariant then runs on `integrated/<B>` exactly as on `next` (task 559, P5): a Fatal resets both branches and leaves `<B>` alone.
- **The merge.** Merging `<B>` copies its own custom code, `diff(integrated/<B>, <B>)`, onto the parent: one commit, cherry-picked with git's 3-way merge, carrying `Stainlex-Config-Branch-Commit: <B> <B's tip>` (the name is a stainlex choice; branch names hold no space) and never `Stainlex-Generated-Commit`, so the parent's queue is not moved. With nothing to copy, no commit is made. A git merge of `<B>` is never used, because it would bring `codegen/<B>`'s generated output with it. In phase 2 a config branch merges once (ON-64, see the 2026-11-14 note).
- **A history stainlex cannot follow is refused (ON-63).** Before anything moves, the merge is refused with `configBranchRefused` when `<B>` holds a commit merged in from another branch since it forked from `integrated/<B>` (from the parent, or from another config branch; merging `integrated/<B>` itself into `<B>` is allowed, since that is how `<B>` takes a rebuild), when an earlier copy of `<B>` recorded a commit `<B>` no longer contains (`<B>` was amended, rebased or rewritten), and when a copy record names `<B>` but no commit stainlex can find. Each refusal names a hand route that brings no generated output: rebuild `<B>` linearly from `integrated/<B>` by cherry-picking its own commits, or start a new config branch from the parent; never merge `<B>` itself. A config branch name git does not accept (`git check-ref-format --branch`) is refused with `configBranchRefused`.
- **The copy check.** Every hunk that arrived must be one of `<B>`'s hunks, and every hunk of `<B>`'s must have arrived or already be on the parent, counted one for one with the invariant's own comparison, so two identical hunks in one file are two hunks. Otherwise `Repo/CustomCodeChanged` (Fatal) is raised and the parent is set back, compare-and-swap, to the copy's own parent. The merge is refused (`configBranchRefused`) while a conflict review is open, when `<B>` has not been built, and when `<B>` lacks `integrated/<B>`'s tip (merge that branch into `<B>` first).
- **A conflict opens no review in phase 2 (ON-61).** Task 564's review is fixed to `generated` and the integrated branch, and resolving one for a config branch would bring `integrated/<B>`'s history into the parent. The commit that conflicts never lands, and `configBranchConflict` (exit 1) names the paths and exactly what moved:
  - **A conflicting copy** moves nothing. The way on is to apply `git diff --binary <copy base> <B's tip>` to a branch of the parent with `git apply --3way`, resolve, commit with the trailer `Stainlex-Config-Branch-Commit: <B> <B's tip>`, and fast-forward the parent to it; that records the branch as merged. Never merge `<B>` itself.
  - **A conflicting pick** stops the queue there. The picks before it in the same run have landed on `integrated/<B>` and passed the invariant, and `<B>` may have been fast-forwarded with them; the message names how many, up to which commit, and whether `<B>` moved. The way on is to cherry-pick the conflicting commit onto `integrated/<B>` by hand, resolve, commit with the trailer `Stainlex-Generated-Commit: <that commit>` so the queue moves past it, remove or detach that worktree (stainlex refuses a checked-out `integrated/<B>`), and build again. The invariant does not check that hand resolution.
  - Replaying a resolution made on `<B>` is phase 3 with acceptance 4 (ON-59), and so is a conflict review for config branches (ON-61).
- **Known limits (ON-61).** `integrated/<B>` inherits the parent's custom code only when it is created. `<B>` must contain the `integrated/<B>` tip before it can be merged. The copy check can refuse a correct copy, which is a false refusal and never lost code.

No status change.

**2026-11-14 (M6 task 569, [ON-64](../06-decisions/overnight-decisions-2026-11-13.md)): a config branch merges into its parent once in phase 2.** This replaces the incremental re-merge that task 569's fix rounds 1 and 2 built (a walk to `<B>`'s last copy, then a 3-way tree merge as the copy base), which its second re-review showed could still bring back code the parent had deleted. Stainlex-own, UNCONFIRMED against Stainless.
- **Once per branch.** Before anything moves, a merge of `<B>` is refused with `configBranchRefused` (exit 1) when any commit the parent reaches, through every parent, carries a `Stainlex-Config-Branch-Commit` record whose first word is exactly `<B>` (so `feature` and `feature-x` never match each other); every record on every commit is read, not only the first. This check runs before the `integrated/<B>`-tip and ON-63 linearity checks, so an already-merged `<B>` is told the way on first. The refusal says to start a new config branch from the parent, under a name no copy record there names, and never to merge `<B>` itself. The first merge is unchanged: copy `diff(integrated/<B>, <B>)` and run the counted copy check.
- **What counts as a record.** Detection fails closed, so a record git would not parse as a trailer still counts:
  - the key, in any case, anywhere on a line: at its start, indented (as `git merge --squash` writes it), mid-message (as a forge squash body holds it), or behind a list or quote marker such as `* ` or `> `. The key must not follow a letter, a digit or `-`, and any Unicode whitespace may stand around it and the colon. A prose mention such as "the `Stainlex-Config-Branch-Commit: <B>` record" therefore counts as naming `<B>`: it refuses only `<B>`, whose way on (a new name) still works;
  - lines split on CRLF, a bare CR or LF;
  - every non-blank line directly after the record and indented deeper than it continues the value, as git's `unfold` joins it;
  - the search is pinned to basic regular expressions, case-insensitive, and UTF-8 output, whatever the repository's `grep.patternType` or `i18n.logOutputEncoding`.
- **A record with no value is ignored.** A record whose value is empty even after its continuation lines are joined names no branch, so it cannot be attributed: it blocks no merge, and `Repo/ConfigBranchRecordUnreadable` (Warning) names its commit. The cost: a hand record of `<B>` mangled to an empty value would let `<B>` merge again.
- **Kept.** The ON-63 refusals (a merge from another branch into `<B>`, a rewritten `<B>`, a record naming no commit), the branch-name check and the hand routes all stay.
- **No git floor.** Nothing uses `git merge-tree --merge-base` any more, so the git 2.40 requirement and its `gitVersionUnsupported` refusal are removed.
- **Phase 3.** Incremental re-merge of a config branch moves to phase 3, owned by F37.

No status change.

<!-- source: 02-spec/f38-versioning-and-release.md -->

## F38 — Versioning, changelog and release PRs

**Area: workflow · Phase 2 · Stainless parity: full · Advanced release management free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature turns the commit history of each SDK repo into **versions and releases**. Commits
follow Conventional Commits; a release pull request stays open from the integrated branch to the release
branch with the next version and changelog; merging it tags a release, which triggers publishing
([F39](f39-publishing.md)). SDK owners review and merge; nothing is released without that merge.

**Must do**
- **Release PR.** While `next` has unreleased commits, keep one PR open from `next` to the release branch,
  titled `release: X.Y.Z` with the computed version and the changelog in its body
  ([publish docs](https://www.stainless.com/docs/sdks/publish/)). The release branch is
  `targets.<lang>.publish.release.branch`, else the `#branch` of `production_repo`, else `main`.
  `codeflow.reviewers` are requested on it.
- **Version rules** (Conventional Commits): `feat` bumps minor; `fix` and `docs` bump patch; a breaking
  change (`!` or a `BREAKING CHANGE` footer) bumps major, but only from `1.0.0`; before that it bumps minor.
  A breaking change found by [F41](f41-breaking-change-detection.md) is marked breaking even if the
  commit message is not.
- **Overrides.** Editing the release PR's title to another version, including a pre-release such as
  `2.0.0-beta.1`, releases that version.
- **First version and maturity.** A new SDK starts at `0.1.0-alpha.1`. Stainless recommended staying
  alpha while diagnostics show Errors, `0.0.x` while Warnings remain, `0.x` while unacknowledged Notes
  remain, and `1.0.0` once clean; `stainlex release status` reports where an SDK stands on that ladder.
- **Pre-releases.** `targets.<lang>.publish.release.prerelease: true` marks the GitHub release as a
  pre-release.
- **Changelog.** `CHANGELOG.md`, grouped by type: Features, Bug Fixes, Performance Improvements, Reverts,
  Chores, Documentation, Styles, Refactors, Build System; `test` and `ci` hidden, as in Stainless's
  release-please configuration ([lithic-node](https://github.com/lithic-com/lithic-node)).
- **release-please compatibility.** Stainless ran release-please. Stainlex reads and writes the same
  `release-please-config.json` and `.release-please-manifest.json`, and uses the same `release-please--*`
  branch naming, so an adopted repo's release state carries over without a reset
  ([repo adoption](../04-migration/repo-adoption.md)). Whether stainlex embeds release-please or
  reimplements its rules is an implementation choice ([architecture v2](../07-implementation/architecture-v2.md)).
- **Tags.** `vX.Y.Z` (with the `v`, which Go requires) on the release commit, then a forge release whose
  notes are the changelog section.
- **CI identity.** The release must be created with a token that triggers the publish workflows. A
  release created with GitHub's default `GITHUB_TOKEN` does not trigger other workflows, so the user
  supplies a GitHub App token or a personal token (observed in a customer's post-wind-down pipeline,
  [raw 06 §20](../99-method/raw/06-spec-targets-workflow-research.md)).
- **Commit messages for generated changes.** Stainless's default was `feat(api): api update`. Stainlex
  writes a deterministic message derived from the SDK model diff (for example listing added and removed
  methods), and the user can edit it in the preview PR ([F40](f40-preview-builds-and-ci.md)).

**Stainless behaviour honoured**
- Release PR, version rules, overrides, first version and maturity ladder: [publish docs](https://www.stainless.com/docs/sdks/publish/).
- `codeflow`, `codeflow.reviewers`, `publish.release.branch`, `publish.release.prerelease`:
  [config reference](https://www.stainless.com/docs/reference/config/). Other `codeflow` keys are owned by
  [F34](f34-readme-and-repo-scaffolding.md) (`code_owners`), [F39](f39-publishing.md)
  (`release_environment`, `publish_packages`) and [F41](f41-breaking-change-detection.md)
  (`detect_breaking_changes`).
- **AI commit messages** were an organisation setting with no config key
  ([AI commit messages](https://www.stainless.com/docs/sdks/test/ai-commit-messages/)). Stainlex computes
  messages deterministically from the SDK model diff; LLM wording is only available through the optional assist
  plugin ([D13](../06-decisions/decision-log.md)).
- **Advanced release management** (prepared messages, annotated release PRs, publish after approval) was
  Enterprise-only and had no config keys ([advanced release management](https://www.stainless.com/docs/enterprise/advanced-release-management/)).
  Its useful part, annotating the release PR with detected breaking changes, is included here free
  ([P10](../01-principles/principles.md)).
- **Generator pinning** had no config key either; it is handled by editions and the generator version
  recorded in `.stats.yml` ([F3](f03-editions.md)).
- References: [repo and release](../03-stainless-reference/repo-and-release.md),
  [key mapping — config](../04-migration/key-mapping-config.md).

**Out of scope**
- Publishing to registries ([F39](f39-publishing.md)).

**Evidence**
- https://www.stainless.com/docs/sdks/publish/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/test/ai-commit-messages/, retrieved 2026-10-28.
- https://www.stainless.com/docs/enterprise/advanced-release-management/, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-node (`release-please-config.json`, tag v0.143.0), retrieved 2026-10-28.
- Notes: [raw 06 §15](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §4](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. On an SDK at `0.4.2`, merging a `feat` and a `fix` into `next` opens a PR titled `release: 0.5.0`; at
   `1.4.2` a commit with `!` produces `release: 2.0.0`, while at `0.4.2` it produces `release: 0.5.0`.
2. Renaming the PR to `release: 0.5.0-beta.1` and merging tags `v0.5.0-beta.1`.
3. An adopted repo whose manifest says `3.2.1` continues at `3.2.2` or `3.3.0`, never at `0.1.0-alpha.1`.
4. The changelog lists features and fixes and omits `test` and `ci` commits.
5. A breaking change reported by F41 on a `fix` commit makes the next version a major bump from `1.0.0`.

---

**Depends on:** [F4](f04-diagnostics.md), [F37](f37-custom-code-preservation.md),
[F41](f41-breaking-change-detection.md), [F42](f42-stainlex-cli.md)
**Applies:** [P2, P3, P8, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

---

### Update, 2026-11-11: observed release state

The release-please config fields, the release PR branch and title, tags, changelog shape and release creator are recorded with file, line and commit in [release and publish workflows observed](../03-stainless-reference/release-workflow-observed-v1.md) (task 551), retrieved 2026-11-11. The text above is left as written. Two points differ from it: the observed release PR head branch is `release-please--branches--main--changes--next`, and at the pinned commits review assignment is by `.github/CODEOWNERS` (read at the pinned commit but not hash-checked), not a `reviewers` field in the config. The mapping from `codeflow.reviewers` to either is UNCONFIRMED.

### Update, 2026-11-13: the version rules follow the pinned release-please source (ON-43)

[Task 571](../07-implementation/phase-2/m6-repo-plan-tasks-2-v1.md) read the rules from release-please itself, pinned at `googleapis/release-please` commit `ea20bc261acd75149f0be90890bb9c90e681eea7` (`test/reference/release-please-ea20bc26`, fetched by `pnpm reference:fetch`; a read-only evidence fetch, not a dependency, ON-36). The text above is left as written. Where it differs, this note governs. Citations are `src/<file>:<line>@ea20bc26`.

- **Which commits bump what.** The "Version rules" bullet lists `feat` as minor and `fix` and `docs` as patch. In the source, a breaking commit bumps major (minor before `1.0.0` under `bump-minor-pre-major`), a `feat` or `feature` bumps minor (patch before `1.0.0` under `bump-patch-for-minor-pre-major`), and **every other commit type bumps patch** (`versioning-strategies/default.ts:70-105`, `versioning-strategies/prerelease.ts:192-238`).
- **When a release exists.** It does not depend on the type. The release is skipped only when the changelog would be empty (`strategies/base.ts:331`, `:525`), so any commit of a type the changelog shows releases a patch: with the observed `changelog-sections`, that is every type but `test` and `ci` (`chore:` alone releases). The changelog's types come from the `changelog-sections` config (`changelog-notes/default.ts:65-69`); the preset used when the config has none is not pinned, so its defaults are UNCONFIRMED.
- **The pre-release counter.** Under `versioning: prerelease`, a pre-release version's counter advances for a patch bump, for a minor bump only when patch is `0`, and for a major bump only when minor and patch are `0`; otherwise the numbers bump and the pre-release part stays (`versioning-strategies/prerelease.ts:81-171`). So `1.2.0-beta.1` plus a breaking commit is `2.0.0-beta.1`, not `1.2.0-beta.2`. The counter is the last run of digits, zero-padded as written, and `.1` is appended when there is none (`:38`, `:58-76`). A stable version bumps to a stable one unless `prerelease-type` is set (`:99-105`).
- **Config fields.** `prerelease` (when `false` the pre-release part is dropped, `:239-246`) and `prerelease-type` exist in the source. The observed configs set `prerelease: true` and no type, so the first version `0.1.0-alpha.1` is stainlex's rule from the observed tags, not a configured value.
- **Commits a merge brings in.** The history since the last tag is the first-parent chain plus, for each merge, the commits reachable from its second parent and not from its first, each counted once ([overnight decisions, ON-43](../06-decisions/overnight-decisions-2026-11-11.md)). Cost if wrong: a version that differs from a Stainless release, which the release PR title can override.
- **Not settled by the pinned files, so UNCONFIRMED.** The `stainless-api/release-please` fork the observed configs name was not fetched, so any change it makes to these rules is unknown. `Release-As` footers are honoured upstream (`versioning-strategies/default.ts:74-83`) and not yet read by stainlex. Whether a breaking commit of a hidden type reaches the changelog through its note is not settled. Three stainlex choices are also UNCONFIRMED: the commit type is lower-cased (release-please's commit parser is not pinned); the version parser is stricter than upstream's unanchored `version.ts:17-18` (no leading zeros, no trailing text); and "a release exists when a commit of a changelog-visible type is present" is an inference from `strategies/base.ts:331` and `:525`, because the preset that renders the changelog is not pinned.

### Update, 2026-11-13: the release-please files (M6b task 572)

Stainlex reads and writes `release-please-config.json`, `.release-please-manifest.json` and the `extra-files` it lists itself ([architecture](../07-implementation/architecture-v2.md)). The text above is left as written. Where it differs, this note governs.

- **Newline.** The observed page says the manifest has no trailing newline in most repos. Rebuilt against the pinned SHA-256 values, `knock-go`, `anthropic-sdk-go` and `isaacus-typescript` have one and the others do not, and `isaacus-typescript`'s config has one too. Stainlex keeps whichever a file has.
- **`extra-files`.** The updater sources are now pinned at `ea20bc26` (`src/updaters/generic.ts`, `generic-json.ts`, `generic-yaml.ts`, `composite.ts`, `src/util/json-stringify.ts`) and stainlex follows them. A path entry goes to `Generic`: the first version number on a line with `x-release-please-version`, or on each line from `x-release-please-start-version` to `x-release-please-end`, is replaced (`updaters/generic.ts:19-27`, `:155-190`); the content is split on CRLF or LF line ends and joined with LF; a file with no such marker comes back unchanged with no error, and stainlex raises `Release/ExtraFileNotUpdated` (Warning). An object entry `{type: json, path, jsonpath: $.version}` goes to `GenericJson`: the first version number inside the root `version` string is replaced and the body is re-indented by `JSON.stringify` (`updaters/generic-json.ts:37-58`, `util/json-stringify.ts:17-26`). A `.yml` path also goes to `GenericYaml` first (`strategies/base.ts:486-494`), which changes nothing when the file has no root `version` string (`updaters/generic-yaml.ts:63-79`): a `.yml` whose root mapping (block or flow style, quoted key or not) has a string `version` is refused. A string naming a `.json`, `.yaml`, `.toml` or `.xml` file, any other object type or `jsonpath`, and a config with more than one package are `Release/UnsupportedOption`, since none is observed. Still UNCONFIRMED: the indent `detect-indent` finds in a file that is not uniformly indented (its source is not pinned), and the marker scopes `major`, `minor`, `patch`, `date` and `version-date`, which are left unchanged.
- **`bump-patch-for-minor-pre-major`.** Both `true` and `false` are accepted: F38 lists the field, the observed page records `true` in `anthropic-sdk-python`'s history, and `VersionRulesService` implements both. The observed page's line that keeps `true` as `Release/UnsupportedOption` is superseded (controller ruling, 2026-11-13).

<!-- source: 02-spec/f39-publishing.md -->

## F39 — Publishing to registries

**Area: workflow · Phase 2 (each registry ships with its target) · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature generates the **publish workflows** that push each release to its registry —
npm, JSR, PyPI, Maven Central, RubyGems, Packagist, NuGet, the Terraform Registry, Homebrew, Docker Hub
and PGXN — and the **release doctor** that checks credentials before a release is attempted. Everything
runs in the user's own CI with the user's own credentials ([P8](../01-principles/principles.md)).

**Must do**
- **Trigger.** A publish workflow per registry runs when a release is published ([F38](f38-versioning-and-release.md))
  and can be run by hand. `codeflow.publish_packages: false` generates releases without registry
  publishing.
- **OIDC where the registry supports it, tokens otherwise.** `codeflow.release_environment` names the
  CI environment the publish jobs run in (and that trusted publishers are bound to);
  `publish.<registry>.release_environment` overrides it per registry.
- **Per registry** (keys and secrets from the [config reference](https://www.stainless.com/docs/reference/config/)
  and each target's docs page):

| Registry | Keys | Auth | Notes |
|---|---|---|---|
| npm | `publish.npm` (bool or `{auth_method: access-token\|oidc, release_environment}`) | OIDC trusted publishing (`publish-npm.yml`) or `NPM_TOKEN` | First release is manual: the package must exist before a trusted publisher can be set. Granular tokens expire after 90 days. Dist-tag `latest`, or the pre-release word when a stable version already exists ([TS docs](https://www.stainless.com/docs/sdks/typescript/)) |
| JSR | `publish.jsr` (bool or `{package_name, use_access_token, release_environment}`) | OIDC by default; `JSR_TOKEN` with `use_access_token` | `package_name` is `@scope/name` |
| PyPI | `publish.pypi` (bool or `{auth_method: api-token\|oidc, package_name, release_environment}`) | OIDC (`publish-pypi.yml`) or `PYPI_TOKEN` | OIDC needs uv, so edition `python.2025-11-20` or `use_uv` ([Python docs](https://www.stainless.com/docs/sdks/python/)) |
| Maven Central | `publish.maven.{group_id, artifact_id, sonatype_platform: portal\|ossrh, sonatype_host}` (Java and Kotlin) | `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_SIGNING_KEY`, `GPG_SIGNING_PASSWORD` | `group_id` defaults to `reverse_domain`. The SDK pages give `ossrh` as the `sonatype_platform` default; the config reference gives none (**UNCONFIRMED**) ([Java docs](https://www.stainless.com/docs/sdks/java/)) |
| Go | none | none | The release tag is the publication; the module proxy picks it up ([Go docs](https://www.stainless.com/docs/sdks/go/)) |
| RubyGems | `publish.rubygems` | `GEM_HOST_API_KEY` | One customer repo uses RubyGems trusted publishing instead; generic support **UNCONFIRMED** ([Ruby docs](https://www.stainless.com/docs/sdks/ruby/)) |
| Packagist | `publish.packagist` | `PACKAGIST_USERNAME`, `PACKAGIST_SAFE_KEY` | Repo must be public ([PHP docs](https://www.stainless.com/docs/sdks/php/)) |
| NuGet | `publish.nuget` | `NUGET_API_KEY` | ([C# docs](https://www.stainless.com/docs/sdks/csharp/)) |
| Terraform Registry | `publish.hashicorp_registry` | `GPG_SIGNING_KEY`, `GPG_SIGNING_PASSWORD` (RSA or DSA only) | GoReleaser builds; the registry's own GitHub integration imports the release ([Terraform docs](https://www.stainless.com/docs/terraform/)) |
| Homebrew (CLI) | `publish.homebrew.{tap_repo, homepage, description}`, `publish.macos`, `publish.release_environment` | `HOMEBREW_TAP_GITHUB_TOKEN`; notarisation `MACOS_SIGN_P12`, `MACOS_SIGN_PASSWORD`, `MACOS_NOTARY_KEY`, `MACOS_NOTARY_KEY_ID`, `MACOS_NOTARY_ISSUER_ID` | GoReleaser to GitHub Releases plus a cask in the tap ([CLI docs](https://www.stainless.com/docs/cli/)) |
| Docker (MCP) | `options.mcp_server.publish.docker` (false, an image name, or `{image_name, registry, release_environment}`) | `DOCKERHUB_TOKEN` secret, `DOCKERHUB_USERNAME` variable | Tags: the version, `latest`, and the pre-release word ([MCP Docker](https://www.stainless.com/docs/mcp/docker/)) |
| PGXN | `publish.pgxn` | **UNCONFIRMED** (undocumented) | ([SQL docs](https://www.stainless.com/docs/sdks/sql/)) |

- **Release assets.** `targets.<lang>.publish.github.release_assets` (a path, or `{name, path}`) attaches
  extra files to the forge release.
- **Release doctor.** A `release-doctor` workflow runs `bin/check-release-environment`, which lists every
  missing secret for the token-based registries this SDK publishes to and fails if any is missing.
  Registries on OIDC need no check. The one-check-per-token-registry rule is inferred from generated
  repos (**UNCONFIRMED**) ([anthropic-sdk-python v0.50.0](https://github.com/anthropics/anthropic-sdk-python)).
- **Idempotent publishing.** Re-running a publish for a version already on the registry succeeds without
  re-uploading.

**Hosted Stainless pieces and their replacement** ([P8](../01-principles/principles.md))

| Stainless piece | Stainlex replacement |
|---|---|
| Stainless GitHub App running release automation (`stainless-app[bot]`) | Workflows in the user's repo, run by the user's CI identity |
| `STAINLESS_API_KEY` in release workflows | Not needed |
| Preview packages on `pkg.stainless.com` | CI artefacts ([F40](f40-preview-builds-and-ci.md)) |

Moving trusted publishers and secrets from a Stainless setup is covered in
[publishing handover](../04-migration/publishing-handover.md).

**Stainless behaviour honoured**
- Every key in the front-matter, as above. References:
  [repo and release](../03-stainless-reference/repo-and-release.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).
- Maven, NuGet and Packagist OIDC support in Stainless is **UNCONFIRMED**; stainlex uses tokens for them.
- `release_assets` entries are a path string or `{name, path}`; `targets.node.publish.npm` (boolean
  only) is read as `targets.typescript.publish.npm`; the object form of `publish.docker` is
  `{image_name, registry, release_environment}` ([machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json)).

**Out of scope**
- Creating registry accounts, namespaces or signing keys; the generated README walks the owner through it.

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/publish/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- Each target docs page linked in the table, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-node (`publish-npm.yml`, `bin/publish-npm`, tag v0.143.0), retrieved 2026-10-28.
- https://github.com/anthropics/anthropic-sdk-python (tag v0.50.0, `release-doctor.yml`), retrieved 2026-10-28.
- Notes: [raw 06 §15, §19](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §4](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. With `publish.npm: {auth_method: oidc}`, the generated workflow requests `id-token: write`, uses no
   `NPM_TOKEN`, and the release doctor has no npm check.
2. With `publish.pypi: true` and no `PYPI_TOKEN` secret, the release doctor fails and names
   `PYPI_TOKEN`.
3. Publishing `1.2.0-beta.1` to npm when `1.1.0` exists uses dist-tag `beta`; publishing `1.2.0` uses
   `latest`.
4. `codeflow.publish_packages: false` produces a forge release and no registry publish job.
5. No generated workflow references `STAINLESS_API_KEY` or a Stainless endpoint.

---

**Depends on:** [F21](f21-typescript.md), [F22](f22-python.md), [F23](f23-go.md),
[F34](f34-readme-and-repo-scaffolding.md), [F38](f38-versioning-and-release.md)
**Applies:** [P1, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

---

### Update, 2026-11-11: the release doctor, as observed

Source: [release and publish workflows observed](../03-stainless-reference/release-workflow-observed-v1.md) (task 551), read at pinned commits of anthropic-sdk-python `40155da`, isaacus-python `12b6674`, isaacus-typescript `3c85fd3` and hypeman-ts `22f83f9`, retrieved 2026-11-11. The text above is left as written; this section supersedes it where they differ.

**Supported by the pins.** In each repo read, `bin/check-release-environment` collects one error per unset variable and exits 1 when any is missing. The variables it checks are the token the publish step uses (`PYPI_TOKEN` or `NPM_TOKEN`), plus `STAINLESS_API_KEY` in anthropic-sdk-python, which calls the hosted release action (anthropic-sdk-typescript shows the same, but that copy is not hash-checked). So the one-check-per-token-registry rule is observed for PyPI and npm in four repos, and stops being an inference from anthropic-sdk-python v0.50.0 alone.

**OIDC.** In hypeman-ts the doctor script exists with an empty error list, and the publish workflow has `id-token: write` and no token (bot commit `31bca82`). So acceptance 1's "no npm check" is an empty list, not a missing file. The npm dist-tag rule of acceptance 3 is in `bin/publish-npm` (same release page, section 5.4).

**Still UNCONFIRMED.** The rule for any registry other than PyPI and npm (no pinned SDK publishes to them); PyPI by OIDC; idempotent re-publishing (no script checks for an existing version); which of the two doctor trigger shapes (push, or pull request into `main`) is current; and the effect of `codeflow.release_environment` and `codeflow.publish_packages` on any generated file.

### Update, 2026-11-13: npm publishing is written (M6 task 579)

Source: [release and publish workflows observed](../03-stainless-reference/release-workflow-observed-v1.md) §5.2, §5.4 and §6 (task 551). The text above is left as written.

**Honoured.** `targets.typescript.publish.npm` (`true`, `false` or the object form), its `auth_method` and `release_environment`, and `targets.node.publish.npm` as its twin. The TypeScript output carries `.github/workflows/publish-npm.yml` and `bin/publish-npm`. The workflow runs when a release is published and by hand. Under `auth_method: oidc` the job requests `id-token: write` and passes no `NPM_TOKEN`; otherwise, the default `access-token`, it passes `NPM_TOKEN` from the secret of that name and `TypeScript/PublishingWithoutOIDC` (Warning) is raised at the key. `release_environment` becomes the job's `environment`. The actions are pinned by the SHAs of §6. The script's dist-tag is the pre-release word when the last published version is stable, else `latest`, decided at publish time from `npm view` as the observed script does.

**Stainlex's own (UNCONFIRMED).** Skipping a version already on the registry (`npm view <name>@<version>`): §5.4 observes no such check. Publishing from the package root rather than `dist/`, because stainlex's build writes no `dist/package.json`. One publish command (npm 11.6.2, installed beside the SDK) for every package manager. The token is never printed or written to disk: the script turns tracing off around the token block and writes the literal reference `${NPM_TOKEN}` into the npm config, which npm expands when it reads it, where `hy-ts bin/publish-npm:3-6` traces the block and writes the token itself; the script also sets `pipefail`. `release_environment` is written as a quoted YAML string. `contents: read` in token mode, the secret name without an organisation prefix, and pnpm installed by the step `ci.yml` uses rather than `pnpm/action-setup`. `codeflow.release_environment` and `codeflow.publish_packages` are honoured from task 582 (see the update below).

### Update, 2026-11-13: PyPI publishing is written (M6 task 580)

Source: [release and publish workflows observed](../03-stainless-reference/release-workflow-observed-v1.md) §5.2, §5.3 and §6 (task 551): `an-py publish-pypi.yml@40155da`, `is-py publish-pypi.yml@12b6674` and `an-py bin/publish-pypi@40155da`, all bot-only. The text above is left as written.

**Honoured.** `targets.python.publish.pypi` (`true`, `false` or the object form), its `auth_method` and `release_environment`. `publish.pypi.package_name`, the deprecated spelling of `project_name`, stays `Config/NotYetHonoured`: the publish reads the package name from `pyproject.toml`, so the key changes no output here (the migration handles it). The Python output carries `.github/workflows/publish-pypi.yml` and `bin/publish-pypi`. The workflow runs when a release is published and by hand (the `is-py` shape, which F39 describes). One `publish` job on `ubuntu-latest` checks out, installs uv `0.9.13` with `astral-sh/setup-uv` and runs `bash ./bin/publish-pypi`, which builds a clean `dist` and runs `uv publish` (the `an-py` script, §5.3). With `auth_method: api-token`, the default, the step passes `PYPI_TOKEN` from the secret of that name, the release doctor checks it, and `Python/PublishingWithoutOIDC` (Warning, already in F4) is raised at `targets.python.publish.pypi`. `release_environment` becomes the job's `environment`. The actions are pinned by the SHAs of §6.

**uv.** The SDK model resolves `targets.python.options.use_uv`: the config's value, else `true` on `python.2025-11-20` or later, which is now the `pythonUv` edition switch (owned by F22, listed in [F3](f03-editions.md); `use_uv: false` opts out). `auth_method: oidc` on an SDK that does not use uv raises `Publish/OidcRequiresUv` (Error, already in F4) at `targets.python.publish.pypi.auth_method`.

**Stainlex's own (UNCONFIRMED).** PyPI by OIDC is not observed in any pinned SDK (§8). Under `oidc` the job holds `contents: read, id-token: write`, the permission the npm OIDC workflow shows, and passes no token; the script leaves trusted publishing to `uv publish`, which selects it on GitHub Actions when no token is given. The token reaches uv as `UV_PUBLISH_TOKEN` where `an-py bin/publish-pypi:7` passes `--token=$PYPI_TOKEN`: the script turns tracing off around the token block, so it is never printed, never on a command line and never written to disk (the same departure as `bin/publish-npm`); it also sets `pipefail`. `uv publish --check-url` on PyPI's simple index skips files already uploaded, so a re-run succeeds (§8 observes no such check). uv builds and publishes under every edition, where `is-py` runs Rye. `contents: read` in token mode, the secret name without an organisation prefix (`<ORG>_PYPI_TOKEN ||`, unsourced), and `release_environment` written as a quoted YAML string. `codeflow.release_environment` and `codeflow.publish_packages` are honoured from task 582 (see the update below). The Python target has no shipped writer yet, so a build reports `Config/NotYetHonoured` for `targets.python` and writes none of these files until it ships; the publishing findings above are raised regardless, except for a Python target with `skip: true`, which is published nowhere and raises none (the same holds for a skipped TypeScript target and its npm findings).

### Update, 2026-11-13: the release doctor is written (M6 task 582)

Source: [release and publish workflows observed](../03-stainless-reference/release-workflow-observed-v1.md) §5.5 and §6 (task 551): `an-py release-doctor.yml@40155da`, `is-py release-doctor.yml@12b6674` and the `bin/check-release-environment` of `an-py`, `is-py`, `is-ts` and `hy-ts`, all bot-only. The text above is left as written, except that the "stay `Config/NotYetHonoured` (task 582)" sentences of the npm and PyPI updates now point here.

**Honoured.** `codeflow.publish_packages` and `codeflow.release_environment`. `publish_packages: false` publishes to no registry: no publish workflow or script is written, no release doctor is written, and no publishing finding (`TypeScript/PublishingWithoutOIDC`, `Python/PublishingWithoutOIDC`) is raised, as for a skipped target. `release_environment` is the `environment` of a publish job whose registry names none; a registry's own `release_environment` wins. A key of a registry stainlex does not write yet (for example `jsr`) stays `Config/NotYetHonoured`. The SDK model carries both effects, so a registry publisher still reads the model alone.

**Written.** Each target whose package is published gets `.github/workflows/release-doctor.yml` and `bin/check-release-environment`. The workflow is named `Release Doctor` and has one `release_doctor` job on `ubuntu-latest` that checks out, then runs `bash ./bin/check-release-environment` with each checked secret passed from the secret of that name (§5.5). The job runs in the environment of the publish job that reads those secrets: the registry's own `release_environment`, else `codeflow.release_environment` (`an-py release-doctor.yml:12` runs its doctor in `production-release`). It runs on a pull request into `main` and by hand, the `is-py`, `is-ts` and `hy-ts` shape, and only for a manual run or a head branch starting `release-please`. The script collects one error per unset variable, prints a heading and the list, and exits 1; with none it prints a ready message (`an-py bin/check-release-environment:3-25`). The checks are exactly what each publisher's `listDoctorChecks` lists: a token registry adds its token (`NPM_TOKEN`, `PYPI_TOKEN`), an OIDC registry adds none, so under OIDC the script exists with an empty list, as in `hy-ts` (acceptance 1). A target with no publish workflow (publishing off, `skip: true`, or `publish_packages: false`) gets no doctor. Go has none, as in the three Go SDKs read.

**Token safety.** The script tests whether each variable is set and names it in the message; it never prints, traces or writes a value. A sentinel spec runs the real script under bash and asserts the token reaches neither output nor disk.

**Stainlex's own (UNCONFIRMED).** The effect of `codeflow.release_environment` and `codeflow.publish_packages` on any file (§8: no public `stainless.yml`); the choice of the pull-request trigger shape over the push shape (both occur, which is current is UNCONFIRMED); no repository-name condition (the model holds no repository name) and no `next` head branch (Stainless's hosted release branch); the doctor's `environment` follows the publish job's, because a secret held only in a GitHub environment is invisible to a job outside it (no link from a key to the `an-py` line is observed, §8), and an environment with required reviewers makes the doctor's pull-request runs wait for an approval; token registries that name different environments are refused (`ReleaseDoctorEnvironmentConflictException`, exit 2) rather than written as a doctor per environment, a choice with no pinned evidence, since no pinned SDK publishes to two registries; `contents: read`; the message wording, which §5.5 does not record apart from the variable's name; and one doctor per target repository, listing only that target's secrets.

<!-- source: 02-spec/f40-preview-builds-and-ci.md -->

## F40 — Preview builds, config branches and CI

**Area: workflow · Phase 2 · Stainless parity: full · Unlimited preview builds free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature shows an API team **what a spec change does to every SDK before it merges**. A
pull request that touches the spec or config triggers a preview build in the team's own CI: base and
head are generated, diffed, tested and packaged, and one PR comment reports the result. Merging the PR
builds the release from the same preview. It replaces Stainless's GitHub Action and hosted preview
packages with a CI action that runs the local pipeline ([P8](../01-principles/principles.md)).

**Must do**
- **Config branches.** A branch of the spec and config, such as `preview/<head-ref>`, is built in isolation
  onto the `codegen/<B>` → `integrated/<B>` → `<B>` layering of [F37](f37-custom-code-preservation.md),
  so it never touches `next`. The base of a PR is built as `preview/base/<head-ref>`
  ([preview builds](https://www.stainless.com/docs/sdks/test/preview-builds/),
  [branches](https://www.stainless.com/docs/sdks/test/branches/)).
- **Preview build on a spec PR.** For each enabled target:
  - build base and head, run diagnostics, formatter, linter and tests ([F35](f35-tests-and-mock-server.md));
  - compute the SDK diff and the public-surface diff, and run breaking-change detection
    ([F41](f41-breaking-change-detection.md));
  - package installable artefacts: an npm tarball, a Python wheel and sdist, a Go module commit, and the
    equivalent for every other target.
- **One PR comment**, updated in place on every push: per-target result; diagnostics introduced or fixed
  by the PR; the SDK diff (or a link to it when large); detected breaking changes; install instructions
  pointing at the CI artefacts; and the proposed commit message per SDK, editable in the comment
  ([preview-builds blog](https://www.stainless.com/blog/ship-api-changes-without-breaking-sdks-preview-builds-show-you-exactly-what-will-happen/)).
- **Merge.** When the PR merges, the action builds from the merged preview branch, commits to `generated`
  and integrates ([F37](f37-custom-code-preservation.md)), using the commit message from the comment.
- **The CI action.** A stainlex action with `build`, `preview` and `merge` modes, accepting the input names
  of Stainless's `upload-openapi-spec-action` so an existing workflow needs only its `uses:` line changed
  ([upload-openapi-spec-action](https://github.com/stainless-api/upload-openapi-spec-action)):
  - honoured: `oas_path`, `config_path`, `commit_message`, `fail_on` (`never`, `note`, `warning`, `error`,
    `fatal`; default `error`), `make_comment`, `multiple_commit_messages`, `github_token`, `branch`,
    `merge_branch`, `base_revision`, `base_branch`, `default_branch`, `output_dir`,
    `documented_spec_path` (the decorated spec of [F36](f36-code-samples.md)), `log_level`;
  - accepted and ignored with a Note, because there is no hosted service: `stainless_api_key`, `org`,
    `project`;
  - `guess_config` (an LLM-drafted config) uses the optional assist plugin only if the user enabled it
    ([D13](../06-decisions/decision-log.md)); otherwise it falls back to `stainlex init`'s deterministic bootstrap ([F9](f09-config-bootstrap.md));
  - outputs: `outcomes` (per target: result, commit, artefact location), `base_outcomes`,
    `documented_spec_path`.
- **Spec preparation.** The action can combine several specs into one and upgrade Swagger 2, as
  Stainless's `prepare/combine` and `prepare/swagger` did; both delegate to [F1](f01-openapi-ingestion.md).
- **GitLab.** A CI template with the same modes and inputs as upper-case variables, commenting on merge
  requests with a `GITLAB_TOKEN`. Stainless's GitLab path needed an API key because GitLab had no OIDC to
  its service; stainlex needs neither.
- **Spec polling.** Stainless could poll a spec URL hourly ([automate builds](https://www.stainless.com/docs/sdks/publish/automate-builds/)).
  Stainlex generates an optional scheduled workflow that fetches the URL and opens a spec PR when it
  changes, which then gets a normal preview build.
- **Safety.** Preview builds on PRs from forks run without write tokens or secrets; the comment is posted
  by a separate, privileged job that only reads the artefacts.
- **No telemetry.** Stainless's action reported telemetry unless `STAINLESS_DISABLE_TELEMETRY` was set.
  Stainlex's action reports nothing ([D7](../06-decisions/decision-log.md)).

**Hosted Stainless pieces and their replacement** ([P8](../01-principles/principles.md))

| Stainless piece | Stainlex replacement |
|---|---|
| Builds on Stainless servers, triggered by the action | The pipeline runs inside the CI job |
| Preview packages on `pkg.stainless.com` | CI artefacts, or a pre-release published by the user's own workflow |
| Staging repos receiving preview branches | Preview branches in the production repo, or artefacts only |
| Hourly spec-URL sync in the dashboard | A scheduled workflow in the user's repo |
| Studio and code links in the comment | Links to the user's self-hosted Studio when configured ([F43](f43-studio.md)) |

**Stainless behaviour honoured**
- Preview branches, the comment's contents, editable commit messages, merge-from-preview and the
  action's inputs and outputs, from the sources above. Stainless's Free tier capped CI preview builds at
  100 a month; unlimited here ([P10](../01-principles/principles.md)).
- References: [platform workflow](../03-stainless-reference/platform-workflow.md),
  [repo and release](../03-stainless-reference/repo-and-release.md),
  [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md).

**Out of scope**
- Hosting artefacts beyond the user's CI.

**Evidence**
- https://www.stainless.com/docs/sdks/test/preview-builds/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/test/branches/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/publish/automate-builds/, retrieved 2026-10-28.
- https://github.com/stainless-api/upload-openapi-spec-action, retrieved 2026-10-28.
- https://www.stainless.com/blog/ship-api-changes-without-breaking-sdks-preview-builds-show-you-exactly-what-will-happen/, retrieved 2026-10-28.
- Notes: [raw 06 §16, §19](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §2](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. A PR adding one endpoint gets one comment listing, per v1 target, success, one new method in the SDK
   diff, no breaking change, and an install command that works from the CI artefact.
2. Replacing `stainless-api/upload-openapi-spec-action/preview@v1` with the stainlex action, inputs
   unchanged, produces a working preview with a Note for each ignored input.
3. `fail_on: warning` fails the job when the PR introduces a Warning; `fail_on: never` never fails it.
4. A PR from a fork gets a preview comment without the build job holding any write token.
5. After merge, `generated` and `next` receive the commit message as edited in the comment.

---

**Depends on:** [F4](f04-diagnostics.md), [F37](f37-custom-code-preservation.md),
[F38](f38-versioning-and-release.md), [F41](f41-breaking-change-detection.md),
[F42](f42-stainlex-cli.md)
**Applies:** [P6, P8, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f41-breaking-change-detection.md -->

## F41 — Breaking-change detection

**Area: workflow · Phase 2 · Stainless parity: full · Free in stainlex (P10); Stainless reserved it for Enterprise**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature tells an SDK owner, before release, **whether a regeneration would break code
their users have already written**. It keeps Stainless's definition of "breaking" — the previous SDK's
public-API tests no longer compile against the new SDK — and adds a precise surface diff that names each
change ([P2](../01-principles/principles.md)).

**Must do**
- **Enable.** `codeflow.detect_breaking_changes: true` turns detection on for every SDK target
  ([config reference](https://www.stainless.com/docs/reference/config/)).
- **The compile check (Stainless's mechanism).** Take the generated public-API tests from the baseline:
  the `breaking-change-baseline` tag if present, else the release branch. Place them against the new
  output and run the target's type-check step. Any failure is a probable breaking change, reported with
  the failing test and symbol ([breaking-change detection](https://www.stainless.com/docs/enterprise/breaking-change-detection/),
  [anthropic-sdk-python](https://github.com/anthropics/anthropic-sdk-python) `scripts/detect-breaking-changes`).
  The type-check step per target:

| Target | Check |
|---|---|
| TypeScript | `tsc --noEmit` |
| Python | pyright and mypy |
| Go | `go vet` and `go build` of the test package |
| Java / Kotlin | compile the test source set |
| Ruby | Sorbet over the RBI signatures, and the RBS checker |
| PHP | PHPStan |
| C# | build the test project |

- **The surface diff (Beyond Stainless).** Compare the old and new SDK model public surface and classify each
  change: removed or renamed method, type, field or error class; parameter made required; type narrowed;
  enum value removed; default behaviour changed. This names the change even where a test happens not to
  cover it. Additive changes (new optional parameter, new method, new enum value under open enums) are not
  breaking.
- **Where results go.**
  - The preview PR comment ([F40](f40-preview-builds-and-ci.md)).
  - The release PR: a detected break marks the release breaking, so from `1.0.0` it bumps major
    ([F38](f38-versioning-and-release.md)).
  - The Studio's build view ([F43](f43-studio.md)) and `stainlex diff` ([F42](f42-stainlex-cli.md)).
  - A generated `detect-breaking-changes` CI workflow that works on any forge.
- **Acknowledgement.** An owner can accept a detected break with a reason, recorded in the release PR,
  so a deliberate break is declared rather than silent.
- **Migration use.** The same compile check against the last Stainless build is the output-parity proof
  of [F46](f46-stainless-migration.md) and [output parity](../04-migration/output-parity.md). Parity is
  judged on the public surface ([D15](../06-decisions/decision-log.md)).

**Stainless behaviour honoured**
- The definition, the baseline and the compile mechanism, as above. Stainless ran it only in CI, only on
  GitHub, with Studio support "planned", and only on Enterprise. Stainlex runs it locally, in any CI and
  in the Studio, free ([P10](../01-principles/principles.md)).
- References: [repo and release](../03-stainless-reference/repo-and-release.md),
  [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md),
  [key mapping — config](../04-migration/key-mapping-config.md).

**Out of scope**
- Detecting breaks in custom code; only generated public surface is compared.
- Wire-level API breaks in the spec itself (for example a changed response status); those are diagnostics
  ([F4](f04-diagnostics.md)) where they affect the SDK.

**Evidence**
- https://www.stainless.com/docs/enterprise/breaking-change-detection/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://github.com/anthropics/anthropic-sdk-python (`ci.yml`, `scripts/detect-breaking-changes`), retrieved 2026-10-28.
- Notes: [raw 06 §16](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §5](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. Renaming a model in the config is reported as breaking by both the compile check and the surface diff,
   naming the old and new type.
2. Adding an optional parameter is reported as not breaking.
3. On an SDK at `1.3.0`, a detected break turns the next release PR into `release: 2.0.0` and lists the
   break in its body.
4. Detection runs offline with `stainlex diff --breaking` and gives the same result as in CI.
5. An acknowledged break no longer fails the check and appears in the release notes with its reason.

### Dated notes

**2026-11-11, the surface diff leans toward breaking (controller ruling ON-29).** The neutral surface
model records no input or output direction: it cannot tell a request type from a response type. The
TypeScript compatibility rules (task 536) therefore err toward `breaking`, because a missed break costs
users and a false positive costs one acknowledgement. The three leans are:

- **A new required property is `breaking`.** A request type breaks callers when it gains one; a response
  type may gain one harmlessly.
- **A widened type is `breaking`.** A request type may gain a union member harmlessly; a response type
  may not.
- **A required property made optional is `breaking`.** A reader may now see `undefined`.

Each lean is stainlex-own and UNCONFIRMED against Stainless, whose own check compiles the old
public-API tests and sees only what those tests use. A new optional property, a new method and a new
optional parameter stay additive; a renamed parameter stays neutral.

**Note, 2026-11-11 (M6 task 537, ruling ON-31).** The Python surface reader writes type text with `ast.unparse`, whose
output can differ between Python minors. Its golden hashes (`test/fixtures/surface/python/*.surface.sha256`) are
therefore generated and checked with one interpreter: the uv-managed CPython 3.13.5, resolved by
`uv python find 3.13.5 --offline` and installable in CI by setup-uv on every OS. The golden test fails, naming that
command, when it is absent. One run reads a base and a head with a single interpreter, so a diff never mixes versions.
The 3.9 and 3.14 pair is the M5a runtime matrix for generated SDKs, not the reader's interpreter.

**Note, 2026-11-11 (M6 task 539).** The Go surface reader writes type text with `go/printer`, whose output can differ
between Go releases. Its golden hashes (`test/fixtures/surface/go/*.surface.sha256`) are therefore generated and
checked with Go 1.27.3 (`goGoldenToolchainVersion`, next to the reader). The golden test fails, naming the installed
and the pinned version, when `go` on the path differs. The reader is a standard-library-only program run with
`go run` and `GOPROXY=off`, so it downloads no module; one run reads a base and a head with a single toolchain. It
reads syntax only (`go/ast`), so an interface is sealed when it has an unexported method of its own or of an embedded
interface of its package, which is what the "sealed interface" additive rule needs.

**Note, 2026-11-11 (M6 task 539, fix round 1).** Field optionality follows the two Stainless Go generations
(f23-go): a `param.Opt[T]` field is optional; a v1 `param.Field[T]` field is optional unless its `json` tag says
`required`; any other field is optional when its `json`, `query`, `header` or `path` tag says `omitempty` or
`omitzero`. The files read are those `go build` selects for linux/amd64 with cgo off, on every host: other GOOS/GOARCH
file-name suffixes and unsatisfied `//go:build` lines (`ignore` included) are left out, a custom tag counts as unset,
so an API declared only on another platform is not in the surface. Two declarations of one name that remain raise
`Breaking/SurfaceUnreadable` naming the second file.

**Note, 2026-11-11 (M6 task 540, ruling ON-34).** The Go compatibility rules apply ON-29 only where a struct's shape
shows it is input: a new required field is `breaking` on a params struct (one whose fields in the head include a
`param.Field[`, a `param.Opt[` or a field the reader marked optional through `omitzero`/`omitempty`) and `additive` on
any other struct, since a response struct carries plain `json` tags and would otherwise flag every release. This
supersedes the task brief's "a new struct field is additive" for required fields on params structs. Residual cost: a
params struct with no wrapper or optional field at all is judged as a response struct. Stainlex-own and UNCONFIRMED
against Stainless. A new optional field stays additive on every struct.
**Note, 2026-11-11 (M6 task 545).** `codeflow.detect_breaking_changes: true` writes `.github/workflows/detect-breaking-changes.yml`
and `scripts/detect-breaking-changes` into each TypeScript, Python and Go SDK, from the shape observed in three Stainless
SDKs ([breaking-change-observed-v1](../03-stainless-reference/breaking-change-observed-v1.md) sections 2, 3 and 8): one
job on pull requests into `main` or `next`, fetch depth of the commit count plus one, the base SHA as the argument, the
base's own copy of the script, and a script that restores the base's public-API tests and compiles them without running
them. The actions carry the tags observed (`checkout@v6`, `setup-node@v3` with Node 20, `setup-uv@v5` with uv 0.10.2,
`setup-go@v5` with `go-version-file`); those files carry no SHA, so none is pinned. Stainlex-own, UNCONFIRMED: the fork
guard, the argument guard, the pyright-only Python check, `go vet` in the Go check, the package manager's own setup for
TypeScript, and no Python public-symbol script (`stainlex diff`, task 544, takes that job). A target with no compile check
yet (Java, Kotlin, Ruby, PHP, C#) writes neither file.

**Note, 2026-11-11 (M6 task 545, fix round 1).** This corrects and extends the task 545 note above.
- A target with no compile check yet (Java, Kotlin, Ruby, PHP, C#), with the key on, writes neither file and raises
  `Config/NotYetHonoured` (Warning, naming the key and the target) once per such target. The silent skip the note above
  describes was wrong: P1 forbids ignoring a key.
- Recorded divergence: Stainless's Python workflow also runs a `griffe` public-symbol script before the test check
  ([breaking-change-observed-v1](../03-stainless-reference/breaking-change-observed-v1.md) section 4). Stainlex omits
  it and compares surfaces through `stainlex diff`; task 544 wires `stainlex diff --breaking` into the generated
  workflow.
- UNCONFIRMED, stainlex-own: the TypeScript script restores the whole `tests` directory, where Stainless's lists
  eleven test files by hand. The `actions/checkout@v6` tag is UNCONFIRMED for TypeScript, as the evidence marks it;
  every action is pinned by a mutable tag, and SHA pinning is a later stainlex choice.

**Note, 2026-11-12 (M6 task 547, controller ruling I3).** The Python and Go F41 end-to-end cases run the baseline compile check
on real SDKs, which needs pyright (Python) and the dependency module cache of the Go SDK. `STAINLEX_E2E_TOOLCHAINS=1` makes a
missing one fail the suite, naming the fix (a pyright install for the golden CPython, or `go mod download` / the M5b Go seed).
Without it the two cases skip, and the skip title names the blocker and its owner (pyright pending the user's toolchain install,
M5a; the Go module cache, the M5b seed). Stainlex-own test policy, not a Stainless behaviour.

**Note, 2026-11-12 (M6a close, task 548): status and open items.** M6a built the surface diff, the baseline compile check,
acknowledgement and `stainlex diff --breaking` ([F42](f42-stainlex-cli.md)) for TypeScript, Python and Go, with the
generated workflow and the acceptance specs of tasks 546 and 547. Acceptance 1, 2, 4 and 5 hold on those three
targets (acceptance 5 up to the release-note input: an acknowledged break is listed with its reason in `diff --breaking`
and feeds the `BREAKING CHANGE` footer). The page is `in-progress`, not `built`, because acceptance 3 (the release PR bump,
M6b through [F38](f38-versioning-and-release.md)), the preview PR comment and Studio view of "where results go" (F40, F43)
and the compile check for the five targets with no writer are open; they are the `open_in_later_phase` entries above.
Per ON-38, `stainlex diff --breaking` runs in the config repo's CI through the F40 action, while the generated SDK-repo
workflow keeps only the baseline compile check.

**Note, 2026-11-12 (M6a close, task 548): the surface is read from emitted code.** This supersedes the "SDK model public
surface" wording in the *Beyond Stainless* bullet above. The `@stainlex/surface` package reads each target's public
surface from the code stainlex emits, not from the SDK model: TypeScript through the compiler API, Python through a
stdlib `ast` script on the pinned CPython 3.13.5 (ON-31), Go through a `go/ast` program on Go 1.27.3. What users compile
against is the emitted code, so the diff sees renames and signature changes the model cannot. The SDK model is still
diffed separately (task 542) to name the config-level cause. Alias handling and the per-language compatibility rules are
in the ON-29 and ON-34 notes above.

---

**Depends on:** [F20](f20-target-contract.md), [F35](f35-tests-and-mock-server.md)
**Applies:** [P2, P6, P8, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f42-stainlex-cli.md -->

## F42 — `stainlex` CLI

**Area: platform · Phase 1 · Stainless parity: full (local equivalents of every `stl` workflow command)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the **generator's own command-line tool**, the primary way to run stainlex
on a laptop or in CI. Every capability is reachable from it, and it needs no account, no network
service and no API key ([P8](../01-principles/principles.md)). The CI action
([F40](f40-preview-builds-and-ci.md)), the Studio ([F43](f43-studio.md)) and the language server
([F44](f44-language-server.md)) call the same pipeline. It is distinct from the end-user CLI that
stainlex generates for an API ([F30](f30-cli-target.md)).

**Must do**
- **Commands.** Each exists because a feature needs it; there are no others.

| Command | What it does | Feature |
|---|---|---|
| `stainlex init` | Bootstrap a config from a spec and write a workspace file | [F9](f09-config-bootstrap.md) |
| `stainlex lint [--watch] [--fix]` | Ingest, transform and normalise; print diagnostics only | [F4](f04-diagnostics.md) |
| `stainlex build [--target <t>...]` | Full pipeline: emit, format, lint, test; write each target to its output path | [F20](f20-target-contract.md)–[F35](f35-tests-and-mock-server.md) |
| `stainlex build --integrate` | Also commit to `generated` and run the merge chain onto the integrated branch | [F37](f37-custom-code-preservation.md) |
| `stainlex preview [--base <rev>] [--watch]` | Build the base revision and the working tree, then show the diagnostics delta, SDK diff and breaking changes; rebuild on change with `--watch` | [F40](f40-preview-builds-and-ci.md) |
| `stainlex diff <base> [<head>] [--breaking]` | SDK and public-surface diff between two revisions | [F41](f41-breaking-change-detection.md) |
| `stainlex conformance --target <t>` | Run the conformance suite | [F20](f20-target-contract.md) |
| `stainlex schema` | Print the bundled config JSON schema | [F2](f02-config-file.md) |
| `stainlex spec --transformed` | Print the spec after `openapi.transforms` | [F5](f05-openapi-transforms.md) |
| `stainlex release status` | Next version, changelog preview and maturity-ladder position | [F38](f38-versioning-and-release.md) |
| `stainlex migrate [--check-export [--repo <path>]…] [--write]` | Read a `stainless.yml` and spec; write the migration report; check exported copies are complete | [F46](f46-stainless-migration.md) |
| `stainlex adopt <repo>` | Take over a Stainless-generated repo | [F46](f46-stainless-migration.md) |
| `stainlex workspace init` / `status` | Create or show the workspace file | [F2](f02-config-file.md) |
| `stainlex studio [--port <n>]` | Start the self-hosted Studio | [F43](f43-studio.md) |
| `stainlex lsp --stdio` | Start the language server | [F44](f44-language-server.md) |

- **Workspace discovery.** Read `.stainless/workspace.json` (and the legacy `stainless-workspace.json`)
  natively ([P1](../01-principles/principles.md)), discovered by walking up from the current directory.
  Its `openapi_spec`, `stainless_config` and `targets.<lang>.output_path` fields are honoured; `project`
  names a hosted Stainless project and is ignored with a Note. Without a workspace file, fall back to
  `openapi.yml` or `openapi.json` plus `stainlex.yml`, `stainless.yml` or `*.stainless.yml` in the
  current directory ([workspace docs](https://www.stainless.com/docs/reference/workspace/)). The file
  format is owned by [F2](f02-config-file.md).
- **Global flags:** `--spec <path>` (repeatable: several root specs are combined, [F1](f01-openapi-ingestion.md)), `--allow-remote-refs`, `--config <path>`, `--format pretty|json|jsonl|yaml`,
  `--fail-on never|note|warning|error|fatal` (default `error`), `--debug`, `--version`.
- **Exit codes.** `0` success; `1` a diagnostic at or above `--fail-on`, or a failed build, format, lint
  or test step; `2` invalid usage; `3` an internal error (always reported with a stack trace under
  `--debug`).
- **Machine output.** `--format json` prints diagnostics and results in a documented, versioned schema
  that the CI action and the Studio consume.
- **Determinism.** The same inputs and generator version produce byte-identical output, and the CLI
  writes nothing outside the configured output paths and the repo it is integrating
  ([P3](../01-principles/principles.md)).
- **Offline.** No command makes a network request except git operations the user asked for, and the
  registry calls inside the user's own publish workflows. The one exception in stainlex itself is
  `--allow-remote-refs` ([D35](../06-decisions/decision-log-phase-1.md)): with it, a remote `$ref`
  document is fetched over HTTPS only (every redirect hop re-checked), at most 10 MiB, within 30 s
  and 5 redirects, once per run; without it, nothing is fetched and a remote `$ref` is
  `Schema/ExternalReference` ([F1](f01-openapi-ingestion.md)).

**Stainless behaviour honoured** — every `stl` command has a local equivalent or is not applicable
([quickstart CLI](https://www.stainless.com/docs/quickstart-cli/),
[stainless-api-cli](https://github.com/stainless-api/stainless-api-cli)):

| `stl` | Stainlex |
|---|---|
| `init`, `workspace init/status` | `init`, `workspace init/status` |
| `preview` / `dev` (`--watch`) | `preview` (`--watch`) |
| `lint` (`--watch`) | `lint` (`--watch`) |
| `builds create`, `builds compare`, `builds:diagnostics list` | `build`, `diff`, `lint --format json` |
| `projects:configs guess` | `init`; LLM drafting is [D13](../06-decisions/decision-log.md) |
| `projects:branches *` | Ordinary git branches of the config ([F40](f40-preview-builds-and-ci.md)) |
| `auth`, `orgs`, `projects`, `user`, `builds:target-outputs`, `mcp` | Not applicable: no hosted service |
| `skills` | Out of scope |

References: [platform workflow](../03-stainless-reference/platform-workflow.md).

**Out of scope**
- Publishing from a laptop. Publishing runs in CI ([F39](f39-publishing.md)).
- A TUI. Stainless's `stl preview` opened one; `stainlex preview` prints a report and links to the
  Studio for interactive browsing.

**Evidence**
- https://www.stainless.com/docs/quickstart-cli/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/workspace/, retrieved 2026-10-28.
- https://github.com/stainless-api/stainless-api-cli, retrieved 2026-10-28.
- Notes: [raw 06 §17](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §2](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. In a directory containing only `openapi.yml` and an unchanged `stainless.yml`, `stainlex build` with
   networking disabled produces every target that has shipped. In phase 1 that is TypeScript only.
   *Amended 2026-11-10 (task 503): there is no default output path (D36), so the directory also names an
   `output_path` for each target, in a workspace file; a target without one is refused with
   `missingOutputPath` and exit `2`. See the note at the end of this page.*
2. A workspace file with `project: acme` and per-target `output_path`s builds into those paths and
   prints one Note about `project`.
3. `stainlex lint --fail-on warning` exits `1` when a Warning is present and `0` with `--fail-on error`.
4. `stainlex build` run twice produces byte-identical output trees.
5. `stainlex lint --format json` output validates against the published result schema.

**Status** (M0 2026-10-29, M1a 2026-11-01, then `in-progress`; `built` since M5c task 502, 2026-11-11, see the last note on this page; the bullets below read as of M1a to M3). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`, R*n* in
`.superpowers/sdd/m0-foundations-plan-v1/progress.md`.
- **Built:** `build` and `lint`; in M5c also `lint --fix` and `--watch --format jsonl`; in M1a also `schema [--result]`, `spec --transformed`,
  `workspace init|status` and `lint --watch` (below). Every other command in the table prints "lands in phase N" and exits `2`. Flags: `--spec`
  (repeatable), `--allow-remote-refs`, `--config`, `--format pretty|json`, `--fail-on`, `--verbose`,
  `--debug`, `--version`. `--verbose` turns each discovery step and the resolved editions into Notes.
  `yaml` is refused as invalid usage, and `jsonl` outside `lint --watch`.
- **`workspace init [--spec <p>] [--config <p>] [--output-path <target>=<dir>]…`** writes
  `.stainless/workspace.json` in the current directory, every path relative to that file and
  POSIX-separated (G31), keys in S14's order, two-space JSON with a final LF. The spec and config
  default to F2's fallback files; with no fallback spec there is no `openapi_spec`, and with no
  config it refuses `configFileNotFound`. A named `--spec` or `--config` that does not exist is
  `specFileNotFound` or `configFileNotFound` (M68). Without `--output-path` there is no `targets`
  (D36). It never overwrites: any of the three workspace file names already in the directory is
  `workspaceFileExists` (exit `2`), checked first, the file left byte for byte as it was. The write
  is atomic where the file system has hard links: a temporary file beside it, hard-linked to its
  name, so a file that appears meanwhile is refused too. Without hard links (FAT, exFAT, some
  network or bind mounts) it is an exclusive direct write: never an overwrite, but not atomic.
  Nothing is left behind on failure. A refusal by the operating system (no permission, a read-only
  file system) is `workspaceFileWriteFailed` (exit `2`). More
  than one `--spec` is `tooManyWorkspaceSpecs` (exit `2`), since `openapi_spec` names one spec.
  Output paths pass the `outputPathOverlap` guard before anything is written. A malformed or
  repeated `--output-path` is invalid usage.
- **`workspace status`** prints the workspace discovery finds: workspace file, config, specs,
  targets and `generator_version`, every path relative to the workspace root, and discovery's
  findings about it (`Config/WorkspaceFileShadowed`, `Migration/HostedServiceKey`, a misplaced
  `generator_version`), on stderr under `pretty` (M66). No config is loaded, so
  `diagnostics.ignored` does not apply, and the findings do not change the exit code. Under
  `--format json` it is a document of its own, not the run result: `workspaceFile`, `config`,
  `specs`, `targets` (`{ target, outputPath }`), `generatorVersion`, `diagnostics` (F4's shape),
  schema `apps/cli/src/schemas/workspace-status.schema.ts`, unversioned and unpublished for now.
  `workspace init` prints the same for the file it wrote, with no diagnostics.
- **`lint --watch`** lints, then lints again 200 ms after the last change (trailing). Before the
  first run it watches the named and fallback config and spec files and every workspace file
  discovery looks for (names, never a whole directory); after
  each run, the workspace file, the config and every local spec file the run read or tried to read,
  a missing or broken `$ref` target included. A run that stopped before reading every input keeps
  the files watched before. Each run is a whole `lint`, with no stage cache and remote refs fetched
  again. Every run is printed; a failing run, a thrown fault or a watch that fails is printed and
  watching goes on, except that a first watch that cannot be opened at all ends the command (exit
  `3`). SIGINT ends it with exit `130`. `--watch --format jsonl` (M5c task 501, 2026-11-10) prints each
  run as one compact result object (result schema v2, the `--format json` document) on one line of
  stdout, one write per line; a fault still goes to stderr, so stdout stays parseable line by line.
  `--watch --format json` stays invalid usage and its message names `jsonl`; `jsonl` on any command
  but `lint --watch` is invalid usage too. Stainless's own `lint --watch` output format is
  UNCONFIRMED in `wiki/03-stainless-reference/` (it records only that `--watch` exists), so this
  stream is stainlex's own design.
- **`build --skip-tests`** (2026-11-05, M1b; a status note, since the command table above is the
  spec's original text, which does not list the flag). Skips each target's test step after
  generation: Jest and the mock server are not started. The lint step, the `tsc` type-check, still
  runs, and a failed type-check still fails the build. Each target built raises one
  `Build/TestsSkipped` Note naming it ([F4](f04-diagnostics.md), stainlex-only). Default off; only
  `build` has the flag, and `lint` and the other commands are unaffected. Stainless has no such
  flag.
- **Signals.** SIGINT exits `130` and SIGTERM `143`, the POSIX `128 + n` convention, after every child
  process stainlex started has been stopped (G39). Exit codes `0`–`3` describe a normal run.
- **Acceptance 1** cannot pass in phase 1: it needs a default output path, and none is invented.
  Without a workspace file naming `output_path`, `build` stops with `missingOutputPath` (exit `2`)
  and an actionable message (G35, [D36](../06-decisions/decision-log-phase-1.md)). So F42 stays
  `in-progress` then, with the commands still to land in later phases; `built` since task 502.
- **Acceptances 2–5 pass** as tests named `f42-acceptance-N`. 2 and 4 are in the M1a end-to-end test
  (`test/e2e/m1a-pipeline.e2e.spec.ts`): a workspace file with `project: acme` gives one
  `Migration/HostedServiceKey` Note and writes to its `output_path`, and two builds of the same
  inputs write byte-identical trees.
- **`--fail-on` and `build`.** A build that stops before the SDK model (an invalid config or spec,
  nothing written) fails whatever `--fail-on` says. `lint` follows `--fail-on` alone (G45).
- **`--format json`** prints one JSON document on stdout, two-space indented with a final LF, keys in
  this order. It is the **result schema v1**: `stainlex schema --result` prints it as a JSON schema
  (`apps/cli/src/schemas/cli-result.schema.ts`), and every result validates against it
  (acceptance 5). The version is `cliResultSchemaVersion`, bumped only on a breaking change: a key
  removed, renamed or retyped, or a value an earlier consumer could not accept. Two runs on the same
  inputs print the same bytes ([F4](f04-diagnostics.md) acceptance 4).

| Key | Holds |
|---|---|
| `schemaVersion` | `1`, the result schema's version |
| `isFailing` | `true` exactly when the run's own exit code is `1`: a diagnostic at or above `--fail-on`, a Fatal, or a failed step. A deliberate failure that exits `2` (for example `missingOutputPath`) is `false`, with the failure in `error`. A signal that interrupts the run after the result is printed exits `130` or `143` and does not change the printed value |
| `diagnostics` | [F4](f04-diagnostics.md)'s diagnostic objects: `code`, `severity`, `message`, `location`, `target`, `fix`. `location` is `{ spec, config }`, each `null` or `{ file, line, column }` plus `jsonPointer` (spec) or `keyPath` (config) |
| `writtenTargets` | one `{ target, outputPath, fileCount }` per target written |
| `failedTargets` | the names of targets not written: each has a shape it cannot write yet (`Unsupported/NotYetWritten`, [F4](f04-diagnostics.md)) or a failed lint or test step |
| `error` | `{ code, message, exitCode }` for the deliberate failure that ended the run, or `null` |

- **Paths are relative to the workspace root** (the workspace file's project directory, or the
  current directory when there is none), POSIX-separated: every location `file`, every
  `outputPath`, and the paths in a diagnostic's `message` and `fix` and in the message of the
  deliberate failure in `error`. In text, only paths the run knows are rewritten: the diagnostic's own
  location files, the paths the failure reports, and the workspace file, config, specs and output
  paths, each with whatever lies below it, in POSIX or native Windows spelling. The root standing
  alone is written `./`. A match never starts inside a word, path, URL or JSON pointer, so an
  endpoint or pointer that contains the root is left alone. An unknown file below the root, or a
  directory outside it that nothing reports, stays absolute. Text that is literally the absolute
  root, standing alone, is rewritten whatever it means: with a short root such as `/app` or `/api`,
  an endpoint `get /api` or a quoted endpoint key `"/app"` becomes `./`. A filesystem root (`/`,
  `C:/`) is never rewritten standing alone. A remote document's URL stays
  a URL. Before discovery has found the root (a workspace file that cannot be read, a missing config
  or an overlapping output path, for example) paths are relative to the current directory.
- **`stainlex schema`** prints the bundled `stainless.yml` JSON schema ([F2](f02-config-file.md)), and
  **`stainlex schema --result`** the result schema v1, both as two-space JSON with a final LF.
- **`stainlex spec --transformed`** runs discovery, the config stages and the spec load, then prints the
  spec after `openapi.transforms` ([F5](f05-openapi-transforms.md)), before validation and
  normalisation, in source key order: YAML under `--format pretty` (no anchors, no folded lines),
  JSON under `--format json`. Diagnostics go to stderr, as lines under `pretty` and as F4's JSON array
  under `json`. The exit follows `--fail-on`; an invalid config or spec, a pinned-version mismatch or
  a Fatal prints no document and exits `1` whatever `--fail-on` says. `spec` without `--transformed`
  is invalid usage (exit `2`). A deliberate failure (no config, no spec) is printed on stderr and
  exits with its own code.
- **Codes `error` can hold:** `configFileNotFound` (`2`), `specFileNotFound` (`2`),
  `missingOutputPath` (`2`), `outputPathOverlap` (`2`), `outputPathNotOwned` (`2`),
  `missingPackageName` (`1`), `unwritableSdkModel` (`1`, an internal guard since M1a: an unwritable
  shape is the diagnostic `Unsupported/NotYetWritten`),
  `outputWriteFailed` (`1`), `mockServerStart` (`1`), `checkCommandUnavailable` (`1`, since M2a: a
  toolchain such as `tsc` or Jest missing from stainlex's installation, ruling F-1). An unreadable config is
  `configFileNotFound`; an unreadable or unparsable workspace file or config is the Fatal
  `UserGeneratedFatalError`, and an unreadable spec is the Fatal `OpenAPISpecFatalError`. A Fatal is a
  diagnostic, not an `error`. Invalid usage,
  `commandNotYetAvailable` and internal faults print no JSON document, only a message on stderr.
- **M0 contract: build into a directory you do not work in.** `stainlex build` replaces everything at
  a target's `output_path`, so it refuses (`outputPathNotOwned`, exit `2`) an `output_path` holding
  `.git` or anything the build does not write. That includes what working in the SDK leaves there:
  `node_modules/`, lockfiles, `dist/`, and the `.prism.log` that `scripts/test` writes. It also refuses
  (`outputPathOverlap`, exit `2`, `lint` too) an `output_path` that is or contains the workspace
  file's directory, the config, a spec, the current or home directory, or a filesystem root. Adopting
  an existing SDK repository is [F37](f37-custom-code-preservation.md). This contract may be relaxed,
  for example by tolerating a known list of tool output; that decision is pending.

**Status note, 2026-11-07 (M2b task 83, MB-14).** The **Built** list above gains `conformance`, which no
longer answers "lands in phase N".
- **`stainlex conformance --target <t> [--scenario <pattern>]...`** runs the [F20](f20-target-contract.md)
  scenarios against a target's conformance driver. `--scenario` is repeatable; each pattern is matched
  against `<row>/<id>` and `<id>`, and `*` matches any run of characters except `/`.
- **Row audit.** A run with no `--scenario` audits every contract row except `harness`: each with no
  passing scenario is listed in `uncoveredRows` and fails the run.
- **Exit codes.** `0` everything passed; `1` a failed scenario or an uncovered row; `2` an unknown target
  (`conformanceDriverMissing`), an invalid scenario (`scenarioInvalid`) or a pattern matching nothing
  (`scenarioPatternUnmatched`); `3` internal. As for the other commands, a failure that exits `2` prints
  no JSON document, only a message on stderr.
- **Output.** `pretty` prints one `PASS` or `FAIL <row>/<id>` line per scenario, each failure indented
  below it, one `UNCOVERED <row>` line per uncovered row, then `N passed, M failed; rows covered k/12`.
  `--format json` prints `{ schemaVersion, target, runtime, results, uncoveredRows, isFailing }`;
  `runtime` is `null` until `--runtime` lands (M2b task 84, UNCONFIRMED shape).
- **`stainlex schema --result`** now prints `resultSchema` (`apps/cli/src/schemas/result.schema.ts`): an
  `anyOf` of the build and lint result schema (`cli-result.schema.ts`) and the conformance result schema
  (`conformance-result.schema.ts`), each without its own `$schema` and `title`. Every build and lint
  result that validated before still validates, so the result schema stays at version `1`. The form is
  UNCONFIRMED: the plan says only that the conformance schema is registered for `schema --result`.

**Note, 2026-11-10 (M3 task 231, D86).** Each diagnostic in a `--format json` result gains a seventh key,
`patch`, after `fix`: `null`, or [F4](f04-diagnostics.md)'s machine-applicable patch
`{ operations: [{ kind, keyPath, value }] }`. The key is always printed, but the result schema lists it as
optional, so a v1 result printed before it existed still validates and the schema stays at version `1`.
The diagnostic keys row in the table above is read with this key added. Stainlex-only (Beyond Stainless).

**Note, 2026-11-10 (M3 task 231 fix round, ruling OM-5): result schema v2.** The note above is
superseded on two points. A v1 consumer validates against a closed diagnostic schema, so any new key
is a value it could not accept: `cliResultSchemaVersion` is now `2` and every result (build, lint,
conformance) prints `schemaVersion: 2`. And `patch` is printed only when the diagnostic has one; a
diagnostic without a patch prints the same six keys as before. No consumer of v1 existed before the
first release.

**Note, 2026-11-11 (M6 task 543): result schema v3.** Each diagnostic's `location` gains a required
`surface` key (`{ target, symbol }`, or `null` when the diagnostic is not about the public surface),
so a break can be acknowledged by its surface symbol ([F41](f41-breaking-change-detection.md)
acceptance 5). Following the rule of the v2 note (a closed schema cannot accept a new key, and keys
are `null`, never optional), `cliResultSchemaVersion` is now `3` and every result prints
`schemaVersion: 3`.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F2](f02-config-file.md), [F3](f03-editions.md),
[F4](f04-diagnostics.md), [F20](f20-target-contract.md)
**Applies:** [P1, P3, P6, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M3 task 240, D86): status stays `in-progress`.** Acceptance 2 to 5 pass (`f42-acceptance-2` to `-5`, `cli-program.acceptance.spec.ts` and the M1a end-to-end test; result schema v2 per OM-5). Acceptance 1 is re-owned to phase 2 (D86) and listed in the front-matter `open_in_later_phase` with `lint --watch --format jsonl` (OD-76); the commands that land in later phases do not hold F42 (ruling M74).

**Note, 2026-11-10 (M5 task 503, ON-15, M5 design decision 9): F42 acceptance 1 keeps D36.** No default
output path is invented: a target without `output_path` is refused with `missingOutputPath` and exit `2`
([D36](../06-decisions/decision-log-phase-1.md), [open questions](../06-decisions/open-questions.md)).
Acceptance 1 is amended as above and is no longer open, so it leaves `open_in_later_phase`. `lint --fix` (Task 502, M5c) remains open, so F42
stays `in-progress` until it lands. It landed in Task 502, below.

**Note, 2026-11-11 (M5c task 502): `lint --fix`, and F42 is `built`.** `stainlex lint --fix` lints, applies
every machine-applicable patch ([F4](f04-diagnostics.md) acceptance 6) to the config file each
diagnostic was raised on, and lints again; it prints and exits by the re-lint, so a fixed finding is
not reported and what remains is. It reuses F4's patches and the config package's patch service; it is
stainlex-only, since Stainless's `stl lint` has no fix flag (UNCONFIRMED in `wiki/03-stainless-reference/`).
- **Config only, enforced.** It never edits a spec file (F4, OM-4). A patch exists only on a diagnostic
  with a config location, and `--fix` also refuses to write any file that is not the run's discovered
  config: `LintFixTargetNotConfigException` (an internal fault, exit `3`), with nothing written. A file
  is written only when its text changed, so `--fix` on a clean config writes nothing, and running it
  twice changes nothing more than once (every operation is idempotent). A diagnostic with no patch is
  untouched, in the file and in the report.
- **Atomic write, line endings, formatting.** The write goes to a temporary file in the config's
  directory, with the config's mode, and is renamed over it, so a kill never leaves a truncated
  config; on failure the temporary file is removed. A config that read or write cannot reach is
  `LintFixConfigIoException` (code `lintFixConfigIo`, exit `1`). LF and CRLF are both kept: a file with
  any CRLF is written back all CRLF. Limitations: the YAML printer still normalises some formatting
  where it edits (a multi-line flow mapping is joined onto one line, a flow sequence gains inner
  spaces, some blank lines between sections go; see F4 "Applying"), and a byte order mark is not
  specially handled (UNCONFIRMED: untested).
- **With `--watch`.** Every run is a fixing run: lint, fix, re-lint, and the re-lint is the run's
  one outcome. The write is a change to a watched file, so the watch runs once more; that run has
  nothing to fix, writes nothing, and the watch settles. The watch is bounded: if the config changes on
  `lintFixMaxConsecutiveFixes` (3) runs in a row, the next run writes nothing and reports
  `LintFixNotConvergingException` as a fault (an internal fault: every shipped patch is idempotent),
  and the next change fixes again.
- **With `--format jsonl`.** Unchanged: each run is one result line (result schema v2) holding the
  re-lint. No field says what was fixed; the config file is the record.
- **With `--format json` and `--fail-on`.** As for `lint`: `--format json` prints the re-lint's
  document, and the exit code follows `--fail-on` over the re-lint. `--watch --format json` stays
  invalid usage.
- Tests: `lint-fix.service.spec.ts` (a fixable diagnostic is fixed and not re-reported, an unfixable
  one and the spec file are untouched, several patches keep comments, a second run changes nothing),
  `lint-watch.service.spec.ts` (`--watch --fix`) and `cli-program.workspace.spec.ts` (the flags).

Every acceptance criterion passes (acceptance 1 as amended by Task 503) and no `open_in_later_phase`
entry is left, so F42 is `built`; the commands that land in later phases do not hold it (ruling M74).

**Note, 2026-11-11 (M6 task 557): `build --integrate [--push] [--resume]`.** The flags are on the existing `build` command ([F37](f37-custom-code-preservation.md) has the behaviour). Result schema v3 is unchanged: `--integrate` adds no key. `--push` and `--resume` without `--integrate`, and `--resume` at all until the conflict pull request lands, are usage errors (exit `2`), as is an output path that is not a clone of its `production_repo` (`integrateRepoInvalid`). These rules are stainlex's own, UNCONFIRMED.

**Note, 2026-11-12 (M6 task 557, fix round): `--integrate` needs `production_repo` on every enabled target.** Every enabled target that has a writer must set `targets.<target>.production_repo` (`org/repo[#branch]`) and have an `output_path` that is a clone of it; one that does not stops the whole run before anything is built, with `integrateRepoInvalid` (exit `2`). Stainlex's own rule, UNCONFIRMED. A written target is printed as committed to the clone's `generated` branch, with the working tree untouched.

**Note, 2026-11-12 (M6 task 544, close task 548): the `diff` row is built.** `stainlex diff <base> [<head>]` builds the base and head revisions into scratch directories (never an output path; `head` defaults to the working tree), reads both surfaces from emitted code, and prints the classified surface changes and the SDK-model diff in result schema v3. `--breaking` adds `Breaking/*` diagnostics and the baseline compile check, using the base build's own tests or, with `--sdk-repo <dir>`, that repository's baseline; an acknowledged break is listed with its reason and does not fail the run ([F41](f41-breaking-change-detection.md)). `diff` is no longer a later-phase stub. Running it in CI is the F40 action (M6b), per ON-38.

**Note, 2026-11-13 (M5 task 401): result schema v4, and the conformance outcomes.** Each conformance result's
boolean `isPassed` is replaced by `outcome`, which is one of `pass`, `fail`, `divergence`, `notApplicable` and
`notWritten` ([F20](f20-target-contract.md)). The document also gains `exceptedRows` after `uncoveredRows`.
- **Version 4.** A renamed and retyped key is a break under the rule of the v2 and v3 notes, so
  `cliResultSchemaVersion` is now `4` and every result prints `schemaVersion: 4`.
- **Pretty output.** Each scenario line starts with `PASS`, `FAIL`, `DIVERGENCE`, `NOT-APPLICABLE` or `NOT-WRITTEN`.
  `DIVERGENCE`, `NOT-APPLICABLE` and `NOT-WRITTEN` are UNCONFIRMED, as is the `EXCEPTED` row word below.
  - One `EXCEPTED <row>` line follows the `UNCOVERED` lines for each excepted row.
  - The summary counts a divergence as passed. It adds `, E excepted` after `M failed` only when some result is
    excepted, so a TypeScript run prints exactly what it printed before.
- **Exit code.** It is `1` on any `fail` or uncovered row. An excepted row does not fail the run.

**Note, 2026-11-13 (M7 task 617): `adopt <repo>`.** `adopt` is built as far as step 0: it takes one `<repo>` (a clone or a `git clone --mirror`, resolved against where stainlex was run), prints the layout variant and exits `0`, or exits `1` on an `Adoption/ForeignGenerator` or `Adoption/NotStainlessLayout` Fatal or a path that is not a git repository. `--format json` exits `2` until the adoption report exists. Details in [F46](f46-stainless-migration.md).

**Note, 2026-11-13 (M7 task 615): `migrate --check-export`.** `migrate` gains `--check-export` and the flags that say what it checks: `--repo <path>` (repeatable), `--config-repo <path>`, `--transformed-spec <path>` and `--build-record <path>`. Each of the four is a usage error (exit `2`) without `--check-export`, so none is silently ignored (P1). The export check's findings are ordinary diagnostics in the report's `findings`, and its manual items are lines in `nextSteps`, so the migrate JSON document keeps its shape and the result schema stays at version `4`. The exit code is `1` on an unsuppressed Error or Fatal, as for every `migrate` run, which includes the `Adoption/GeneratedNotIntegrated` Fatal. Details and the UNCONFIRMED choices are in [F46](f46-stainless-migration.md).

**Note, 2026-11-13 (M7 task 618): `adopt --frozen-at`.** `adopt` requires `--frozen-at <ISO 8601 time>`; a missing or unparseable value is a usage error (exit `2`, `stainlex.adoptFrozenAt`). A dirty working tree, or an integrated branch that lost commits its remote-tracking copy has, is `AdoptionRepositoryUnsafeException` (`adoptionRepositoryUnsafe`, exit `2`) naming the branch. `Adoption/StainlessBotActive` (Error) and `Adoption/GeneratedNotIntegrated` (Fatal) exit `1`. The App write-access check prints as a manual line. Details in [F46](f46-stainless-migration.md).

**Note, 2026-11-14 (M7 task 619): `adopt --spec --config`, `--config-repo`, `--transformed-spec`.** `adopt` reads its candidate inputs from the global `--spec` and `--config`, given together (one without the other is a usage error, exit `2`, `stainlex.adoptCandidate`), and adds `--config-repo <path>` and `--transformed-spec <path>` for rungs 4 and 5 of the input-pinning ladder; either naming a path that does not exist is a usage error naming it (exit `2`, `stainlex.adoptInputPath`). It prints one `Inputs, rung N:` line per rung. Unpinned inputs raise `Adoption/InputsUnpinned` (Error) and a hash or count disagreement `Adoption/InputHashMismatch` (Error), so a run with no `--spec` and `--config` now exits `1`, unless a reasoned `diagnostics.ignored` entry in the candidate config suppresses `Adoption/InputsUnpinned`. Details in [F46](f46-stainless-migration.md).

**Note, 2026-11-14 (M7 task 620): `adopt`'s scratch clone.** `adopt` makes its scratch clone at `.stainlex/adopt/<repo-name>/` under where stainlex was run and writes T1 there, printing a `Regeneration:` line; the repository itself is never written. An existing scratch clone, or running from inside the repository being adopted or the `--config-repo` repository, is `AdoptionWorkspaceUnavailableException` (`adoptionWorkspaceUnavailable`, exit `2`). Delete the scratch clone to roll a run back before `--push`. Details in [F46](f46-stainless-migration.md).

<!-- source: 02-spec/f43-studio.md -->

## F43 — Studio (self-hosted)

**Area: platform · Phase 3 · Stainless parity: full for the editor, preview, builds and branches**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the **Studio**: a web UI, run by the user on their own machine or server, for
editing the config and spec with live diagnostics, previewing the SDKs those edits produce, and running
builds and config branches. It ships in v1 ([D4](../06-decisions/decision-log.md)). It is a front end
only: every action calls the same pipeline as the CLI ([F42](f42-stainlex-cli.md)) and adds no behaviour
of its own ([P8](../01-principles/principles.md)).

**Must do**
- **Start.** `stainlex studio` serves the UI on localhost; it needs no account and sends no telemetry
  ([D7](../06-decisions/decision-log.md)).
- **Three panes**, as in Stainless's Studio ([quickstart Studio](https://www.stainless.com/docs/quickstart-studio/)):
  - **Editor** for the config and the spec, with the language server's diagnostics, completion and
    go-to-definition ([F44](f44-language-server.md)).
  - **SDK preview**: the resource and method tree, each method's signature and usage snippet per
    language, and its types, recomputed from the current edit.
  - **Builds and diagnostics**: each diagnostic with its code, location and fix guidance; clicking it
    jumps to the location ([F4](f04-diagnostics.md)).
- **Saving.** No autosave. Before saving, a diff of the config and spec edits is shown
  ([config diffs](https://www.stainless.com/changelog/config-diffs-in-the-sdk-studio)); saving can be
  followed by a build.
- **Builds.** A local build of every enabled target, with its logs, its SDK diff against the last build,
  detected breaking changes ([F41](f41-breaking-change-detection.md)), and a download of each output.
- **Branches** ([branches](https://www.stainless.com/docs/sdks/test/branches/)): create, switch, delete,
  rebase on or reset to `main`; status shows up to date, unsaved, or builds ahead; "merge to main"
  squash-merges with a Conventional Commit message; a branch can be shared by URL on the same Studio
  instance. Rebase conflicts are resolved in the editor or in git. Branches are ordinary git branches
  of the config ([F40](f40-preview-builds-and-ci.md)).
- **Storage** ([D14](../06-decisions/decision-log.md)).
  - **Postgres** holds the Studio's state: drafts, config branches, build history, users and
    permissions. Only Postgres is supported, and local single-user use runs it from a provided container.
  - **Git stays the source of truth for config and spec.** The Studio re-imports whenever the tracked
    branch moves, and exports its edits as a commit or pull request.
  - **No silent overwrites.** A Studio draft and a git change to the same config raise a conflict for a
    human to resolve.
  - Deleting the database loses drafts and history, never committed config.
- **Access.** By default the Studio binds to localhost for a single user. A team deployment points it at a shared
  Postgres ([D14](../06-decisions/decision-log.md)); bind address, authentication and concurrent-edit handling are specified in the
  phase 3 plan.

**Hosted Stainless pieces and their replacement** ([P8](../01-principles/principles.md))

| Stainless piece | Stainlex replacement |
|---|---|
| Hosted Studio at `app.stainless.com` | `stainlex studio`, self-hosted |
| Config repo managed by Stainless | The user's own repo |
| Branch tarballs on `pkg.stainless.com` | Download from the build panel, or CI artefacts ([F40](f40-preview-builds-and-ci.md)) |
| LLM-drafted first config | `stainlex init` bootstrap ([F9](f09-config-bootstrap.md)); LLM drafting is [D13](../06-decisions/decision-log.md) |
| AI commit messages in the merge dialog | Deterministic messages from the SDK model diff ([F38](f38-versioning-and-release.md)); LLM messages are [D13](../06-decisions/decision-log.md) |
| Generator pinning in Settings (Enterprise) | Editions and the generator version in the repo ([F3](f03-editions.md)) |

**Stainless behaviour honoured**
- Panes, no-autosave, config diffs, diagnostics with fixes, builds and branches, from the sources above.
- References: [platform workflow](../03-stainless-reference/platform-workflow.md),
  [architecture v2](../07-implementation/architecture-v2.md).

**Out of scope**
- Organisation management, SSO, SCIM and audit logs (Stainless Enterprise features tied to its hosted
  service).
- Publishing from the Studio; releases run in CI ([F39](f39-publishing.md)).

**Evidence**
- https://www.stainless.com/docs/quickstart-studio/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/test/branches/, retrieved 2026-10-28.
- https://www.stainless.com/changelog/config-diffs-in-the-sdk-studio, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/test/ai-commit-messages/, retrieved 2026-10-28.
- Notes: [raw 06 §17](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §1](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. With networking disabled, `stainlex studio` opens on localhost, loads an unchanged `stainless.yml` and
   shows the same diagnostics as `stainlex lint`.
2. Renaming a method in the editor updates the SDK preview pane without saving.
3. Saving shows a diff first; cancelling leaves the file unchanged.
4. A build started from the Studio produces the same output as `stainlex build` on the same inputs.
5. Creating branch `feature-x`, editing, and merging to `main` produces one squash commit with a
   Conventional Commit message.

---

**Depends on:** [F4](f04-diagnostics.md), [F37](f37-custom-code-preservation.md),
[F40](f40-preview-builds-and-ci.md), [F41](f41-breaking-change-detection.md), [F42](f42-stainlex-cli.md),
[F44](f44-language-server.md)
**Applies:** [P3, P6, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f44-language-server.md -->

## F44 — Language server

**Area: platform · Phase 3 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is a **Language Server Protocol server** that brings stainlex's diagnostics and
config-to-spec navigation into any LSP editor — VS Code, Cursor, Neovim and others — while the user edits
the config and the OpenAPI spec. It runs the same pipeline as the CLI and adds no behaviour of its own
([P8](../01-principles/principles.md)); the Studio's editor uses it too ([F43](f43-studio.md)).

**Must do**
- **Start and activation.** `stainlex lsp --stdio`. It activates in a folder containing
  `.stainless/workspace.json`, whose directory is the workspace root, and serves the YAML and JSON files
  named there ([language server docs](https://www.stainless.com/docs/tools/stainless-language-server/)).
  Reading the Stainless workspace file unchanged keeps a migrated repo working in the editor
  ([P1](../01-principles/principles.md), [F2](f02-config-file.md)).
- **Features**, each as Stainless's language server provided:
  - **Diagnostics** on the config and the spec as the user types, with the same codes, severities and
    locations as `stainlex lint` ([F4](f04-diagnostics.md)).
  - **Go to definition and find references** from a config entry (an endpoint, a model's
    `openapi_uri`) to the spec, and back.
  - **Completion** of config keys, endpoints (`get /accounts/{id}`) and schema names.
  - **Code actions:** apply a diagnostic's suggested fix; and **ignore**, which adds an entry to
    `diagnostics.ignored` with a reason, as P6 requires ([P6](../01-principles/principles.md)).
  - **Code lenses** in the spec on operations and schemas the config uses.
  - **Live transformed spec**: a virtual document showing the spec after `openapi.transforms`
    ([F5](f05-openapi-transforms.md)).
- **Schema.** The JSON schema for `stainless.yml` / `stainlex.yml` ships inside stainlex, so YAML editors
  validate offline instead of fetching `app.stainless.com/config.schema.json` ([F2](f02-config-file.md)).
- **Editors.** A VS Code extension published to the VS Code Marketplace and Open VSX, and setup notes
  for Neovim and other LSP clients.
- **Performance.** Diagnostics update incrementally; a large spec does not block typing. The target is
  diagnostics within one second of a keystroke on a 2,000-operation spec (a stainlex goal, not a
  Stainless figure).

**Stainless behaviour honoured**
- Activation, diagnostics, go-to-definition, references, completion, autofix and ignore actions, code
  lenses and the live transformed spec, from the
  [language server docs](https://www.stainless.com/docs/tools/stainless-language-server/).
- Hover and rename are not mentioned there (**UNCONFIRMED** whether Stainless offered them). Stainlex
  does not add them in v1.
- References: [platform workflow](../03-stainless-reference/platform-workflow.md).

**Out of scope**
- Editing generated SDK code; ordinary language tooling covers that.

**Evidence**
- https://www.stainless.com/docs/tools/stainless-language-server/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/workspace/, retrieved 2026-10-28.
- Notes: [raw 06 §17](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §1](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. Opening a migrated repo with `.stainless/workspace.json` in VS Code shows the same diagnostics as
   `stainlex lint`, with no network access.
2. Go-to-definition on `endpoint: get /accounts/{id}` opens that operation in the spec.
3. The ignore action on a Warning adds a `diagnostics.ignored` entry with a reason placeholder, and the
   Warning disappears.
4. Completion inside `methods:` offers every unconfigured endpoint in the spec.

---

**Depends on:** [F2](f02-config-file.md), [F4](f04-diagnostics.md), [F5](f05-openapi-transforms.md),
[F42](f42-stainlex-cli.md)
**Applies:** [P1, P6, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f45-docs-site.md -->

## F45 — Docs site and API reference

**Area: platform · Phase 5 · Stainless parity: partial (reference, guides, search, Markdown pages; no hosted AI chat)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature generates a **documentation site** for the API: an API reference with every
endpoint shown in every SDK language plus raw HTTP, alongside hand-written guides. It also emits
**SDKJSON**, a machine-readable description of every SDK's public surface, which drives the reference and
is reusable by other tools (such as the [MCP server's](f31-mcp-server.md) docs search). The site is a
static build the user deploys anywhere ([P8](../01-principles/principles.md)).

**Must do**
- **SDKJSON.** For every enabled language and for HTTP, describe each resource, method and model:
  signature, parameter and return types, a usage snippet, example responses, and per-language package
  metadata (repo URL, install command, version). Stainlex produces SDKJSON **itself**, from the SDK model.
  - Stainless's offline SDKJSON loader depends on the `@stainless/sdk-json` npm package, which declares
    no licence and bundles a compiled, closed Stainless codegen worker
    ([npm](https://www.npmjs.com/package/@stainless/sdk-json)). Stainlex cannot use or redistribute it.
  - Stainlex's SDKJSON keeps the same top-level shape as that package's published type declarations
    (a spec containing resources, methods and models, with per-language declarations, snippets, README
    sections and metadata), so a site built for Stainless can read it. Exact field compatibility is
    **UNCONFIRMED** until tested against a real Stainless docs project.
- **The site.**
  - An API reference generated from SDKJSON, with a language switcher; HTTP/curl is always available.
  - Guides as Markdown or MDX from a `docs/` folder the user owns.
  - Every page also served as Markdown at its URL plus `.md`, and an `llms.txt` index generated at build
    time ([docs platform](https://www.stainless.com/docs/docs-platform/)). Whether Stainless generated
    `llms.txt` automatically is **UNCONFIRMED**; stainlex always does.
  - Static full-text search (Pagefind or equivalent) across guides and reference.
  - Output is a static directory, deployable to any static host.
- **Stack.** Stainless's docs platform was an Astro and Starlight project using the MIT-licensed
  `@stainless-api/docs` integration ([npm](https://www.npmjs.com/package/@stainless-api/docs)). Stainlex
  generates an Astro/Starlight site by default, because a migrated customer's forked docs repo already
  uses it; the choice of site generator is otherwise an implementation detail
  ([architecture v2](../07-implementation/architecture-v2.md)).
- **Custom examples.** `x-stainless-examples` (an object or an array, each with `title`, per-language
  `request` code and a `response`) adds hand-written examples to an endpoint's reference page
  ([extensions](https://www.stainless.com/docs/openapi/extensions/)).
- **Live development.** `stainlex preview --watch` ([F42](f42-stainlex-cli.md)) regenerates SDKJSON on
  each change; the site's own dev server picks it up.
- **Versions.** The reference can be built for several SDK versions (from tags) side by side.

**Hosted Stainless pieces and their replacement** ([P8](../01-principles/principles.md))

| Stainless piece | Stainlex replacement |
|---|---|
| Builds and hosting on `*.stldocs.app` | The user's static host, deployed from their CI |
| Docs repo in the `stainless-sdks` org | The user's own repo |
| Reference data fetched from the Stainless API with an API key | SDKJSON generated locally |
| Optional Algolia reference search configured by Stainless | Static search; Algolia remains possible by the user's own configuration |
| RAG AI chat widget | Not provided; any LLM feature is [D13](../06-decisions/decision-log.md) |

**Stainless behaviour honoured**
- Reference from SDKJSON with per-language signatures and curl, MDX guides, Pagefind search, `.md` per
  page, static self-hosting, and `x-stainless-examples`, from the sources above.
- Adopting an existing forked Stainless docs repo is covered as a migration step
  ([publishing handover](../04-migration/publishing-handover.md)); compatibility with every
  `stainlessDocs()` option is **UNCONFIRMED** and not promised.
- References: [docs platform](../03-stainless-reference/docs-platform.md),
  [OpenAPI extensions](../03-stainless-reference/openapi-extensions.md),
  [key mapping — extensions](../04-migration/key-mapping-extensions.md).

**Out of scope**
- An AI chat assistant on the site.
- Code samples inside third-party docs tools; that is [F36](f36-code-samples.md).

**Evidence**
- https://www.stainless.com/docs/docs-platform/ (and /quickstart/, /configuration/, /hosting-and-deploys/,
  /advanced/custom-sdk-json/), retrieved 2026-10-28.
- https://www.stainless.com/docs/openapi/extensions/, retrieved 2026-10-28.
- https://www.npmjs.com/package/@stainless-api/docs, retrieved 2026-10-28.
- https://www.npmjs.com/package/@stainless/sdk-json, retrieved 2026-10-28.
- Notes: [raw 06 §18–§19](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §6](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. With networking disabled, the docs build produces a static site whose reference covers every
   configured endpoint in every enabled language and HTTP.
2. Every page has a `.md` twin, and `llms.txt` lists every page.
3. An endpoint with `x-stainless-examples` shows the hand-written request and response.
4. SDKJSON regenerated from the same inputs is byte-identical ([P3](../01-principles/principles.md)).
5. No file in the build depends on `@stainless/sdk-json` or contacts a Stainless endpoint.

---

**Depends on:** [F8](f08-openapi-extensions.md), [F20](f20-target-contract.md), [F21](f21-typescript.md),
[F22](f22-python.md), [F23](f23-go.md), [F24](f24-java.md), [F25](f25-kotlin.md), [F26](f26-ruby.md),
[F27](f27-php.md), [F28](f28-csharp.md), [F29](f29-terraform.md), [F30](f30-cli-target.md),
[F34](f34-readme-and-repo-scaffolding.md), [F36](f36-code-samples.md)
**Applies:** [P1, P3, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f46-stainless-migration.md -->

## F46 — Stainless migration

**Area: platform · Phase 2 · The headline feature**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature moves a **Stainless customer onto stainlex without a breaking change for their
users**. It ties together three steps: `stainlex migrate` reads the existing config and spec and reports
how every key is handled; `stainlex adopt` takes over each production SDK repository with its custom code
and release state intact; and the parity check proves the regenerated public surface matches the last
Stainless build. The detail of each step lives in [the migration folder](../04-migration/overview.md);
this page specifies the feature and its acceptance.

**Must do**
- **Export first.** Before Stainless access ends, the customer needs: the `stainless.yml` (from the
  Studio or the config repo), the OpenAPI spec as Stainless last built it, each production repo with its
  `generated`, `next` and `main` branches and tags, and the release-please state. The
  [runbook](../04-migration/runbook.md) lists every item; `stainlex migrate --check-export` verifies the
  local copies are complete.
- **`stainlex migrate`** (config):
  - Reads the unchanged `stainless.yml` in compatibility mode ([compatibility mode](../04-migration/compatibility-mode.md),
    [F2](f02-config-file.md)).
  - Classifies **every** documented key and every `x-stainless-*` extension found in the spec as
    honoured, renamed or unsupported, using the [key mapping](../04-migration/key-mapping.md). An
    unsupported key raises an Error and a not-yet-honoured key raises `Config/NotYetHonoured`, each naming
    the key and its owning feature, never a silent drop ([P1](../01-principles/principles.md)).
  - Resolves editions exactly as Stainless did: a missing edition means the oldest, top-level and target
    editions do not cascade ([F3](f03-editions.md)).
  - Writes a migration report (Markdown and JSON) and changes no file unless `--write` is given; the
    config itself never needs editing to build.
- **`stainlex adopt <repo>`** (repositories):
  - Detects the Stainless layout: branches, `.stats.yml`, release-please files, generated workflows
    ([repo adoption](../04-migration/repo-adoption.md)).
  - Rebuilds the `generated` baseline from the same spec and config so that `git diff generated..next`
    still equals exactly the customer's custom code ([F37](f37-custom-code-preservation.md),
    [P5](../01-principles/principles.md)). Any generated-code difference is reported, not hidden.
  - Carries release state across: the release-please manifest version, open release PR and tags, so the
    next release continues the existing version line ([F38](f38-versioning-and-release.md)).
  - Rewrites generated workflows to drop the `stainless-sdks` staging org, `pkg.stainless.com`,
    `STAINLESS_API_KEY` and the Stainless GitHub App, and keeps the customer's trusted publishers and
    registry secrets working ([F39](f39-publishing.md),
    [publishing handover](../04-migration/publishing-handover.md)).
  - Changes are proposed as a pull request; adoption never force-pushes.
- **Parity check:**
  - Compile the last Stainless build's public-API tests against the new output with the
    [breaking-change detection](f41-breaking-change-detection.md) mechanism, and add the surface diff.
  - Zero failures is the migration's success criterion ([output parity](../04-migration/output-parity.md)).
    Known Stainless runtime divergences are kept under the oldest target edition
    ([F20](f20-target-contract.md)), so behaviour does not change either.
  - Parity is judged at public-surface level ([D15](../06-decisions/decision-log.md)). The check reports byte differences too,
    but only surface differences fail it.

**Hosted Stainless pieces and their replacement** — the full table, one row per hosted piece (GitHub
App, staging repos, preview packages, docs hosting, MCP hosting, spec sync, Studio), is in
[publishing handover](../04-migration/publishing-handover.md).

**Stainless behaviour honoured**
- The wind-down left customers owning their SDKs and free to modify them, with no regeneration path
  ([wind-down announcement](https://www.stainless.com/blog/stainless-is-joining-anthropic)).
- Every key and extension handled here is owned by another feature and mapped in the
  [key mapping](../04-migration/key-mapping.md); this page owns none.

**Out of scope**
- Migrating from generators other than Stainless.
- Migrating a Stainless docs site beyond what [F45](f45-docs-site.md) states.

**Evidence**
- https://www.stainless.com/blog/stainless-is-joining-anthropic, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/configure/custom-code/, retrieved 2026-10-28.
- https://www.stainless.com/docs/enterprise/breaking-change-detection/, retrieved 2026-10-28.
- Notes: [raw 04](../99-method/raw/04-wind-down-and-prior-art.md),
  [raw 06 §15, §19](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. An unchanged `stainless.yml` using only documented keys builds with `stainlex build`, and
   `stainlex migrate` lists every key in it with a status and owning feature.
2. After `stainlex adopt` on a fixture Stainless repo, `git diff generated..next` equals the custom-code
   diff measured before adoption, line for line.
3. The parity check against that repo's last Stainless build reports zero public-API test failures.
4. The adopted repo's next release PR continues from its manifest version.
5. No workflow in the adopted repo references a Stainless host, the staging org or `STAINLESS_API_KEY`.

---

**Note (2026-11-12, M7 task 614).** `stainlex migrate --write` applies one rewrite to the discovered config, and only when its config validated: `targets.node` is renamed `targets.typescript` in place, without its `edition`, as the loader reads it. It is left alone when `targets.typescript` is set too. The rename goes through `YamlEditService.renameKey`, not a fix patch (a patch writes only `{}`); a config that does not need it is not written, and the write is atomic with its line endings kept. `--write` prints one `migrate --write applied: nodeTarget` line on stderr, naming the dropped edition. The `$schema` comment rewrite of [compatibility mode §2](../04-migration/compatibility-mode.md) is deferred until stainlex's schema location is decided; the comment is never touched, as F2 states.

**Note (2026-11-13, M7 task 614).** The `--format json` report does not list the rewrites `--write` applied (they appear on stderr only), and it is built before the write, so `inputs.configHash` is the hash of the config as read, before the rename. A rerun after `--write` reports the new hash.

**Note (2026-11-13, M7 task 615).** `stainlex migrate --check-export` checks a Stainless export against [the migration overview's list](../04-migration/overview.md), through [the M7 appendix §B](../07-implementation/phase-2/m7-design-appendix-v1.md). Its findings join the report's, so one report orders them and its verdict counts them. A missing X1, X2, X6, X7 or X12 item is `Migration/ExportIncomplete` at Error, and a missing X3 or X5 item at Warning. X7 (`git cherry <integrated> generated` lists a `+`) also raises `Adoption/GeneratedNotIntegrated` at Fatal; the command exits `1` on either. X4 and X8 to X11 are printed under next steps as `Manual, not verified`, never as findings. Every repository is read from git's object store, so a bare `git clone --mirror` works. The flags are `--repo <path>` (repeatable), `--config-repo`, `--transformed-spec` and `--build-record`; each needs `--check-export` and is a usage error without it.

**Note (2026-11-13, M7 task 617).** `stainlex adopt <repo>` exists, with step 0 only: it reads the repository's branches and files from git's ref and object stores (a clone or a mirror, nothing fetched or written) and prints its layout variant: plain, hashes present, partly migrated, never linked or stlc. `.castiron.stats.yml` or a `castiron/*` or `codegen/castiron/*` branch raises `Adoption/ForeignGenerator` (Fatal), checked first. No `generated` branch, or no `next` or `main` branch, raises `Adoption/NotStainlessLayout` (Fatal). Either refusal exits `1`. `--format json` is a usage error (exit `2`) until the adoption report is built. **UNCONFIRMED, stainlex's own choices:** the order in which signals pick the variant (never linked, then partly migrated, then stlc, then hashes present, then plain); that a `.github/workflows/stlc-*` file marks a partly migrated repo (one observation, lithic-node); that `stainless/workspace.json` marks stlc (one observation, scale-agentex); and that a one-line `.stats.yml` cannot tell plain from stlc. The customer-owned release bot and the Stainless bot's authorship of `generated` are not detected here. The stlc custom-code snapshots stay a C0 cross-check line.

**UNCONFIRMED (task 615, stainlex's own choices).** Where a customer keeps the exported transformed spec (X3), the build record (X5) and the config repository's copy of the config (taken to sit at the config's own relative path, X1); that an enabled target's spec is the shared spec, so X2 is one finding naming the targets; that a mirror needs a `generated` branch, a `next` or `main` branch and at least one tag, and is not checked for being bare (X6); that the release tag is `v<version>`, observed on the reference SDKs (X12); and that the tests are a root `tests` directory (TypeScript and Python, observed) or a root `*_test.go` file (Go, observed) beside a root `api.md` (X12). A `--repo` path that does not exist or is not a git repository is an X6 finding for that repository, and the run carries on. A run whose config did not load reads no export: its own findings already fail it.

**Depends on:** [F2](f02-config-file.md), [F3](f03-editions.md), [F4](f04-diagnostics.md),
[F8](f08-openapi-extensions.md), [F20](f20-target-contract.md), [F37](f37-custom-code-preservation.md),
[F38](f38-versioning-and-release.md), [F39](f39-publishing.md), [F41](f41-breaking-change-detection.md),
[F42](f42-stainlex-cli.md)
**Applies:** [P1, P2, P5, P8, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**Note (2026-11-13, M7 task 618).** `stainlex adopt <repo> --frozen-at <time>` now checks preconditions 1, 2 and 4 of [repo adoption §2](../04-migration/repo-adoption.md), read-only. `--frozen-at` (ISO 8601) is required. (1) A commit whose author is the hosted generator's bot and whose author time is strictly after `--frozen-at`, on any local or remote-tracking branch, raises `Adoption/StainlessBotActive` (Error); the author time is read because a cherry-pick keeps it. Whether the GitHub App still has write access cannot be read with a user token, so adopt prints it as a manual step, quoting [runbook](../04-migration/runbook.md) section D, step 13, and never claims it done (the runbook's clause naming the bot is left out of the printed line so the bot's name stays in the one hosted-identifiers constants file). (2) A `+` in `git cherry <integrated> generated` raises `Adoption/GeneratedNotIntegrated` (Fatal). (3), the input-pinning ladder, is task 619. (4) A working tree with a staged, unstaged or untracked change, or a local integrated branch that does not contain the tip of a remote-tracking copy of itself, exits `2` naming the branch (`adoptionRepositoryUnsafe`). **UNCONFIRMED, stainlex's own choices:** that the exported mirror's tip is the remote-tracking ref of the integrated branch in a clone (a bare mirror has only the one copy, so the tip check passes); that line-ending differences do not make a tree dirty (stainlex pins `core.autocrlf=false`, so a Windows clone would otherwise always be dirty); and that precondition 4 runs after 1 and 2, so a refusal drops their findings.

**Note (2026-11-13, M7 task 618, coordinator ruling on I1): what the exported mirror's tip is.** In a clone, the mirror's tip is the remote-tracking copy of the integrated branch (`refs/remotes/<remote>/<branch>`); precondition 4 compares the local branch with each copy. A local branch that is only behind a copy is refused as `behind '<remote>/<branch>': fetch and fast-forward first`; one that has diverged from it is refused as force-pushed or rewritten; one ahead of it passes. A bare `git clone --mirror` is the mirror itself, with one copy of each branch, so this check has nothing to compare there and passes, and only the clean-tree check applies to it (a bare repository has no working tree). Precondition 4's refusal no longer drops the findings of preconditions 1 and 2: they are printed first, then the refusal exits `2`.

**Note (2026-11-14, M7 task 619): the input-pinning ladder.** `adopt` now runs precondition 3, the ladder of [M7 design §3.3](../07-implementation/phase-2/m7-design-v1.md) step 2, after preconditions 1, 2 and 4, and prints one trace line per rung (rungs 1 to 5, each `candidate`, `pinned`, `passed`, `date-paired`, `failed` or `skipped`, with its evidence). Rung 1's candidate is the global `--spec` and `--config` together (one without the other is a usage error); stainlex loads them through the build's stages up to the SDK model, writing nothing. Rung 2 compares the raw-byte MD5s of the config and the spec with G0's `config_hash` and `openapi_spec_hash`: both equal pins; a difference raises `Adoption/InputHashMismatch` (Error). The SHA-256 in `openapi_spec_url`'s file name is compared with the raw spec's SHA-256 for information only, never as a finding, and nothing is fetched: it matches for isaacus-python and differs for hypeman-go, which still pins on its MD5s. Rung 3 compares `configured_endpoints` with the SDK model's count (isaacus 5, hypeman `ebac6953` 53, both equal). Rung 4, for a repo whose `.stats.yml` has neither hash, given `--config-repo`, reads the config repository's workspace file (`stainless/workspace.json`, else `.stainless/workspace.json`) and looks for the commits that change its `stainless_config` or `openapi_spec` after G0's first parent and up to G0, by committer time: exactly one is date-paired, provided rung 3 passed and that commit's config (and single-file spec) blobs are the candidate's; zero or several fail the rung. Rung 5, given `--transformed-spec`, compares stainlex's transformed spec with it as parsed data; a difference raises `Adoption/InputHashMismatch`. Anything short of a rung 2 pin with no failed rung raises `Adoption/InputsUnpinned` (Error), unless a mismatch was raised: no candidate, a date-paired candidate, or a hash-less repo where only rungs 1 and 3 pass. The only suppression `adopt` applies is a `diagnostics.ignored` entry for `Adoption/InputsUnpinned` in the candidate config that gives a `reason` (for example `[{ reason: ... }]`); `true` or an entry without a reason does not suppress it, and suppression never marks the inputs pinned. **UNCONFIRMED, stainlex's own choices:** the two workspace-file locations (scale-agentex and grid-api observations); reading the workspace file at the config repository's `HEAD`; G0's first parent as the generated commit before G0, with no lower bound for a root G0; the window on committer time, inclusive at G0; requiring the date-paired commit to hold the candidate's blobs, because rung 3 can count only the candidate; comparing the URL hash with the raw spec, since stainlex cannot reproduce the bytes of Stainless's transformed spec. A `--transformed-spec` or `--config-repo` path that does not exist is a usage error naming it (exit `2`), never read as the flag left out (P1, coordinator ruling). Measuring the config-repo commit as its own candidate is task 620's (coordinator ruling). The candidate's own lint findings are not adopt's to report.

**Note (2026-11-14, M7 task 620): the scratch clone and T1.** `adopt` now works in a scratch clone, as [M7 design §3.3](../07-implementation/phase-2/m7-design-v1.md) decision 2 requires. It is `.stainlex/adopt/<repo-name>/` under where stainlex was run, `<repo-name>` being the repository's directory name without a mirror's `.git`. It is made by `git init` and one fetch of every ref under its own name (`+refs/*:refs/*`), so local branches, remote-tracking branches and tags keep their names, and no remote is configured, so nothing in it can push back. `--config-repo`'s `HEAD` is fetched into it as `refs/stainlex/config-repository`. The layout, preconditions 1, 2 and 4's ref checks, and the whole ladder are read in the clone; the user's repositories are read only by those fetches and by precondition 4's clean-tree check, which reads the working tree in place without taking a lock (a fresh clone is always clean). The clone is refused, exit `2` (`adoptionWorkspaceUnavailable`), when it already exists or when stainlex runs from inside the repository it adopts or the `--config-repo` repository, where the clone would show in that repository's status (P5, coordinator ruling). Rung 4 without `--spec` and `--config` now measures the one config-repo commit in G0's window as its own candidate: that commit's tree is written inside the clone's `.git` and loaded with the workspace file's `stainless_config` and `openapi_spec` as explicit paths, and rung 1 names the commit. Its result is still date-paired, so `Adoption/InputsUnpinned` stays raised until a reasoned suppression. When precondition 4 did not refuse and the inputs are pinned, or `Adoption/InputsUnpinned` is suppressed by a reasoned rule (coordinator ruling: T1 is never built from unverified inputs, so a date-paired or count-only run without that confirmation, or one with a mismatch, stops before the build), step 3 builds every target at the candidate's sources (`--fail-on never`, no test step) and writes T1 into the clone's working tree, with `HEAD` detached and the index at G0, so the clone's status is the drift D = diff(G0, T1). The manifest version, the root package's in `.release-please-manifest.json` at the integrated tip, is written into the release-managed paths of [repo adoption §4](../04-migration/repo-adoption.md): the manifest itself verbatim; each `extra-files` entry T1 holds, through F38's updater; `package.json`'s `version` for `release-type: node` and `pyproject.toml`'s `[project]` `version` for `python`. `CHANGELOG.md` is G0's, never rewritten. `adopt` prints a `Regeneration:` line. The clone is kept only when T1 was written; a run that stops earlier, or fails, deletes it, and deleting it is the rollback before `--push`. **UNCONFIRMED, stainlex's own choices:** the clone's location and name; reading the version at the integrated tip, not G0; treating `package.json` and `pyproject.toml` as "the version field of the package manifest"; and which written target is T1: the one target whose `production_repo` names the repository, which must have been written, else the only target written (a config with both `python` and `typescript` whose repository is named after neither writes no T1). A commit whose workspace file names no `openapi_spec` is not measured, because discovering a spec from inside the clone could read the user's directories.

**Note (2026-11-14, M7 task 620, fix round 1).** The scratch clone's guard compares the start directory with each repository's working-tree top level (`git rev-parse --show-toplevel`, else the parent of `--git-common-dir`; a bare repository's own directory), so `adopt .git` from inside the SDK and `--config-repo .git` from inside the config repository are refused (exit `2`) exactly like the plain paths, before anything is created. A file read whole at a revision (`CHANGELOG.md`, the release files) is no longer held to the 20,000-character list limit: up to 8,000,000 characters are read, and a longer file raises `gitFileTooLong`. An `extra-files` entry that leaves the repository (`..`, an absolute path or a drive) is refused as `releaseFileInvalid` (exit `2`) when the config is read, and again against the scratch clone before any write. A rollback also removes `.stainlex/adopt/` and `.stainlex/` when that leaves them empty, retries a held file, and never hides the failure that caused it.

**Note (2026-11-14, M7 task 621): drift classification.** `AdoptionDriftService` classifies D = diff(G0, T1) in the scratch clone, in the order of [M7 design §3.3](../07-implementation/phase-2/m7-design-v1.md) step 4, failing toward public. G0's tree is written under the clone's `.git/stainlex/baseline/`. (1) The target's surface reader reads G0 and T1, and every change the surface diff reports raises `Adoption/PublicSurfaceDrift` (Error) at its symbol, whatever the target's compatibility rules would call it, because [output parity](../04-migration/output-parity.md) §6 makes any rename public; a surface that cannot be compared (no reader for the target, or a side that cannot be read) raises it too. (2) Each changed path (what staging the whole working tree would change against G0, deletions included) under `.github/workflows/` or `scripts/`, or `.stats.yml`, is scaffolding. (3) A TypeScript, JavaScript, Python or Go file is cosmetic when both sides are equal after the target's pinned formatter (when one is given), with comments removed outside string literals, directives kept (Go `//go:` and `+build`, TypeScript `///` and `@ts-`, Python `# type:`, encoding cookies, shebangs), trailing whitespace and blank lines dropped outside string literals, and each contiguous run of one-line imports sorted (side-effect imports and Python `from __future__` never move). A template literal with `${`, an unterminated literal or comment, a formatter refusal, an added or deleted file, or any other kind of file is never cosmetic. (4) Everything else is internal, accepted only when parity checks 1–3 find no difference through the `IParityCheck` port (implemented by task 631); any difference, a wire difference included, makes every internal path public and raises `Adoption/PublicSurfaceDrift` once per difference. The service is not yet called by `adopt`: it is wired when task 631 supplies the parity check. **UNCONFIRMED, stainlex's own choices:** classifying whole files rather than hunks (a reordered import splits into hunks that are each not cosmetic; the class can only be stricter); the scaffolding paths, and that the mock-server wiring lives only under `scripts/`; the comment, directive and import rules. The config key that produced a public item (M7 design) is not named: emitted code does not record it.

**Note (2026-11-14, M7 task 621, coordinator rulings).** Release state is never generator drift. The drift is read from two copies inside the scratch clone's `.git/stainlex/`: G0's tree and T1's working tree. G0's own manifest version (the root package's in G0's `.release-please-manifest.json`) is written into the release-managed paths of both copies, by the same rules task 620 writes N0's version into T1. A path the two copies then hold byte for byte alike is left out of the drift, so a G0 at 1.0.0 adopted while N0 releases 1.2.0 raises nothing from the version alone. A version literal outside the release-managed paths still counts. When G0 has no manifest, nothing is rewritten and a version difference stays drift. A parity difference's message names at most five internal paths and counts the rest.

**Deviation (2026-11-14, M7 task 621).** [M7 design §3.3](../07-implementation/phase-2/m7-design-v1.md) step 4 asks `Adoption/PublicSurfaceDrift` to name "the item and the key that produced it". It names the symbol and the change only: the surface is read from emitted code, which does not record the config key a symbol came from, so the producing key is not recoverable (coordinator ruling).

**Note (2026-11-14, M7 task 621, fix round 1).** TypeScript and JavaScript files are now read with the TypeScript scanner for the cosmetic comparison, not the delimiter table, because a regular expression literal can hold any quote or comment opener. A `/` is tried both as a regular expression and as a division. Whenever the two readings could disagree on where a string or comment starts (a quote, a backtick, `//` or `/*` in the regular expression, or after the division on the same line), the file is not cosmetic. Any scanner error has the same effect. A template literal with substitutions is now read whole, so it no longer blocks the cosmetic class by itself. Python and Go keep the delimiter table, since neither has regular expression literals. These comments are kept as code, so adding or removing one is never cosmetic:

- deprecation markers: TypeScript `@deprecated`, a Go `Deprecated:` paragraph, a Python comment containing `deprecated`;
- bundler magic comments: webpack's `webpack…:` family, `@vite-ignore` and `#__NO_SIDE_EFFECTS__`, alongside the pure annotations.

A file whose bytes are not valid UTF-8 is never cosmetic, and a byte order mark counts as text. The T1 side is now written as staging T1 would commit it, so ignored files are left out and both sides hold the same kind of files. Every path under `scripts/` stays scaffolding, as the design says. That this includes TypeScript's `scripts/build` and `scripts/utils/postprocess-files.cjs`, which shape the published package, is UNCONFIRMED.

**Note (2026-11-14, M7 task 621, fix round 2).** TypeScript and JavaScript are no longer tokenised by hand. Each side is parsed with the TypeScript parser, choosing the dialect from the extension: `.ts`, `.mts` and `.cts` as TypeScript, `.tsx` as TSX, `.js`, `.mjs` and `.cjs` as JavaScript (JSX allowed), and `.jsx` as JSX. A file with any parse diagnostic is never cosmetic. Otherwise each statement is printed without comments, and two files are cosmetic when they print alike, after each run of name-binding imports is sorted. Their comments that are code must also be identical, and so must a byte order mark and a hashbang. The parser alone tells a regular expression from a division and reads template substitutions, so neither can hide code. The comments kept as code now also include every `@ts-` directive form TypeScript honours (`/** @ts-ignore */` among them), legal comments (`/*!`, `@license`, `@preserve`) and source map links. TypeScript `@deprecated` and Go `deprecated:` now match in any case. The Python and Go tokenizer:

- ends a line comment at `\r` as well as `\n`, which in Go is stricter than the language;
- keeps a literal's line breaks inside its line instead of standing a placeholder in for them;
- gives up on a Python f-string whose braces are left open when its quote is found, as when a 3.12 f-string reuses its own quote.



---

# Roadmap

<!-- source: 05-roadmap/build-order.md -->

## Build order

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. This page sets out what gets built when, and why in that order. Phases 1–3
together make up **v1.0**. Each phase ends in something a real user can run.

The feature list for each phase, with links, is in [the specification index](../02-spec/index.md).

---

### Phase 1 — Foundation and TypeScript

**Ends with:** `stainlex build` turns a spec plus an unchanged `stainless.yml` into a working TypeScript
SDK. That SDK passes the conformance suite and its own generated tests against a mock server.

| Group | Features |
|---|---|
| Pipeline | F1 ingestion · F2 config and schema · F3 editions · F4 diagnostics · F5 transforms · F6 resources and methods · F7 models and naming · F8 extensions |
| Runtime contract | F10–F19 (client, auth, retries, pagination, streaming, uploads, errors, webhooks, escape hatches, serialisation) |
| Targets | F20 target contract and conformance suite · F21 TypeScript |
| Artefacts | F34 README, `api.md`, scaffolding · F35 tests and mock server |
| Platform | F42 `stainlex` CLI (build, preview, diagnostics) |

**Why first.** Every later target consumes the SDK model, and every runtime feature is defined once by the
target contract. TypeScript goes first because the generator itself is TypeScript ([D2](../06-decisions/decision-log.md)),
so target writer bugs are cheapest to debug there.

---

### Phase 2 — Python, Go and migration

**Ends with:** a Stainless customer with TypeScript, Python and Go SDKs runs `stainlex migrate` and
`stainlex adopt`. Parity is proven, custom code survives, and the next release ships through their own CI.

| Group | Features |
|---|---|
| Targets | F22 Python · F23 Go |
| Workflow | F37 custom-code preservation · F38 versioning and release · F39 publishing · F40 preview builds and CI · F41 breaking-change detection |
| Platform | F46 Stainless migration · F9 config bootstrap (`stainlex init`) |

**Why here.** Migration needs all three v1 languages and the full workflow; any one missing leaves a
customer stuck. F41 lands alongside F46 because breaking-change detection is the parity proof
([output parity](../04-migration/output-parity.md)).

**Warning: reference fixtures come first.** Before any phase 2 feature is written, choose at least three
open-source, Stainless-generated reference SDKs per v1 language that have a public spec and real custom
code ([success metric](../00-orientation/success-metric.md) M4/M5). Without fixtures, "parity" cannot be
measured, only asserted.

---

### Phase 3 — Studio and language server (completes v1.0)

**Ends with:** a self-hosted Studio where users edit config and spec with live diagnostics, see the SDK
preview, manage config branches and run builds. The same diagnostics appear in VS Code.

| Group | Features |
|---|---|
| Platform | F43 Studio · F44 language server |

**Why last in v1.** Both are front ends over a pipeline that must already be complete ([P8](../01-principles/principles.md)).
Building them earlier would mean rebuilding them as the pipeline changes underneath.

---

### Phase 4 — Remaining SDK languages

| Group | Features |
|---|---|
| Targets | F24 Java · F25 Kotlin · F26 Ruby · F27 PHP · F28 C# · F32 OpenAPI target |
| Artefacts | F36 code samples and docs integrations |

**Order inside the phase:** Kotlin and Java together, since Stainless built Java on top of Kotlin
([raw 02](../99-method/raw/02-sdk-runtime-and-targets.md)). Then Ruby, then PHP and C#. F32 and F36 go
together, because the decorated spec is how code samples reach third-party docs.

---

### Phase 5 — Non-SDK targets and docs

| Group | Features |
|---|---|
| Targets | F29 Terraform (needs F23 Go) · F30 CLI (needs F23 Go) · F31 MCP server (needs F21 TypeScript) · F33 SQL (needs F22 Python) |
| Platform | F45 docs site and API reference |

**Why last.** Each of these wraps an SDK target that must already be stable. Stainless marked several of
them experimental.

---

### Sequencing rules that matter more than the order

1. **No target ships without passing the conformance suite** ([F20](../02-spec/f20-target-contract.md), [P7](../01-principles/principles.md)).
2. **No config key is silently ignored at any phase.** A key whose feature lands in a later phase is
   accepted. `Config/NotYetHonoured` says which phase will honour it: a Warning that skips a whole
   target not yet shipped, and an Error if the key would change a target that is being generated
   ([P1](../01-principles/principles.md), [F2](../02-spec/f02-config-file.md)).
3. **Re-check [build vs buy](../06-decisions/build-vs-buy.md) at the start of each phase.** The landscape
   moved fast after the wind-down.
4. **Each phase gets a versioned implementation plan** under [07-implementation](../07-implementation/index.md)
   before any code is written.

<!-- source: 05-roadmap/success-criteria.md -->

## Success criteria

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. **v1.0** (phases 1–3 of the [build order](build-order.md)) ships when all ten
criteria below hold. The metrics behind them are defined in the [success metric](../00-orientation/success-metric.md).

1. **Zero breaking changes on migration.** For at least three reference SDKs in each of TypeScript,
   Python and Go, the previous Stainless release's public-API tests compile and pass against stainlex
   output after `stainlex migrate` and `stainlex adopt` ([output parity](../04-migration/output-parity.md)).
2. **Config acceptance.** Every documented `stainless.yml` key in the [key mapping](../04-migration/key-mapping.md)
   is either honoured, or (for targets after v1) accepted with a `Config/NotYetHonoured` Warning that
   skips only that target. None is silently
   dropped.
3. **Extension acceptance.** Every documented `x-stainless-*` extension that affects TypeScript, Python
   or Go output is honoured ([F8](../02-spec/f08-openapi-extensions.md)).
4. **Runtime conformance.** TypeScript, Python and Go each pass 100 % of the conformance suite
   ([F20](../02-spec/f20-target-contract.md)).
5. **Custom code survives.** Adopting each reference repo and then running ten regenerations loses zero
   lines of custom code. Every unmergeable change surfaces as a conflict PR
   ([F37](../02-spec/f37-custom-code-preservation.md)).
6. **Determinism.** Two runs on two operating systems (Linux and Windows) produce byte-identical output
   ([P3](../01-principles/principles.md)).
7. **Releases flow.** A reference repo goes from a spec change to a published package on npm, PyPI and
   the Go module proxy using only the customer's own CI ([F38](../02-spec/f38-versioning-and-release.md), [F39](../02-spec/f39-publishing.md)).
8. **Preview builds.** A spec pull request gets a PR comment with per-target results, installable preview
   packages and an SDK diff ([F40](../02-spec/f40-preview-builds-and-ci.md)).
9. **Studio parity.** A user can do everything the CLI does from the self-hosted Studio, and the
   language server shows identical diagnostics ([F43](../02-spec/f43-studio.md), [F44](../02-spec/f44-language-server.md)).
10. **Diagnostics.** Every diagnostic has a stable code, a severity, a location and a suggested fix. The
    catalogue is documented ([F4](../02-spec/f04-diagnostics.md)).

<!-- source: 05-roadmap/non-goals.md -->

## Non-goals

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. The items below are things it deliberately will **not** do. Each one has a
reason, so it can be challenged on its merits rather than revisited by accident.

| Non-goal | Why |
|---|---|
| **A hosted SaaS, accounts, or telemetry** | Stainless's customers lost regeneration when a hosted service wound down. Stainlex must never recreate that dependency ([D7](../06-decisions/decision-log.md), [P8](../01-principles/principles.md)). |
| **Hosted preview packages, docs hosting or MCP hosting** (`pkg.stainless.com`, `*.stldocs.app`, `*.stlmcp.com` equivalents) | These run in the user's own CI and infrastructure instead ([publishing handover](../04-migration/publishing-handover.md)). |
| **Byte-identical output with Stainless** | Not achievable without Stainless's source, and users do not see it. Parity is measured on the public surface ([D15](../06-decisions/decision-log.md)). |
| **Reading other vendors' configs** (Speakeasy `gen.yaml`, Fern `generators.yml`, liblab) | The headline feature is `stainless.yml`. Other importers would be speculative scope. Revisit only on demand. |
| **New SDK languages Stainless never had** (Rust, Swift, Dart…) | Parity first. After v1, adding a target is extra work through the target contract ([F20](../02-spec/f20-target-contract.md)), not a rewrite. |
| **Non-OpenAPI inputs** (AsyncAPI, GraphQL, Protobuf) | Stainless was OpenAPI-only. Forge is exploring these. Revisit after v1. |
| **An LLM in the critical path** | Output must be deterministic ([P3](../01-principles/principles.md)). LLM assistance is an optional plugin, off by default ([D13](../06-decisions/decision-log.md)). |
| **Customer-specific features found in some Stainless SDKs** (workload identity, OpenTelemetry, Realtime, stream accumulators, Bedrock) | These were hand-written by the SDK owners, not generated ([raw 02](../99-method/raw/02-sdk-runtime-and-targets.md)). They survive migration as custom code ([F37](../02-spec/f37-custom-code-preservation.md)). |
| **Re-implementing Stainless's undocumented internals** | Only documented behaviour is a parity target ([D5](../06-decisions/decision-log.md)). Undocumented behaviour that a migration turns up is added deliberately, with evidence, never guessed. |



---

# Decisions

<!-- source: 06-decisions/build-vs-buy.md -->

## Build vs buy

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Before committing to build it, every existing alternative was checked against
what a migrating Stainless customer actually needs. Evidence: [raw 04](../99-method/raw/04-wind-down-and-prior-art.md).
Archive copies of each source are at `https://web.archive.org/web/2026*/<url>`.

**Outcome:** build standalone ([D8](decision-log.md)). Watch Forge and stainful. The gap is real, but
narrow enough that it should be re-checked before every phase.

---

### What a migrating Stainless customer needs

| # | Need | Why |
|---|---|---|
| N1 | Reads `stainless.yml` unchanged | The config fixes the public surface; translating it risks breaking users ([P1](../01-principles/principles.md)) |
| N2 | Every target they had | TypeScript, Python, Go, Java, Kotlin, Ruby, PHP, C#, plus Terraform, the CLI and the MCP server |
| N3 | Adopts existing repos and keeps custom code | `next` mixes generated and hand-written code ([P5](../01-principles/principles.md)) |
| N4 | Public-surface parity | Users see no breaking change ([P2](../01-principles/principles.md)) |
| N5 | Open source, self-hosted | They have just lost a hosted dependency ([P8](../01-principles/principles.md)) |
| N6 | Release and publish automation | Their release-please PRs and registry workflows must keep moving |

---

### The alternatives

| Tool | Licence / model | N1 `stainless.yml` | N2 targets | N3 repo adoption | N5 self-hosted | Notes |
|---|---|---|---|---|---|---|
| **Cloudflare Forge** | Apache-2.0, open source | **No** | CLI and docs today; TS, Python, Go, PHP, Rust and Terraform SDKs "upcoming" | Not described | Yes | Pluggable, chainable transformers; OpenAPI in, with AsyncAPI, GraphQL, Cap'n Proto and Protobuf planned. Early stage (2026-09-28) |
| **stainful** | MIT, open source | **Yes** | Python only (v0.4.0) | Not described | Yes (local) | About 90 stars, two contributors; README not read (UNCONFIRMED detail) |
| **Scalar** | Commercial, closed | **Yes** | Several; no Terraform | UNCONFIRMED | No | Its own write-up is the main source for the comparison columns; it sells a competing product |
| **Speakeasy** | Commercial | No (re-express by hand) | Many, including Terraform | UNCONFIRMED | No (generator is proprietary, UNCONFIRMED) | Named as an alternative by Scalar and WorkOS |
| **Fern** | Open core | No | Many | UNCONFIRMED | Partly | Described as now tied to Postman (competitor source) |
| **liblab** | Commercial | No | Many, including Terraform | UNCONFIRMED | No | Described as now tied to Postman (competitor source) |
| **APIMatic** | Commercial | No | Many | UNCONFIRMED | No | — |
| **WorkOS oagen** | Open source | No | You build them | No | Yes | A framework for building your own generator, not a turnkey tool |
| **OpenAPI Generator** | Apache-2.0 | No | 50+ | No | Yes | Output widely described as less idiomatic; no MCP output |

"UNCONFIRMED" means the claim was not verified against the vendor's own documentation on 2026-10-28.

---

### Why build standalone

1. **Nothing open source meets N1 and N2 together.** stainful meets N1 for one language. Forge meets N5,
   but not N1, and its SDKs are still upcoming.
2. **No tool found describes N3 (repo adoption).** For a customer with years of custom code, this is the
   hardest part of migrating, and it is where stainlex's design effort goes
   ([repo adoption](../04-migration/repo-adoption.md)).
3. **Building on Forge would subordinate the headline features to an upstream roadmap.** Forge's priority
   is Cloudflare's own API surface. Stainlex needs `stainless.yml` semantics, including editions,
   normalizer versions and union naming, to be first-class in the core rather than a plugin
   ([D8](decision-log.md)).
4. **Forking OpenAPI Generator would mean fighting P4.** Its output's lack of idiom is architectural (one
   template model stamped across languages), not something configuration can fix.

---

### Where we borrow rather than build

Building standalone does not mean writing everything from scratch. Mature open-source components are
reused wherever they are not the product:

| Need | Borrow | Licence |
|---|---|---|
| OpenAPI parsing and `$ref` bundling | `@apidevtools/json-schema-ref-parser` or `@redocly/openapi-core` | MIT |
| Swagger 2 → OpenAPI 3 | `swagger2openapi` | BSD-3 |
| Config validation | JSON Schema with Ajv | MIT |
| JSONPath for transforms | `jsonpath-plus`, the same library family Stainless's transform docs name | MIT |
| Mock server | Prism, per [D11](decision-log.md) | Apache-2.0 |
| Release PRs and changelogs | release-please, which existing Stainless repos already use | Apache-2.0 |
| Formatting | each language's canonical formatter | various |

Final choices are made in [stack decisions v2](../07-implementation/stack-decisions-v2.md).

---

### What would change this decision

- **stainful expands beyond Python** with repo adoption. In that case, consider contributing to it rather
  than competing with it.
- **Forge adds `stainless.yml` input and ships its SDKs.** In that case, consider making stainlex's
  config-to-SDK-model layer a Forge front end.
- **Anthropic open-sources the Stainless generator.** In that case, stainlex's purpose shrinks to the
  workflow and adoption tooling. Its wind-down announcement says nothing either way.

Re-check this page at the start of every [build phase](../05-roadmap/build-order.md).

---

### Phase 2 re-check (2026-11-10)

Recorded in [D102](decision-log-phase-2.md): **D8 stands, build standalone.** The page above is the 2026-10-28
text and is kept as written. Three of its rows were out of date, and the corrections are below. They are written
against the same needs, N1 to N6. A claim not checked against the vendor's own material is marked UNCONFIRMED.

#### Corrected and new rows

These rows replace the matching rows in the table above, for anyone reading the page today.

| Tool | Licence / model | N1 `stainless.yml` | N2 targets | N3 repo adoption | N5 self-hosted | Notes |
|---|---|---|---|---|---|---|
| **stainful** (corrected) | MIT, open source | **Yes** | Python and TypeScript (TypeScript added in v0.5, 2026-05-21; v0.6.0 on 2026-05-22 is the latest). Docs and MCP output too. No Go, Java or the rest | Not described; the README shows generating into a fresh `./sdk` folder, with no adoption flow | Yes (local) | The v1 row said "Python only (v0.4.0)", which is wrong. Dormant: the last commit is the day of v0.6.0, about 170 days before this check. About 90 stars. Its migration guide lists no gaps for config keys, which says nothing about repos |
| **Speakeasy** (corrected) | Generator open-sourced 2026-09-17 under AGPL-3.0. Output is AGPL-3.0-only, or commercial through a licence token. The CLI repo's licence is not stated by GitHub (UNCONFIRMED) | No (it reads its own `.speakeasy/gen.yaml`) | Many, including Terraform, the CLI and MCP | UNCONFIRMED (the README is silent) | Building from source is possible; normal use is the hosted CLI; free tier of 1 SDK and 50 methods, plus a trial and an enterprise tier (pricing as R3 records it, vendor-sourced) | The v1 row said the generator is proprietary, which is no longer true. **Reference-only watch item**: AGPL obligations rule out borrowing its code, so we read and never copy. Relevant to N5, but it fails N1 |
| **Cloudflare Forge** (corrected) | Apache-2.0, open source | **No** (no mention in the repo or the blog; a code search found nothing) | Output today: the Cloudflare CLI, docs and an MCP server target (commit 2026-11-05). The TypeScript, Rust, Python, Go, PHP and Terraform SDKs are still described as upcoming. One secondary source says a TypeScript SDK has shipped (UNCONFIRMED) | Not described | Yes | No semver releases, only rolling tags to 2026-11-10; the repo dates from 2026-09-21 |
| **Ferrule** (new) | Apache-2.0, open source | **Yes** | Python only | UNCONFIRMED (README not read in full) | Yes | A Python SDK built on Forge from OpenAPI plus `stainless.yml`, with a public-API diff against the last Stainless release. Created 2026-10-22, v0.1.0 on 2026-10-26, one star, one maintainer. It predates the v1 page but was missed. A third-party bridge, not part of Forge |

#### Acquisitions

- **Fern**: Postman acquired it (announced 2026-01-08). The repo is Apache-2.0 and still active. Open generators cover
  TypeScript, Python, Go, Java, Ruby, C# and PHP. Scalar says everything except TypeScript and Python is
  enterprise-only (competitor source); Swift and Rust are reported as coming (press). It does not read `stainless.yml` (assumed, UNCONFIRMED). SDK pricing is unpublished.
- **liblab**: Postman acquired it (announced 2025-11). Commercial and hosted. No generator releases found on GitHub;
  its org repos are MIT samples. Languages, licence detail and N3 are UNCONFIRMED.

The v1 rows' "tied to Postman (competitor source)" is now confirmed for Fern by Fern's own announcement and the
Business Wire release; for liblab it rests on a press announcement, so check Postman's own page before relying on it.

#### Notes on Scalar and APIMatic

- **Scalar**: imports `stainless.yml` as it stands, and most keys map. GA targets are TypeScript, Python, Go, Java,
  Kotlin, Ruby and a CLI; C#, PHP, Rust, Swift, Dart and C++ are experimental; there is no Terraform. The generator
  is closed, and only the docs and API client repo are MIT, so it fails N5. N3 is UNCONFIRMED. Hosted, with a free
  tier of 1 SDK and 25 endpoints, Pro at 150 a month (100 endpoints), Business at 600 a month (250) and a custom
  Enterprise tier (figures from Scalar, checked by them on 2026-09-26; competitor-sourced). Most
  of this comes from Scalar's own pages, which sell a competing product.
- **APIMatic**: commercial and hosted, with no open generator repo. Translation from `stainless.yml` is manual,
  through an assessment, so N1 fails. Its migration page claims custom code survives regeneration and offers a
  mapping of Stainless custom code, but documents no mechanism (UNCONFIRMED). Competitor-authored source.
  Pricing, as the page states it (competitor-sourced): Lite at 10 a month, Basic at 300 a month per language, and
  50% off the first year for Stainless customers.

#### Triggers: status on 2026-11-10

| Trigger | Status |
|---|---|
| stainful expands beyond Python, with repo adoption | **Partial, not met.** It gained TypeScript, but it is dormant, has two languages and no repo adoption. The "contribute rather than compete" clause needs N3, which is absent. Worth a reference-only look at its TypeScript emitter output |
| Forge adds `stainless.yml` input and ships its SDKs | **No.** No Stainless support anywhere; SDK targets still upcoming |
| Anthropic open-sources the Stainless generator | **No evidence.** The `stainless-api` GitHub org holds only release-please, prism, tsc-multi and Stainless's own API SDKs; no generator. The body of the "joining Anthropic" post could not be retrieved, so what it says about open source is UNCONFIRMED |
| **New, fourth:** a vendor ships a `stainless.yml` importer with repo adoption | **No.** Ferrule and stainful read the config but neither adopts repos; Scalar and APIMatic are hosted and closed. Nothing found since 2026-10-28 reads the config and targets orphaned customers. If it fires, reassess N1 to N3 against that vendor before building further |

Nothing open source meets N1, N2 and N3 together, so the standalone build stands. Re-check at the start of phase 3.

#### Sources

All retrieved 2026-11-10. Each archive link is `https://web.archive.org/web/2026*/<url>`; these are links only, and
their existence was not verified.

- https://github.com/cloudflare/forge ([archive](https://web.archive.org/web/2026*/https://github.com/cloudflare/forge))
- https://blog.cloudflare.com/forge-open-source-generation-pipeline/ ([archive](https://web.archive.org/web/2026*/https://blog.cloudflare.com/forge-open-source-generation-pipeline/))
- https://github.com/stainlu/stainful: README, changelog, migration guide, releases ([archive](https://web.archive.org/web/2026*/https://github.com/stainlu/stainful))
- https://github.com/shrijayan/ferrule ([archive](https://web.archive.org/web/2026*/https://github.com/shrijayan/ferrule))
- https://github.com/speakeasy-api/openapi-generation ([archive](https://web.archive.org/web/2026*/https://github.com/speakeasy-api/openapi-generation))
- https://github.com/speakeasy-api/speakeasy ([archive](https://web.archive.org/web/2026*/https://github.com/speakeasy-api/speakeasy))
- https://github.com/fern-api/fern ([archive](https://web.archive.org/web/2026*/https://github.com/fern-api/fern))
- https://buildwithfern.com/post/postman-acquires-fern ([archive](https://web.archive.org/web/2026*/https://buildwithfern.com/post/postman-acquires-fern))
- https://www.businesswire.com/news/home/20260107174767/en/Postman-Acquires-Fern-to-Help-Businesses-Deliver-World-Class-Developer-Experiences ([archive](https://web.archive.org/web/2026*/https://www.businesswire.com/news/home/20260107174767/en/Postman-Acquires-Fern-to-Help-Businesses-Deliver-World-Class-Developer-Experiences))
- https://github.com/scalar/scalar ([archive](https://web.archive.org/web/2026*/https://github.com/scalar/scalar))
- https://github.com/scalar/sdk-generator ([archive](https://web.archive.org/web/2026*/https://github.com/scalar/sdk-generator))
- https://scalar.com/resources/stainless-wind-down ([archive](https://web.archive.org/web/2026*/https://scalar.com/resources/stainless-wind-down))
- https://scalar.com/resources/compare/stainless, competitor-authored ([archive](https://web.archive.org/web/2026*/https://scalar.com/resources/compare/stainless))
- https://migrate-from-stainless.apimatic.io/, competitor-authored ([archive](https://web.archive.org/web/2026*/https://migrate-from-stainless.apimatic.io/))
- https://github.com/workos/oagen ([archive](https://web.archive.org/web/2026*/https://github.com/workos/oagen))
- https://workos.com/blog/stainless-alternatives, published 2026-05-27 ([archive](https://web.archive.org/web/2026*/https://workos.com/blog/stainless-alternatives))
- https://github.com/OpenAPITools/openapi-generator ([archive](https://web.archive.org/web/2026*/https://github.com/OpenAPITools/openapi-generator))
- https://github.com/stainless-api ([archive](https://web.archive.org/web/2026*/https://github.com/stainless-api))
- https://www.stainless.com/blog/announcing-the-stainless-sdk-generator ([archive](https://web.archive.org/web/2026*/https://www.stainless.com/blog/announcing-the-stainless-sdk-generator))
- https://thenewstack.io/anthropic-stainless-sdk-acquisition/ ([archive](https://web.archive.org/web/2026*/https://thenewstack.io/anthropic-stainless-sdk-acquisition/))
- https://thenewstack.io/cloudflare-forge-anthropic-stainless/ ([archive](https://web.archive.org/web/2026*/https://thenewstack.io/cloudflare-forge-anthropic-stainless/))

<!-- source: 06-decisions/decision-log.md -->

## Decision log

These are the decisions taken about **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. They are recorded so later readers know
each one was chosen on purpose, not fallen into by default. Each entry names who decided and which
features it drives.

D1–D8 were taken when the project was set up. D9–D18 answer open questions Q1–Q10, settled by
the user on 2026-10-28; [open questions](open-questions.md) keeps the trail of how each was resolved.

---

#### D1 — The project lives at `C:\AtoaWorkspace\stainlex`

Decided by the user on 2026-10-28. Stainlex sits next to Amethyst and follows the same wiki and tooling
conventions.

**Why.** It reuses a wiki structure, verification tooling and working conventions that have already been
proven. Stainlex itself contains no Atoa-specific code or configuration. It is an independent open-source
project that happens to be developed in this workspace.

---

#### D2 — The generator is written in TypeScript on Node

Decided by the user on 2026-10-28. This drives [architecture v2](../07-implementation/architecture-v2.md)
and [stack decisions v2](../07-implementation/stack-decisions-v2.md).

**Why.** TypeScript has the richest OpenAPI tooling: parsers, `$ref` bundlers and JSON-Schema validators.
It distributes through `npx` and npm with no separate binary build. It has the largest pool of likely
contributors. It also lets the Studio and the language server share one codebase with the pipeline, so
they can stay front ends with no logic of their own ([P8](../01-principles/principles.md)). Go and Rust
were considered. Both would give a single static binary, but each has a thinner OpenAPI and templating
ecosystem and a smaller contributor pool.

---

#### D3 — v1 SDK targets are TypeScript, Python and Go

Decided by the user on 2026-10-28. This drives [F21](../02-spec/f21-typescript.md),
[F22](../02-spec/f22-python.md), [F23](../02-spec/f23-go.md) and the [build order](../05-roadmap/build-order.md).

**Why.** These are the three SDKs most companies ship first, and the three that the most Stainless
customers have in production. The remaining languages (Java, Kotlin, Ruby, PHP and C#) come in phase 4.
The non-SDK targets (Terraform, CLI, MCP and SQL) come in phase 5. Until a target ships, its config keys
are still accepted. Enabling such a target raises a `Config/NotYetHonoured` Warning: the target is
skipped and the others build ([P1](../01-principles/principles.md), [F2](../02-spec/f02-config-file.md)).

---

#### D4 — v1 ships both the CLI and a self-hosted Studio

Decided by the user on 2026-10-28. This drives [F42](../02-spec/f42-stainlex-cli.md),
[F43](../02-spec/f43-studio.md) and [F44](../02-spec/f44-language-server.md).

**Why.** Many Stainless customers worked mainly in the Studio: they edited config with live diagnostics,
previewed the SDK shape and ran builds there. Offering only a CLI would make migration feel like a
downgrade. The Studio is self-hosted and calls the same pipeline the CLI does ([D7](#d7--self-hosted-only-no-telemetry)).

---

#### D5 — `stainlex.yml` accepts every documented `stainless.yml` key

Decided on 2026-10-28 and confirmed by the user's request for easy migration. This drives
[F2](../02-spec/f02-config-file.md), [F46](../02-spec/f46-stainless-migration.md) and
[compatibility mode](../04-migration/compatibility-mode.md).

**What it means.** An unchanged `stainless.yml` that uses only documented keys is a valid stainlex config.
Stainlex reads either filename. Any key stainlex adds is purely additive. No documented key is renamed,
and none changes meaning.

**Why.** The config holds the SDK's public surface: names, shapes, pagination and packaging. Any
translation step is a chance to change that surface by accident. A tool that reads the file natively
cannot mistranslate it ([P1](../01-principles/principles.md), [P2](../01-principles/principles.md)).

**The limit, stated plainly.** The bar is the keys that are *documented*, either in the public config
reference or in Stainless's machine JSON schema. The live schema (`app.stainless.com/config.schema.json`)
returned HTTP 522, but a Wayback capture dated 2026-05-17 was recovered
([raw 07](../99-method/raw/07-reference-research.md)), and the
[config reference](../03-stainless-reference/config-reference.md) was reconciled against it. Two gaps
remain, because the capture is five months older than the docs:

- Keys added after 2026-05-17 are covered only where the docs describe them.
- Keys the docs mention only in prose have no schema entry to check against.

Any key outside both sources raises a diagnostic rather than being silently ignored
([D16](#d16--the-2026-05-17-schema-capture-is-the-newest-stainless-schema-available)).

---

#### D6 — Every Stainless paid-tier feature is free

Decided on 2026-10-28; this follows from the project being open source. It drives
[P10](../01-principles/principles.md) and [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md).

**Why.** Stainlex has no hosted service to charge for. The features Stainless gated on price are OAuth
client credentials, webhooks, mock-server tests, breaking-change detection, generator pinning, removing
attribution, and unlimited endpoints and preview builds. Several of them, breaking-change detection above
all, are exactly what a migrating customer needs to prove nothing broke.

---

#### D7 — Self-hosted only, no telemetry

Decided on 2026-10-28, as an extension of the user's choice of a self-hosted Studio. It drives
[P8](../01-principles/principles.md) and the [non-goals](../05-roadmap/non-goals.md).

**What it means.** There is no stainlex SaaS, no account and no phone-home. Preview packages, the docs
site, the MCP server and release automation all run in the user's own CI and infrastructure.

**Why.** When Stainless's hosted service wound down, its customers lost the ability to regenerate their
SDKs ([why now](../00-orientation/why-now.md)). A tool built for those customers must never recreate that
dependency.

---

#### D8 — Built standalone, not on Cloudflare Forge

Decided by the user on 2026-10-28. This drives [build vs buy](build-vs-buy.md) and
[architecture v2](../07-implementation/architecture-v2.md).

**Why.** Forge (Apache-2.0, released 2026-09-28) is a pluggable transformer pipeline. When checked, it did
not read `stainless.yml`, its SDK generators were still listed as "upcoming", and it said nothing about
preserving custom code. Building on it would tie stainlex's headline features to an early-stage upstream
whose priorities are Cloudflare's own. Stainlex will instead be compared against Forge continuously. If
Forge matures, a Forge transformer that emits through stainlex's SDK model could be added later as an extra
front end; that is not a dependency.

---

#### D9 — The generator is licensed Apache-2.0

Decided by the user on 2026-10-28 (was Q1).

**Why.** It carries an explicit patent grant, which companies want before running a tool in CI. It
also matches Cloudflare Forge and the default licence of Stainless-generated SDKs. The licence of each
*generated* SDK stays the customer's choice, through `settings.license`
([F34](../02-spec/f34-readme-and-repo-scaffolding.md)).

---

#### D10 — "stainlex" stays a working title until a trademark search

Decided by the user on 2026-10-28 (was Q2).

**What it means.** The name is used internally. Before the first public release, a trademark search is
run and the public name is chosen. Compatibility is always described factually ("reads
`stainless.yml`"), never as an affiliation.

---

#### D11 — Generated tests use upstream Prism, behind a swappable interface

Decided by the user on 2026-10-28 (was Q3). This drives [F35](../02-spec/f35-tests-and-mock-server.md)
and the `IMockServer` port in [architecture v2](../07-implementation/architecture-v2.md).

**What it means.**
- The mock server is upstream Prism (`@stoplight/prism-cli`, Apache-2.0), started through
  `scripts/mock`.
- `settings.mock_server: steady` is accepted as an alias, with a Note diagnostic.
- If the conformance suite exposes fidelity gaps, a stainlex-native server can replace Prism behind the
  same interface.

---

#### D12 — Target writers are hybrid: typed code models plus static runtime files

Decided by the user on 2026-10-28 (was Q4). This drives
[F20](../02-spec/f20-target-contract.md)–[F33](../02-spec/f33-sql-target.md) and
[architecture v2](../07-implementation/architecture-v2.md).

**What it means.**
- Declarations (types, methods, imports) are built through a typed code model per language.
- The shared client core (retries, pagination, streaming…) is hand-written static runtime files per
  language.
- Every output is run through the language's canonical formatter.
- Java and Kotlin may share one JVM code model.

**Why.** Imports and naming are handled once, output is correct by construction, and the AST-aware merge
of custom code ([F37](../02-spec/f37-custom-code-preservation.md)) becomes possible.

---

#### D13 — LLM assistance is an optional plugin, off by default

Decided by the user on 2026-10-28 (was Q5). This drives [F9](../02-spec/f09-config-bootstrap.md),
[F38](../02-spec/f38-versioning-and-release.md), [F40](../02-spec/f40-preview-builds-and-ci.md) and the
`IAssistProvider` port.

**What it means.**
- `stainlex init` is deterministic and heuristic.
- Commit messages are computed from the SDK model diff by conventional-commit rules.
- A user may plug in their own LLM provider and key for drafting a first config or suggesting names.
  It is off by default and never runs in CI unless explicitly enabled.
- Nothing in the build depends on it, which keeps [P3](../01-principles/principles.md) and
  [P8](../01-principles/principles.md) intact.

---

#### D14 — The Studio stores its state in Postgres; git wins on import

Decided by the user on 2026-10-28 (was Q6). This overrides the git-backed recommendation. It drives
[F43](../02-spec/f43-studio.md) and [stack decisions v2](../07-implementation/stack-decisions-v2.md).

**What it means.**
- **Postgres is the Studio's primary store** for drafts, config branches, build history, users and
  permissions. Only Postgres is supported, so even single-user local use runs Postgres (a container is
  provided).
- **Git stays the source of truth for the config and spec.**
  - The Studio re-imports from git whenever the tracked branch moves: a pull, a merge, or a CLI or PR
    edit.
  - Studio edits are exported back as a commit or pull request.
  - When a Studio draft and a git change touch the same config, the Studio raises a conflict for a human
    to resolve. Neither side is ever silently overwritten.
- **Generation always runs through the same `core` pipeline as the CLI**
  ([P8](../01-principles/principles.md)). The database holds editing state, never generation logic.

**Why.** Multi-user editing, history and permissions are simpler on a database. Making git win on
import, and refusing silent overwrites, keeps the two-sources-of-truth risk contained.

---

#### D15 — Parity is measured on the public surface

Decided by the user on 2026-10-28 (was Q7). This drives
[output parity](../04-migration/output-parity.md), [F41](../02-spec/f41-breaking-change-detection.md)
and [F46](../02-spec/f46-stainless-migration.md).

**What it means.**
- The previous Stainless release's public-API tests must compile and pass against stainlex output.
- Byte parity is not a goal.
- Phase 2 measures whether matching the structure of commonly edited files (README sections, `src/lib`,
  `examples/`) reduces conflict PRs during adoption. That measurement informs target writer detail; it does not
  change the parity bar.

---

#### D16 — The 2026-05-17 schema capture is the newest Stainless schema available

Settled on 2026-10-28 (was Q8).

**Evidence.** The user approved inspecting the `stainless/vscode-stainless` extension on Open VSX. Its
metadata showed the newest build is v0.4.0, published 2026-04-06. That is older than the Wayback schema
capture (2026-05-17), so the extension cannot hold a newer schema, and it was not downloaded.

**Consequence.**
- [D5](#d5--stainlexyml-accepts-every-documented-stainlessyml-key) stands as worded: the bar is the
  config reference plus the 2026-05-17 capture.
- Keys added after that date, or mentioned only in prose, are to be found through real customer configs
  (shared with permission). Until then they raise `Config/UndocumentedKey`.

---

#### D17 — Where Stainless SDKs disagreed, reproduce them; uniformity is an opt-in edition

Decided by the user on 2026-10-28 (was Q9). This drives [F20](../02-spec/f20-target-contract.md).

**What it means.**
- **Under every Stainless-defined edition, each target reproduces Stainless's behaviour**, including
  per-language quirks:
  - Ruby does not retry 409.
  - Go has no default timeout.
  - PHP does not enforce its timeout.
  - Kotlin's async client lacks streaming.
- **A stainlex-defined target edition opts that target into the uniform target contract.**
- **Plain bugs are fixed in every edition.**
- **Idiomatic shape differences are allowed.**
- **C# retries timeouts**, following the contract and the Anthropic C# SDK.

---

#### D18 — The provisional behaviours and names are confirmed; an unknown target name is an Error

Decided by the user on 2026-10-28 (was Q10). Every choice below is confirmed as written.

| Area | Choice | Page |
|---|---|---|
| Auth | Raise an auth error before sending when no security alternative can be satisfied. Pick the first satisfiable alternative. Refresh OAuth tokens 30 s before expiry, sharing one in-flight fetch. Retry once after a 401 with a fresh token. Authenticate the token request with HTTP Basic. | [F11](../02-spec/f11-authentication.md) |
| Retries | Honour `Retry-After: 0`. Go keeps no default timeout. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| Pagination | A method named plain `list` is auto-matched. `fake_page` is treated as a single page. Offset and page-number paging follow the stated stop rules. | [F13](../02-spec/f13-pagination.md) |
| Streaming | Events that match no handler are skipped. A missing `on_event` acts as one fallthrough-yield handler. JSONL uses only data-prefix and fallthrough matching. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| Uploads | The fallback filename is `upload` with type `application/octet-stream`. Nested multipart objects are JSON-encoded. | [F15](../02-spec/f15-file-uploads.md) |
| Config | An unknown key is a `Config/UndocumentedKey` Warning. `Config/NotYetHonoured` has three tiers. | [F2](../02-spec/f02-config-file.md) |
| Diagnostics | A list-form ignore needs a reason. Fatal diagnostics cannot be suppressed. An ignore that no longer matches anything is reported. | [F4](../02-spec/f04-diagnostics.md) |
| Headers | `omit_stainless_headers` defaults to `false`. Header names stay `X-Stainless-*`. | [F18](../02-spec/f18-escape-hatches.md) |
| Names | The 17 stainlex diagnostic codes. `.stainlex/workspace.json`, `generator_version`, `stainlex.init.yml`, `stainlex schema`, `stainlex spec --transformed`, and the generated-commit trailer name. | [F4](../02-spec/f04-diagnostics.md), [F2](../02-spec/f02-config-file.md), [F3](../02-spec/f03-editions.md), [F9](../02-spec/f09-config-bootstrap.md), [F37](../02-spec/f37-custom-code-preservation.md), [F42](../02-spec/f42-stainlex-cli.md) |
| Stack | The Studio is built with Vue 3 and Vite (S6). | [stack decisions v2](../07-implementation/stack-decisions-v2.md) |

**Changed from the proposal.** An **unknown target name** under `targets` raises `Config/UndocumentedKey`
as an **Error**, not a Warning. Otherwise a typo such as `typscript` would silently drop an SDK from the
build ([P6](../01-principles/principles.md)). Unknown keys *inside* a known target remain Warnings.

---

**Later decisions** — D19 onward, taken while planning and executing phase 1, continue in
[decision log — phase 1](decision-log-phase-1.md).

<!-- source: 06-decisions/open-questions.md -->

## Open questions

This page tracks the open questions about **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. All ten questions raised while writing
the specification were answered by the user on 2026-10-28. Each answer is recorded as a decision, D9–D18,
in [the decision log](decision-log.md). The questions M1 opened were answered on 2026-10-31 as D29–D42.
Nineteen questions about Stainless's own behaviour, Q11–Q29, were researched on 2026-11-02 and closed below,
each with its outcome.

This page is kept so the trail stays legible. Every question was flagged rather than assumed, and each
one carried a recommendation before it was answered.

---

### How the ten were resolved

| Was | Question | Resolved as |
|---|---|---|
| Q1 | Which licence? | **[D9](decision-log.md)**: Apache-2.0, as recommended |
| Q2 | Is the name "stainlex" safe? | **[D10](decision-log.md)**: it stays a working title; a trademark search is run before the first public release |
| Q3 | Which mock server do generated tests use? | **[D11](decision-log.md)**: upstream Prism behind `scripts/mock`, swappable; `steady` is accepted as an alias |
| Q4 | Templates or AST builders? | **[D12](decision-log.md)**: a hybrid of typed code models for declarations, static runtime files and canonical formatters |
| Q5 | Should any feature use an LLM? | **[D13](decision-log.md)**: an optional plugin, off by default; nothing in the build depends on it |
| Q6 | Where does the Studio keep its state? | **[D14](decision-log.md)**: **Postgres**, overriding the git-backed recommendation; git wins on import, and divergence raises a conflict |
| Q7 | Byte parity or public-surface parity? | **[D15](decision-log.md)**: public-surface parity |
| Q8 | How do we confirm the complete config schema? | **[D16](decision-log.md)**: the 2026-05-17 Wayback capture is the newest available, since the Open VSX extension (v0.4.0, 2026-04-06) is older |
| Q9 | Where Stainless SDKs disagreed, which behaviour wins? | **[D17](decision-log.md)**: reproduce Stainless under its editions, with uniformity through an opt-in stainlex edition; C# retries timeouts |
| Q10 | Provisional behaviours and names | **[D18](decision-log.md)**: all confirmed, except that an unknown target name became an **Error** |

---

### What these unblocked

- **The phase 1 implementation plan.** Emit technique (D12), mock server (D11) and the LLM boundary
  (D13) were the last design inputs it needed ([build order](../05-roadmap/build-order.md)).
- **The phase 3 Studio design.** It is now specified against Postgres with git winning on import
  ([F43](../02-spec/f43-studio.md)).
- **The public launch checklist.** It gains a trademark search before anything is published (D10).

New questions go on this page as `Q32` onwards, each with a recommendation, and move to the decision log
once they are answered.

---

### How the M1 questions were resolved

The [M1 design](../07-implementation/phase-1/m1-design-v1.md) (§9) found these items open in the wiki
or in the M0 rulings. The user answered them on 2026-10-31
([decision log, phase 1](decision-log-phase-1.md)).

| Was open in | Question | Resolved as |
|---|---|---|
| M1 scope | Does M1 make a real API build, and which later owners does that pull in? | **D29, D30, D41**: the Atoa SDK builds with all 41 operations; the TypeScript owners its criteria need come forward from M2 |
| D19, F23, F29, F45 | How are criteria needing Go, Terraform, docs or code samples proven before those targets ship? | **D31**: at the SDK-model level, re-checked on output later |
| F2 acceptance 1 | Where does a real customer `stainless.yml` come from? | **D32**: public GitHub repositories, licence permitting, plus a synthetic every-key config |
| F5 (S12) | Where do the worked transform examples come from? | **D33**: archive.org captures, paraphrased into fixtures |
| F3, G49 | Is normalizer `v2` refused or built? | **D34**: built, with a Warning that undocumented differences may remain |
| F1, F42, R26 | May any command fetch a remote `$ref`? | **D35**: only with `--allow-remote-refs`, HTTPS only, verified and cached per run |
| F42, G35 | Is there a default output path? | **D36**: no; a target without `output_path` is refused (exit `2`) |
| F37, G41 | Does the output-folder rule relax in M1? | **D37**: no, it stays strict until F37 |
| Every page | What happens where Stainless behaviour is UNCONFIRMED? | **D38**: research archive.org, else take the closest documented behaviour, label it UNCONFIRMED and record a ruling |
| F4, phase 1 plan §4 | Is `fail_on` a config key? | **D39**: no, a CLI flag only |
| M1 process | How is M1 executed? | **D40**: approved plans, then reviewed tasks committed on a local branch |
| F7 | Must `v1` reproduce Stainless's bugs? | **D42**: yes, with a Warning wherever a `v1` bug changes the output |

---

### Researched: Stainless behaviour under D38 (Q11–Q29)

M1a needed answers to these questions before any source gave them. Under
[D38](decision-log-phase-1.md), each one shipped the closest documented behaviour as a fallback. The
fallback was labelled UNCONFIRMED and recorded as a ruling, with its cost if wrong. Rulings M*n* are in
`.superpowers/sdd/m1a-model-plan-v1/progress.md`.

[M1b proof plan Task 25](../07-implementation/phase-1/m1b-proof-plan-v1.md) researched all of them on
2026-11-02. Q11–Q15 were the open questions. Q16–Q29 are its rows 6–19, recorded here so that each one
is closed the same way.

- **Evidence.** The raw notes and every dead end are in
  [raw evidence 09](../99-method/raw/09-m1b-research.md). The TypeScript shapes are in
  [TypeScript output observed](../03-stainless-reference/typescript-output-observed.md).
- **Outcomes.** Each question has one of three outcomes:
  - **confirmed:** a primary source (the docs, or an SDK compared against the exact spec or config) pins
    both what the behaviour means and its TypeScript form;
  - **partly:** what it means is documented, but its TypeScript form was not seen, or was seen only
    against a nearby spec;
  - **unconfirmed:** the fallback is kept.
- **Follow-ups.** Each follow-up named here runs in the owning M1b task. The plans' errata list them.

| Q | Question | Outcome | Rulings | Follow-up |
|---|---|---|---|---|
| Q11 | The four normalizer differences no source pins; the kind of v1 union merging | **Unconfirmed: fallback kept** (v1 = v2 for all four). The editions entry names the fixes without output. Turbopuffer's adoption diffs bundle a config change, so they cannot isolate a kind | M75 stands | none (27-R3 inactive) |
| Q12 | A `default`-only response; a schemaless JSON response | **Partly.** A **DELETE** whose JSON success response has no schema is written `APIPromise<void>` with `Accept: */*`. The evidence is two Cloudflare DELETEs, checked against a nearby spec. For every other verb a schemaless response is UNCONFIRMED, so it stays `unknown` with `Schema/TypeMissing`. Default-only is unconfirmed, so `Response/OnlyDefaultResponse` stays | the task 23 schemaless fallback is superseded for DELETE only and stands for every other verb (UNCONFIRMED); the default-only fallback stands | **40-R2** (schemaless DELETE only) |
| Q13 | Inferred names, `standalone_api`, `use_namespace_in_type_names`, JMESPath values | **Partly.** Confirmed: when the key is absent TypeScript drops ancestor prefixes (M15); an array item is named for its property's singular; numbering is 0-based (`UnionVariant0`, M7); variant titles are PascalCased (`CustomerPoBox`, M8). Superseded: a model covers only `$ref`s to its schema, and structural copies need `deduplicate` (M14); an array response's inline item is `<Response>Item` (M30, in part); `standalone_api` keeps the resource's own name in TypeScript (Isaacus `UniversalCreateParams`), so the fallback that drops it is wrong. JMESPath is a valid value, but stainlex reads it as a bare name. M16, M17 and M32 are not documented | M7, M8, M15 confirmed; M14 superseded; M30 superseded in part; M10 (no source gives the discriminator-value order), M16, M17, M32, M33 stand; M18 stands, but no source documents a plain-string `custom_casings` value (only initialism, casing or singular/plural objects), so it honours an undocumented shape | **33-R3** |
| Q14 | Where `x-stainless-naming` may stand, and its precedence | **Partly.** Documented on schemas and property schemas, and used by Anthropic on inline variants and array items. No source places it on an operation. Precedence against `custom_casings` is unconfirmed, so "config wins" stays | M76 partly superseded (operation placement) | **33-R1** (narrow the scope; precedence unchanged) |
| Q15 | `custom: true`, `suggest_all_potential_models`, `Endpoint/NotSpecified`, `x-stainless-auth` | **Partly.** `custom: true` uses `customer_code` content in place of the generated resource; recorded for [F37](../02-spec/f37-custom-code-preservation.md). `settings.suggest_all_potential_models` suggests every potential model. `NotSpecified` (Error) and `IsIgnored` (Note) share one trigger, and what decides between them is unconfirmed. `x-stainless-auth` belongs on `components.securitySchemes`, and the config's `security_schemes` overrides it, so config wins | M56 (config wins) confirmed; M46 stands | **36-R2**; 40-R3 and 42-R1 (spec reading) inactive |
| Q16 | One `skip`/`only` rule (review §2.4) | **Confirmed as documented:** when both are set, `skip` wins, and `Unsupported/SkipAndOnly` [W] is raised. The docs state no scope. D47 applies the rule everywhere | D47 confirmed as documented; its scope is D47's own | none (35-R1 inactive) |
| Q17 | Does `custom_casings.snake` reach file names (review §2.7)? | **Unconfirmed: fallback kept.** Isaacus's `snake: v1` matches the likely default, so it cannot tell | — | none (31-R1 inactive). Recommendation: check a corpus config whose `snake` on a multi-word term differs from the default |
| Q18 | Enum and union TypeScript rendering; the `(string & {})` trigger; inline object variants | **Partly.** A plain `enum` gives literals with no widening. A string beside `const`s gives the literals plus `(string & {})`, written last in Anthropic's `Model` although the string came first in the spec. Inline object variants are declared as `<Parent>.<Variant>` namespace members (openai-node `Custom.Text`). Variant names derived from titles are unconfirmed | the M30 "objects in unions stay inline" part is superseded | **27-R2**; 27-R1 inactive (match Anthropic's last-position widening in the T27 expectations) |
| Q19 | An index signature beside properties | **Partly.** `additionalProperties: true` beside properties gives `[k: string]: unknown`. The one typed case seen (`{type: object}`) reads as `unknown` anyway, so a typed index that a property breaks was not tested | the T30 widening fallback stands | none (30-R1 inactive) |
| Q20 | The array suffix (M55); `force_params_generation` in TypeScript | **Partly.** The suffix names an array's item as its singular plus `Item` (Cloudflare `Request.RequestItem`; the spec side is a third-party copy). `force_params_generation` forces an unused param class, but its TypeScript form was not seen | M55 superseded | **33-R2**; 36-R1 inactive |
| Q21 | Mixed-location params; query + body; whole bodies; `x-stainless-param: false` | **Partly.** Confirmed: `const { include, ...body } = params`, sent as `query: { include }, body`; with two path parameters, the last is positional. Superseded: `x-stainless-param` on a parameter (through its schema) renames the argument (Anthropic `betas`). Whole non-object bodies and `false` were not seen | M24 superseded; M48 stands | **40-R1** (the parameter placement); 37-R1 inactive |
| Q22 | Does Stainless read `style`/`explode`? | **Unconfirmed: fallback kept.** No source mentions them. Query encoding is described only by `query_settings`, and the bracket diagnostics key on a `[]` in the parameter name | — | none (38-R1 inactive) |
| Q23 | The TypeScript type of `x-stainless-empty-object` | **Partly** (Cloudflare, compared against a nearby spec, extension checked). A named empty interface (`export interface Everyone {}`) in both the response type and the `…Param` type, not `Record<string, never>` | the T39 fallback is superseded | **39-R1** |
| Q24 | Auth: an `apiKey` in the query; the header order of several schemes | **Partly.** `in: query` is documented, but no TypeScript output was found. Anthropic merges the API-key header first, then the bearer token; the rule behind the order is unconfirmed. Inputs for T42: per-endpoint security is the default from edition 2026-01-30, and openai-node passes a `__security` marker on each request | the T42 fallbacks stand | none (42-R1 inactive) |
| Q25 | Page classes; is plain `list` auto-paginated? | **Partly.** A page class is the PascalCased scheme `name` (the Knock config against knock-node). The pagination guide names only `list_`, but the config reference matches every method, and real configs opt plain `list` out with `paginated: false`, so `list` is matched | the T43 fallback stands | none (43-R1 inactive) |
| Q26 | Does the default initialism set upper-case `PDF`? | **Confirmed: no.** The documented default set has no `pdf` | D53 applies as planned | T45 derives `custom_casings` |
| Q27 | The benchmark spec's licence | **Confirmed.** `cloudflare/api-schemas` is BSD-3-Clause, so it is usable with its copyright notice kept | — | T47 uses Cloudflare's spec |
| Q28 | `allOf` composition in TypeScript: `extends` or `&` | **Partly.** A model entry is composed with `extends` (the requirements page; openai-node `ResponseFunctionToolCallItem extends ResponseFunctionToolCall`). With no model entry, the parts are flattened into one object. No `&` was observed | the T28 fallback stands | none (28-R1 inactive) |
| Q29 | `param_model` in TypeScript | **Partly.** Documented as generating conversion utilities from the response model to its param model. No TypeScript use was found, and the Anthropic SDK has no such helper | the T29 fallback stands | none (29-R1 inactive) |
| Q30 | Plural initialisms in union variant titles | **Open.** The editions reference shows one example, the title `CustomerPOBox` written `CustomerPoBox`, so a capital run before a lower-case letter splits. No source shows a title with a plural initialism (`URLs`, `APIs`, `iOS`, `Card3DS`) | stainlex writes `UrLs`, `ApIs`, `IOs`, `Card3Ds` (`ModelNamingService.resolveTitleName`, pinned by a test; UNCONFIRMED, D38) | a variant member named differently from Stainless; fixable with `x-stainless-variantName` |
| Q31 | Do a params model's own fields map their models to params models? | **Open.** No source shows how Stainless writes the fields of a `param_model` target. A model-typed field of a params model (`CardParam.holder`) may name the model its schema names, or that model's own params model | stainlex writes a declared model as its spec authors it, in every position, so `CardParam.holder` is `Person` even when `Person` has a params model; only a reference a request position names is swapped (`TypePositionService`; UNCONFIRMED, D38; pinned by a test) | a request field typed by a params model's own field that Stainless writes differently; fixable by swapping inside params models |
| Q32 | How does Stainless write an index signature that a property or a composed base's index breaks? | **Open.** `additionalProperties: true` beside properties gives `[k: string]: unknown` (Q19, confirmed). No source shows a typed index that a property, an inherited property or a composed model's own index does not fit | stainlex widens the signature to `T` plus each uncovered property type of the object and of the models it composes, plus `null` for a nullable member and `undefined` for an optional one, so the declarations compile for a plain-`strict` consumer too; a property or extras no widening fits under a composed model's index (an optional child property under a base index without `undefined`, an integer beside string extras) is listed as `indexSignatureConflict`, owner F21 (M2), and so is extras beside a `oneOf` part (`IndexSignatureService`; UNCONFIRMED, D38; pinned by tests). N1 for M2: member types compare as written, so an enum literal against a `string` index is over-refused | an index signature Stainless writes narrower, wider or differently; fixable by changing the widening or the refusal |
| Q33 | How does Stainless write a declared model whose schema is another declared model? | **Resolved 2026-11-05 ([D56](decision-log-phase-1.md)): the user keeps `type OnlyCard = Card`; no Stainless source confirms it, so it stays UNCONFIRMED.** Earlier text: the user was to choose the lone-`allOf` form. A lone `allOf` part or an `anyOf` of a declared model and `null` collapses to that model. No source shows Stainless's output for such a model. For an alias: the published Anthropic SDK writes a config alias model as a type alias (`export type MessageStreamEvent = RawMessageStreamEvent`), and only an alias can carry `\| null`. Against it, for the lone `allOf`: an `allOf` with a model entry is observed as `interface X extends Model { … }` ([TypeScript output observed](../03-stainless-reference/typescript-output-observed.md), the `allOf` row; Q28), which makes `interface OnlyCard extends Card {}` at least as well supported | stainlex writes `export type OnlyCard = Card` and `export type PrimaryCard = Card \| null` (`TypeDeclarationService.isTypeAliasType`; UNCONFIRMED, D38; pinned by a test). Until M1b task 48 it was refused as `nonObjectModel`. `anyOf [Card, null]` stays `Card \| null` whatever is chosen. Two models whose aliases lead back to each other are refused as `aliasCycle` | a model Stainless writes as an interface that `extends` the model, or inlines; fixable in `TypeDeclarationService` |

**Recording the supersessions.** The superseded rulings, M14, M24, M30 in part, M55 and M76 in part,
plus the task 23 and T39 fallbacks, are recorded here. The controller records them in the progress ledger,
which this research did not edit.

**At the M1b close (2026-11-04, task 48).** M1b closed no further question. The follow-ups Q11–Q29
named ran in their owning tasks: 27-R2 (task 27), 33-R1, 33-R2 and 33-R3 (task 33), 36-R2 (task 36),
39-R1 (task 39), 40-R1 and 40-R2 (task 40). Q30–Q32 stay open: no M1b task found a source for them.
Task 48 added Q33.

**Q33 resolved (2026-11-05).** The user kept `type OnlyCard = Card` for the lone-`allOf` form
([D56](decision-log-phase-1.md)). Q30–Q32 stay open.



---

# Glossary

<!-- source: 00-orientation/glossary.md -->

## Glossary

These are the terms used throughout the stainlex wiki. Stainlex is an open-source SDK generator with the
full functionality of Stainless and native `stainless.yml` migration. Each term means exactly what is
written here, nothing looser. Where stainlex keeps a Stainless term unchanged, which it does whenever it
can ([P1](../01-principles/principles.md)), the definition says so.

---

### Inputs

**`stainless.yml`** — The config file Stainless customers maintained alongside their OpenAPI spec. It
records the SDK structure (resources, methods, models), client options, pagination, streaming, README
examples, targets and publishing. Full key list: [config reference](../03-stainless-reference/config-reference.md).

**`stainlex.yml`** — Stainlex's config file. It is a superset of the *documented* `stainless.yml` keys, so
an unchanged `stainless.yml` is a valid `stainlex.yml` ([D5](../06-decisions/decision-log.md)). Stainlex
reads either filename.

**Workspace file** — `.stainless/workspace.json` (Stainless) or `.stainlex/workspace.json` (a stainlex addition; both are read). It points the
CLI and language server at the spec, the config and each target's output path.

**Edition** — A dated opt-in to breaking changes in generator defaults. There are two kinds. The
**top-level edition** (`edition: 2026-01-30`) governs config interpretation. A **target edition**
(`edition: typescript.2025-10-10` inside `targets.typescript`) governs one target writer. The two do not cascade.
A missing edition means the oldest. See [F3](../02-spec/f03-editions.md).

**`x-stainless-*` extension** — A vendor extension placed inside the OpenAPI spec rather than the config,
for example `x-stainless-naming` or `x-stainless-pagination-property`. Catalogue:
[OpenAPI extensions](../03-stainless-reference/openapi-extensions.md). See [F8](../02-spec/f08-openapi-extensions.md).

**Transform** — An ordered edit to the OpenAPI spec, declared in `openapi.transforms`, that runs before
generation. The commands are update, append, merge, remove, copy and move. See [F5](../02-spec/f05-openapi-transforms.md).

### SDK structure

**Resource** — A named group of methods and models, such as `client.accounts`. Resources nest through
`subresources` (`client.accounts.cards`). See [F6](../02-spec/f06-resources-and-methods.md).

**`$client`** — The reserved resource whose methods sit directly on the client, such as `client.health()`.

**`$shared`** — The reserved resource that holds only models used across resources.

**Method** — One SDK call bound to one endpoint (`get /accounts/{id}`). Its `type` is `http` (the default),
`websocket`, `webhook_unwrap` or `alias`.

**Model** — A named type generated from a schema. Declaring a model controls its name and stops it being
inlined or duplicated. See [F7](../02-spec/f07-models-and-naming.md).

**Client option** (**opt**) — A constructor argument declared in `client_settings.opts`, such as `api_key`.
An opt can read an environment variable, feed an auth scheme, or be sent as a header, query, body or path
parameter. See [F10](../02-spec/f10-client-and-environments.md).

**Environment** — A named base URL. The first one listed is the default. See [F10](../02-spec/f10-client-and-environments.md).

**Pagination scheme** — A named page shape (`offset`, `cursor`, `cursor_id`, `cursor_url`, `page_number`,
`fake_page`). It maps request and response fields to **purposes** (`items`, `next_cursor_param`, …) so the
SDK can auto-iterate. See [F13](../02-spec/f13-pagination.md).

**Streaming handler** — One rule in `streaming.on_event`. It matches an SSE event and decides what to do:
`yield`, `done`, `error`, `break` or `continue`. See [F14](../02-spec/f14-streaming-and-websockets.md).

**Webhook unwrap** — A generated method that verifies a webhook's signature, using the Standard Webhooks
HMAC scheme, and parses the payload into a typed event union. See [F17](../02-spec/f17-webhooks.md).

**Escape hatch** — Any SDK facility that reaches beyond the typed surface: raw responses, undocumented
endpoints, extra parameters, a custom HTTP client. See [F18](../02-spec/f18-escape-hatches.md).

**Public surface** — Everything an SDK user's code can name or depend on: exported types, methods,
parameter shapes, error classes, and runtime behaviour. Parity and breaking changes are measured against
it ([P2](../01-principles/principles.md)).

### Generator

**SDK model** — The language-neutral model of the whole SDK. It is built once per run from the
normalised spec and the config, and every target writer reads it. Architecture v1 called it the *IR*
(intermediate representation); the plain-word name is [D20](../06-decisions/decision-log-phase-1.md). See
[architecture v2](../07-implementation/architecture-v2.md).

**Normalizer** — The pipeline stage that names, deduplicates and shares schemas. Stainless had two
versions: v1, and v2 from edition `2026-05-06`.

**Target** — One output kind enabled under `targets`. It can be an SDK language (`typescript`, `python`,
`go`, `java`, `kotlin`, `ruby`, `php`, `csharp`) or a non-SDK output (`terraform`, `cli`, `openapi`, `sql`).
The MCP server is an option of the TypeScript target rather than a target of its own.

**Target writer** — The stainlex component that implements one target, turning the SDK model into source files.

**Target contract** — The runtime behaviours every SDK target writer must implement identically
([P7](../01-principles/principles.md), [F20](../02-spec/f20-target-contract.md)).

**Conformance suite** — The shared, language-neutral test scenarios run against every SDK target's output
to prove it meets the target contract.

**Diagnostic** — A coded finding (such as `Endpoint/NotConfigured`) with a severity: **Fatal** stops the
build, then **Error**, **Warning** and **Note** in decreasing order. Stainlex adds 17 codes of its own
(`Config/*`, `Migration/*`, `Adoption/*`, `Parity/*`), listed in [F4](../02-spec/f04-diagnostics.md).

**Mock server** — An HTTP server generated from the spec that the generated tests run against. Stainless
used a Prism fork, and later its own server called Steady. See [F35](../02-spec/f35-tests-and-mock-server.md).

### Repositories and workflow

**Staging repo** — A Stainless-owned copy of each SDK in the `stainless-sdks` org. It goes away with the
hosted service. Stainlex has no equivalent ([P8](../01-principles/principles.md)).

**Production repo** — The customer-owned SDK repository that packages are published from.

**`generated` branch** — Pure generator output. Never edited by hand.

**Integrated branch** — The branch that combines generated code with custom code. It is `next` once a
production repo exists, and `main` before that.

**Custom code** — Any hand-written change on the integrated branch. By definition it equals
`git diff generated..next`. See [F37](../02-spec/f37-custom-code-preservation.md).

**Conflict PR** — A pull request opened when a new generated commit cannot be merged into the integrated
branch automatically. Further integration pauses until it is resolved.

**rerere** — Git's "reuse recorded resolution". Stainlex uses it to replay conflict resolutions when
config branches merge.

**`keep_files`** — A per-target list of paths that regeneration must never delete or overwrite.

**Codegen bot** — The identity that commits generated code and opens PRs. For Stainless this was
`stainless-app[bot]`; for stainlex it is whatever identity the user's own CI runs as.

**Config branch** — A branch of the config and spec, such as `preview/<ref>`, built in isolation to
produce preview packages without touching `main`. See [F40](../02-spec/f40-preview-builds-and-ci.md).

**Preview build** — A build of a config branch or a spec pull request. It produces installable packages
and an SDK diff, and posts a PR comment. See [F40](../02-spec/f40-preview-builds-and-ci.md).

**Release PR** — A pull request kept open against the release branch, titled `release: X.Y.Z`. Its version
and changelog are computed from Conventional Commits, and merging it publishes. See
[F38](../02-spec/f38-versioning-and-release.md).

**Breaking-change detection** — Compiling the previous SDK's public-API tests against the new output to
find changes that would break users. See [F41](../02-spec/f41-breaking-change-detection.md).

**`.stats.yml`** — A small file in every generated repo recording `configured_endpoints`,
`openapi_spec_url`, `openapi_spec_hash` and `config_hash`.

### Platform

**Studio** — Stainless's web editor for config, spec, SDK preview and builds. Stainlex ships a
self-hosted Studio in v1 ([D4](../06-decisions/decision-log.md), [F43](../02-spec/f43-studio.md)).

**Language server** — The LSP server that provides diagnostics, completion and go-to-definition between
config and spec inside an editor. See [F44](../02-spec/f44-language-server.md).

**SDKJSON** — A machine-readable description of every SDK's public surface, used to build the API
reference on a docs site. See [F45](../02-spec/f45-docs-site.md).

**Code samples** — Per-language usage snippets written back into the OpenAPI spec (for example
`x-codeSamples`) so third-party docs tools can show them. See [F36](../02-spec/f36-code-samples.md).

### More SDK and generator terms

**Per-endpoint security** — The SDK sends only the auth schemes that the operation's own `security`
allows. It is the default from top-level edition `2026-01-30` and can be switched off with
`settings.per_endpoint_security: false`. See [F11](../02-spec/f11-authentication.md).

**Platform headers** — The `X-Stainless-*` headers every SDK sends. They report the environment (language,
package version, OS, arch, runtime and its version) and each attempt (retry count, timeout).
`client_settings.omit_stainless_headers` removes them. See [F18](../02-spec/f18-escape-hatches.md).

**Server-directed delay** — A retry delay taken from the `retry-after-ms` or `retry-after` response header
rather than computed by backoff. It is honoured up to 60 s. See [F12](../02-spec/f12-retries-timeouts-idempotency.md).

**Unverified webhook variant** — A `webhook_unwrap` method with no `webhook_key_opt`. It parses the payload
without checking the signature. See [F17](../02-spec/f17-webhooks.md).

**Strict / lenient response validation** — Lenient is the default: a response that does not match the
spec surfaces only when the mismatched field is read. Strict is opt-in and validates the whole response
eagerly. See [F19](../02-spec/f19-serialisation-and-presence.md).

**Endpoint accounting** — The rule that every spec operation is in exactly one state: configured
(mapped to a method), deliberately excluded (`unspecified_endpoints`), or not configured (a diagnostic).
See [F6](../02-spec/f06-resources-and-methods.md).

**Edition registry** — The single table in stainlex that maps each edition to the behaviour switches it
flips and the opt-out key for each. See [F3](../02-spec/f03-editions.md).

**Per-language exception** — A documented case where one target keeps Stainless's divergent behaviour so
that its public surface stays at parity, for example Go having no default timeout. The
[target contract](../02-spec/f20-target-contract.md) keeps one register of these.

**Decorated spec** (also *documented spec*) — The OpenAPI spec with SDK code samples injected
(`x-codeSamples`, `x-readme.samples-languages` or `x-stainless-snippets`) for third-party docs tools. See
[F32](../02-spec/f32-openapi-target.md).

**Config repo** — Stainless's own git repository of every config and spec change made through Studio
builds. In stainlex, the user's own config and spec repository fills this role
([D14](../06-decisions/decision-log.md)).

**Trusted publishing** (OIDC) — Publishing to npm, PyPI or JSR with a short-lived GitHub Actions OIDC
token instead of a stored secret. See [F39](../02-spec/f39-publishing.md).

**MCPB** — A one-click MCP server bundle attached to each release. See [F31](../02-spec/f31-mcp-server.md).

**Behaviour vs shape** — *Behaviour* is runtime behaviour observable on the wire, which the target
contract requires to be identical in every language. *Shape* is the idiomatic API surface, which
legitimately varies by language. See [F20](../02-spec/f20-target-contract.md).

**Stainless-defined edition / stainlex-defined target edition** — A *Stainless-defined edition* is an
edition string Stainless itself published. Under those editions, stainlex reproduces Stainless's behaviour
exactly. A *stainlex-defined target edition* is a later edition, introduced by stainlex, that switches a
target to the full target-contract behaviour. Proposed in [F20](../02-spec/f20-target-contract.md).

**Declared divergence** — A documented Stainless runtime behaviour that differs from the target contract,
such as Ruby not retrying 409. The conformance suite accepts it for one target, under that target's
Stainless-defined editions only.

**Scripted server** — The deterministic HTTP server used by the conformance suite. It replays scripted
responses, including injected failures, and records every request.

**Conformance adapter** — The thin per-target driver that maps a language-neutral conformance scenario
onto one SDK's idiomatic API.

**Surface diff** — A classified comparison of the old and new public surfaces (removed, renamed,
narrowed…). It is used alongside the compile check in [F41](../02-spec/f41-breaking-change-detection.md).

**Acknowledged break** — A detected breaking change that the SDK owner accepts, with the reason recorded
in the release PR.

**Release doctor** — The generated `release-doctor` workflow and its `bin/check-release-environment`
script. It fails when a registry secret that publishing needs is missing. See [F39](../02-spec/f39-publishing.md).

**Code mode** — The current MCP server design. It exposes two tools, code execution and docs search,
rather than one tool per endpoint. See [F31](../02-spec/f31-mcp-server.md).

**Generated-commit trailer** — A commit trailer on every `generated` commit recording the spec hash,
config hash and generator version. It also stops CI trigger loops. The trailer name is a stainlex choice.
See [F37](../02-spec/f37-custom-code-preservation.md).

**Configurability** (Terraform) — Whether a provider attribute is `required`, `optional`, `computed` or
`computed_optional`. See [F29](../02-spec/f29-terraform.md).

### Migration

**Stainless freeze** — The first step of migration. It turns off Stainless spec sync and the Stainless
Action, and removes the Stainless GitHub App's write access, so nothing else writes to the repos while
they are adopted. See [repo adoption](../04-migration/repo-adoption.md).

**Baselines R0, G0, N0** — The three fixed points of an adoption: **R0** is the last released version,
**G0** the last Stainless `generated` commit, and **N0** the integrated-branch tip before adoption. See
[repo adoption](../04-migration/repo-adoption.md).

**Generator drift** — The difference between Stainless's last generated output (G0) and stainlex's first
output for the same spec and config. It is committed alone, as one non-bumping commit, and reviewed once.
Drift that touches the public surface blocks adoption.

**Release-managed paths** — Files that change through releases rather than custom code: `CHANGELOG.md`,
`.release-please-manifest.json`, release-please `extra-files`, and the manifest version field. They are
excluded from the custom-code comparison.

**Migration report** — The Markdown and JSON output of `stainlex migrate`. It classifies every
`stainless.yml` key and `x-stainless-*` extension the customer uses. See
[compatibility mode](../04-migration/compatibility-mode.md).

**Wire recording** — A parity check that compares the HTTP requests made by the baseline SDK and the
stainlex SDK against the same mock server. See [output parity](../04-migration/output-parity.md).

**Compatibility mode** — How stainlex reads a `stainless.yml`: every documented key is honoured or
explicitly diagnosed. See [compatibility mode](../04-migration/compatibility-mode.md).

**Repo adoption** — Taking over an existing Stainless-generated production repo. Stainlex rebuilds its
`generated` baseline so that custom code is preserved exactly. See [repo adoption](../04-migration/repo-adoption.md).

**Output parity** — The property that stainlex's regenerated public surface matches the last Stainless
build, proven by compiling that build's public-API tests. See [output parity](../04-migration/output-parity.md).

