---
id: F42
title: stainlex CLI
status: specified
area: platform
phase: 1
depends_on: [F1, F2, F3, F4, F20]
stainless_keys: []
---

# F42 — `stainlex` CLI

**Area: platform · Phase 1 · Stainless parity: full (local equivalents of every `stl` workflow command)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the **generator's own command-line tool**, the primary way to run stainlex
on a laptop or in CI. Every capability is reachable from it, and it needs no account, no network
service and no API key ([P8](../01-principles/principles.md)). The CI action
([F40](f40-preview-builds-and-ci.md)), the Studio ([F43](f43-studio.md)) and the language server
([F44](f44-language-server.md)) call the same pipeline. It is distinct from the end-user CLI that
stainlex generates for an API ([F30](f30-cli-target.md)).

**Must do**
- **Commands.** Each exists because a feature needs it; there are no others.

| Command | What it does | Feature |
|---|---|---|
| `stainlex init` | Bootstrap a config from a spec and write a workspace file | [F9](f09-config-bootstrap.md) |
| `stainlex lint [--watch]` | Ingest, transform and normalise; print diagnostics only | [F4](f04-diagnostics.md) |
| `stainlex build [--target <t>...]` | Full pipeline: emit, format, lint, test; write each target to its output path | [F20](f20-target-contract.md)–[F35](f35-tests-and-mock-server.md) |
| `stainlex build --integrate` | Also commit to `generated` and run the merge chain onto the integrated branch | [F37](f37-custom-code-preservation.md) |
| `stainlex preview [--base <rev>] [--watch]` | Build the base revision and the working tree, then show the diagnostics delta, SDK diff and breaking changes; rebuild on change with `--watch` | [F40](f40-preview-builds-and-ci.md) |
| `stainlex diff <base> [<head>] [--breaking]` | SDK and public-surface diff between two revisions | [F41](f41-breaking-change-detection.md) |
| `stainlex conformance --target <t>` | Run the conformance suite | [F20](f20-target-contract.md) |
| `stainlex schema` | Print the bundled config JSON schema | [F2](f02-config-file.md) |
| `stainlex spec --transformed` | Print the spec after `openapi.transforms` | [F5](f05-openapi-transforms.md) |
| `stainlex release status` | Next version, changelog preview and maturity-ladder position | [F38](f38-versioning-and-release.md) |
| `stainlex migrate [--check-export] [--write]` | Read a `stainless.yml` and spec; write the migration report; check exported copies are complete | [F46](f46-stainless-migration.md) |
| `stainlex adopt <repo>` | Take over a Stainless-generated repo | [F46](f46-stainless-migration.md) |
| `stainlex workspace init` / `status` | Create or show the workspace file | [F2](f02-config-file.md) |
| `stainlex studio [--port <n>]` | Start the self-hosted Studio | [F43](f43-studio.md) |
| `stainlex lsp --stdio` | Start the language server | [F44](f44-language-server.md) |

- **Workspace discovery.** Read `.stainless/workspace.json` (and the legacy `stainless-workspace.json`)
  natively ([P1](../01-principles/principles.md)), discovered by walking up from the current directory.
  Its `openapi_spec`, `stainless_config` and `targets.<lang>.output_path` fields are honoured; `project`
  names a hosted Stainless project and is ignored with a Note. Without a workspace file, fall back to
  `openapi.yml` or `openapi.json` plus `stainlex.yml`, `stainless.yml` or `*.stainless.yml` in the
  current directory ([workspace docs](https://www.stainless.com/docs/reference/workspace/)). The file
  format is owned by [F2](f02-config-file.md).
- **Global flags:** `--spec <path>` (repeatable: several root specs are combined, [F1](f01-openapi-ingestion.md)), `--allow-remote-refs`, `--config <path>`, `--format pretty|json|jsonl|yaml`,
  `--fail-on never|note|warning|error|fatal` (default `error`), `--debug`, `--version`.
- **Exit codes.** `0` success; `1` a diagnostic at or above `--fail-on`, or a failed build, format, lint
  or test step; `2` invalid usage; `3` an internal error (always reported with a stack trace under
  `--debug`).
- **Machine output.** `--format json` prints diagnostics and results in a documented, versioned schema
  that the CI action and the Studio consume.
- **Determinism.** The same inputs and generator version produce byte-identical output, and the CLI
  writes nothing outside the configured output paths and the repo it is integrating
  ([P3](../01-principles/principles.md)).
- **Offline.** No command makes a network request except git operations the user asked for, and the
  registry calls inside the user's own publish workflows.

**Stainless behaviour honoured** — every `stl` command has a local equivalent or is not applicable
([quickstart CLI](https://www.stainless.com/docs/quickstart-cli/),
[stainless-api-cli](https://github.com/stainless-api/stainless-api-cli)):

| `stl` | Stainlex |
|---|---|
| `init`, `workspace init/status` | `init`, `workspace init/status` |
| `preview` / `dev` (`--watch`) | `preview` (`--watch`) |
| `lint` (`--watch`) | `lint` (`--watch`) |
| `builds create`, `builds compare`, `builds:diagnostics list` | `build`, `diff`, `lint --format json` |
| `projects:configs guess` | `init`; LLM drafting is [D13](../06-decisions/decision-log.md) |
| `projects:branches *` | Ordinary git branches of the config ([F40](f40-preview-builds-and-ci.md)) |
| `auth`, `orgs`, `projects`, `user`, `builds:target-outputs`, `mcp` | Not applicable: no hosted service |
| `skills` | Out of scope |

References: [platform workflow](../03-stainless-reference/platform-workflow.md).

**Out of scope**
- Publishing from a laptop. Publishing runs in CI ([F39](f39-publishing.md)).
- A TUI. Stainless's `stl preview` opened one; `stainlex preview` prints a report and links to the
  Studio for interactive browsing.

**Evidence**
- https://www.stainless.com/docs/quickstart-cli/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/workspace/, retrieved 2026-10-28.
- https://github.com/stainless-api/stainless-api-cli, retrieved 2026-10-28.
- Notes: [raw 06 §17](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §2](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. In a directory containing only `openapi.yml` and an unchanged `stainless.yml`, `stainlex build` with
   networking disabled produces every target that has shipped. In phase 1 that is TypeScript only.
2. A workspace file with `project: acme` and per-target `output_path`s builds into those paths and
   prints one Note about `project`.
3. `stainlex lint --fail-on warning` exits `1` when a Warning is present and `0` with `--fail-on error`.
4. `stainlex build` run twice produces byte-identical output trees.
5. `stainlex lint --format json` output validates against the published result schema.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F2](f02-config-file.md), [F3](f03-editions.md),
[F4](f04-diagnostics.md), [F20](f20-target-contract.md)
**Applies:** [P1, P3, P6, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)
