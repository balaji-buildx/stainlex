---
title: Phase 3 implementation plan (v1)
version: 1
status: draft 2026-12-09, awaiting the user's approval (proposed D129–D131)
phase: 3
---

# Phase 3 implementation plan (v1)

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Phase 3 is **MCP servers and the generated CLI**. It was moved ahead of the Studio and the
language server by the user on 2026-12-09 (proposed [D129](../06-decisions/decision-log-phase-3.md)).

**Phase 3 ends when:**
- a `stainless.yml` that sets `targets.typescript.options.mcp_server` builds a TypeScript SDK whose
  `packages/mcp-server` runs locally over stdio and HTTP, with code execution in a local Deno sandbox and a bundled
  docs index;
- a config with `targets.cli` builds a Go CLI that passes the CLI conformance driver and F30's acceptance lines;
- an agent can drive stainlex itself through `stainlex mcp`;
- all three are measured against pinned Stainless output where Stainless has an equivalent, and no generated file
  names a Stainless host.

**Features.**
- Targets: [F31 MCP server](../02-spec/f31-mcp-server.md) (an option of the TypeScript target),
  [F30 CLI target](../02-spec/f30-cli-target.md) (wraps the Go SDK).
- Platform: [F47 stainlex MCP server](../02-spec/f47-stainlex-mcp.md) (new, proposed D130).

**Carry-over.** The items phase 2 re-owned "to phase 3" (D114–D126, the F-pages' `open_in_later_phase` lists and
[pending work: phase 2](../05-roadmap/pending-work-phase-2.md)) move to the Studio phase, now phase 4, except the
Deno reconnect row (D115), which this phase needs because F31's code tool runs on Deno. D129 lists each item.

The plan argues from the [specification](../02-spec/index.md), the [principles](../01-principles/principles.md),
[architecture v2](architecture-v2.md), the [Stainless reference](../03-stainless-reference/index.md) and the
[conventions](conventions/index.md). It mirrors the [phase 2 plan](phase-2-plan-v1.md): evidence first, then seams,
then lanes, then proof.

---

## 1. What the recon found (2026-12-09, `origin/main` at `62180c5b`)

Three read-only surveys preceded this plan: the Stainless evidence, the code's seams, and the process.

1. **Specs exist; evidence does not.**
   - F30 and F31 are `specified` (phase 5 until D129), five acceptance lines each.
   - No pinned tree contains `packages/mcp-server` or `cmd/`: every `test/reference/*/reference.json` include filter
     leaves them out. `stainless-api-typescript` and `stainless-api-cli` are not pinned.
   - The only indirect evidence: isaacus-typescript at `3c85fd30` lists `packages/mcp-server/package.json` and
     `packages/mcp-server/yarn.lock` as release-please extra-files of the root package
     (`packages/release/src/services/release-reference.spec-support.ts`).
2. **Real configs use both.**
   - 5 of the 22 real configs under `test/fixtures/config/real/` set `mcp_server`: inboundemail, isaacus, lightspark
     grid, open-mrp and stainless-v0. open-mrp runs code execution locally on Deno and disables the docs tool.
   - 2 set `targets.cli`: grid (`binary_name: grid`) and stainless-v0 (`stl`, production repo
     `stainless-api/stainless-api-cli`, `go_sdk_version: v0.30.0`, Homebrew tap, `publish.macos`).
   - 4 of the 5 MCP configs set `enable_all_resources`. No schema, wiki page or raw note mentions it, so today it
     raises `Config/UndocumentedKey`.
3. **F31 depends on F45**, which depends on the phase-4 languages. No SDKJSON code exists, and the Stainless
   `@stainless/sdk-json` package cannot be used (raw 06 §18).
