---
title: Coverage
date: 2026-10-28
---

# Coverage

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. This page shows that every documented Stainless capability lands in three
places:

- a reference page that documents it ([03](../03-stainless-reference/index.md));
- the stainlex feature that implements it ([02](../02-spec/index.md));
- the migration row that says how an existing customer's use of it carries across ([04](../04-migration/index.md)).

It also lists the gaps that remain.

---

## Numbers

| Item | Count | Where |
|---|---:|---|
| `stainless.yml` key paths documented | **400** | [config reference](../03-stainless-reference/config-reference.md) and its four sub-pages |
| Key-mapping rows (adds aliases, deprecated forms and placement variants) | **451** | [key mapping](../04-migration/key-mapping.md) |
| — honoured | 436 | |
| — honoured (local), i.e. tied to a hosted Stainless service and given a local meaning | 7 | |
| — renamed, i.e. read under a new name with a diagnostic (for example `targets.node`, `settings.disable_tests`) | 8 | |
| — unsupported | **0** | |
| `x-stainless-*` extensions documented | **28** | [OpenAPI extensions](../03-stainless-reference/openapi-extensions.md) |
| Extension mapping rows (29 names + 13 sub-keys) | 42 | [extension mapping](../04-migration/key-mapping-extensions.md) |
| Stainless diagnostic codes catalogued | **218** (7 Fatal, 70 Error, 79 Warning, 62 Note) | [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md) |
| Stainlex-only diagnostic codes | 17 | [F4](../02-spec/f04-diagnostics.md) |
| Targets documented and specified | 13 (12 targets plus the MCP server option) | [targets](../03-stainless-reference/targets/index.md), F21–F33 |
| Features specified | 46 | [specification](../02-spec/index.md) |

---

## How coverage was proven

The checks below ran on 2026-10-28 and all passed:

1. **`tools/verify-wiki.py` section 7.** Every backticked key in the first column of a config-reference
   table, and every extension in the extension catalogue, appears in the key mapping. Every extension is
   also cited by at least one feature page.
2. **A stricter one-off check by the review agent.** It confirmed four things:
   - every reference key has a mapping row;
   - the reference's owner cell equals the mapping's owner;
   - each mapped key is claimed in `stainless_keys` front-matter by **exactly one** feature page, the one
     the mapping names;
   - no `stainless_keys` entry lacks a mapping row.

   Result: 0 problems.
3. **Traceability.** All 495 keys and extensions were traced to `raw/*` or to a cited Stainless page.
   Keys that stainlex invents, such as `.stainlex/workspace.json` and `generator_version`, are labelled
   as stainlex additions.
4. **Paraphrase check.** Ten pages were compared against the live Stainless docs. Five near-verbatim
   table cells were rewritten in our own words.

---

## Area-by-area map

| Stainless area | Reference | Stainlex features | Migration |
|---|---|---|---|
| OpenAPI handling, transforms, extensions | [extensions](../03-stainless-reference/openapi-extensions.md), [config reference](../03-stainless-reference/config-reference-readme-openapi-settings.md) | F1, F5, F7, F8 | [extension mapping](../04-migration/key-mapping-extensions.md) |
| Config structure, editions, diagnostics | [config reference](../03-stainless-reference/config-reference.md), [editions](../03-stainless-reference/editions.md), [diagnostics](../03-stainless-reference/diagnostics-catalogue.md) | F2, F3, F4, F6 | [config mapping](../04-migration/key-mapping-config.md), [resources mapping](../04-migration/key-mapping-resources.md) |
| SDK runtime | [runtime features](../03-stainless-reference/sdk-runtime-features.md), [client and runtime keys](../03-stainless-reference/config-reference-client-and-runtime.md) | F10–F19, F20 | [config mapping](../04-migration/key-mapping-config.md) |
| Targets | [targets](../03-stainless-reference/targets/index.md), [target keys](../03-stainless-reference/config-reference-targets.md) | F21–F33 | [targets mapping](../04-migration/key-mapping-targets.md) |
| README, tests, code samples | [README/OpenAPI/settings keys](../03-stainless-reference/config-reference-readme-openapi-settings.md) | F34, F35, F36 | [config mapping](../04-migration/key-mapping-config.md) |
| Repos, custom code, releases, publishing | [repo and release](../03-stainless-reference/repo-and-release.md) | F37, F38, F39, F41 | [repo adoption](../04-migration/repo-adoption.md), [publishing handover](../04-migration/publishing-handover.md) |
| Studio, CLI, Action, language server | [platform workflow](../03-stainless-reference/platform-workflow.md) | F40, F42, F43, F44 | [publishing handover](../04-migration/publishing-handover.md) |
| Docs platform | [docs platform](../03-stainless-reference/docs-platform.md) | F45, F36 | [publishing handover](../04-migration/publishing-handover.md) |
| Pricing tiers | [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md) | All features ([P10](../01-principles/principles.md)) | — |
| Wind-down and prior art | [overview](../03-stainless-reference/overview.md), [raw 04](raw/04-wind-down-and-prior-art.md) | F46 | [overview](../04-migration/overview.md), [runbook](../04-migration/runbook.md) |

---

## Known gaps

Each gap is recorded on the page it affects as **UNCONFIRMED**. The main ones:

| Gap | Affects | Status |
|---|---|---|
| Keys added after the 2026-05-17 schema capture, and keys mentioned only in prose | [D5](../06-decisions/decision-log.md), [D16](../06-decisions/decision-log.md) | Open. Real customer configs are the best fixtures |
| Exact normalizer v1/v2 and name-inference rules | F7 and public-surface parity | Open. This is the largest parity risk; measured against reference SDKs in phase 2 |
| `fake_page` pagination, `client_settings.response_headers`, `settings.normalizer` value form | F13, F10, F3 | Open against Stainless; stainlex's behaviour is decided ([D18](../06-decisions/decision-log.md)) |
| Per-language behaviour where Stainless SDKs disagreed (Ruby 409, Go timeout, PHP timeout, Kotlin async streaming, C# timeout retry) | F20 | Decided: reproduce under Stainless editions ([D17](../06-decisions/decision-log.md)) |
| OAuth2 client-credentials token request details | F11 | Open. The two Stainless sources conflict; F11 follows the client-settings guide |
| Runtime minimum versions the generator defaulted to | F21–F28 | Open. Only values observed in real SDKs are known |
| C# runtime behaviour | F28 | Least verified target |
| Starter and Pro prices | [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md) | Not needed; every feature is free here |
| `app.stainless.com/transition` contents | [migration overview](../04-migration/overview.md) | HTTP 522 throughout |
| What the `.stats.yml` hashes are computed over | [repo adoption](../04-migration/repo-adoption.md) | Adoption pins spec and config from the export instead |

### Ownership calls worth revisiting

The review applied the rule "the key mapping's owner wins". The rule was applied literally, so a few
owners are defensible but not the most natural fit. These are candidates to move:

- `resources.*.custom` → F37
- `standalone_api` → F7
- `x-stainless-only` → F15
- `x-stainless-soft-required` → F19
- `multipart_settings` → F15
- `codeflow.code_owners` → F38
- `readme.example_requests.python.raw_streaming_response` → F34
