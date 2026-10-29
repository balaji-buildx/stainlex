# stainlex

**An open-source SDK generator with the full functionality of Stainless, and it reads your existing
`stainless.yml` as-is.**

Give stainlex an OpenAPI spec and a config, and it generates idiomatic, publish-ready SDKs for
TypeScript, Python, Go, Java, Kotlin, Ruby, PHP and C#, plus a Terraform provider, a CLI and an MCP
server. Every SDK includes:

- retries, pagination, streaming, typed errors and webhook verification;
- generated tests;
- a README and changelog;
- automated release PRs.

Hand-written code in your SDK repos survives every regeneration.

Stainless wound down its hosted SDK generator on 2026-05-18. Stainlex lets its customers keep
regenerating and releasing without a breaking change for their users:

- an unchanged `stainless.yml` is a valid stainlex config;
- `stainlex adopt` takes over an existing Stainless-generated repository with its custom code intact.

> **Status:** phase 1, milestone M0 (walking skeleton). `stainlex build` and `stainlex lint` generate
> and check a TypeScript SDK for a small fixture API. Everything else is specified in the
> [wiki](wiki/README.md) and not built yet.

## Read this first

| | |
|---|---|
| [What we are building](wiki/00-orientation/what-we-are-building.md) | The whole idea, one page |
| [Why now](wiki/00-orientation/why-now.md) | The Stainless wind-down and what it left customers holding |
| [Specification](wiki/02-spec/index.md) | All 46 features, with phase and status |
| [Migration](wiki/04-migration/index.md) | Moving from Stainless with zero breaking changes |

## Principles in one line each

Stainless compatibility is a contract · the public surface belongs to your users · deterministic output ·
idiomatic code per language · custom code is never lost · loud diagnostics with fixes · one runtime
contract for every target · local-first with no telemetry · editions, not surprises · no paywalls.
[Details](wiki/01-principles/principles.md).

## Build and run

Node 24 and pnpm 11 are required.

- `pnpm install && pnpm build` builds every package and the CLI.
- `pnpm check` runs the full gate: harness, lint, typecheck, build, unit and end-to-end tests.
- `node apps/cli/dist/main.js build` generates an SDK from the directory holding `.stainless/workspace.json`,
  which names the spec, the config and each target's `output_path`. `lint` checks the same inputs
  without writing anything. `test/fixtures/acme/m0` is a working example.
- In M0, point `output_path` at a directory you do not work in: `build` refuses one that holds `.git` or
  any file it does not write ([F42](wiki/02-spec/f42-stainlex-cli.md)).

## Tooling

- `pnpm install && pnpm wiki:serve` serves the wiki as a browsable site at http://localhost:3100.
- `python tools/verify-wiki.py` checks links, orphans, indexes, page budget, front-matter and migration
  key coverage.
- `python tools/generate-exports.py` regenerates `wiki/_exports/`.

*Stainlex is an independent project. It is not affiliated with Stainless or Anthropic. "Stainless" is
used only to describe compatibility.*
