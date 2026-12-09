---
id: F47
title: stainlex MCP server
status: specified
area: platform
phase: 3
depends_on: [F4, F9, F20, F41, F42, F46]
stainless_keys: []
---

# F47 — stainlex MCP server

**Area: platform · Phase 3 (D129) · Stainless parity: none (Stainless had no MCP server for its generator)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is an **MCP server for the generator itself**: `stainlex mcp` lets a coding agent lint a
config, explain a diagnostic, look up a `stainless.yml` key, check a migration and build an SDK through the same
pipeline the [`stainlex` CLI](f42-stainlex-cli.md) calls. It is distinct from the MCP server stainlex generates
for an API ([F31](f31-mcp-server.md)). Added by [D130](../06-decisions/decision-log-phase-3.md) (proposed).

**Must do**
- **Command.** `stainlex mcp [--cwd <dir>]` serves MCP over stdio. It needs no account and no network
  ([P8](../01-principles/principles.md)).
- **Read-only tools.** Each returns JSON and calls the existing core service, adding no behaviour of its own:

| Tool | What it returns | Feature |
|---|---|---|
| `lint` | The diagnostics for a config and spec, as `stainlex lint --format json` prints them | [F4](f04-diagnostics.md) |
| `explain_diagnostic` | A diagnostic code's severity, meaning, owner and fix, from the catalogue | [F4](f04-diagnostics.md) |
| `lookup_config_key` | A `stainless.yml` key's meaning, owning feature, phase and honoured state | [F2](f02-config-file.md) |
| `schema` | The bundled JSON schema, or one key's subtree | [F2](f02-config-file.md) |
| `migrate_check` | The `stainlex migrate` report, without `--write` | [F46](f46-stainless-migration.md) |
| `diff` | The public-surface diff and breaking changes between two builds | [F41](f41-breaking-change-detection.md) |
| `release_status` | The pending release version and changelog | [F38](f38-versioning-and-release.md) |

- **Write tools.** `build` writes to an explicit `outputPath` only. `init` and `migrate` with `write` are dry-run
  unless the call sets `write: true`. None writes the integrated branch ([P5](../01-principles/principles.md)).
- **Resources.** The principles, the key mapping and the diagnostics catalogue, as read-only MCP resources.
- **Errors.** A pipeline Fatal returns as a tool error carrying the diagnostic code; it never crashes the server.
- **Determinism.** The same inputs give the same tool output ([P3](../01-principles/principles.md)).

**Acceptance**
1. An MCP client over stdio lists every tool above, and each returns the same result as its CLI command on the
   fixture workspace.
2. `lint` on a config with an unknown key returns `Config/UndocumentedKey` with its location.
3. `build` without `outputPath` is refused; with one, it writes only under that path.
4. `migrate` without `write: true` writes nothing.
5. With networking disabled, every tool succeeds on the fixture workspace.

---

**Depends on:** [F4](f04-diagnostics.md), [F9](f09-config-bootstrap.md), [F20](f20-target-contract.md),
[F41](f41-breaking-change-detection.md), [F42](f42-stainlex-cli.md), [F46](f46-stainless-migration.md)
**Applies:** [P3, P5, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)