4. **What blocks the code.**
   - The SDK's `pnpm-workspace.yaml` deliberately has no `packages` list
     (`packages/targets/typescript/src/constants/sdk-pnpm-workspace.constant.ts`).
   - The SDK model has no TypeScript options model (options live on `IClientModel`), no CLI model, and no `mcp` or
     `cli` fields on methods or resources (`packages/sdk-model/src/interfaces/`).
   - `ToolchainKind` has no `deno`; Deno is installed only in CI's matrix job.
   - `tools/check-file-placement.mjs` lets a target import only `@stainlex/sdk-model` and `@stainlex/writer-kit`, so
     a CLI target cannot use target-go's naming, yet its commands must call the Go SDK by its exact names.
   - `ITargetWriter` needs an `ILanguageProfile` (about 40 members) for the README and `api.md`.
5. **Diagnostics today.**
   - F31's keys live under the shipped TypeScript target, so they raise `Config/NotYetHonoured` as an **Error**
     (`unhonoured-key-report.service.ts`, `resolveTier`).
   - `targets.cli` is a Warning that skips the target; it needs `go` (`target-dependencies.constant.ts`).
   - `MCP/NoToolsEnabled` and `CLI/Unsupported{MethodType,Cookie,ContentType}` are already in the catalogue.
6. **The hosted-name guard** (`tools/check-no-hosted-stainless.mjs`) does not ban `stainless.com`, `stlmcp.com` or
   `api.stainless.com`. F31 acceptance 5 needs them absent from generated output.
7. **Conflicts on record**, to settle from pinned evidence:
   - MCP flag names: `--allowed-methods` ([MCP target](../03-stainless-reference/targets/mcp.md)) versus
     `--code-allowed-methods` (raw 06 §11), plus `--socket`, `--tools` and the default port;
   - the method-level `cli.format` enum lacks `jsonl`;
   - `--format-error` versus `--transform-error`;
   - a Homebrew formula (config reference) versus a cask (the published `stl`);
   - upstream's code tool defaults to a hosted sandbox; F31 makes local Deno the only mode.
8. **Where phase numbers live.** F-page front-matter (which generates
   `packages/config/src/constants/key-ownership.constant.ts`), `apps/cli/src/constants/later-phase-commands.constant.ts`
   (studio and lsp, phase 3), the `Config/NotYetHonoured` message and one spec asserting "phase 4"
   (`unhonoured-key-report.service.spec.ts`), the build order, the spec index, pending work and the agent brain.
9. **The feature count.** `tools/verify-wiki.py` checks F1–F46 for gaps, and `CLAUDE.md` says "46 features".

---

## 2. Milestone shape

```
M8 evidence + seams ──┬─> M9  MCP server, F31 ───────┐
   (blocks M9, M10)    └─> M10 CLI target, F30 ───────┼─> M12 proof, parity and close
M11 stainlex MCP, F47 (needs no upstream evidence) ───┘
```

- **M8** blocks the two target lanes. M11 starts at once, in parallel with M8.
- **M9 and M10** run side by side after M8. They share no files beyond the seams M8 lands.
- **Branches.** `p3-integration` is cut from `origin/main`. Lane branches stack on it; nothing is built on `main`.
- **Numbering.** Tasks continue in hundreds: M8 700–739, M9 740–789, M10 790–839, M11 840–869, M12 870–899.
  Decisions continue from D129.
- **Why M9 and M10 are drafts.** Under the never-invent rule, the generated files' exact shapes depend on what M8
  pins. Their designs are written now with an "evidence-dependent items" table; their task plans are written after
  the M8 gate, for approval. M11 has no upstream to observe, so it is designed and tasked now.

**Pages:** [phase 3 milestone pages](phase-3/index.md).

---

## 3. M8 — evidence and seams (about 40 tasks; blocks M9 and M10)

[M8 design](phase-3/m8-design-v1.md) · [M8 task plan](phase-3/m8-evidence-plan-v1.md)

- **8a. Build vs buy re-check** ([build vs buy](../06-decisions/build-vs-buy.md), build-order rule 3): open
  MCP-from-OpenAPI and CLI-from-OpenAPI generators, re-scored. The outcome is a D-number.
