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
The 14 `in-progress` features are the ones the M0 walking skeleton built in part
([phase 1 plan §3](../07-implementation/phase-1-plan-v1.md)); that plan's scope table says how much of
each. F2, F3, F4, F16, F21, F35 and F42 also end with an **M0 status** note on what M0 built and where
it departs from the page; F37's note gives the M0 limit that stands in for it.

**The spec doubles as the parity checklist.** Each page's `stainless_keys` front-matter names the
Stainless config it is responsible for. The [key mapping](../04-migration/key-mapping.md) points every
documented key at exactly one owning feature.

---

### All features

| # | Feature | Area | Phase | Status |
|---|---|---|---|---|
| **F1** | [OpenAPI ingestion](f01-openapi-ingestion.md) | core | 1 | in-progress |
| **F2** | [Config file and JSON schema](f02-config-file.md) | core | 1 | in-progress |
| **F3** | [Editions and generator pinning](f03-editions.md) | core | 1 | in-progress |
| **F4** | [Diagnostics](f04-diagnostics.md) | core | 1 | in-progress |
| **F5** | [OpenAPI transforms](f05-openapi-transforms.md) | core | 1 | specified |
| **F6** | [Resources and methods](f06-resources-and-methods.md) | core | 1 | in-progress |
| **F7** | [Models, naming and normalisation](f07-models-and-naming.md) | core | 1 | in-progress |
| **F8** | [`x-stainless-*` OpenAPI extensions](f08-openapi-extensions.md) | core | 1 | specified |
| **F9** | [Config bootstrap (`stainlex init`)](f09-config-bootstrap.md) | core | 2 | specified |
| **F10** | [Client options and environments](f10-client-and-environments.md) | runtime | 1 | in-progress |
| **F11** | [Authentication](f11-authentication.md) | runtime | 1 | in-progress |
| **F12** | [Retries, timeouts and idempotency](f12-retries-timeouts-idempotency.md) | runtime | 1 | in-progress |
| **F13** | [Pagination](f13-pagination.md) | runtime | 1 | specified |
| **F14** | [Streaming (SSE / JSONL) and WebSockets](f14-streaming-and-websockets.md) | runtime | 1 | specified |
| **F15** | [File uploads, multipart and binary responses](f15-file-uploads.md) | runtime | 1 | specified |
| **F16** | [Error hierarchy](f16-errors.md) | runtime | 1 | in-progress |
| **F17** | [Webhook verification and unwrap](f17-webhooks.md) | runtime | 1 | specified |
| **F18** | [Escape hatches: raw responses, undocumented requests, custom HTTP client, logging, platform headers](f18-escape-hatches.md) | runtime | 1 | specified |
| **F19** | [Serialisation and field presence (query, multipart, nullable vs omitted)](f19-serialisation-and-presence.md) | runtime | 1 | specified |
| **F20** | [Target contract and conformance suite](f20-target-contract.md) | target | 1 | specified |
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
| **F34** | [README, `api.md` and repo scaffolding](f34-readme-and-repo-scaffolding.md) | artefact | 1 | in-progress |
| **F35** | [Generated tests and mock server](f35-tests-and-mock-server.md) | artefact | 1 | in-progress |
| **F36** | [Code samples and docs integrations](f36-code-samples.md) | artefact | 4 | specified |
| **F37** | [Repo model and custom-code preservation](f37-custom-code-preservation.md) | workflow | 2 | specified |
| **F38** | [Versioning, changelog and release PRs](f38-versioning-and-release.md) | workflow | 2 | specified |
| **F39** | [Publishing to registries](f39-publishing.md) | workflow | 2 | specified |
| **F40** | [Preview builds, config branches and CI](f40-preview-builds-and-ci.md) | workflow | 2 | specified |
| **F41** | [Breaking-change detection](f41-breaking-change-detection.md) | workflow | 2 | specified |
| **F42** | [`stainlex` CLI](f42-stainlex-cli.md) | platform | 1 | in-progress |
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
  - Remote `http(s)` refs are never fetched implicitly (P8). They raise `Schema/ExternalReference`
    (Error) unless the user passes an explicit CLI opt-in, which [F42](f42-stainlex-cli.md) defines.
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
  is `OAS/ReferenceNotFound` (Error), and a spec with no operations is `NoHTTPMethodFound` (Fatal).
- **Report constructs Stainless does not support** instead of guessing:
  - `additionalProperties: {}` (use `true`)
  - `propertyNames`

  The Stainless codes for these two are UNCONFIRMED. Stainlex reports them as Warnings under the `Schema`
  category until the [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md) names
  them.
