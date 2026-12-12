---
title: M8 design appendix (v1) — observed-page checklists, seam signatures, renumber list
version: 1
status: draft 2026-12-09, awaiting the user's approval
milestone: M8
---

# M8 design appendix

This page continues the [M8 design](m8-design-v1.md) for **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. It holds three things the design points to: what
each observed page must answer (§A), the exact seam signatures (§B), and the renumber's file list (§C).

§B is the **single canonical copy** of the signatures. The task plan's Produces blocks for tasks 720–722, 725, 728
and 729 pin each exported symbol to its file and to its §B subsection, and do not restate the bodies, so the two can
never drift. A change to §B after approval is a dated note here and on the consuming M9 or M10 page.

---

## A. What each observed page must answer

Every answer cites `repo path:line@sha7` from a pin that passes the provenance rule, and names the pins that agree
and those that differ (a drift row). A question no pin answers stays as UNCONFIRMED with the reason. Each page ends
with a self-check table: question, answer or UNCONFIRMED, citations.

### A.1 `mcp-server-output-observed-v1.md`, part 1 (task 706): layout, dependencies, tools, Deno, docs

1. What is the full file list under `packages/mcp-server/`, and which files carry the banner?
2. What are `package.json`'s name, version, `bin`, `main`/`exports`, scripts, engines and `files`? Does the package
   depend on the SDK by version, by `file:` or by path?
3. Which runtime dependencies and versions are used, including `@modelcontextprotocol/sdk`, any Deno worker library
   (raw 06 §11 names `@valtown/deno-http-worker`), any static-analysis parser and any search library?
4. Which lockfile does the subpackage carry, and does it differ between a yarn SDK and a pnpm SDK? Does any SDK list
   it in a `pnpm-workspace.yaml` or `workspaces` field?
5. How does the root `scripts/build` (and `bootstrap`, `lint`, `test`) reach the subpackage?
6. What are the tool names, their input schemas and their output forms (`execute`, `search_docs` per raw 06 §11)?
7. Which pins are two-tool and which are one tool per endpoint, and on what date does each pin's vintage sit?
8. How does the code tool run code: the Deno command line, its permission flags, the read and network lists, the
   working directory, the time and output limits, and how the result and printed output come back?
9. How are `code_exec_permissions` checked: the parser, how a dotted method name is formed, regex anchoring (full
   match or search), and what a refusal returns?
10. How does the docs tool search: an index file bundled in the package, or a URL (`DOCS_SEARCH_URL`, raw 06 §11)?
    If bundled: its path, format, record fields and ranking.
11. Where do `resources.*.mcp`, `methods.*.mcp` (`tags`, `tool_name`, `description`) and `enable_all_resources` show
    up in the output, if anywhere?
12. Is `instructions` sent at initialisation, and where is it stored in the package?
13. Is an `X-Stainless-MCP` header (or any other header) added to API requests?
14. What does the generated README contain: install deeplinks per client, their link formats, the permissions
    warning? Does the SDK's root README mention the MCP package?
15. Which tests are generated under `packages/mcp-server/`, and how are they run?

### A.2 `mcp-server-output-observed-v1.md`, part 2 (task 707): flags, transports, OAuth, Worker, MCPB, Docker, release

1. What is the full flag list with defaults: the `--allowed-methods` versus `--code-allowed-methods` family,
   `--transport`, `--port` (3000 per raw 06 §11), `--socket`, `--tools`/`--no-tools`, `--code-execution-mode`,
   `--debug`, OAuth flags? Do flags override config values?
2. Over Streamable HTTP: the path, how request headers map to client credentials, and how a server-held key is read.
3. What does `/.well-known/oauth-protected-resource` return, and what does `oauth_authorization_flow` generate
   (endpoints, token refresh, where tokens are kept)?
4. Under `cloudflare-worker/`: the file list, the OAuth library, the consent page, `ServerConfig` and
   `clientProperties`, and the Wrangler config format?
5. The MCPB bundle: the manifest file and its fields, how the bundle is built (a script, a tool and its version),
   and how it reaches the release (`publish-npm.yml:45-48@3c85fd3` uploads a `.mcpb`)?
6. With `publish.docker`: the `Dockerfile` (base image and digest), `.dockerignore`, `bin/docker-tags` and the
   workflow; the tag rules (version, `latest`, pre-release word); the registry default.
7. Release: the extra-files entries for the subpackage (isaacus: `package.json` `$.version` and `yarn.lock`), and
   whether a manifest file's version is bumped too?