- **8b. Pinned evidence**, by SHA with `test/parity/pinned-source.ts`, `include` widened to
  `packages/mcp-server/**`, `cmd/**` and `pkg/cmd/**`.
  - MCP, at least three: isaacus-typescript and grid-js-sdk re-pinned at a commit that has the subpackage, plus
    stainless-api-typescript, and open-mrp or inboundemail SDKs where public.
  - CLI, at least three: stainless-api-cli (generated mixed with hand-written code; each file classified by the
    phase 2 provenance rule, [phase 2 plan](phase-2-plan-v1.md) Appendix A), the grid CLI if public, and others found
    by a code search for Stainless-generated repos with `cmd/` and `.goreleaser.yml`.
  - **Floor:** fewer than three per target means stop and ask.
- **8c. Observed-output pages** under [03-stainless-reference](../03-stainless-reference/index.md), each claim cited
  to file, line and SHA: `mcp-server-output-observed-v1.md` and `cli-output-observed-v1.md`. They settle every
  conflict in §1.7 and the UNCONFIRMED items on the two target pages, including `enable_all_resources`.
- **8d. Seams.**
  - SDK model: `ITypeScriptTargetModel` with `mcpServer`, `ICliTargetModel`, per-method and per-resource MCP and CLI
    exposure; config interfaces extended.
  - A second package in the TypeScript SDK: `packages/mcp-server` as a standalone subpackage built by the SDK's
    scripts, as isaacus does (output without `mcp_server` stays byte-identical); releases follow isaacus (extra-files
    of the root package); a second npm publish.
  - Toolchain: `ToolchainKind.deno`; stack decisions v6 (written by M8 task 712) pins Deno,
    `@modelcontextprotocol/sdk` and the Go CLI libraries chosen from 8c; offline seeds for all three.
  - A local docs index, owned by F31 (proposed D131): `packages/docs-index` holds the builder, core runs it as
    `ArtefactKind.docsIndex` and writes it into the MCP package; F45 builds SDKJSON on it later.
  - The CLI target may import `@stainlex/target-go/naming` only, from `packages/targets/cli/src/` (a placement-rule
    exception).
  - The CLI driver stages the Go SDK beside the CLI (`dependencyTargets`); the MCP driver is keyed `mcp` and builds
    the TypeScript target (`buildTarget`).
  - The hosted-name guard's `--sdk-output` mode gains the Stainless hosts.
  - The phase renumber (D129) in code, wiki and agent brain, with F47 added to the feature count.
  - An audit that the F39-owned `mcp_server.publish.docker*` and `targets.cli.publish.*` keys are not passing
    silently (P1).
- **8e. Walking skeletons.** A `packages/mcp-server` that lists two tools over stdio, and a CLI with one command
  against the scripted server through a new CLI conformance driver.

**Gate.** Evidence pinned and recorded; both observed pages written with no open conflict; seams merged; skeletons
green; `pnpm check` green on Windows; `verify-wiki`, the key-ownership check and `check-phase-gate.py --self-test`
pass after the renumber.

---

## 4. M9 — MCP server, F31 (about 45 tasks)

[M9 design (draft)](phase-3/m9-mcp-design-v1.md)

1. Package scaffold, the README with client install links, and the "permissions are not a security boundary" note.
2. Config: every F31 key honoured; `targets.node.options.mcp_server` read as the TypeScript key; the deprecated keys
   raise a Note (§10 row 18); `MCP/NoToolsEnabled` an Error.
3. The docs tool over the bundled index; `mcp: false` methods left out.
4. The code tool: a local Deno subprocess (read the SDK, reach only the API host, no write, no subprocess) with static
   method permissions checked before execution.
5. The server: `instructions`, stdio, Streamable HTTP and a Unix socket; header auth or a server-held key.
6. OAuth: protected-resource metadata and the authorization-code flow, with tokens in memory only.
7. The Cloudflare Worker: its own OAuth server and consent page, no code execution.
8. Distribution: an MCPB bundle (deterministic zip), the Dockerfile and image workflow, the second npm publish.
9. An MCP conformance driver (an MCP client that lists tools, runs scripts and searches docs) and
   `f31-acceptance-1` to `-5`.