- **Hash the input.** Compute the spec hash that [F34](f34-readme-and-repo-scaffolding.md) writes to
  `.stats.yml` as `openapi_spec_hash`.
  - The hash is taken over the raw input bytes, before any transforms.
  - Stainless's exact hash algorithm is UNCONFIRMED. The observed values are 32 hex characters, which
    suggests MD5. Stainlex need not reproduce it byte-for-byte: parity is measured on the public surface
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
  - Stainless's algorithm is UNCONFIRMED.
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

**M0 status** (2026-10-29, `in-progress`). Rulings R*n* are in
`.superpowers/sdd/m0-foundations-plan-v1/progress.md`, G*n* in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- **Built:** discovery, the workspace file's `openapi_spec`, `stainless_config` and
  `targets.<name>.output_path`, schema validation of the keys M0 honours, `Config/UndocumentedKey`, the
  key-ownership registry and `Config/NotYetHonoured`. The schema checks only the keys M0 models; whether
  any other key is documented is decided by the registry, never by the schema (R3).
- **Typed exceptions, not diagnostics.** An unparsable config (`configSyntaxError`, exit `1`), an
  invalid or unreadable workspace file (`workspaceFileInvalid`, exit `1`) and a missing or unreadable
  config, such as a directory (`configFileNotFound`, exit `2`), stop the run without a coded
  diagnostic. M1 turns the first two into diagnostics with locations, for the language server and the
  Studio (R13).
- **Discovery refuses an overlapping output path.** A `targets.<name>.output_path` that is or contains
  the workspace file's directory, the config, a spec, the current or home directory, or a filesystem
  root is `outputPathOverlap` (exit `2`), so `lint` raises it too (G48). See the M0 contract on
  [F42](f42-stainlex-cli.md).
- **Deferred to M1** (R14): the Warning when `.stainlex/workspace.json` wins over `.stainless/`, the
  Note for `project`, and the verbose discovery Notes.
- **The Error tier** applies when the key would change a target that is both enabled and shipped,
  following "a target stainlex *is* generating" above, not merely any enabled target (R16).
- **`targets.node`** is treated as an unshipped target in M0: a Warning, and the target is skipped.
  Its alias to `typescript`, with `Migration/DeprecatedTarget`, lands with
  [F21](f21-typescript.md) in M1 (R17).

---