8. Publish: the workflow and script that publish the subpackage, the job permissions, and the order (SDK first?).
9. Which hosted Stainless URLs appear in generated files (raw 06 §19), and in which files?

### A.3 `cli-output-observed-v1.md`, part 1 (task 708): layout, library, command tree, flags, input

1. What is the full file list: `cmd/<binary>/`, `pkg/cmd/` (one file per resource?), `internal/`, `scripts/`,
   `go.mod`; which carry the banner, and which are hand-written in stainless-api-cli?
2. Which Go libraries and versions are used: the CLI framework, YAML, GJSON, the pager, the TUI, completion and man
   generation?
3. How does the CLI depend on the Go SDK: module path, version (`go_sdk_version`), a `replace` or not?
4. The command tree: resource and sub-resource nesting, `$client` methods at the top level, kebab-casing, aliases,
   and what happens when a sub-resource and a method share a name?
5. The flag mapping: scalar parameters, nested body fields (dotted, `--name.full-name` per cli.md), arrays, enums,
   booleans, path parameters, query versus body placement, required checks.
6. Input: the stdin JSON and YAML body and how it merges with flags; `@path`, `@file://`, `@data://`, `\@`; the
   file-type sniffing; multipart uploads.
7. Global flags and their short forms: `--help`, `--version`, `--base-url`, `--format`, `--transform`, `--debug`, and
   any others; how credentials are read (`read_env`) and whether credential flags exist.
8. How a command calls the SDK: typed params, raw request options, or both?
9. Exit codes and how an API error is printed.
10. Which tests are generated, and how `scripts/run` works.

### A.4 `cli-output-observed-v1.md`, part 2 (task 709): formats, pager, explore, completion, man, release

1. Each `--format` value's exact output, `auto`'s rule, and TTY detection and colour.
2. `--transform`, `--transform-error`, `--format-error`, `--filter` and `cli.filter`: which exist, and their names.
3. `default_format`, `default_json_get_format`, `default_error_format` and method `cli.format`: where they land; does
   the method enum accept `jsonl`?
4. Pagination: lazy fetching into the pager, `$PAGER`, and the 429 and rate-limit handling.
5. Streaming (SSE): printed incrementally or not?
6. Raw binary downloads: the flag name (`--output` is UNCONFIRMED) and its behaviour.
7. `explore`: the library, the key bindings, and how it is entered.
8. Completion (bash, zsh, fish) and man pages: generated how, where, committed or built at release, with dates?
9. `.goreleaser.yml`: builds, archives, checksums, Homebrew **cask or formula**, `notarize`, release notes, Linux
   packages.
10. The release and publish workflows, secrets (`HOMEBREW_TAP_GITHUB_TOKEN`, the five `MACOS_*`), and
    `publish.release_environment`.
11. The `cli.2025-10-08` edition: any edition marker in output.

---

## B. Seam signatures (canonical)

JSDoc is omitted here (each file carries it). One interface per file under `interfaces/`, named after it.

### B.1 Config interfaces (`@stainlex/config`, tasks 720–722)

