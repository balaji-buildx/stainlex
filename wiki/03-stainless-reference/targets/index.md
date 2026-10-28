---
title: Stainless targets
---

# Stainless targets

Stainlex is an open-source SDK generator with the full functionality of Stainless. This folder has one page
per Stainless target. Each page covers:

- the target's maturity;
- its supported runtime versions;
- its language-specific API shape;
- every `targets.<lang>` config key;
- the registry it publishes to;
- the stainlex feature that implements it.

Behaviour shared by every SDK is documented once, in [SDK runtime features](../sdk-runtime-features.md).

| Page | Target | Stainless maturity | Stainlex feature |
|---|---|---|---|
| [TypeScript](typescript.md) | `typescript` (also deprecated `node`) | GA | [F21](../../02-spec/f21-typescript.md) |
| [Python](python.md) | `python` | GA | [F22](../../02-spec/f22-python.md) |
| [Go](go.md) | `go` | GA | [F23](../../02-spec/f23-go.md) |
| [Java](java.md) | `java` | GA | [F24](../../02-spec/f24-java.md) |
| [Kotlin](kotlin.md) | `kotlin` | GA | [F25](../../02-spec/f25-kotlin.md) |
| [Ruby](ruby.md) | `ruby` | GA | [F26](../../02-spec/f26-ruby.md) |
| [PHP](php.md) | `php` | GA (2026-01) | [F27](../../02-spec/f27-php.md) |
| [C#](csharp.md) | `csharp` | GA (2026-01) | [F28](../../02-spec/f28-csharp.md) |
| [Terraform](terraform.md) | `terraform` | GA per blog, "experimental" per docs | [F29](../../02-spec/f29-terraform.md) |
| [CLI](cli.md) | `cli` | GA (2026-01) | [F30](../../02-spec/f30-cli-target.md) |
| [MCP server](mcp.md) | `typescript.options.mcp_server` | experimental | [F31](../../02-spec/f31-mcp-server.md) |
| [OpenAPI](openapi.md) | `openapi` | — | [F32](../../02-spec/f32-openapi-target.md) |
| [SQL](sql.md) | `sql` | experimental | [F33](../../02-spec/f33-sql-target.md) |
