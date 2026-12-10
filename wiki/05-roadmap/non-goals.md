---
title: Non-goals
---

# Non-goals

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. The items below are things it deliberately will **not** do. Each one has a
reason, so it can be challenged on its merits rather than revisited by accident.

| Non-goal | Why |
|---|---|
| **A hosted SaaS, accounts, or telemetry** | Stainless's customers lost regeneration when a hosted service wound down. Stainlex must never recreate that dependency ([D7](../06-decisions/decision-log.md), [P8](../01-principles/principles.md)). |
| **Hosted preview packages, docs hosting or MCP hosting** (`pkg.stainless.com`, `*.stldocs.app`, `*.stlmcp.com` equivalents) | These run in the user's own CI and infrastructure instead ([publishing handover](../04-migration/publishing-handover.md)). |
| **Byte-identical output with Stainless** | Not achievable without Stainless's source, and users do not see it. Parity is measured on the public surface ([D15](../06-decisions/decision-log.md)). |
| **Reading other vendors' configs** (Speakeasy `gen.yaml`, Fern `generators.yml`, liblab) | The headline feature is `stainless.yml`. Other importers would be speculative scope. Revisit only on demand. |
| **New SDK languages Stainless never had** (Rust, Swift, Dart…) | Parity first. After v1, adding a target is extra work through the target contract ([F20](../02-spec/f20-target-contract.md)), not a rewrite. |
| **Non-OpenAPI inputs** (AsyncAPI, GraphQL, Protobuf) | Stainless was OpenAPI-only. Forge is exploring these. Revisit after v1. |
| **An LLM in the critical path** | Output must be deterministic ([P3](../01-principles/principles.md)). LLM assistance is an optional plugin, off by default ([D13](../06-decisions/decision-log.md)). |
| **Customer-specific features found in some Stainless SDKs** (workload identity, OpenTelemetry, Realtime, stream accumulators, Bedrock) | These were hand-written by the SDK owners, not generated ([raw 02](../99-method/raw/02-sdk-runtime-and-targets.md)). They survive migration as custom code ([F37](../02-spec/f37-custom-code-preservation.md)). |
| **Re-implementing Stainless's undocumented internals** | Only documented behaviour is a parity target ([D5](../06-decisions/decision-log.md)). Undocumented behaviour that a migration turns up is added deliberately, with evidence, never guessed. |

**Dated note, 2026-12-10 ([D133](../06-decisions/decision-log-phase-3.md), proposed).** Importing Runscope test definitions is allowed for [F48](../02-spec/f48-stainlex-monitor.md). The non-goal "reading other vendors' configs" still covers SDK-generator configs (Speakeasy `gen.yaml`, Fern `generators.yml`, liblab).