```ts
// i-typescript-options.ts gains one member (720)
readonly mcp_server?: boolean | IMcpServerConfig;

export interface IMcpServerConfig {
  readonly package_name?: string;
  readonly enable_code_tool?: boolean;
  readonly enable_docs_tool?: boolean;
  readonly enable_get_agentic_help_tool?: boolean;
  readonly generate_cloudflare_worker?: boolean;
  readonly instructions?: string;
  readonly oauth_resource_metadata?: IMcpOauthResourceMetadataConfig;
  readonly code_exec_permissions?: IMcpCodeExecPermissionsConfig;
  readonly oauth_authorization_flow?: IMcpOauthAuthorizationFlowConfig;
  readonly publish?: IMcpServerPublishConfig;
  readonly host?: IMcpServerHostConfig;
}
export interface IMcpOauthResourceMetadataConfig {
  readonly authorization_servers?: readonly string[];
  readonly scopes_supported?: readonly string[];
}
export interface IMcpCodeExecPermissionsConfig {
  readonly allow_http_gets?: boolean;
  readonly allowed_methods?: readonly string[];
  readonly blocked_methods?: readonly string[];
}
export interface IMcpOauthAuthorizationFlowConfig {
  readonly token_url?: string;
  readonly authorization_url?: string;
  readonly scopes?: readonly string[];
}
export interface IMcpServerPublishConfig extends ISharedPublishConfig {
  readonly docker?: boolean | string | IMcpDockerPublishConfig;
}
export interface IMcpDockerPublishConfig {
  readonly image_name?: string;
  readonly registry?: string;
  readonly release_environment?: string;
}
export interface IMcpServerHostConfig { readonly stainless?: boolean }

// 721: `outputFormats` (target-schema-fragments.constant.ts) becomes `as const`; the type is exported beside it
export type CliOutputFormatName = (typeof outputFormats)[number];
export interface ICliTargetConfig extends ISkippableTargetConfig {
  readonly edition?: string;
  readonly binary_name?: string;
  readonly default_format?: CliOutputFormatName;
  readonly default_json_get_format?: CliOutputFormatName;
  readonly default_error_format?: CliOutputFormatName;
  readonly options?: IGoSdkOptionsConfig;
  readonly publish?: ICliPublishConfig;
}
export interface IGoSdkOptionsConfig {
  readonly go_module_path_override?: string;
  readonly go_sdk_package?: string;
  readonly go_sdk_version?: string;
  readonly go_language_version?: string;
}
export interface ICliPublishConfig extends ISharedPublishConfig {
  readonly release_environment?: string;
  readonly macos?: boolean | Readonly<Record<string, never>>;
  readonly homebrew?: ICliHomebrewPublishConfig;
}
export interface ICliHomebrewPublishConfig {
  readonly tap_repo?: string;
  readonly homepage?: string;
  readonly description?: string;
}
// i-targets-config.ts: `readonly cli?: ICliTargetConfig;` (was ISkippableTargetConfig)

// 722
export interface IResourceMcpConfig { readonly tags?: readonly string[] }
export interface IMethodMcpConfig extends IResourceMcpConfig {
  readonly tool_name?: string;
  readonly description?: string;
}
export interface IMethodCliConfig {
  readonly enabled?: boolean;
  readonly filter?: string;
  readonly format?: CliOutputFormatName;
}
// i-resource-config.ts gains: readonly mcp?: boolean | IResourceMcpConfig;
// i-method-config.ts gains:   readonly mcp?: boolean | IMethodMcpConfig; readonly cli?: IMethodCliConfig;
```

The method-level `cli.format` schema choice gains `jsonl` (722), per F30's stated resolution of the conflict.

### B.2 SDK model (`@stainlex/sdk-model`, tasks 720–722)

```ts
// i-sdk-model.ts gains two members
typescriptTarget: ITypeScriptTargetModel | null;   // 720
cliTarget: ICliTargetModel | null;                 // 721

export interface ITypeScriptTargetModel extends IConfiguredTargetModel { mcpServer: IMcpServerModel | null }
export interface IMcpServerModel {
  packageName: string;                // package_name, else `<typescript package_name>-mcp` ([mcp.md])
  isCodeToolEnabled: boolean;         // default true ([SCH])
  isDocsToolEnabled: boolean;         // default true ([SCH])
  isCloudflareWorkerGenerated: boolean; // absent means false
  instructions: string | null;
  oauthResourceMetadata: IMcpOauthResourceMetadataModel | null;
  oauthAuthorizationFlow: IMcpOauthAuthorizationFlowModel | null;
  codePermissions: IMcpCodePermissionsModel;
  docker: IMcpDockerPublishingModel | null;
}
export interface IMcpOauthResourceMetadataModel {
  authorizationServers: readonly string[];
  scopesSupported: readonly string[] | null;
}
export interface IMcpOauthAuthorizationFlowModel {
  tokenUrl: string | null;
  authorizationUrl: string | null;
  scopes: readonly string[];
}
export interface IMcpCodePermissionsModel {
  isHttpGetAllowed: boolean | null;   // null: not set (F31's "neither allow option set")
  allowedMethodPatterns: readonly string[] | null; // null: not set
  blockedMethodPatterns: readonly string[];
}
export interface IMcpDockerPublishingModel {
  imageName: string;                  // the string form, or image_name
  registry: string;                   // default docker.io ([SCH])
  releaseEnvironment: string | null;
}

export enum CliOutputFormat { auto = 'auto', explore = 'explore', json = 'json', jsonl = 'jsonl', pretty = 'pretty', raw = 'raw', yaml = 'yaml' }
export interface IGoSdkDependencyModel {
  goSdkPackage?: string;
  goSdkVersion?: string;
  goModulePathOverride?: string;
  goLanguageVersion?: string;
}
export interface ICliTargetModel extends IConfiguredTargetModel, IGoSdkDependencyModel {
  edition: string;                    // absent means cli.2025-10-08 ([cli.md])
  binaryName?: string;                // the writer resolves the repository-name default (M10)
  productionRepo?: string | null;
  defaultFormat?: CliOutputFormat;
  defaultJsonGetFormat?: CliOutputFormat;
  defaultErrorFormat?: CliOutputFormat;
}

// 722: i-method-model.ts and i-resource-model.ts gain
//   IMethodModel.mcpExposure: IMcpExposureModel;  IMethodModel.cli: IMethodCliModel;
//   IResourceModel.mcpExposure: IMcpResourceExposureModel;
export interface IMcpResourceExposureModel {
  isExposed: boolean;                 // false only when mcp: false here or on an ancestor
  tags: readonly string[];
}
export interface IMcpExposureModel extends IMcpResourceExposureModel {
  toolName: string | null;
  description: string | null;
}
export interface IMethodCliModel {
  isEnabled: boolean;                 // default true ([SCH])
  filter?: string;
  format?: CliOutputFormat;
}
```