**Gate.** F31 acceptance 1–5; conformance green through the MCP driver; the hosted-name guard clean on output.

---

## 5. M10 — CLI target, F30 (about 45 tasks)

[M10 design (draft)](phase-3/m10-cli-design-v1.md)

1. `packages/targets/cli`: a shipped writer and its language profile, `runtime/` Go templates in the observed shape,
   registration, `go` required.
2. The command tree: `<binary> <resource> [<sub>…] <method>`, kebab-case, `$client` methods at the top level.
3. Input: flags from parameters, a JSON or YAML body on stdin, `@path`, `@file://`, `@data://` and `\@`, multipart.
4. Output: the seven formats, GJSON transforms, error format and transform, target and per-method defaults.
5. Lazy pagination into a pager, 429 and rate-limit handling, global flags, credentials from `read_env`.
6. The `explore` terminal UI.
7. Completion scripts and man pages, deterministic.
8. `CLI/Unsupported*` Warnings and the `cli.2025-10-08` edition.
9. Publishing: a goreleaser registry publisher, a Homebrew cask, notarisation checks, release assets, against local
   fakes.
10. The CLI conformance driver and `f30-acceptance-1` to `-5`.

**Gate.** F30 acceptance 1–5; the CLI conformance driver green on every expressible row, with N/A rows reasoned.

---

## 6. M11 — stainlex MCP server, F47 (about 25 tasks)

[M11 design](phase-3/m11-stainlex-mcp-design-v1.md) · [M11 task plan](phase-3/m11-stainlex-mcp-plan-v1.md)

`stainlex mcp` serves the generator's own pipeline to agents over stdio: read-only tools first (lint, explain a
diagnostic, look up a config key, schema, migrate check, release status, diff), write tools that write only to an
explicit output path and dry-run by default, and the wiki's principles and key mapping as MCP resources. It runs
locally, reads no network and never writes the integrated branch (P5, P8).

**Gate.** F47 acceptance lines; an in-process MCP client e2e covering every tool.

---

## 7. M12 — proof, parity and close (about 20 tasks)

- MCP parity against the M8 pins: tools, schemas, flags, permissions behaviour, package files by drift class.
- CLI parity: the command tree, flags and help against the pinned generated files; completion and man output
  identical across two runs.
- The hosted-name guard on all output; `check:matrix` with Deno and Go; `check-phase-gate.py --closing 3`.
- The names page, the proof page and a sign-off draft (the user signs). A manual CI run only on the user's say-so.

---

## 8. Engineering standards