**Depends on:** none · **Used by:** every feature that reads config
**Applies:** [P1, P3, P6, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`, R*n* in
`.superpowers/sdd/m0-foundations-plan-v1/progress.md`.
- **Built:** the edition registry with every edition in the table above, resolution by the oldest and
  no-cascade rules, the opt-outs, and `Config/UnknownEdition`. Generator pinning and the
  resolved-editions report land in M1.
- **`package_manager: npm`** also opts out of the pnpm switch: an explicit package manager overrides
  the edition default, though only `yarn` is documented (R21).
- **The Warning for an unverified target edition** (`Config/UnverifiedEdition`) is deferred to M1; no
  target with unverified editions ships in M0 (R22).
- **`settings.normalizer`** accepts only the documented `v1`. Any other value is a
  `Config/SchemaViolation` until a real customer config shows otherwise (R23).
- **No M0 feature honours a switch yet**, so every switch that is on raises `Config/NotYetHonoured`
  naming its owner: per-endpoint security [F11](f11-authentication.md), union variant names and the V2
  normalizer [F7](f07-models-and-naming.md), pnpm [F21](f21-typescript.md) (G11, G43, G49).
  - It is an **Error** when the switch's target is being generated, following F2's tiers (G49), and a
    **Note** when it is not, because no generated output changes (G51).
  - The finding sits on the opt-out key when the config writes it, and otherwise on the edition key.
  - So a config on `edition: 2026-01-30` or later, or on `typescript.2025-10-10`, makes `build` exit
    `1` until each switch is opted out, rather than building output that silently ignores the
    edition.

---

**Depends on:** [F2](f02-config-file.md), [F4](f04-diagnostics.md)
**Applies:** [P3, P9, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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
| `Config/UndocumentedKey` | Warning; **Error** for an unknown target name ([D18](../06-decisions/decision-log.md)) | A config key or `x-stainless-*` extension appears in no documented Stainless source | [F2](f02-config-file.md), [compatibility mode](../04-migration/compatibility-mode.md) |
| `Migration/AmbiguousConfigFile` | Fatal | More than one candidate config file is found | [F2](f02-config-file.md), [compatibility mode](../04-migration/compatibility-mode.md) |
| `Migration/AmbiguousPlacement` | Note | A key with an ambiguous documented placement is read at one of its candidate locations | [key mapping](../04-migration/key-mapping.md) |
| `Migration/DeprecatedTarget` | Warning; Fatal if `targets.typescript` is also present | `targets.node` is present | [F21](f21-typescript.md), [compatibility mode](../04-migration/compatibility-mode.md) |
| `Migration/HostedServiceKey` | Note | A key tied to a hosted Stainless service is given its local meaning | [key mapping](../04-migration/key-mapping.md) |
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
| `Unsupported/EmptyAdditionalProperties` | Warning | A schema uses `additionalProperties: {}` | [F1](f01-openapi-ingestion.md) |
| `Unsupported/PropertyNames` | Warning | A schema uses `propertyNames` | [F1](f01-openapi-ingestion.md) |
| `Config/SchemaViolation` | Error | A config value fails the bundled JSON schema | [F2](f02-config-file.md) |
| `Config/DuplicateKey` | Error | A mapping key appears twice in the config | [F2](f02-config-file.md) |
| `Config/DefaultApplied` | Note | A missing `environments`, `resources` or `readme` is filled with its documented default ([D21](../06-decisions/decision-log-phase-1.md)) | [F2](f02-config-file.md) |
| `Config/IgnoreWithoutReason` | Warning | A list-form `diagnostics.ignored` entry has no `reason` | [F4](f04-diagnostics.md) |
| `Config/UnusedIgnore` | Note | A `diagnostics.ignored` entry matches nothing | [F4](f04-diagnostics.md) |
| `Config/FatalNotSuppressible` | Error | A `diagnostics.ignored` entry names a Fatal code | [F4](f04-diagnostics.md) |
| `Config/UnverifiedEdition` | Warning | A target edition stainlex has no verified behaviour for is used | [F3](f03-editions.md) |
| `Config/GeneratorVersionMismatch` | Error | The running generator differs from the pinned `generator_version` | [F3](f03-editions.md) |
| `Config/TargetDependencyMissing` | Error | `terraform` or `cli` is enabled without `go`, or `sql` without `python` | [F20](f20-target-contract.md) |
| `Config/InvalidDuration` | Error | A timeout is neither milliseconds nor ISO 8601 | [F12](f12-retries-timeouts-idempotency.md) |
| `Config/MockServerSubstituted` | Note | `settings.mock_server: steady` runs upstream Prism instead ([D11](../06-decisions/decision-log.md)) | [F35](f35-tests-and-mock-server.md) |
| `Transform/MissingCommand` | Error | An `openapi.transforms` entry has no `command` | [F5](f05-openapi-transforms.md) |
| `Streaming/NoYieldHandler` | Warning | A `streaming.on_event` list has no `yield` handler | [F14](f14-streaming-and-websockets.md) |
| `Method/FormUrlEncodedBody` | Note | A form-urlencoded body is encoded with the query rules | [F15](f15-file-uploads.md) |
| `TypeScript/NpmPackageManager` | Note | `package_manager: npm` is used | [F21](f21-typescript.md) |
| `ReadmeExample/TypeCheckFailed` | Error | A generated README example fails to type-check | [F34](f34-readme-and-repo-scaffolding.md) |
| `Readme/MissingPaginationExample` | Warning | Pagination is configured but `readme.example_requests.pagination` is missing | [F34](f34-readme-and-repo-scaffolding.md) |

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

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`, R*n* in
`.superpowers/sdd/m0-foundations-plan-v1/progress.md`.
- **Built:** `IDiagnostic`, the collector and its ordering, the JSON form, `--fail-on`, and a catalogue
  of the codes M0 raises. Ignore rules and `fail_on` in config land in M1.
- **Added to the M0 catalogue:** `OAS/DuplicateKey` (R24) and Stainless's `OAS/NotValid` (R25), both
  Error (`OAS/NotValid` is a Warning for a missing `info.version` alone,
  [D28](../06-decisions/decision-log-phase-1.md)), owned by [F1](f01-openapi-ingestion.md). `Security/SchemeNotFound` (Error,
  [F11](f11-authentication.md)) is raised from M0 for a `client_settings.opts.*.auth.security_scheme`
  naming no scheme in the spec (G44).
- **Deviation.** M0 does not type-check the README example, so it never raises
  `ReadmeExample/TypeCheckFailed`. An example it cannot render as a call stops the build with the typed
  exception `invalidReadmeExample` (exit `1`) instead. Moving that detection into diagnostics is an M1
  task (G47).

---

**Depends on:** [F2](f02-config-file.md) · **Used by:** every stage
**Applies:** [P1, P3, P6](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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

**Acceptance**
1. `{command: remove, reason: hide internal, args: {target: "$.components.schemas.Account.properties.internal"}}`
   removes the property from every generated SDK type.
2. `update` with `template: true` and `value: "Acme {{value}}"` rewrites every matched `description`.
3. `append` adding an existing property fails with `Transform/Failed`, pointing at the entry's config line
   and suggesting `merge`.
4. A `remove` whose target no longer exists after an upstream fix raises `Transform/Useless`, not an
   Error.
5. Every worked example on the Stainless transforms reference (S12), rebuilt as a fixture, produces the
   result the reference describes.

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
  - `$shared` holds only models. A method under `$shared` is an Error.
- **Method declaration.**
  - A method is either the shorthand string `"<verb> <path>"` or an object.
  - `type` defaults to `http`. The other types are `websocket`, `webhook_unwrap` and `alias`.
  - An `http` method needs `endpoint`: a lowercase verb, a space, then a path beginning `/`.
  - Method names must be unique within their resource. Clashes are `Method/NameNotValid` (Error).
  - Target writers may map conventional names idiomatically. Stainless's Go output, for example, renders
    `create`/`retrieve` as `New`/`Get`. That mapping belongs to the target page, not to the SDK model.
- **Alias methods.**
  - `type: alias` with `to` points at another `http` method in the same resource.
  - The alias exists so that a renamed method keeps its old name working.
  - An alias pointing at a non-HTTP method, or at a method in another resource, is an Error.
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
  - If both are set, `skip` wins and `Unsupported/SkipAndOnly` (Warning) is raised.
- **Deprecation and docs.**
  - `deprecated` is a message string, or a per-language map with a `default`. Each target writer marks the
    method or resource deprecated in its idiom.
  - `document: false` suppresses the method's snippet docs.
- **`custom: true` on a resource** hands that resource to custom code. The generator emits no
  implementation for it. Stainless's exact semantics are UNCONFIRMED, so stainlex treats the resource's
  files as `keep_files` ([F37](f37-custom-code-preservation.md)) until the semantics are verified.
- **No endpoint limit.** Stainless's free tier capped a project at 25 endpoints. Stainlex has no cap
  (P10, [D6](../06-decisions/decision-log.md)).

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

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F2](f02-config-file.md), [F4](f04-diagnostics.md),
[F7](f07-models-and-naming.md)
**Applies:** [P1, P2, P6, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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
    query that matches exactly one schema.
  - Alternatively, the value is a model object with `openapi_uri` (required), `deduplicate`,
    `force_generation` (default false), `force_params_generation`, `param_model`, `skip`, `only` and
    `deprecated`.
  - `$shared` models are for types used across resources ([F6](f06-resources-and-methods.md)).
  - Declaring a model fixes its name, so moving a schema between `$ref` and inline in the spec never
    renames it.
- **Alias models.** `type: alias, to: <resource>.<model>` re-exports a model under a second name, and
  the target may be in another resource. Targets that cannot express an alias raise their own code, such
  as `Java/UnsupportedAliasModel` (Error).
- **Deduplication.**
  - `deduplicate` lists schemas that render as this model even when they are not `$ref`-identical.
  - `force_generation` emits a model no endpoint uses.
  - `force_params_generation` does the same for the params form.
  - `param_model: <resource>.<model>` links a response model to its params counterpart and generates
    conversion helpers.
- **Recommendations, not silent sharing.**
  - A structurally repeated schema that is not declared raises `Model/Recommended` (Note).
  - `settings.suggest_all_potential_models: true` widens the set of candidates reported. The exact
    widening is UNCONFIRMED.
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
  - `standalone_api: true` drops resource and ancestor prefixes from a resource's type names.
  - `use_namespace_in_type_names` controls ancestor prefixes on params and unnamed response types.
  - When no name can be inferred, a placeholder is used and `Schema/CannotInferName` (Warning) is
    raised.
- **Unions and composition.**
  - `oneOf` and `anyOf` both become a union.
  - `discriminator.propertyName` selects the variant at runtime. A variant missing the property raises
    `Schema/DiscriminatedUnionVariantMissingProperty` (Warning).
  - `allOf` flattens into one object unless an entry is a `$ref` model, in which case that model is used
    for composition.
  - Variant names come from `x-stainless-variantName`, then (from edition `2026-02-23`) the schema
    `title`, then the ref name.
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
2. Inlining `Account` in the spec, with no config change, produces byte-identical output.
3. `custom_casings: {acme: {pascal: ACME}}` renders `AcmeClient` as `ACMEClient`.
4. A union whose variants carry `title: Card` and `title: Bank` gets variants named `Card` and `Bank`
   under edition `2026-02-23`, and the ref names under `prefer_title_over_refnames: false`.
5. For three published Stainless SDKs on edition `2025-10-08`, stainlex's v1 normalizer reproduces every
   exported type name listed in their `api.md`.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F3](f03-editions.md), [F5](f05-openapi-transforms.md)
**Applies:** [P2, P3, P6, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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
| `x-stainless-param` | Request-body schema, Parameter | bool or string | `false`: no named params type; string: names it | F7 |
| `x-stainless-empty-object` | Schema, Parameter | bool | An empty object, not an unknown type | [F19](f19-serialisation-and-presence.md) |
| `x-stainless-any` | Schema | `true` | Accepts any JSON; silences the bare-`{}` note | F7 |
| `x-stainless-naming` | Schema / operation (placement UNCONFIRMED) | language → category (e.g. `type_name`) → name | Per-language name override | F7 |
| `x-stainless-variantName` | `oneOf`/`anyOf` variant | string | Names a variant without making it a model | F7 |
| `x-stainless-renameMap` | Enum schema | new name → original value | Renames enum members, including non-identifier values | F7 |
| `x-stainless-const` | Single-value enum | bool | The value never widens; the SDK sets it automatically | F7 |
| `x-stainless-nominal` | Enum schema | bool | A distinct type rather than an alias (Go only today) | [F23](f23-go.md) |
| `x-stainless-enum-deprecations` | Enum schema | array parallel to `enum`: `false`, `true` or a message | Per-member deprecation | F7 |
| `x-stainless-pagination-property` | Property in a pagination scheme | `{purpose, from_header?, is_top_level_array?, required?}` | Assigns a pagination purpose | [F13](f13-pagination.md) |
| `x-stainless-useDefault` | Parameter (top-level) | bool | Sends the schema `default` when the caller omits the value | F19 |
| `x-stainless-soft-required` | Parameter | bool | Required in the signature, not enforced on the wire | F6 |
| `x-stainless-typescript-use-array-suffix` | Schema | `true` | Legacy: appends `Item` to a type used in an array | [F21](f21-typescript.md) |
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

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F6](f06-resources-and-methods.md), [F7](f07-models-and-naming.md)
**Applies:** [P1, P6](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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
- **TypeScript:** `new Acme({ apiKey })`, or `{ clientId, clientSecret }` for OAuth2.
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

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md), [F12](f12-retries-timeouts-idempotency.md)
**Applies:** [P6, P7, P9, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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

---

**Depends on:** [F10](f10-client-and-environments.md)
**Applies:** [P2, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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
  - Whether a method named plain `list` is matched too is UNCONFIRMED. Stainlex matches it.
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

---

**Depends on:** [F6](f06-resources-and-methods.md), [F7](f07-models-and-naming.md),
[F10](f10-client-and-environments.md)
**Applies:** [P6, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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
   - `query_params_schema_uri` types the handshake query.
   - A resource may have at most one WebSocket method. A second is `WebSocket/MultipleMethodsOnResource`
     (Error).
2. **Surface.** The connection offers `send(event)`, server events by discriminator (handler
   registration *or* async iteration, never both), and `close()`.
3. **Reconnection.**
   - Reconnection happens only when the user supplies a reconnecting handler. That handler may abort, or
     override the query and headers.
   - Reconnect options: maximum retries, initial delay, maximum delay. Their default values are
     UNCONFIRMED.
   - Automatic reconnect on close codes 1001, 1005, 1006, 1011, 1012, 1013 and 1015.
   - Sends made while reconnecting are queued in memory, up to 1 MB by default, and flushed after
     reconnecting.
4. **Browser classes** (TypeScript) are generated only for unauthenticated, query-parameter or
   `Sec-WebSocket-Protocol` auth.
5. **Dependencies.**
   - Node needs `ws`, declared as an optional peer dependency only by SDKs that have a websocket
     method ([D23](../06-decisions/decision-log-phase-1.md)). Python needs `websockets`, through an extra whose name `targets.python.options.websockets_extra_name`
     controls ([F22](f22-python.md)).
   - `settings.require_websocket_dependencies` is a documented boolean whose exact effect is UNCONFIRMED.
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

---

**Depends on:** [F6](f06-resources-and-methods.md), [F7](f07-models-and-naming.md),
[F10](f10-client-and-environments.md), [F12](f12-retries-timeouts-idempotency.md), [F16](f16-errors.md)
**Applies:** [P1, P6, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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
   - Nested objects are sent as JSON-encoded text parts. Stainless's nested encoding is UNCONFIRMED and
     pinned by the conformance fixture.
   - The boundary is random per request, and no test asserts on it.
2. **Filename and type resolution.**
   - Use the explicit name and type the user gave.
   - Otherwise, derive them from the file path or file object.
   - Otherwise, fall back to filename `upload` and type `application/octet-stream`. The fallback values
     are a stainlex choice, and Stainless's are UNCONFIRMED.
3. **Arrays in multipart** are encoded according to `multipart_settings.array_format`:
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

   When it *is* set, every target encodes identically.
5. **Retries.**
   - An upload built from bytes or a file path can be replayed, so it is retried under
     [F12](f12-retries-timeouts-idempotency.md).
   - An upload built from a one-shot stream is not retried. The first failure is raised.
6. **Memory.** Binary responses are not buffered unless the user asks for the bytes. Writing to a file
   streams the body.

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
   one-shot stream raises the 503.
5. A `GET` returning `application/pdf` is written to disk without the whole body being held in memory.

---

**Depends on:** [F6](f06-resources-and-methods.md), [F8](f08-openapi-extensions.md),
[F12](f12-retries-timeouts-idempotency.md), [F19](f19-serialisation-and-presence.md)
**Applies:** [P2, P4, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- **Built** for TypeScript: `<Client>Error` > `APIError` > the status classes, with
  `"<status> <message>"` messages. The rest lands in M2.
- **No request ID until M2** (G24). M0 follows the lithic-node v0.143.0 parity reference, whose status
  errors carry no request ID, so requirement 2's `x-request-id` field and that part of acceptance 2
  fail until then. Adding the field is non-breaking; M2 decides it with the rest of F16, after checking
  other Stainless SDKs.

---

**Depends on:** [F10](f10-client-and-environments.md), [F12](f12-retries-timeouts-idempotency.md)
**Applies:** [P2, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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
  package. lithic-node delegates to that library (S27).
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

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F7](f07-models-and-naming.md), [F8](f08-openapi-extensions.md),
[F16](f16-errors.md)
**Applies:** [P2, P3, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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

---

**Depends on:** [F3](f03-editions.md), [F4](f04-diagnostics.md), [F10](f10-client-and-environments.md),
[F11](f11-authentication.md), [F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md),
[F14](f14-streaming-and-websockets.md), [F15](f15-file-uploads.md), [F16](f16-errors.md),
[F17](f17-webhooks.md), [F18](f18-escape-hatches.md), [F19](f19-serialisation-and-presence.md)
**Applies:** [P2, P4, P7, P8, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

<!-- source: 02-spec/f21-typescript.md -->

## F21 — TypeScript target

**Area: target · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the TypeScript target writer: it turns the SDK model into a TypeScript SDK that runs on
Node, Deno, Bun and edge runtimes with **zero runtime dependencies** and native `fetch`
([P4](../01-principles/principles.md)). It is the first target to ship, so it is also the reference
implementation of the [target contract](f20-target-contract.md).

**Must do**
- **Supported runtimes.** Emit code that runs on Node 18+, Deno 1.28+, Bun 1.0+, Cloudflare Workers,
  Vercel Edge and Nitro 2.6+, and compiles under TypeScript 4.9+ with `moduleResolution` `bundler` or
  `NodeNext`, as Stainless documented ([TS docs](https://www.stainless.com/docs/sdks/typescript/)).
  Stainless-generated SDKs in the wild state Node 20+ (lithic-node, anthropic-sdk-typescript) or 22+
  (openai-node), so the floor stainlex emits for a migrated SDK is the floor that SDK already
  advertises; the documented 18+ is the default for new SDKs.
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
- **Tree-shaking.** `options.enable_treeshaking: true` adds per-resource subpath imports and a
  `src/tree-shakable.ts` entry point. It is off unless set.
- **Package manager.** `options.package_manager` selects pnpm or yarn for the repo scripts. The default
  is yarn under `typescript.2025-10-08` and pnpm from `typescript.2025-10-10`
  ([F3](f03-editions.md)).
- **Migration from `node`.** `targets.node` is read as `targets.typescript` and raises
  `Migration/DeprecatedTarget` (Warning); setting both is Fatal. `options.node_migration.previous_version` and
  `migrated_version` generate `MIGRATION.md` describing the move.
- **Legacy naming.** The `x-stainless-typescript-use-array-suffix` extension, owned by
  [F8](f08-openapi-extensions.md), must be honoured exactly here, because SDKs that used it already
  export those names.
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
1. The generated SDK passes the [F20](f20-target-contract.md) conformance suite on Node 18, Node 22,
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

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md),
[F11](f11-authentication.md), [F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md),
[F14](f14-streaming-and-websockets.md), [F15](f15-file-uploads.md), [F16](f16-errors.md),
[F17](f17-webhooks.md), [F18](f18-escape-hatches.md), [F19](f19-serialisation-and-presence.md),
[F20](f20-target-contract.md)
**Applies:** [P1, P2, P4, P7, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md),
[F11](f11-authentication.md), [F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md),
[F14](f14-streaming-and-websockets.md), [F15](f15-file-uploads.md), [F16](f16-errors.md),
[F17](f17-webhooks.md), [F18](f18-escape-hatches.md), [F19](f19-serialisation-and-presence.md),
[F20](f20-target-contract.md), [F34](f34-readme-and-repo-scaffolding.md),
[F35](f35-tests-and-mock-server.md)
**Applies:** [P1, P2, P4, P7, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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
  if both are set they must agree, otherwise it is an Error.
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
    **UNCONFIRMED**. A migrated config keeps whatever the SDK's README already shows; stainlex never adds
    a Stainless or stainlex attribution line to a migrated SDK unless the config asks for one.
  - Every example is type-checked against the generated SDK during the build; a failing example is a
    diagnostic, never a broken README ([P6](../01-principles/principles.md)).
- **`api.md`.** Grouped by resource and sub-resource. Each group lists its types, then its methods; each
  method line shows the HTTP verb and path and links to its source file
  ([openai-python api.md](https://raw.githubusercontent.com/openai/openai-python/main/api.md)).
  `resources.*.methods.*.docs.response_property` documents a method as returning one property of its
  response. The `document: false` flags on resources and methods (owned by
  [F6](f06-resources-and-methods.md)) remove entries.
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

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- **Built:** two tests per method, the Prism adapter, `scripts/test` and `scripts/mock` with the bundled
  `scripts/mock-spec.json` (G28), and `LinterCommandError` and `TestCommandError` naming the target.
- **Known limit:** test values come from types only, so they ignore enums, unions and numeric bounds. A real
  spec with `minimum: 1` on a parameter fails the build's own test step (`limit: 0` gets a 422 from Prism).
  The [parity gate](../07-implementation/phase-1/parity-gate-plan-v1.md) works around it with a named
  adaptation until M2.
  Test values come from types only; examples, enums and formats land in M2.
- **The build's own test step** runs Prism on an OS-assigned free port, so it never collides with a
  mock already running. The generated SDK's own scripts keep `127.0.0.1:4010` (G36).
- **`scripts/mock` passes `--multiprocess=false`** to Prism, a deliberate divergence from Stainless's
  script: `scripts/test` stops Prism by its PID, which needs Prism to be one process. Scripts are not
  public surface (G50).
- **Working in the generated SDK** (`scripts/test`, an install, a build) leaves files the next
  `stainlex build` refuses to replace. In M0, build into a directory you do not work in; see the M0
  contract on [F42](f42-stainlex-cli.md).

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F4](f04-diagnostics.md), [F6](f06-resources-and-methods.md),
[F20](f20-target-contract.md), [F21](f21-typescript.md), [F34](f34-readme-and-repo-scaffolding.md)
**Applies:** [P3, P6, P8, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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
  are replayed with git's rerere so the same conflict is never resolved twice.
- **The invariant.** `git diff generated..next` always equals exactly the custom code. Stainlex checks it
  after every integration and refuses to continue if it does not hold.
- **Never force-push** the integrated branch. Never write to `examples/` or to paths in
  `targets.<lang>.keep_files` (repo-relative paths that regeneration never deletes or overwrites).
- **Codegen identity.** Commits and PRs are made by whatever identity the user's CI runs as: a
  user-owned GitHub App, a bot account, or a token. Stainless's `stainless-app[bot]` has no equivalent.

**Stainless behaviour honoured**
- The branch model, the merge order, the conflict-PR pause, the rerere replay, the guidance to keep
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
   conflict on `next`.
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
| `stainlex lint [--watch]` | Ingest, transform and normalise; print diagnostics only | [F4](f04-diagnostics.md) |
| `stainlex build [--target <t>...]` | Full pipeline: emit, format, lint, test; write each target to its output path | [F20](f20-target-contract.md)–[F35](f35-tests-and-mock-server.md) |
| `stainlex build --integrate` | Also commit to `generated` and run the merge chain onto the integrated branch | [F37](f37-custom-code-preservation.md) |
| `stainlex preview [--base <rev>] [--watch]` | Build the base revision and the working tree, then show the diagnostics delta, SDK diff and breaking changes; rebuild on change with `--watch` | [F40](f40-preview-builds-and-ci.md) |
| `stainlex diff <base> [<head>] [--breaking]` | SDK and public-surface diff between two revisions | [F41](f41-breaking-change-detection.md) |
| `stainlex conformance --target <t>` | Run the conformance suite | [F20](f20-target-contract.md) |
| `stainlex schema` | Print the bundled config JSON schema | [F2](f02-config-file.md) |
| `stainlex spec --transformed` | Print the spec after `openapi.transforms` | [F5](f05-openapi-transforms.md) |
| `stainlex release status` | Next version, changelog preview and maturity-ladder position | [F38](f38-versioning-and-release.md) |
| `stainlex migrate [--check-export] [--write]` | Read a `stainless.yml` and spec; write the migration report; check exported copies are complete | [F46](f46-stainless-migration.md) |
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
  registry calls inside the user's own publish workflows.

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
2. A workspace file with `project: acme` and per-target `output_path`s builds into those paths and
   prints one Note about `project`.
3. `stainlex lint --fail-on warning` exits `1` when a Warning is present and `0` with `--fail-on error`.
4. `stainlex build` run twice produces byte-identical output trees.
5. `stainlex lint --format json` output validates against the published result schema.

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`, R*n* in
`.superpowers/sdd/m0-foundations-plan-v1/progress.md`.
- **Built:** `build` and `lint`. Every other command in the table prints "lands in phase N" and exits
  `2`. Flags: one `--spec`, `--config`, `--format pretty|json`, `--fail-on`, `--debug`, `--version`.
  `jsonl` and `yaml` are refused as invalid usage; several `--spec`s and `--allow-remote-refs` land in
  M1.
- **Signals.** SIGINT exits `130` and SIGTERM `143`, the POSIX `128 + n` convention, after every child
  process stainlex started has been stopped (G39). Exit codes `0`–`3` describe a normal run.
- **Acceptance 1** needs a workspace file naming `output_path` in M0. Without one, `build` stops with
  `missingOutputPath` (exit `2`); M0 invents no default output path, which is an M1 decision (G35).
- **Acceptance 2:** the Note for the workspace `project` key is deferred to M1 with the rest of F2's
  discovery Notes (R14).
- **`--fail-on` and `build`.** A build that stops before the SDK model (an invalid config or spec,
  nothing written) fails whatever `--fail-on` says. `lint` follows `--fail-on` alone (G45).
- **`--format json`** prints one JSON document on stdout, keys in this order. Its schema is not yet
  versioned or published (acceptance 5, M1). Whether the run failed is read from the exit code; the
  document carries no flag for it.

| Key | Holds |
|---|---|
| `diagnostics` | [F4](f04-diagnostics.md)'s diagnostic objects: `code`, `severity`, `message`, `location`, `target`, `fix`. `location` is `{ spec, config }`, each `null` or `{ file, line, column }` plus `jsonPointer` (spec) or `keyPath` (config) |
| `writtenTargets` | one `{ target, outputPath, fileCount }` per target written |
| `failedTargets` | the names of targets not written because a lint or test step failed |
| `error` | `{ code, message, exitCode }` for the deliberate failure that ended the run, or `null` |

- **Codes `error` can hold:** `configFileNotFound` (`2`), `configSyntaxError` (`1`),
  `workspaceFileInvalid` (`1`), `specFileNotFound` (`2`), `multipleSpecsNotYetSupported` (`2`),
  `missingOutputPath` (`2`), `outputPathOverlap` (`2`), `outputPathNotOwned` (`2`),
  `missingPackageName` (`1`), `invalidReadmeExample` (`1`), `unwritableSdkModel` (`1`),
  `outputWriteFailed` (`1`), `mockServerStart` (`1`). An unreadable config or workspace file is
  `configFileNotFound` or `workspaceFileInvalid`; an unreadable spec is the Fatal
  `OpenAPISpecFatalError`. A Fatal is a diagnostic, not an `error`. Invalid usage,
  `commandNotYetAvailable` and internal faults print no JSON document, only a message on stderr.
- **M0 contract: build into a directory you do not work in.** `stainlex build` replaces everything at
  a target's `output_path`, so it refuses (`outputPathNotOwned`, exit `2`) an `output_path` holding
  `.git` or anything the build does not write. That includes what working in the SDK leaves there:
  `node_modules/`, lockfiles, `dist/`, and the `.prism.log` that `scripts/test` writes. It also refuses
  (`outputPathOverlap`, exit `2`, `lint` too) an `output_path` that is or contains the workspace
  file's directory, the config, a spec, the current or home directory, or a filesystem root. Adopting
  an existing SDK repository is [F37](f37-custom-code-preservation.md). This contract may be relaxed,
  for example by tolerating a known list of tool output; that decision is pending.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F2](f02-config-file.md), [F3](f03-editions.md),
[F4](f04-diagnostics.md), [F20](f20-target-contract.md)
**Applies:** [P1, P3, P6, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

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

**Depends on:** [F2](f02-config-file.md), [F3](f03-editions.md), [F4](f04-diagnostics.md),
[F8](f08-openapi-extensions.md), [F20](f20-target-contract.md), [F37](f37-custom-code-preservation.md),
[F38](f38-versioning-and-release.md), [F39](f39-publishing.md), [F41](f41-breaking-change-detection.md),
[F42](f42-stainlex-cli.md)
**Applies:** [P1, P2, P5, P8, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)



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

There are no open questions about **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. All ten questions raised while writing
the specification were answered by the user on 2026-10-28. Each answer is recorded as a decision, D9–D18,
in [the decision log](decision-log.md).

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

New questions go on this page as `Q11` onwards, each with a recommendation, and move to the decision log
once they are answered.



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