CLI publishing stays on `IRegistryPublishingModel` (F39), added by M10. `enable_all_resources` gets no field until
710 rules.

### B.3 The docs index (`@stainlex/docs-index`, task 725)

```ts
export interface IDocsIndexRecord {
  methodPath: string;                 // dotted, e.g. users.messages.list (the permission name form)
  httpMethod: HttpMethod;
  path: string;
  title: string;                      // the summary, else the method name
  signature: string;                  // ILanguageProfile.renderApiMdMethodLine
  markdown: string;                   // description, parameters and examples, LF only
  tags: readonly string[];
  toolName: string | null;
  description: string | null;
}
export interface IDocsIndex {
  formatVersion: number;              // 1
  language: string;                   // the profile's target
  records: readonly IDocsIndexRecord[]; // sorted by methodPath
}
export interface IDocsIndexModule { docsIndexService: DocsIndexService }
export class DocsIndexService {
  constructor(languageProfile: ILanguageProfile);
  build(model: ISdkModel): IDocsIndex;
  serialize(index: IDocsIndex): string; // sorted keys, two-space JSON, trailing LF
}
export function createDocsIndexModule(languageProfile: ILanguageProfile): IDocsIndexModule;

// writer-kit: ArtefactKind gains `docsIndex = 'docsIndex'`; core's `artefactNames` and `builders` gain an entry, and
// `reportUnwrittenArtefacts` skips it (no new Python/Go/CLI Warning, pinned). Owner: computed as the api-md services do
```

The file path inside the MCP package is 706's; until then `packages/mcp-server/src/docs-index.json` (M9 §4.3).

### B.4 Driver protocols (tasks 728, 729)

```ts
// @stainlex/writer-kit, conformance-driver.port.ts: IConformanceDriver gains two optional members
readonly buildTarget?: string;                 // 729: the config target the overlay writes and builds; default `target`
readonly dependencyTargets?: readonly string[]; // 728: targets written beside this one, each by its own driver's
                                               //      sdkDirectoryName and fixtureOverlayDefault

// 728, writer-kit interfaces
export enum CliBodyInput { flags = 'flags', stdin = 'stdin' }
export interface ICliFlagEntry {
  argument: string;                   // dotted argument path in the scenario call
  flag: string;                       // e.g. --name.full-name
}
export interface ICliCommandEntry {
  target: string;                     // the scenario call target, as IConformanceMethodName names it
  commandPath: string[];              // e.g. ["accounts", "list"]
  flags: ICliFlagEntry[];
  bodyInput: CliBodyInput;
}
export interface ICliCommandMap {
  binaryName: string;
  commands: ICliCommandEntry[];
}

// 729, writer-kit interfaces
export enum McpDriverTransport { stdio = 'stdio', http = 'http' }
export interface IMcpDriverManifest {
  serverCommand: string[];            // argv that starts the built server, relative to the fixture root
  transport: McpDriverTransport;
  codeToolName: string;               // 706; until then execute (raw 06 §11)
  docsToolName: string;               // 706; until then search_docs
  methods: IConformanceMethodName[];  // reused from the name map, to write client.<path>(args) scripts
}
```

Both drivers keep `IDriverInput` in and `IDriverReport` out. The CLI driver is `target: 'cli'`,
`dependencyTargets: ['go']`. The MCP driver is `target: 'mcp'`, `buildTarget: 'typescript'`, one build variant
`{ name: 'mcp', targetOptions: { mcp_server: true } }`.