[Phase 1 §7](phase-1-plan-v1.md) and [phase 2 §7](phase-2-plan-v1.md) apply unchanged. Phase 3 adds:
- **Generated MCP and CLI files follow the observed Stainless shape** at the pinned SHAs, except where a principle
  replaces a hosted piece (F31's table of replacements).
- **No hosted service in output.** No generated file names `stainless.com`, `stlmcp.com`, `api.stainless.com` or
  `vscode.stainless.com`; the guard enforces it.
- **Archives are deterministic.** The MCPB zip, completion scripts and man pages use fixed timestamps and a fixed
  order (P3).
- **Sandboxing is stated, not implied.** The generated README says the code tool's method permissions are not a
  security boundary; Deno's permission flags are the boundary.
- **`stainlex mcp` writes nothing by default** and never writes the integrated branch.

---

## 9. Verification and acceptance coverage

Per milestone: named `<feature>-acceptance-<n>` tests, conformance green per target, `pnpm check` green on Windows
through the pre-push hook, `verify-wiki` and `check-phase-gate`, and a manual ubuntu CI run at the close only when the
user asks.

| Criterion | Gate |
|---|---|
| F31 acceptance 1 (two tools, code script, docs result, network only to the fixture API), 2 (`blocked_methods` rejected before execution), 3 (`MCP/NoToolsEnabled`), 4 (stdio and HTTP, OAuth metadata), 5 (no Stainless host in output) | M9 |
| F30 acceptance 1 (`--format jsonl` across pages), 2 (stdin body), 3 (`@./a.png` multipart), 4 (`cli.enabled: false` hidden), 5 (completion and man pages identical across two runs) | M10 |
| F47 acceptance lines | M11 |
| F21's Deno reconnect row (D115) | M8 712 and 717 (the Deno pin and seed); M9 787 (the row re-run green) |
| Parity against the pinned MCP and CLI output; phase gate | M12 |

---

## 10. Decisions to bring the user

Every decision only the user can make, from the milestone pages, merged and ordered by what it gates. The page
column names where the options and costs are argued (M8 = [M8 design](phase-3/m8-design-v1.md) §6, M9 =
[M9 design](phase-3/m9-mcp-design-v1.md) §7, M10 = [M10 design](phase-3/m10-cli-design-v1.md) §6, M11 =
[M11 design](phase-3/m11-stainlex-mcp-design-v1.md) §13).

| # | Decision | Recommendation | Page |
|---|---|---|---|
| 1 | The reorder and renumber (D129) | Phase 3 = F30, F31, F47. Studio and the language server become phase 4 and still complete v1.0 (phases 1–4). Languages become 5; Terraform, SQL and docs 6 | D129 |
| 2 | The phase 2 carry-over | The Deno reconnect row joins phase 3; every other item moves with the Studio to phase 4 | D129 |
| 3 | Network for the reference search (701, 702) | Read-only `gh` code search, each query recorded, kept items pinned by SHA; a dated carve-out from agent-brain rule 3 | M8 #1 |
| 4 | Fewer than three pinned references for a target | Stop and ask (the phase 2 rule) | M8 §3.2 |
| 5 | F31's docs index without F45, and where it is built (D131) | F31 owns a minimal local index: `packages/docs-index` holds the builder, core runs it as `ArtefactKind.docsIndex`, the TypeScript target never imports it; F45 builds SDKJSON on it | M8 #3 |
| 6 | Code-tool sandbox and the API key | Local Deno only, as F31 says, pinned and seeded; the sandbox may read the SDK's credential variables (env allow-list), not a loopback proxy | M9 #2 |
| 7 | The `outputPath` guard of `stainlex mcp build` | Refuse overlap with a workspace target output path, and a `.git` in the target directory | M11-6 |
| 8 | Write tools in `stainlex mcp` | Dry-run unless `write: true`; never the integrated branch; `build`'s `outputPath` is its consent | M11-10 |
| 9 | Client use the static check cannot resolve, under restrictions | Refuse it | M9 #4 |
| 10 | The Go SDK's names in the CLI target | A placement-rule exception: `targets/cli` imports `@stainlex/target-go/naming` only | M10 #1 |
| 11 | Where the CLI's Go module lives | Its own repo, `targets.cli.production_repo`, requiring the Go SDK's public repo | M10 #2 |
| 12 | Go surface for the CLI | v2 only; v1 an Error | M10 #3 |
| 13 | CLI conformance | A Go driver that turns calls into commands; inexpressible rows N/A with a reason | M10 #5 |
| 14 | F30 acceptance 1's server | The scripted server, by a dated note on F30 (the F35 mock cannot script three pages) | M10 #7 |
| 15 | The MCP driver's identity | Driver key `mcp`, `buildTarget: 'typescript'`, variant `mcp_server: true` | M8 #4 |
| 16 | The hosted-name guard and user-supplied values | `--config <file>`: a host inside a config string passes; a dated note on F31 acceptance 5 | M8 #2 |
| 17 | `enable_all_resources` and other unknown keys | An evidence task; with no source, a Warning with no effect, recorded UNCONFIRMED | M8 #10 |
| 18 | Severity of F31's deprecated keys | `Config/Deprecated` and `Migration/HostedServiceKey` at Note (both allow Note only); F31 amended | M9 #6 |
| 19 | The OAuth token store | Memory only; F31's "operator-configured store" dropped | M9 #8 |
| 20 | F34 artefacts for a CLI | A CLI README from its language profile; no `api.md` | M10 §3.1 |
| 21 | `stainlex mcp`'s MCP SDK dependency | `@modelcontextprotocol/sdk` exact, pinned by 712 (1.24.2 until then), low-level `Server`, Ajv schemas | M11-1 |
| 22 | `init` dry-run | `isDryRun` in core: the config text, path, diff and findings, no post-write lint | M11-2 |
| 23 | `explain_diagnostic`'s fix: F47 promises one ([F47](../02-spec/f47-stainlex-mcp.md)), the design returned none | Meaning from the generated catalogue; a fix only where the catalogue has one (none today: fixes are per instance), else `null`; a dated note on F47 | M11-3 |
| 24 | How `stainlex mcp` bundles its resources | Not read from `wiki/` at call time (an npm-installed stainlex has no `wiki/`): a build step copies the resource files (principles, key mapping) into the CLI package's `dist`, the server reads them there, and a test asserts they are listed in the package's `files` field; the catalogue comes from the bundled constant | M11-5 |
| 25 | Names (`packages/docs-index`, `packages/targets/cli`, `stainlex mcp`, the §B interfaces, driver keys, milestone names) | Suggest-and-confirm on the names pages | M8 #11, M9 #12, M10 #8, M11 §14 |
| 26 | `stainless_api_key` in F4's `Migration/HostedServiceKey` meaning collides with the hosted-name guard once `explain_diagnostic`'s meanings are copied into code (M11 task 842) | Generate the meanings with that identifier redacted, and reword F4 by a dated note; the alternative is to exempt it from the guard | M11 §3.5 |

---

## 11. Risks

- **Thin CLI evidence.** The only certain public reference, `stl`, mixes generated and hand-written code. Classify by
  provenance; below three references, stop and ask.
- **Deno on Windows and offline.** Deno is unpinned today and the reconnect row fails on Deno. Pin and seed it in M8,
  and prove the code tool on Windows first.
- **The renumber's reach.** Phase numbers sit in generated constants, specs and messages. One task does it, behind
  the key-ownership and phase-gate checks.
- **Security of the code tool.** It runs agent-written code. Deno's permission flags are the only boundary; the
  tests assert a write, a subprocess and a second host are each refused.
- **Machine limits.** At most 8 agents, `--maxWorkers=2`, a RAM check before each spawn.

---

## Related

- [Phase 2 plan v1](phase-2-plan-v1.md), [build order](../05-roadmap/build-order.md),
  [pending work: phase 2](../05-roadmap/pending-work-phase-2.md)
- [Phase 3 decision log](../06-decisions/decision-log-phase-3.md), [phase 3 milestone pages](phase-3/index.md)

---

## Appendix A (2026-12-10): stainlex monitor first

A dated note; the plan above is unchanged. [D132](../06-decisions/decision-log-phase-3.md) admits F48, stainlex
monitor, and builds it **before M8**.

- **F48 is built as milestones M13–M15, tasks 900–999.** M13 is evidence and seams (check format, schema, Deno,
  fixtures); M14 is the lanes (runner with Slack and scheduler, Runscope import, generate with the agent guide); M15 is
  proof and launch. The design is [M13 monitor design v1](phase-3/m13-monitor-design-v1.md).
- **M8 starts after M15.** Its milestone numbers and task numbers (700s) do not change.
- **The Deno sandbox moves earlier.** The monitor milestone builds, pins and seeds it for Runscope scripts (D136), and
  M8 tasks 716 and 717 reuse it instead of building their own.
- **`stainlex mcp` (F47) stays network-free.** Monitor tools join it later as a marked group, outside F47 acceptance 5
  (D138).
