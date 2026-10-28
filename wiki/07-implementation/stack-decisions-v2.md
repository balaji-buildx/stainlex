---
title: Stack decisions v2
version: 2
status: S1–S8 settled 2026-10-28 — supersedes stack decisions v1
---

# Stack decisions v2

These are the technology choices for **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration.

**Changes from [v1](stack-decisions-v1.md):**
- every row is settled ([D18](../06-decisions/decision-log.md), [D19](../06-decisions/decision-log-phase-1.md));
- Node is pinned to 24;
- S8 (TypeScript output formatting) is new ([D24](../06-decisions/decision-log-phase-1.md));
- Amethyst's supply-chain and gate tooling is adopted.

| # | Layer | Choice |
|---|---|---|
| S1 | Generator language and runtime | **TypeScript (strict) on Node 24 LTS** |
| S2 | Monorepo | **pnpm 11 workspaces**, carrying Amethyst's four supply-chain settings |
| S3 | OpenAPI and config tooling | `@redocly/openapi-core` (bundling), `swagger2openapi`, `yaml` (parsing with source positions), Ajv (schema validation bound by `JSONSchemaType<I…>`), `jsonpath-plus` (transforms) |
| S4 | Tests | **Vitest** for the generator. Generated SDKs use their own runner, matching Stainless output (Jest for TypeScript, as lithic-node does) |
| S5 | Release automation emitted into SDK repos | **release-please** |
| S6 | Studio front end | **Vue 3 + Vite** |
| S7 | CLI framework | `commander`, a thin layer over `core` |
| S8 | TypeScript output formatting | **Prettier 3**, in-process, pinned |

**Gate tooling**, copied from Amethyst: ESLint 9 flat config with `typescript-eslint` (type-aware) and
`eslint-plugin-sonarjs`, `eslint-config-prettier`, Prettier, Husky and `lint-staged`.

---

## Why each one

- **S1, Node 24.** It was the active LTS in October 2026, so it has the longest support window. It also
  gives ES2024 for the generator itself. Generated SDKs keep their own floors (Node 18+ for TypeScript,
  [F21](../02-spec/f21-typescript.md)).
- **S2.** Strict `node_modules` plus the workspace protocol make an upward import fail at install time.
  The supply-chain settings matter more here than in most projects, because stainlex's output ships
  inside other companies' products.
- **S3.** These libraries are borrowed because they are not the product ([build vs buy](../06-decisions/build-vs-buy.md)).
  `yaml` is named explicitly because it keeps source positions, and every diagnostic needs a line and
  column ([F4](../02-spec/f04-diagnostics.md)).
- **S4.** The generated TypeScript SDK's tests use Jest, because lithic-node does. Matching it keeps
  `scripts/test` and the CI workflow identical for migrated customers.
- **S8.** It is the formatter Stainless's own TypeScript SDKs use. It is pinned and run in-process, so a
  formatter upgrade is a deliberate, diffable event rather than drift.
