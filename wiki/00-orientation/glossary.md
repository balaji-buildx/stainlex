---
title: Glossary
audience: everyone — especially useful if you are reading a single page out of context
---

# Glossary

These are the terms used throughout the stainlex wiki. Stainlex is an open-source SDK generator with the
full functionality of Stainless and native `stainless.yml` migration. Each term means exactly what is
written here, nothing looser. Where stainlex keeps a Stainless term unchanged, which it does whenever it
can ([P1](../01-principles/principles.md)), the definition says so.

---

## Inputs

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

## SDK structure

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

## Generator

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

## Repositories and workflow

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

## Platform

**Studio** — Stainless's web editor for config, spec, SDK preview and builds. Stainlex ships a
self-hosted Studio in v1 ([D4](../06-decisions/decision-log.md), [F43](../02-spec/f43-studio.md)).

**Language server** — The LSP server that provides diagnostics, completion and go-to-definition between
config and spec inside an editor. See [F44](../02-spec/f44-language-server.md).

**SDKJSON** — A machine-readable description of every SDK's public surface, used to build the API
reference on a docs site. See [F45](../02-spec/f45-docs-site.md).

**Code samples** — Per-language usage snippets written back into the OpenAPI spec (for example
`x-codeSamples`) so third-party docs tools can show them. See [F36](../02-spec/f36-code-samples.md).

## More SDK and generator terms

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

## Migration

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
