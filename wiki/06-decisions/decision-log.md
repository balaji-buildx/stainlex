---
title: Decision log
count: 18
date: 2026-10-28
---

# Decision log

These are the decisions taken about **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. They are recorded so later readers know
each one was chosen on purpose, not fallen into by default. Each entry names who decided and which
features it drives.

D1–D8 were taken when the project was set up. D9–D18 answer open questions Q1–Q10, settled by
the user on 2026-10-28; [open questions](open-questions.md) keeps the trail of how each was resolved.

---

### D1 — The project lives at `C:\AtoaWorkspace\stainlex`

Decided by the user on 2026-10-28. Stainlex sits next to Amethyst and follows the same wiki and tooling
conventions.

**Why.** It reuses a wiki structure, verification tooling and working conventions that have already been
proven. Stainlex itself contains no Atoa-specific code or configuration. It is an independent open-source
project that happens to be developed in this workspace.

---

### D2 — The generator is written in TypeScript on Node

Decided by the user on 2026-10-28. This drives [architecture v2](../07-implementation/architecture-v2.md)
and [stack decisions v2](../07-implementation/stack-decisions-v2.md).

**Why.** TypeScript has the richest OpenAPI tooling: parsers, `$ref` bundlers and JSON-Schema validators.
It distributes through `npx` and npm with no separate binary build. It has the largest pool of likely
contributors. It also lets the Studio and the language server share one codebase with the pipeline, so
they can stay front ends with no logic of their own ([P8](../01-principles/principles.md)). Go and Rust
were considered. Both would give a single static binary, but each has a thinner OpenAPI and templating
ecosystem and a smaller contributor pool.

---

### D3 — v1 SDK targets are TypeScript, Python and Go

Decided by the user on 2026-10-28. This drives [F21](../02-spec/f21-typescript.md),
[F22](../02-spec/f22-python.md), [F23](../02-spec/f23-go.md) and the [build order](../05-roadmap/build-order.md).

**Why.** These are the three SDKs most companies ship first, and the three that the most Stainless
customers have in production. The remaining languages (Java, Kotlin, Ruby, PHP and C#) come in phase 4.
The non-SDK targets (Terraform, CLI, MCP and SQL) come in phase 5. Until a target ships, its config keys
are still accepted. Enabling such a target raises a `Config/NotYetHonoured` Warning: the target is
skipped and the others build ([P1](../01-principles/principles.md), [F2](../02-spec/f02-config-file.md)).

---

### D4 — v1 ships both the CLI and a self-hosted Studio

Decided by the user on 2026-10-28. This drives [F42](../02-spec/f42-stainlex-cli.md),
[F43](../02-spec/f43-studio.md) and [F44](../02-spec/f44-language-server.md).

**Why.** Many Stainless customers worked mainly in the Studio: they edited config with live diagnostics,
previewed the SDK shape and ran builds there. Offering only a CLI would make migration feel like a
downgrade. The Studio is self-hosted and calls the same pipeline the CLI does ([D7](#d7--self-hosted-only-no-telemetry)).

---

### D5 — `stainlex.yml` accepts every documented `stainless.yml` key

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

### D6 — Every Stainless paid-tier feature is free

Decided on 2026-10-28; this follows from the project being open source. It drives
[P10](../01-principles/principles.md) and [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md).

**Why.** Stainlex has no hosted service to charge for. The features Stainless gated on price are OAuth
client credentials, webhooks, mock-server tests, breaking-change detection, generator pinning, removing
attribution, and unlimited endpoints and preview builds. Several of them, breaking-change detection above
all, are exactly what a migrating customer needs to prove nothing broke.

---

### D7 — Self-hosted only, no telemetry

Decided on 2026-10-28, as an extension of the user's choice of a self-hosted Studio. It drives
[P8](../01-principles/principles.md) and the [non-goals](../05-roadmap/non-goals.md).

**What it means.** There is no stainlex SaaS, no account and no phone-home. Preview packages, the docs
site, the MCP server and release automation all run in the user's own CI and infrastructure.

**Why.** When Stainless's hosted service wound down, its customers lost the ability to regenerate their
SDKs ([why now](../00-orientation/why-now.md)). A tool built for those customers must never recreate that
dependency.

---

### D8 — Built standalone, not on Cloudflare Forge

Decided by the user on 2026-10-28. This drives [build vs buy](build-vs-buy.md) and
[architecture v2](../07-implementation/architecture-v2.md).

**Why.** Forge (Apache-2.0, released 2026-09-28) is a pluggable transformer pipeline. When checked, it did
not read `stainless.yml`, its SDK generators were still listed as "upcoming", and it said nothing about
preserving custom code. Building on it would tie stainlex's headline features to an early-stage upstream
whose priorities are Cloudflare's own. Stainlex will instead be compared against Forge continuously. If
Forge matures, a Forge transformer that emits through stainlex's SDK model could be added later as an extra
front end; that is not a dependency.

---

### D9 — The generator is licensed Apache-2.0

Decided by the user on 2026-10-28 (was Q1).

**Why.** It carries an explicit patent grant, which companies want before running a tool in CI. It
also matches Cloudflare Forge and the default licence of Stainless-generated SDKs. The licence of each
*generated* SDK stays the customer's choice, through `settings.license`
([F34](../02-spec/f34-readme-and-repo-scaffolding.md)).

---

### D10 — "stainlex" stays a working title until a trademark search

Decided by the user on 2026-10-28 (was Q2).

**What it means.** The name is used internally. Before the first public release, a trademark search is
run and the public name is chosen. Compatibility is always described factually ("reads
`stainless.yml`"), never as an affiliation.

---

### D11 — Generated tests use upstream Prism, behind a swappable interface

Decided by the user on 2026-10-28 (was Q3). This drives [F35](../02-spec/f35-tests-and-mock-server.md)
and the `IMockServer` port in [architecture v2](../07-implementation/architecture-v2.md).

**What it means.**
- The mock server is upstream Prism (`@stoplight/prism-cli`, Apache-2.0), started through
  `scripts/mock`.
- `settings.mock_server: steady` is accepted as an alias, with a Note diagnostic.
- If the conformance suite exposes fidelity gaps, a stainlex-native server can replace Prism behind the
  same interface.

---

### D12 — Target writers are hybrid: typed code models plus static runtime files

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

### D13 — LLM assistance is an optional plugin, off by default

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

### D14 — The Studio stores its state in Postgres; git wins on import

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

### D15 — Parity is measured on the public surface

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

### D16 — The 2026-05-17 schema capture is the newest Stainless schema available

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

### D17 — Where Stainless SDKs disagreed, reproduce them; uniformity is an opt-in edition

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

### D18 — The provisional behaviours and names are confirmed; an unknown target name is an Error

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
