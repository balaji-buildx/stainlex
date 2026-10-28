# Raw evidence 04 — the Stainless wind-down and open-source prior art

> **Immutable record.** Orchestrator's notes from direct fetches and searches, 2026-10-28. Paraphrased; no
> source text copied. Do not edit; correct findings in the wiki page that uses them.
>
> Archive links for every source: `https://web.archive.org/web/2026*/<source url>`.

---

## The wind-down

Source: https://www.stainless.com/blog/stainless-is-joining-anthropic (fetched 2026-10-28)

- Announced **2026-05-18**: Stainless is joining Anthropic.
- All hosted Stainless products are being wound down, the SDK generator included. New signups, projects
  and SDKs stopped on the announcement date.
- Customers own the SDKs generated to date and may modify or extend them freely.
- Transition help is offered at `app.stainless.com/transition`. That page returned HTTP 522 on
  2026-10-28, so its contents are unknown.
- The post gives no shutdown date for existing projects and does not say whether the generator will be
  open-sourced.

Source: https://scalar.com/resources/stainless-wind-down. Fetched 2026-10-28. The author is a competitor,
so weigh accordingly.

- The Docs Platform is affected too. Users must fork the Astro project out of the `stainless-sdks` GitHub
  organisation and take over its CI, deployment and domain.
- **Key migration risk:** regenerating from OpenAPI alone can change an SDK's public surface. That is
  because `stainless.yml` holds naming, namespace and pagination decisions that the OpenAPI spec does not
  express.
- `stainless.yml` import:

| Tool | Reads `stainless.yml`? |
|---|---|
| Scalar | yes, as-is |
| stainful | yes; Python output only as of v0.4.0 |
| Speakeasy, Fern, APIMatic, liblab | no; you re-express the config by hand |

- Named alternatives: Speakeasy, Fern, APIMatic, liblab, stainful, oagen (WorkOS), OpenAPI Generator.
  Fern and liblab are described as now tied to Postman.
- Terraform: Scalar has no Terraform target yet; Speakeasy and liblab do.

## Cloudflare Forge

Source: https://blog.cloudflare.com/forge-open-source-generation-pipeline/. Fetched 2026-10-28; page
metadata dates it 2026-09-28.

- Open source, Apache-2.0. Repository reported as `github.com/cloudflare/forge`.
- Input today is OpenAPI. AsyncAPI, GraphQL, Cap'n Proto and Protobuf are planned.
- Output is the Cloudflare `cf` CLI, SDKs and docs. Upcoming SDKs: TypeScript, Rust, Python, Go, PHP,
  Terraform.
- The architecture is a chain of pluggable transformers. Custom transformers could emit Cap'n Web,
  TanStack Query, Zod/Valibot or MCP.
- It runs in CI on API repos, lints changes and produces installable preview builds.
- **No mention of `stainless.yml`, of any migration path from Stainless, or of how custom code is
  preserved.** Package publishing is not described.
- Early-stage: it already powers the `cf` CLI, and the docs and SDKs will move to it "over the coming
  months".

## stainful

Source: a Trendshift listing of the repository `stainlu/stainful`, plus a mention on Scalar's page. The
repository README itself was not read.

- MIT licence, about 90 stars, 13 forks, two contributors.
- Runs locally against an existing `stainless.yml` and produces a Python SDK only.

## Other open-source or open-core options

From search results summarising https://workos.com/blog/stainless-alternatives and others:

- **WorkOS oagen:** a framework for building your own generator from OpenAPI 3.x. It is not a turnkey
  tool.
- **OpenAPI Generator:** 50+ languages and free, but its output is widely described as less idiomatic,
  and it has no MCP output.
- **Fern:** open core, with a permissive core and paid enterprise features.
- **Google:** reported by The New Stack to have backed an open-source SDK generator within eleven days of
  the shutdown. The project was not named in the results (UNCONFIRMED).

## Implication recorded for the wiki

No open-source tool found combines all of the following:

- every Stainless target
- native `stainless.yml`
- adoption of existing Stainless-generated repositories with their custom code intact

The user decided on 2026-10-28 to build stainlex standalone (decision D8).
