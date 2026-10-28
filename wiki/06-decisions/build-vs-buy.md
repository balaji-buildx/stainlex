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
