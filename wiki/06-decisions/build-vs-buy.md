---
title: Build vs buy
date: 2026-10-28
sources:
  - https://scalar.com/resources/stainless-wind-down (retrieved 2026-10-28; competitor-authored)
  - https://blog.cloudflare.com/forge-open-source-generation-pipeline/ (retrieved 2026-10-28)
  - https://workos.com/blog/stainless-alternatives (via search summary, 2026-10-28)
---

# Build vs buy

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Before committing to build it, every existing alternative was checked against
what a migrating Stainless customer actually needs. Evidence: [raw 04](../99-method/raw/04-wind-down-and-prior-art.md).
Archive copies of each source are at `https://web.archive.org/web/2026*/<url>`.

**Outcome:** build standalone ([D8](decision-log.md)). Watch Forge and stainful. The gap is real, but
narrow enough that it should be re-checked before every phase.

---

## What a migrating Stainless customer needs

| # | Need | Why |
|---|---|---|
| N1 | Reads `stainless.yml` unchanged | The config fixes the public surface; translating it risks breaking users ([P1](../01-principles/principles.md)) |
| N2 | Every target they had | TypeScript, Python, Go, Java, Kotlin, Ruby, PHP, C#, plus Terraform, the CLI and the MCP server |
| N3 | Adopts existing repos and keeps custom code | `next` mixes generated and hand-written code ([P5](../01-principles/principles.md)) |
| N4 | Public-surface parity | Users see no breaking change ([P2](../01-principles/principles.md)) |
| N5 | Open source, self-hosted | They have just lost a hosted dependency ([P8](../01-principles/principles.md)) |
| N6 | Release and publish automation | Their release-please PRs and registry workflows must keep moving |

---

## The alternatives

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

## Why build standalone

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

## Where we borrow rather than build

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

## What would change this decision

- **stainful expands beyond Python** with repo adoption. In that case, consider contributing to it rather
  than competing with it.
- **Forge adds `stainless.yml` input and ships its SDKs.** In that case, consider making stainlex's
  config-to-SDK-model layer a Forge front end.
- **Anthropic open-sources the Stainless generator.** In that case, stainlex's purpose shrinks to the
  workflow and adoption tooling. Its wind-down announcement says nothing either way.

Re-check this page at the start of every [build phase](../05-roadmap/build-order.md).

---

## Phase 2 re-check (2026-11-10)

Recorded in [D102](decision-log-phase-2.md): **D8 stands, build standalone.** The page above is the 2026-10-28
text and is kept as written. Three of its rows were out of date, and the corrections are below. They are written
against the same needs, N1 to N6. A claim not checked against the vendor's own material is marked UNCONFIRMED.

### Corrected and new rows

These rows replace the matching rows in the table above, for anyone reading the page today.

| Tool | Licence / model | N1 `stainless.yml` | N2 targets | N3 repo adoption | N5 self-hosted | Notes |
|---|---|---|---|---|---|---|
| **stainful** (corrected) | MIT, open source | **Yes** | Python and TypeScript (TypeScript added in v0.5, 2026-05-21; v0.6.0 on 2026-05-22 is the latest). Docs and MCP output too. No Go, Java or the rest | Not described; the README shows generating into a fresh `./sdk` folder, with no adoption flow | Yes (local) | The v1 row said "Python only (v0.4.0)", which is wrong. Dormant: the last commit is the day of v0.6.0, about 170 days before this check. About 90 stars. Its migration guide lists no gaps for config keys, which says nothing about repos |
| **Speakeasy** (corrected) | Generator open-sourced 2026-09-17 under AGPL-3.0. Output is AGPL-3.0-only, or commercial through a licence token. The CLI repo's licence is not stated by GitHub (UNCONFIRMED) | No (it reads its own `.speakeasy/gen.yaml`) | Many, including Terraform, the CLI and MCP | UNCONFIRMED (the README is silent) | Building from source is possible; normal use is the hosted CLI; free tier of 1 SDK and 50 methods, plus a trial and an enterprise tier (pricing as R3 records it, vendor-sourced) | The v1 row said the generator is proprietary, which is no longer true. **Reference-only watch item**: AGPL obligations rule out borrowing its code, so we read and never copy. Relevant to N5, but it fails N1 |
| **Cloudflare Forge** (corrected) | Apache-2.0, open source | **No** (no mention in the repo or the blog; a code search found nothing) | Output today: the Cloudflare CLI, docs and an MCP server target (commit 2026-11-05). The TypeScript, Rust, Python, Go, PHP and Terraform SDKs are still described as upcoming. One secondary source says a TypeScript SDK has shipped (UNCONFIRMED) | Not described | Yes | No semver releases, only rolling tags to 2026-11-10; the repo dates from 2026-09-21 |
| **Ferrule** (new) | Apache-2.0, open source | **Yes** | Python only | UNCONFIRMED (README not read in full) | Yes | A Python SDK built on Forge from OpenAPI plus `stainless.yml`, with a public-API diff against the last Stainless release. Created 2026-10-22, v0.1.0 on 2026-10-26, one star, one maintainer. It predates the v1 page but was missed. A third-party bridge, not part of Forge |

