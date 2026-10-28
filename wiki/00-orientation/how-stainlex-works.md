---
title: How stainlex works
audience: everyone; engineers should follow up with the architecture page
---

# How stainlex works

Stainlex is an open-source SDK generator with the full functionality of Stainless. This page walks
through one generation run, start to finish, and names the feature that owns each stage. The package
layout and interfaces are in [architecture v2](../07-implementation/architecture-v2.md).

---

## One run, end to end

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

## Where you interact with it

| Interface | Use it for | Feature |
|---|---|---|
| `stainlex` CLI | Everything: `init`, `build`, `preview --watch`, `migrate`, `adopt`, `release` | [F42](../02-spec/f42-stainlex-cli.md) |
| CI action | Preview builds on spec PRs, and builds plus integration on merge | [F40](../02-spec/f40-preview-builds-and-ci.md) |
| Studio (self-hosted) | Editing config and spec with live diagnostics, an SDK preview, build history and branches | [F43](../02-spec/f43-studio.md) |
| Language server | The same diagnostics, completion and go-to-definition inside VS Code or any LSP editor | [F44](../02-spec/f44-language-server.md) |

All four call the same pipeline. The Studio and the language server are front ends; neither has
behaviour of its own ([P8](../01-principles/principles.md)).

---

## Where a Stainless customer enters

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