**Added 2026-12-09 for M10 (decision 3).** The CLI's one variant, `v2`, has empty options; the harness builds each
dependency with that driver's same-named variant: Go's `v2`, `{ enable_v2: true }` (`go-conformance-driver.constant.ts:9`),
else `ConformanceBuildVariantUnknownException`. Exit codes, flag form: UNCONFIRMED until 708 (else non-zero + stderr JSON).

### B.5 Other seams

```ts
// @stainlex/writer-kit, toolchain-kind.enum.ts (716)
deno = 'deno',
// @stainlex/core, external-toolchains.constant.ts (IExternalToolchain); prerequisite: Deno already installed locally
deno: { tool: 'Deno', executableNames: ['deno'], environmentVariable: 'STAINLEX_TOOLCHAIN_DENO', installHint },

// @stainlex/sdk-model, i-target-package-model.ts (724)
directory: string;                    // '.' for the root package; 'packages/mcp-server' for the MCP package

// @stainlex/target-go/naming (726): packages/targets/go/src/naming.ts, package.json exports "./naming"
export { GoNamingService } from './services/go-naming.service.js';
export { ModulePathService } from './services/module-path.service.js';
export { SurfaceSelectionService } from './services/surface-selection.service.js';
export type { IGoNamingContext } from './interfaces/i-go-naming-context.js';
export { GoSurface } from './enums/go-surface.enum.js';
export { goAutoPagingSuffix } from './constants/go-pagination.constant.js';
export { goStreamingMethodSuffix, isStreamOnly } from './constants/go-streaming.constant.js';
```

726 confirms each named export exists at that path before writing the file; a missing one is reported, not invented.

---

## C. The renumber's file list (task 713)

| File or set | Change |
|---|---|
| `wiki/02-spec/f43-studio.md`, `f44-language-server.md` | `phase: 3` → `4` |
| `f24`–`f28`, `f32-openapi-target.md`, `f36-code-samples.md` | `4` → `5` |
| `f29-terraform.md`, `f33-sql-target.md`, `f45-docs-site.md` | `5` → `6` |
| `f30-cli-target.md`, `f31-mcp-server.md` | `5` → `3`; F31's `depends_on` drops F45 (D131) |
| `wiki/02-spec/index.md` | Each row's Phase column, in the same commit as its page (else PHASE MISMATCH) |
| `wiki/04-migration/key-mapping-{config,extensions,resources,targets}.md` | The Phase column of every row owned by a moved feature |
| The ~17 F-pages whose `open_in_later_phase` owners say `phase 3` (F7, F8, F11, F13, F14, F15, F19, F20, F21, F22, F23, F23-notes, F34, F37, F38, F40, F46) | `phase 3` → `phase 4`, except D115's F21 Deno row (`f14-websocket-browser-reconnect`), which stays `phase 3`; one dated note per page |
| `packages/config/src/constants/key-ownership.constant.ts` | Regenerated by `node tools/generate-key-ownership.mjs`, never hand-edited |
| `apps/cli/src/constants/later-phase-commands.constant.ts` | studio and lsp `phase: 3` → `4` |
| `apps/cli/src/services/cli-program.service.spec.ts` (around line 468) | The later-phase test expects `phase 4 (F43)`, not `phase 3 (F43)` |
| `goPhase3Owner` (`packages/targets/go/src/constants/go-written-scope.constant.ts:35`), `pythonPhase3Owner` (`python-target.constant.ts:17`) | The owner text of the Go and Python diagnostics, `'phase 3, re-check on new evidence'` → `phase 4`; the specs asserting it (`grep -rl "re-check on new evidence" packages`); renaming the constants is a names-page item |
| `packages/config/src/services/unhonoured-key-report.service.spec.ts:105-116` | The kotlin case names `phase 5` |
| `packages/config/src/constants/honoured-keys.constant.ts:66`, `services/config-fix-patch.service.ts:11` | JSDoc phase mentions |
| `wiki/05-roadmap/build-order.md`, `pending-work.md`, `pending-work-phase-2.md` | The new order; carry-over rows by dated note |
| Phase 2 pages that say "phase 3" for re-owned work | A dated note each, never a rewrite |
| `agent-brain/memories/project/project-phase-status.md` (and any memory naming phases) | Updated; `node agent-brain/bin/brain-index.mjs` rerun |