### Acquisitions

- **Fern**: Postman acquired it (announced 2026-01-08). The repo is Apache-2.0 and still active. Open generators cover
  TypeScript, Python, Go, Java, Ruby, C# and PHP. Scalar says everything except TypeScript and Python is
  enterprise-only (competitor source); Swift and Rust are reported as coming (press). It does not read `stainless.yml` (assumed, UNCONFIRMED). SDK pricing is unpublished.
- **liblab**: Postman acquired it (announced 2025-11). Commercial and hosted. No generator releases found on GitHub;
  its org repos are MIT samples. Languages, licence detail and N3 are UNCONFIRMED.

The v1 rows' "tied to Postman (competitor source)" is now confirmed for Fern by Fern's own announcement and the
Business Wire release; for liblab it rests on a press announcement, so check Postman's own page before relying on it.

### Notes on Scalar and APIMatic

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

### Triggers: status on 2026-11-10

| Trigger | Status |
|---|---|
| stainful expands beyond Python, with repo adoption | **Partial, not met.** It gained TypeScript, but it is dormant, has two languages and no repo adoption. The "contribute rather than compete" clause needs N3, which is absent. Worth a reference-only look at its TypeScript emitter output |
| Forge adds `stainless.yml` input and ships its SDKs | **No.** No Stainless support anywhere; SDK targets still upcoming |
| Anthropic open-sources the Stainless generator | **No evidence.** The `stainless-api` GitHub org holds only release-please, prism, tsc-multi and Stainless's own API SDKs; no generator. The body of the "joining Anthropic" post could not be retrieved, so what it says about open source is UNCONFIRMED |
| **New, fourth:** a vendor ships a `stainless.yml` importer with repo adoption | **No.** Ferrule and stainful read the config but neither adopts repos; Scalar and APIMatic are hosted and closed. Nothing found since 2026-10-28 reads the config and targets orphaned customers. If it fires, reassess N1 to N3 against that vendor before building further |

Nothing open source meets N1, N2 and N3 together, so the standalone build stands. Re-check at the start of phase 3.

### Sources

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

## Addition (2026-12-10): Hey API

Hey API was missing from both passes. It is checked here against the same needs, N1 to N6, from its own material.
**D8 is unaffected**: it fails N1 and N3.

