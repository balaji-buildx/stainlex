---
title: M9 design (v1) — the MCP server, F31
version: 1
status: draft 2026-12-09, awaiting the user's approval
milestone: M9
---

# M9 design

This page describes what milestone M9 of **stainlex** must deliver. Stainlex is the open-source SDK generator with
the full functionality of Stainless and native `stainless.yml` migration. M9 builds
[F31, the MCP server](../../02-spec/f31-mcp-server.md): when a config sets `targets.typescript.options.mcp_server`,
the TypeScript SDK gains `packages/mcp-server`, a Model Context Protocol server with a docs tool and a code tool
([phase 3 plan](../phase-3-plan-v1.md) §4).

The task table and the new diagnostics are on [M9 design, tasks v1](m9-mcp-design-tasks-v1.md). The design argues
from F31, the [MCP target page](../../03-stainless-reference/targets/mcp.md),
[raw 06 §11, §18, §19](../../99-method/raw/06-spec-targets-workflow-research.md),
[key mapping — targets](../../04-migration/key-mapping-targets.md) (MCP rows 85–110, 122),
[key mapping — resources](../../04-migration/key-mapping-resources.md) (rows 50–51, 102–105),
[the release workflow observed](../../03-stainless-reference/release-workflow-observed-v1.md) and the code at
`origin/main` `62180c5b`. The source keys [MCP], [PERM], [REM], [OA], [DK] and [SCH] are the MCP target page's.

**Why this is a draft.** No pinned tree holds `packages/mcp-server` today. Every generated file's exact shape waits on
M8's observed page (tasks 706, 707). This page fixes the architecture, the seams and the security boundary now. §5
lists every upstream-shaped item with what is assumed and what changes if the evidence differs. The task plan is
written after the M8 gate.

---

## 1. Rules already taken

- **P8 (no hosted pieces).** The code tool runs only in a local Deno subprocess. The docs index ships in the package.
  No generated file names `stainless.com`, `stlmcp.com`, `api.stainless.com` or `vscode.stainless.com` (F31's
  replacement table; acceptance 5).
- **P3 (determinism).** Generated files, the docs index and the MCPB archive are byte-identical across runs: sorted
  iteration, LF, fixed archive timestamps.
- **P1 (no silent keys).** Every F31 key is honoured, warned or refused; none passes silently.
- **D131 (proposed).** F31 owns a minimal docs index; F45 builds SDKJSON on it later.
- **Phase 3 plan §8.** Generated MCP files follow the observed Stainless shape at the pinned SHAs, except where a
  principle replaces a hosted piece. The README states that method permissions are not a security boundary; Deno's
  permission flags are.
- **Phase 2 plan §7.** No test publishes, pushes an image or opens a real PR. Everything runs on local fakes.

---

## 2. Inputs from M8

M9 starts after the M8 gate. It assumes each M8 task below has landed with the stated result. The interface shapes
are the canonical signatures on the [M8 design appendix](m8-design-appendix-v1.md) §B, adopted unchanged; a later
change to §B is a dated note there and here. M8 owns the final names (suggest-and-confirm).

