---
title: Stack decisions v1
version: 1
status: superseded 2026-10-28 by stack-decisions-v2 (kept for the record)
---

# Stack decisions v1

These are the technology choices for **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. Each choice is recorded with its
rationale. S1 and S6 are settled. The rest are recommendations that the phase 1 implementation plan
confirms; any change goes into `stack-decisions-v2.md`, and this page is never overwritten.

| # | Layer | Choice | Status |
|---|---|---|---|
| S1 | Generator language | **TypeScript (strict) on Node LTS** | settled ([D2](../06-decisions/decision-log.md)) |
| S2 | Monorepo | **pnpm workspaces** | proposed |
| S3 | OpenAPI tooling | `@redocly/openapi-core` for bundling and linting, `swagger2openapi` for Swagger 2, Ajv for config schema validation, `jsonpath-plus` for transforms | proposed |
| S4 | Tests | **Vitest** for the generator; each target's native test runner for generated SDKs (Vitest or Jest, pytest, `go test`) | proposed |
| S5 | Release automation emitted into SDK repos | **release-please** | proposed |
| S6 | Studio front end | **Vue 3 + Vite**, served by the CLI (`stainlex studio`) | settled ([D18](../06-decisions/decision-log.md)) |
| S7 | CLI framework | A small command layer over `core` (e.g. `commander`) | proposed |

---

## S1 — TypeScript on Node LTS

Settled by the user. This choice gives the best OpenAPI ecosystem, distribution through npm and npx,
and one codebase shared by the pipeline, Studio and language server. See [D2](../06-decisions/decision-log.md).

## S2 — pnpm workspaces

The [architecture](architecture-v1.md) needs about twenty packages with strictly downward dependencies.
pnpm's workspace protocol and strict `node_modules` layout make an accidental upward import fail at
install time. pnpm also matches the existing Amethyst tooling in this workspace.

## S3 — OpenAPI tooling

These libraries are borrowed rather than built, because they are not the product. See
[build vs buy](../06-decisions/build-vs-buy.md).

- `@redocly/openapi-core` (MIT) bundles multi-file specs and can combine several specs, which covers what
  Stainless's `prepare/combine` did.
- `swagger2openapi` (BSD-3-Clause) upgrades Swagger 2 specs, which covers `prepare/swagger`.
- Ajv (MIT) validates `stainlex.yml` against its JSON schema ([F2](../02-spec/f02-config-file.md)).
- `jsonpath-plus` (MIT) resolves transform targets ([F5](../02-spec/f05-openapi-transforms.md)). It is
  the JSONPath dialect the Stainless transform docs describe.

## S4 — Vitest for the generator, native runners for SDKs

The generator's own tests run on Vitest. Each generated SDK's tests use that language's standard runner,
so a customer's CI needs nothing that is specific to stainlex.

## S5 — release-please

Existing Stainless-generated repos already contain `release-please-config.json` and
`.release-please-manifest.json`. Keeping release-please lets repo adoption carry release state across
unchanged ([repo adoption](../04-migration/repo-adoption.md)).

## S6 — Vue 3 + Vite for the Studio

Settled by the user on 2026-10-28 ([D18](../06-decisions/decision-log.md)). Vue 3 matches the Vue front ends elsewhere in
this workspace. The Studio is a front end over `core`, served locally by `stainlex studio` or deployed as
a container. Its state lives in Postgres, and git wins on import ([D14](../06-decisions/decision-log.md)).

## S7 — CLI framework

Use a thin command layer. All behaviour lives in `core`, so the framework choice carries little risk.