| Tool | Licence / model | N1 `stainless.yml` | N2 targets | N3 repo adoption | N5 self-hosted | Notes |
|---|---|---|---|---|---|---|
| **Hey API** (`@hey-api/openapi-ts`) | MIT, open source; the licence of generated code is not documented | **No** (a code search finds the word only in its website's sponsor data) | TypeScript only. Python SDKs with Pydantic models are listed as "coming soon" with an early-access signup; no Go. 20+ plugins: Zod, Valibot, TanStack Query, Fastify, schemas, transformers, mocks; Fetch, Axios, Angular, Next.js and Nuxt clients. No MCP, CLI, Terraform or docs output found | **No.** The output folder is emptied on every run; its docs say custom files can't be kept there unless `clean` is turned off, and warn that this may break the output | Yes (`npx`, Node 22 or later) | The most-downloaded tool here: about 8.8 million npm downloads in the week to 2026-12-09, about 5,600 stars, and named users including Vercel. Latest npm release 0.99.0 on 2026-06-22. Its docs mention a hosted spec registry at `app.heyapi.dev`; what it costs was not checked (UNCONFIRMED). It leads for TypeScript-only teams that want validators or query hooks from a plain OpenAPI spec |

### Sources

All retrieved 2026-12-10.

- https://heyapi.dev
- https://heyapi.dev/docs/openapi/typescript/configuration/output (custom files and `clean`)
- https://heyapi.dev/openapi-ts/plugins
- https://github.com/hey-api/openapi-ts (README, LICENSE, releases)
- https://registry.npmjs.org/@hey-api/openapi-ts
- https://api.npmjs.org/downloads/point/last-week/@hey-api/openapi-ts

## Monitor re-check (2026-12-10)

Recorded in [D132](decision-log-phase-3.md) (proposed): **build stainlex monitor (F48) standalone.** Every claim below
is from [raw 10](../99-method/raw/10-monitor-research.md) (§2 unless stated), which paraphrases vendor documentation retrieved 2026-12-10. Anything raw 10 marks
UNCONFIRMED is marked here too. This section is separate from the SDK-generator rows above and does not change D8.

### The needs

| Need | Meaning |
|---|---|
| M1 | Imports Runscope |
| M2 | Checks are files in Git |
| M3 | Runs in the customer's CI or on their server, no hosted service (P8) |
| M4 | Slack per run |
| M5 | Understands the OpenAPI spec and the SDK model (drift, generation) |
| M6 | CLI and agent friendly |
| M7 | Open source, licence-compatible with AGPL-3.0-or-later |

### Scores

Y = met, P = partly, N = not met, U = UNCONFIRMED in raw 10.

| Tool | M1 | M2 | M3 | M4 | M5 | M6 | M7 | Evidence |
|---|---|---|---|---|---|---|---|---|
| **Gatus** | N | Y | P | Y | N | P | Y | Apache-2.0 YAML daemon; Slack; `failure-threshold` 3, `success-threshold` 2, `send-on-resolved`. Suites are alpha and cannot alert; no one-shot mode |
| **Hurl** | N | Y | P | N | N | Y | Y | Apache-2.0 plain-text CLI with captures, asserts and JUnit. No scheduler, no Slack |
| **Step CI** | N | Y | P | N | P | Y | U | MPL-2.0; YAML, JSON or JS; `stepci generate <openapi>`. No scheduler, no Slack. MPL-2.0 against AGPL is not assessed in raw 10 |
| **runn** | N | Y | P | N | P | U | Y | MIT; YAML runbooks with `steps[N]` and `test:`, validated against OpenAPI v3. No cron |
| **openstatus** | N | P | Y | Y | N | Y | Y | AGPL-3.0; CLI with `--json`, Terraform, an MCP server, Slack, self-hosting. Hobby has 10-minute checks. No multi-step checks, no Runscope import |
| **Checkly** | N | Y | N | Y | N | Y | N | Closed; TypeScript checks, `checkly test`/`trigger`/`deploy`; hosted runners; an MCP server (2026-06-25). No Runscope importer |
| **Postman Monitors** | U | P | N | Y | P | P | N | Closed and hosted; collection JSON; generates collections from specs. The v6 importer accepted Runscope; whether it still does is UNCONFIRMED |
| **BlazeMeter / Runscope** | Y | N | P | Y | P | N | N | The source product (§1). Tests cannot be kept in Git (§1.6); on-premises Radar Agents exist (§1.2); imports OpenAPI 3 and Swagger 2 (§1.4); paid from $79/mo (§1.5) |

M1 is "N" for every tool because "no tool found has a maintained Runscope importer" (raw 10 §2). M5 is at best
partial everywhere: Step CI generates workflows from a spec, runn validates live responses against OpenAPI, and
Postman generates collections from specs, but none reads an SDK model, which is stainlex's own (raw 10 §3). Drift
monitoring in production is largely unserved, with Optic archived on 2026-01-12 and Dredd on 2024-11-08.

### Reading

- **Wrapping fails on M1 and M5, whichever tool is chosen.** The three open tools that run on the customer's side
  (Hurl, Step CI, runn) have no scheduler and no Slack. Gatus has both but is a daemon with no one-shot mode and no
  SDK model, and its multi-step suites cannot alert. openstatus is the closest on M3, M4 and M6 but has no multi-step
  checks.
- **The hosted tools fail M3 and M7 outright.** Checkly and Postman run on hosted runners and are closed.
- **Combining tools would mean gluing three runtimes** (Hurl or Step CI to run, Gatus to schedule and alert, a custom
  importer on top) and still lack the spec and SDK-model checks.
- **stainlex already has the missing pieces:** the OpenAPI loader, the SDK model, the value matcher, the clock and
  random ports, and the sync workflow pattern (raw 10 §3).

### Recommendation

**Build standalone, and borrow ideas, not code.**

| Idea | From | Used for |
|---|---|---|
| Failure and success thresholds, send-on-resolved | Gatus | Slack alerting rules, "recovered" |
| Plain assertions on status, header, body and time, with captures | Hurl | The assertion and extraction vocabulary |
| Validating live responses against OpenAPI v3 | runn | `matchesSchema` against the spec's response schema |

- Reading the tools' documentation and designs is allowed. Copying code is not planned: Gatus and Hurl are Apache-2.0
  and runn is MIT, but a monitor built on the SDK model gains nothing from their code, and Step CI's MPL-2.0 is
  not assessed in raw 10 (U).
- **Revisit if** openstatus adds multi-step checks and a Runscope importer, or a maintained Runscope importer appears
  elsewhere. Raw 10 records neither today.
- Raw 10 does not cover every tool's licence terms in full. Re-check before borrowing anything beyond ideas.

### Check against raw 10 §2 (2026-12-11)

Task 900 re-checked every claim in the section above against [raw 10](../99-method/raw/10-monitor-research.md). The
outcome stands: **build standalone; borrow ideas, not code** ([D132](decision-log-phase-3.md)). Two statements cite
more than raw 10 records, and are read as follows:

- **openstatus and multi-step checks.** The scores row, the "Reading" bullet and the "Revisit if" trigger say
  openstatus has no multi-step checks. Raw 10 §2 records "no multi-step checks" only for Uptime Kuma, and is silent
  for openstatus, so that claim is UNCONFIRMED. The M3, M4 and M6 scores for openstatus are unaffected. The "no
  Runscope import" claim stands (raw 10 §2: no tool found has a maintained importer).
- **"M1 is N for every tool".** Raw 10 §2 says no tool found has a maintained Runscope importer. It marks Postman
  Monitors UNCONFIRMED (old v6 importer), and BlazeMeter / Runscope is the source product, so the scores row (U and Y
  for those two) is the correct reading.