| M8 task | What M9 assumes it provides |
|---|---|
| 706, 707 | `mcp-server-output-observed-v1.md`: the file list, dependencies, tool names and schemas, the Deno worker, the docs index, flags, transports, OAuth, the Worker, MCPB, Docker and release steps, each cited to file, line and SHA |
| 710 | A ruling on `enable_all_resources`: its effect if a source shows one, else a Warning with no effect, recorded UNCONFIRMED |
| 711 | The flag-name conflict (`--allowed-methods` against `--code-allowed-methods`, `--socket`, `--tools`, port 3000) settled by dated notes on F31 and `mcp.md` |
| 712 | Stack decisions v6: the Deno version, the `@modelcontextprotocol/sdk` version (also M11's), the Deno worker library and the docs-search library if any |
| 716 | `ToolchainKind.deno`, resolved by `IToolchain.resolve` like `go` |
| 717 | Deno seeded offline (binary and module cache) with a CI cache key; the Windows path proved |
| 718 | The MCP server's npm dependencies seeded offline, so a generated `packages/mcp-server` installs and builds offline |
| 720 | `ITypeScriptTargetModel` with `mcpServer: IMcpServerModel \| null`, built with its defaults (`targets.node` synonym, `package_name`), plus the config interfaces (§B.1–B.2) |
| 722 | `IMethodModel.mcpExposure` and `IResourceModel.mcpExposure`, a resource's `false` reaching every method beneath it (§B.2) |
| 723 | `packages/mcp-server` as a standalone subpackage with its own manifest and lockfile, built by the root `scripts/build-all` `packages/*` loop (`sdkBuildAllScript`; isaacus loops in its own `scripts/build`); no `packages:` list; single-package output byte-identical |
| 724 | `ITargetPackageModel.directory`; the extra-file bump and `Release/ExtraFileMissing`; the second npm publish on `NpmRegistryPublisher` with `contents: write` only with an MCP package; `Config/KeyNotApplicable` for a differing `publish.release` |
| 725 | `packages/docs-index` (`DocsIndexService`, §B.3), which core runs as `ArtefactKind.docsIndex` and writes into the MCP package only when the docs tool is on, leaving out unexposed methods |
| 729 | The MCP conformance driver protocol (§B.4): `IMcpDriverManifest`, the `mcp` key, `buildTarget: 'typescript'` |
| 730 | The hosted-name guard's `--sdk-output` mode bans `stainless.com`, `stlmcp.com` and `api.stainless.com` |
| 731 | The walking skeleton: a `packages/mcp-server` that lists two tools over stdio |

**The model shape, adopted from appendix §B.2** (M8 design §6 row 12 lists what changed from this draft):
- `IMcpServerModel` has no `releaseAssets`: the release publication already reads
  `publish.github.release_assets`, and task 779 extends that reader to the MCP path.
- `IMcpCodePermissionsModel.isHttpGetAllowed` is `boolean | null`, so F31's "neither allow option set" rule can tell
  an unset `allow_http_gets` from `false`.
- `IResourceModel.mcpExposure` is `IMcpResourceExposureModel` (`isExposed`, `tags`); the method's `IMcpExposureModel`
  extends it with `toolName` and `description`.
- The per-method HTTP verb already exists (`IMethodModel.httpMethod`), so `allow_http_gets` needs no new field.

---

## 3. Goals and non-goals

**Goals.** Honour every F31 key. Generate `packages/mcp-server` in the observed shape, with a local docs tool and a
local Deno code tool. Serve stdio, Streamable HTTP and a Unix socket, with header auth, a server-held key and OAuth.
Generate the Cloudflare Worker, the MCPB bundle, the Docker files and workflow, and the second npm publish. Prove
F31 acceptance 1–5 through an MCP conformance driver.

**Non-goals.** The legacy one-tool-per-endpoint server (F31, out of scope). Any LLM in the server (D13). A hosted
sandbox, hosted docs search or hosted servers (P8). Deploying the Worker or pushing an image (the user's step). A
persistent OAuth token store. The `stainless-sandbox` execution mode, which has no stainlex equivalent.

---

## 4. Workstreams

### 4.1 The package scaffold and its files

- **Where it lives.** The MCP files are written by the TypeScript target, because F31 is an option of it. A new
  service family, flat `packages/targets/typescript/src/services/mcp-*.service.ts` files (the placement rule wants
  the parent folder to be exactly `services`, so no subfolder), builds them; shipped templates live in
  `packages/targets/typescript/runtime/mcp-server/` (copied like `runtime/`, exempt from the caps, listed in
  `apps/action/tools/ship-assets.mjs`). `TypeScriptWriter.write` appends them only when `mcpServer` is set, so
  single-package output stays byte-identical (task 723's gate).
- **The file list (assumed; settled by 706).** Under `packages/mcp-server/`: `package.json`, `tsconfig.json`,
  `tsconfig.build.json`, `README.md`, `manifest.json` (MCPB), `src/index.ts` (the bin), `src/server.ts`,
  `src/options.ts` (flags), `src/http.ts`, `src/stdio.ts`, `src/code-tool.ts`, `src/code-tool-worker.ts` (runs inside
  Deno), `src/code-permissions.ts`, `src/methods.ts`, `src/docs-tool.ts`, `src/docs-index.json`, `src/auth.ts`,
  `src/oauth.ts`, `tests/`, `scripts/build`, `scripts/build-mcpb`; with the Worker, `cloudflare-worker/`; with
  Docker, `Dockerfile`, `.dockerignore` and `bin/docker-tags`. `src/methods.ts` is named in the open-mrp config
  comment (`test/fixtures/config/real/open-mrp-api/stainless.yml:32`), which is user text, not Stainless evidence.
- **Dependencies.** The SDK in the form 706 observes (appendix §A.1 question 2; the package is standalone, with its
  own lockfile), `@modelcontextprotocol/sdk`, and the parser decision 3 picks.
  Versions come from stack decisions v6 (712); every one is seeded (718).
- **The header.** Requests from the server carry `X-Stainless-MCP` only if 706 confirms it
  ([runtime features](../../03-stainless-reference/sdk-runtime-features.md) line 226 is UNCONFIRMED), and never
  when `client_settings.omit_stainless_headers` is set (`IClientModel.isStainlessHeadersOmitted`).

### 4.2 Config honouring

| Key | Effect |
|---|---|
| `mcp_server` (`true` or object) | Generates the package. `false` or absent: nothing |
| `package_name` | npm name; default `<typescript package>-mcp` ([MCP target](../../03-stainless-reference/targets/mcp.md) key table) |
| `enable_code_tool`, `enable_docs_tool` | Each tool on by default ([SCH]); both off is `MCP/NoToolsEnabled`, Error, and the build fails |
| `instructions` | Sent at MCP initialisation; none when absent |
| `generate_cloudflare_worker` | Adds `cloudflare-worker/` (§4.7) |
| `oauth_resource_metadata.*` | Served at `/.well-known/oauth-protected-resource` over HTTP (§4.6) |
| `oauth_authorization_flow.*` | Enables the authorization-code flow with `--oauth-client-id` and `--oauth-client-secret` (§4.6) |
| `code_exec_permissions.*` | Compiled into `src/code-permissions.ts`; flags override them at run time ([PERM]) |
| `publish.docker*` | F39-owned; the Docker files and workflow (§4.9) |
| `publish.github.release_assets` | Joins the release's assets, as the shared key does (F39) |
| `publish.release.{branch, prerelease}` | See below: one release-please package means one value |
| `enable_get_agentic_help_tool` | Deprecated, no effect; diagnostic per decision 6 |
| `host.stainless` | Hosted, no effect; `Migration/HostedServiceKey` (Note), already wired in `packages/migrate/src/constants/honoured-local-keys.constant.ts:24` |
| `enable_all_resources` | Pending M8 task 710; until then `Config/UndocumentedKey` as today |
| `resources.*.mcp`, `methods.*.mcp` | `false` drops a method from `src/methods.ts` (so the code tool refuses it) and from the docs index; `tags`, `tool_name`, `description` become docs-index metadata (F31's stated choice; upstream effect UNCONFIRMED) |
| `targets.node.options.mcp_server` | Read as the TypeScript key by `nodeTargetSynonyms` (`unhonoured-key-report.service.ts:51`) |

- **How keys move.** The honoured keys join `honoured-keys.constant.ts`, so `resolveTier` stops raising
  `Config/NotYetHonoured` (an Error today, because they sit under a shipped target). F31's front-matter already
  lists them; the key-ownership constant regenerates.
- **`publish.release` under one package.** `ReleaseConfigService.read` refuses more than one release-please package,
  and the MCP package ships as an extra-file of the root (observed in isaacus,
  `release-reference.spec-support.ts:37-57`). A `branch` or `prerelease` equal to the SDK's is honoured; a different
  value cannot be, and raises `Config/KeyNotApplicable` (Warning) naming the SDK's value (decision 7).

### 4.3 The docs tool

- **Input.** The index core writes into the package (725): `src/docs-index.json` until 706 names the path, sorted
  keys, records in method-path order, unexposed methods left out. Each record is §B.3's `IDocsIndexRecord`: the
  dotted method name, verb, path, title, TypeScript signature, Markdown (with examples) and the `mcp` metadata.
- **Search.** Runs in the server process with no network. The stainlex choice, unless 706 shows the upstream ranking:
  a tokenised field-weighted score (name over description over body), ties broken by method name, a fixed top-N.
  The tool name `search_docs` comes from [raw 06 §11](../../99-method/raw/06-spec-targets-workflow-research.md);
  its input and output schema wait on 706.
- **Replaces** `DOCS_SEARCH_URL` and the hosted search API (raw 06 §19). No environment variable can point the tool
  at a remote service.

### 4.4 The code tool

- **Flow.** The agent calls the tool (`execute`, raw 06 §11) with TypeScript. The server (1) parses it and checks
  method permissions, (2) refuses a violation with a tool error and never starts Deno, (3) else runs it in a fresh
  Deno subprocess, (4) returns the value and captured console output, both within the limits.
- **Static method permissions** ([PERM]). The resolution, as documented: allowed set = `allowed_methods` matches,
  plus every GET method when `allow_http_gets` is on, minus `blocked_methods` matches; with neither allow setting,
  everything not blocked. Patterns match dotted names; flags override config. Regex anchoring is UNCONFIRMED
  (stainlex: full-match, settled by 706). The analysis:
  1. Parse the submitted code to an AST (decision 3).
  2. Collect every member-access chain rooted at the client identifier the tool provides and ending in a call
     (`client.users.messages.list(…)` → `users.messages.list`).
  3. Map each to `src/methods.ts`; an unknown chain is not a method and passes (it fails at run time).
  4. If permissions are restricted (any pattern or `allow_http_gets` set), refuse code that uses the client in a
     form the walk cannot resolve: a computed member, an alias, a spread or passing the client away (decision 4).
  5. Refuse if any resolved method is outside the allowed set, naming it.
- **Not a security boundary.** Obfuscation can defeat static checks; Stainless says so and the README says so. The
  boundary is Deno's permissions.
- **The Deno command (stainlex's flags, checked against the pinned Deno in task 756).**
  `deno run --no-prompt --no-config --no-lock --no-remote --no-npm --cached-only`
  `--allow-read=<SDK dist>,<worker file> --allow-net=<API host:port> --allow-env=<names>`
  `--v8-flags=--max-old-space-size=<cap> <worker file>`.
  - **Not granted:** write, run (subprocess), ffi, sys, hrtime, import. `--no-remote` and `--cached-only` close
    the default import allow-list of the Deno 712 pins (UNCONFIRMED until 716 checks its defaults).
  - **Net** is the host of the base URL resolved at run time (the flag or the SDK's base-URL environment variable,
    else the default environment). It is never computed at generation time, so a custom base URL and the
    conformance server on a random port both work.
  - **Env** is the client options' `environmentVariable` names (`IClientOptionModel.environmentVariable`) and the
    base-URL variable; nothing else (decision 2).
  - **Read** is the built SDK and the worker file only, never the working directory or home.
- **The worker library.** Upstream uses `@valtown/deno-http-worker` (raw 06 §11). Decision 5 picks between it and a
  stainlex stdin/stdout runner.
- **Limits (stainlex choices, no upstream source):** 30 s wall clock, then the process is killed; 1 MiB of combined
  output, then truncated with a marker; a 256 MiB V8 heap; one fresh process per call; at most 4 at once per server.
  706 may show upstream values, which then replace these.
- **Errors.** A refusal, a timeout, a crash and a thrown error each map to a distinct MCP tool error with a fixed
  message; Deno missing is a clear tool error ([MCP] requirement).

### 4.5 Transports and auth

- **stdio** is the default. **Streamable HTTP** with `--transport=http --port <n>`; port 3000 by default (raw 06
  §11, settled by 711). **Unix socket** with `--socket <path>` (raw 06 §11); on Windows the same flag takes a named
  pipe path, which Node's `listen` accepts.
- **Header auth** ([REM]): over HTTP, the request's credential headers, the same scheme the SDK sends
  (`ISecuritySchemeModel`), build the client for that session. **A server-held key**: when the SDK's credential
  environment variable is set, the server uses it and needs no client headers.
- Flags not on any page (for example `--tools`) are written only if 706 shows them.

### 4.6 OAuth

- **Resource metadata.** With `oauth_resource_metadata`, HTTP mode serves
  `/.well-known/oauth-protected-resource` with the configured `authorization_servers` and `scopes_supported`, and a
  401 carries the metadata URL in `WWW-Authenticate`, as the MCP authorization specification describes (the field
  names and header form are checked against the version 712 pins).
- **Authorization-code flow** ([OA]). With `oauth_authorization_flow` and `--oauth-client-id` and
  `--oauth-client-secret`, the server runs the code exchange against `authorization_url` and `token_url` with the
  configured `scopes`, uses PKCE, and refreshes before expiry. The exact endpoints the server exposes to the MCP
  client wait on 707.
- **Tokens live in memory only,** keyed by session, dropped on exit or expiry; never written to disk or logged.
  F31's "unless the operator configures a store" clause is dropped by a dated note (decision 8).

### 4.7 The Cloudflare Worker

- `generate_cloudflare_worker: true` adds `packages/mcp-server/cloudflare-worker/` ([REM]): `src/index.ts`, its
  own OAuth server, a consent page built from a generated `ServerConfig` whose `clientProperties` are `string`,
  `number`, `password` or `select`, `wrangler.jsonc` (or `.toml`, 707), `package.json` and a README.
- **It has no code tool** ([REM]): the docs tool only, and the method set the SDK exposes. With the code tool on, the
  Worker README points to the Docker image.
- **Nothing is deployed.** The OAuth library (upstream UNCONFIRMED, 707) is seeded. Tests run the Worker's fetch
  handler in Node against the scripted server; no workerd in the gate (decision 9).

### 4.8 MCPB

- `manifest.json` in the package and `scripts/build-mcpb`, which CI runs after the build. The bundle holds built
  JavaScript and production dependencies, so it is a release-time artefact, not generator output.
- **Deterministic archive.** The script writes the zip itself: entries sorted by path, a fixed 1980-01-01 timestamp,
  fixed permissions, no extra fields, and the compression decision 10 picks. Two builds from one tree give the same
  bytes; a test proves it.
- **Manifest fields** (name, version, server entry, user config for the credential) wait on 707.
- **Upload.** As observed in isaacus (`is-ts publish-npm.yml:19-50@3c85fd3`): after the npm publish, `gh release
  upload` attaches the `.mcpb`. That job needs `contents: write` and `GH_TOKEN`; today's publisher writes
  `contents: read` (`npm.registry-publisher.ts`); M8 task 724 widens it only when the MCP package exists.

### 4.9 Docker (F39 `publish.docker`)

- With `publish.docker` (a string is the image name), the package gains `Dockerfile`, `.dockerignore`,
  `bin/docker-tags` and a workflow ([DK]); the shapes wait on 707.
- **The image carries Deno**, so the code tool works remotely ([MCP]; F31 calls Docker the supported remote path).
  Base images are pinned by digest from 707's evidence.
- **Tags:** the exact version, `latest` for stable releases, a pre-release tag ([DK]). **Registry:** `docker.io`
  unless `registry` is set. **Secrets:** `DOCKERHUB_TOKEN` and the `DOCKERHUB_USERNAME` variable; a doctor check
  through a new `IRegistryPublisher` for Docker. **Trigger:** a release, or by hand ([DK]).
- Tests assert the workflow YAML and run `bin/docker-tags`; no image is built or pushed in the gate.

### 4.10 The README and install links

- `packages/mcp-server/README.md`: running with `npx`, the flags, the transports, OAuth, Docker, and a section saying
  method permissions are not a security boundary and that scoped credentials are the real protection ([PERM]).
- **Install links** for Cursor, VS Code and Claude Code ([MCP]): each client's own deeplink or command, with its
  configuration encoded from canonical JSON, so the bytes are stable. No `vscode.stainless.com` redirector
  (raw 06 §19). The exact link formats are each client vendor's and are cited in 706.
- Whether the SDK's root README mentions the MCP package waits on 706.

### 4.11 Release and npm publish

- **Extra-files** (task 724's seam): `{type: json, path: packages/mcp-server/package.json, jsonpath: $.version}`
  (observed, `release-workflow-observed-v1.md:117`), plus `manifest.json`'s version if 707 shows it. A package-local
  lockfile is listed only when stainlex writes one; isaacus's `packages/mcp-server/yarn.lock` is a yarn SDK's,
  and listing an unwritten file trips `Release/ExtraFileMissing`.
- **The second publish.** One workflow publishes the SDK and then the MCP package at the same version, through 724's
  seam (isaacus's `scripts/publish-packages.ts` with `paths_released`, or one `bin/publish-npm` per package: 724
  decides). The doctor's npm check covers both.

### 4.12 Generated tests

Inside `packages/mcp-server/tests/`, run by the SDK's own test command: the permission resolver over the generated
method list, the static analyser's refusals, the docs search ranking, and the options parser. Upstream's test
files wait on 706; these are stainlex's until then.

### 4.13 The MCP conformance driver and scenarios

- **The driver** (protocol from 729): an MCP client, from the seeded `@modelcontextprotocol/sdk`, that starts the
  built server over stdio or HTTP, lists tools, runs code-tool scripts and searches docs, and writes the existing
  report shape. `requestedOrigins` and `refusedOrigins` prove the network rule.
- **Keying, from M8 task 729 (§B.4).** The runner finds a driver by `target` (`conformance-runner.service.ts:382`)
  and `typescript` is taken, so the driver is keyed `mcp` with `buildTarget: 'typescript'` and one build variant
  `{ name: 'mcp', targetOptions: { mcp_server: true } }`.
- **Scenarios** in `packages/conformance/scenarios/mcp/`: tool listing; a script calling a list method; a docs
  search hit; a blocked method; GET-only; each transport; OAuth metadata; and the sandbox refusals of §6.

### 4.14 Acceptance mapping

| Acceptance | How it is proved | Task |
|---|---|---|
| f31-acceptance-1 | Driver over stdio: exactly two tools; a script calls `client.accounts.list()`; a docs hit; `refusedOrigins` holds every non-fixture host | 783 |
| f31-acceptance-2 | `blocked_methods: ["accounts\\.delete"]`: a tool error naming the method, and zero Deno spawns | 784 |
| f31-acceptance-3 | Both tools off: the build fails with `MCP/NoToolsEnabled` | 784 |
| f31-acceptance-4 | The same scenarios over stdio and `--transport=http`; the metadata endpoint returns the configured values | 785 |
| f31-acceptance-5 | The extended guard (730) on every MCP fixture's output, Worker and Docker files included | 786 |

---

## 5. Evidence-dependent items

| Item | What we assume now | Settled by M8 task | What changes if evidence differs |
|---|---|---|---|
| Tool names | `execute`, `search_docs` (raw 06 §11) | 706 | Two constants and the scenarios |
| Tool input and output schemas | `{code}` in, text out; `{query}` in, Markdown out | 706 | The tool files and the driver's calls |
| Flag names | `--transport`, `--port` 3000, `--socket`, `--code-allowed-methods` family | 707, 711 | The options parser, README and scenarios |
| Deno worker library | Decision 5 | 706, 712 | The worker file and the launcher; the flag set stays |
| Deno flags and defaults | §4.4 list; `--no-remote` closes the import allow-list | 716, 717 | The launcher constant; the security tests stay |
| Regex anchoring | Full-match | 706 | One function |
| Static-analysis library | Decision 3 | 706, 712 | The analyser's parser; its algorithm stays |
| Docs-index format and search | §4.3 records and ranking | 706, 725 | 725's `serialize` and the ranker; D131's boundary stays |
| Package file list and `package.json` | §4.1 | 706 | File builders; the model is unchanged |
| `X-Stainless-MCP` header | Sent unless headers are omitted | 706 | One header constant |
| OAuth endpoints and flow | §4.6 | 707 | `src/oauth.ts` |
| Worker files and OAuth library | §4.7 | 707 | The Worker builders and a seed |
| MCPB manifest fields | name, version, entry, user config | 707 | `manifest.json` builder |
| MCPB upload step | In `publish-npm.yml` after the publish | 707 | The workflow builder |
| Dockerfile, tags script, workflow | §4.9 | 707 | Docker builders |
| Install deeplinks | Client vendors' own formats | 706 | The README section |
| Release extra-files | `package.json` version only | 707 | The extra-files list |
| `enable_all_resources` | `Config/UndocumentedKey` | 710 | Honoured with its effect, or a Warning |
| Upstream limits (timeout, output) | §4.4 stainlex values | 706 | The limits constant |

---

## 6. Security review focus

**Threat model.** The code tool runs text an agent wrote, and an agent can be steered by prompt injection from API
data. Assume the code is hostile. The assets: the host's files, other processes, other hosts on the network, the
host's environment (other secrets), and the API beyond the permitted methods. The boundary is the Deno permission
set; the static check only gives early, readable refusals.

| Threat | Control | Named test |
|---|---|---|
| Write a file | No `--allow-write` | `it('refuses a write from submitted code')` |
| Spawn a process | No `--allow-run` | `it('refuses a subprocess from submitted code')` |
| Reach a second host | `--allow-net` = API host only | `it('refuses a fetch to a second host')` |
| Load remote code | `--no-remote`, `--cached-only`, no `--allow-import` | `it('refuses a remote import')` |
| Read another env variable | `--allow-env=<allowed names>` | `it('refuses an env read beyond the allowed names')` |
| Read host files | `--allow-read` = SDK dist and worker only | `it('refuses a read outside the SDK')` |
| FFI or system info | No `--allow-ffi`, `--allow-sys` | `it('refuses ffi and sys calls')` |
| Hang or flood | Timeout, output cap, heap cap | `it('kills a script at the wall-clock limit')`, `it('truncates output at the cap')` |
| Call a blocked method | Static refusal before spawn | `it('rejects a blocked method before starting deno')` (asserts zero spawns) |
| Bypass by aliasing | Strict mode (decision 4) | `it('rejects an aliased client when permissions are restricted')` |
| Leak OAuth tokens | Memory only; not logged | `it('never writes a token to disk or log')` |
| Hosted endpoint in output | Guard (730) | f31-acceptance-5 |

Each sandbox test runs on Windows in the gate and on ubuntu in the manual CI run. A failed refusal is a P0 bug.

---

## 7. Decisions for the user and controller

| # | Decision | Options | Recommendation | Cost if wrong |
|---|---|---|---|---|
| 1 | Where the MCP writer lives | (a) inside `packages/targets/typescript`; (b) a new `packages/targets/mcp` | **(a)**: F31 is a TypeScript option, the files need the TS names, and (b) needs a placement exception | A later move of one service folder |
| 2 | The API key in the sandbox (user) | (a) env allow-list: the sandbox reads the credential variables; (b) a loopback proxy in the server that holds the key and adds it, so the sandbox has no secret and can reach only the proxy | **(a)** for parity with F31 and [MCP]; (b) is stronger but diverges and costs about 4 tasks | Under (a), hostile code can read the key it is already using; scoped credentials remain the documented protection |
| 3 | Parser for the static check | (a) the `typescript` compiler API; (b) Node 24's type stripping plus `acorn`; (c) what 706 shows upstream uses | **(c)**, else (a) | A heavy runtime dependency, or a parser gap on new syntax |
| 4 | Unresolvable client use under restrictions (user) | (a) refuse; (b) allow, as obfuscation already can | **(a)**: refusal is the readable outcome when the owner asked for restrictions | Scripts that alias the client are refused and must be rewritten |
| 5 | Deno worker mechanism | (a) `@valtown/deno-http-worker`, as upstream; (b) a stainlex stdin/stdout runner | **(a)** if 712 seeds it cleanly and its permission needs fit §4.4; else (b) | A second implementation of process control |
| 6 | Deprecated-key severity (user) | (a) `Config/Deprecated` Note for `enable_get_agentic_help_tool`, `Migration/HostedServiceKey` Note for `host.stainless`, F31 amended; (b) a new Warning code, as F31 says | **(a)**: both codes exist and allow Note only; key mapping already wires `host.stainless` | One severity |
| 7 | `mcp_server.publish.release` differing from the SDK | (a) `Config/KeyNotApplicable` Warning; (b) a second release-please package | **(a)**: isaacus releases both as one package | A user wanting separate MCP releases cannot have them yet |
| 8 | OAuth token store | (a) memory only, F31 amended; (b) an operator-configured store | **(a)**: no unrequested flexibility, nothing on disk | Users re-authorise after a restart |
| 9 | Worker tests | (a) the fetch handler in Node; (b) seed workerd and run it | **(a)**; (b) only if 707 shows Worker-only APIs | A runtime difference found only on deploy |
| 10 | MCPB compression | (a) deflate at a fixed level on the pinned Node; (b) STORE | **(a)**, with the two-build byte test; (b) if the bytes drift | A larger bundle, or a byte drift across Node versions |
| 11 | Sandbox limits | The §4.4 values; or flags to change them | **Fixed values**, replaced by upstream's if 706 shows them | A long-running script needs a rebuild |
| 12 | Names | `mcp-server/` service folder, `IMcpServerModel`, `IMcpResourceExposureModel`, `IMcpExposureModel`, driver key `mcp` | **As listed** (suggest-and-confirm on the names page) | Renames before M12 |

---

## 8. Plan shape and estimate

The tasks are **740–789**, on [M9 design, tasks v1](m9-mcp-design-tasks-v1.md) with their sizes, dependencies and
order. The estimate is **about 35–55 agent hours**, plus review and fix rounds. The code tool and its security tests
come first after config, because they carry the most risk; distribution comes last.

**Risks.** Deno on Windows (D115's history) blocks the code tool, so task 761 proves it early. Thin MCP evidence: if
M8 pins fewer than three references, the phase 2 rule stops the lane. A changed MCP SDK or spec version moves the
OAuth and transport shapes; 712 pins them.
