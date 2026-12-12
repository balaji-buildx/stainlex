---
title: M11 plan (v1) — tasks 840–856, stainlex MCP server (F47)
version: 1
status: draft 2026-12-09, awaiting the user's approval
milestone: M11
---

# M11 stainlex MCP plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section below. Read
> the [M11 design](m11-stainlex-mcp-design-v1.md) once for context, then [F47](../../02-spec/f47-stainlex-mcp.md)
> and [F42](../../02-spec/f42-stainlex-cli.md). This one page holds every task and the self-review.

**Goal.** Ship `stainlex mcp`, stainlex's own MCP server over stdio. It has seven read-only tools, three write tools
that write nothing by default, and the principles, key mapping and diagnostic catalogue as resources. Every tool calls
the same core the CLI calls. Stainlex is the open-source SDK generator with the full functionality of Stainless and
native `stainless.yml` migration.

**Spec.** [M11 design](m11-stainlex-mcp-design-v1.md), a draft until the user rules on its §13 decisions. The branch
is `p3-integration`. M11 runs alongside M8; only task 840 touches M8's ground (task 712's SDK pin).

## Global constraints

- **Code limits.** Production files ≤ 300 counted lines, functions ≤ 60 lines, complexity ≤ 8, cognitive ≤ 10.
  Test files ≤ 800 lines.
- **Code style.** No `eslint-disable`, no `any`, no inline object types, no unnecessary `as`. `I`-prefixed
  interfaces, one per file in `interfaces/`. Typed `DomainException`s. Detailed JSDoc on every export. Existing
  placement suffixes only: no change to `tools/check-file-placement.mjs`.
- **No pipeline behaviour in the MCP layer.** A tool calls `IStainlexCore`, the catalogue or the bundled schema, and
  builds its document with the CLI's own builders. The two core changes (843, 844) are bindings and a dry-run switch,
  each pinned by core specs.
- **Network.** Only task 840's `pnpm install` of the approved pin. Every spec runs offline; `allowRemoteRefs` is
  `false` in every request the MCP layer builds.
- **Stdout.** No MCP service imports or calls a CLI reporter. Only the SDK's `StdioServerTransport` writes stdout
  while serving.
- **Wiki edits.** Spec pages get dated appends only. Never hand-edit `wiki/_exports/` or `wiki/99-method/raw/`. Run
  `python tools/verify-wiki.py` and `python tools/generate-exports.py` after a wiki change.
- **Test runs.** Every vitest run uses `--maxWorkers=2`. Implementers run the affected specs, ESLint on changed files
  and `pnpm typecheck`. Any spec that drives the real pipeline through a build joins `processSpecs` in
  `vitest.config.ts`. The controller runs the full gate.
- **Commits.** One local commit per task, with the exact message given and no trailers. Never `--no-verify`, never
  `git stash`. Only the controller pushes, and only on the user's say-so. New names go to task 855.

## Review focus

1. **Nothing but JSON-RPC on stdout.** `it('writes only JSON-RPC lines to stdout across every tool')` (854);
   `it('never writes through the CLI reporter while serving')` (846).
2. **No write without explicit consent.** `f47-acceptance-3`, `f47-acceptance-4`,
   `it('init without write: true writes nothing and returns the config text')` (850).
3. **Never the integrated branch, never a clone.** `it('builds with isIntegrating, isPushing and isResuming false')`;
   `it('refuses an outputPath that overlaps a workspace output path')`;
   `it('refuses an outputPath whose target directory holds .git')` (850).
4. **The same document as the CLI.** `f47-acceptance-1` (854). The reporter specs pass unchanged after the builders
   move (841).
5. **A failure never ends the server.** `it('returns a Fatal as a tool error carrying its diagnostic code')`;
   `it('answers the next call after an internal error')` (847).
6. **No network, proved.** `f47-acceptance-5`, behind `it('records the positive-control request')` (853).
7. **Lifecycle; nothing outlives stainlex.** `it('resolves when stdin ends')`, `it('a repeat SIGINT kills every core
   the run created')` (846); `it('a cancelled build stops only its own core and the next build succeeds')` (847).
8. **Determinism.** `it('returns identical bytes for two runs of every read-only tool and resource')` (853).

---

## Task index

| Task | Lane | Size | What |
|---|---|---|---|
| 840 | L0 | S | Spike: the MCP SDK pin and the API the design leans on |
| 841 | L0 | S | `ResultDocumentService`: the CLI's JSON builders, pure and shared |
| 842 | L0 | M | Diagnostic meanings in the generated catalogue |
| 843 | L0 | S | `IStainlexCore.describeConfigKey` |
| 844 | L0 | M | `init` dry-run in core |
| 845 | L0 | S | `ConfigSchemaPathService`: a schema subtree by key path |
| 846 | L1 | M | `stainlex mcp`: the command, the transport and the lifecycle |
| 847 | L1 | M | Tool dispatch: definitions, input validation, the call queue, a core per call, errors |
| 848 | L1 | M | Read tools: `lint`, `schema`, `explain_diagnostic`, `lookup_config_key` |
| 849 | L1 | M | Read tools: `migrate_check`, `diff`, `release_status` |
| 850 | L1 | M | Write tools: `build`, `init`, `migrate`, and the `outputPath` guard |
| 851 | L1 | S | Resources |
| 852 | L2 | S | Spec support: the MCP fixture workspace and the egress control |
| 853 | L2 | M | In-process acceptance: F47 2–5, errors, determinism, no network |
| 854 | L2 | M | Over stdio: F47 1 and stdout hygiene |
| 855 | L2 | S | Wiki notes and names |
| 856 | L2 | S | M11 proof and close |

**Order.** L0 starts at once; 841–845 need neither each other nor the SDK, so five run in parallel. Task 840 gates
846; then 846 → 847, after which 848–851 run in parallel. Task 852 runs any time; 853 needs all of L1; then 854–856.

---

### Task 840: spike, the MCP SDK pin and API (S)
- **Question.** Does `@modelcontextprotocol/sdk`, exact `1.24.2` (design §11), install in `apps/cli/package.json`
  under the supply-chain rules, and give the API design §11 lists? If 712 pins otherwise, 712 bumps `apps/cli` too.
- **Do.** `pnpm install`; add `zod` 4.1.11 only if pnpm reports it unmet. If pnpm refuses on the trust policy, report
  the refusal and stop: no `trustPolicyExclude` entry (`decision-log-phase-2.md`). A throwaway spec, under NodeNext:
  - imports `Server`, `StdioServerTransport`, `InMemoryTransport`, `Client` and the request schemas;
  - lists a tool with raw JSON Schema `inputSchema` and `outputSchema`;
  - returns `isError: true` with `structuredContent` that breaks the output schema, to see if the client validates;
  - ends the transport's stdin, to see whether `onclose` fires.
- **Pass.** All imports compile, and the behaviours are recorded in the report. **Fallback.** If the low-level
  `Server` refuses raw JSON Schema, stop and ask (decision M11-1). If `onclose` does not fire on stdin end, 846 adds
  the stdin watch the design already allows for.
- **Commit:** `chore(cli): pin @modelcontextprotocol/sdk for stainlex mcp (M11 task 840)`: only `apps/cli/package.json`
  and the lockfile; the spike spec is never committed. **Depends on:** none. **Produces:** the pin and the spike
  report, which 846 and 847 read.

### Task 841: `ResultDocumentService` (S)
- **Files.**
  - `apps/cli/src/services/result-document.service.ts`, with:
    - `toBuildReport(outcome: IBuildOutcome, isFailing: boolean): IJsonReport`;
    - `toMigrateReport(outcome: IMigrateOutcome): IMigrateJsonReport`;
    - `toReleaseStatusReport(outcome: IReleaseStatusOutcome): IReleaseStatusJsonReport`;
    - a constructor taking `DiagnosticJsonService`.
  - Edit `diagnostics-reporter.service.ts`, `migrate-command.service.ts` and `release-status-reporter.service.ts` to
    call it.
- **Rules.** A move, byte-for-byte: same key order, same `schemaVersion`. The reporters keep every write.
- **Tests** (`result-document.service.spec.ts`): `it('builds the lint document with keys in the published order')`;
  `it('builds the migrate document with schemaVersion first')`; `it('builds the release status document that
  validates against releaseStatusResultSchema')`. Every existing `cli-program.*.spec.ts` passes unchanged.
- **Commit:** `refactor(cli): pure JSON result builders shared by reporters (M11 task 841)`. **Depends on:** none.
  **Produces:** `ResultDocumentService`.

### Task 842: diagnostic meanings in the generated catalogue (M)
- **Files.**
  - `tools/generate-diagnostic-catalogue.mjs` reads the Stainless page's "Meaning (paraphrased)" column and F4's
    "Raised when" column.
  - `IDiagnosticDefinition` gains `meaning: string`.
  - Regenerate `stainless-diagnostics.constant.ts` and `stainlex-diagnostics.constant.ts`.
- **Rules.** A blank meaning fails the generator, as a wrapped row does; `--check` covers the field; cell Markdown is
  kept. The hosted-name guard (case-insensitive, `packages/*/src`) bans `stainless_api_key`, which F4's
  `Migration/HostedServiceKey` row names: per phase plan §10 row 26, the generator redacts that identifier in the
  meanings and a dated F4 note rewords the row (exempting it from the guard is the alternative, if the user picks it).
- **Tests:** `it('gives every code a non-empty meaning')` (catalogue spec); `it('fails on a row with an empty
  meaning')`, `it('reads the F4 Raised when column as the meaning')`, `it('redacts stainless_api_key in a meaning')`
  (generator spec).
- **Commit:** `feat(diagnostics): carry each code's meaning in the generated catalogue (M11 task 842)`.
  **Depends on:** none. **Produces:** `diagnosticCatalogue[].meaning`.

### Task 843: `IStainlexCore.describeConfigKey` (S)
- **Files.**
  - `packages/core/src/interfaces/i-config-key-classification.ts`: `IConfigKeyClassification`, every field of
    design §4's `IConfigKeyLookup` except `description`. `apps/cli`'s `IConfigKeyLookup` extends it in task 848.
  - `describeConfigKey(keyPath: string): IConfigKeyClassification` on `IStainlexCore`, bound in `migrate.wiring.ts`
    from `migrateModule.migrationClassificationService.classifyKey`, with:
    - the phase from `keyOwnership` by owner;
    - `configModule.keyOwnershipRegistryService.nearestDocumentedKey` for an undocumented key.
  - Export the type from `packages/core/src/index.ts`. Add the method to `uncalledWorkspaceWatchAndConformanceMethods`
    and to every full `IStainlexCore` literal in `apps/cli` specs (`cli-program.*.spec.ts`, `preview-command…spec`).
- **Tests** (`core.module.spec.ts`): `it('describes targets.typescript.package_name as honoured by F21 in phase 1')`;
  `it('describes targets.node as renamed to targets.typescript')`; `it('describes client_setings as undocumented
  with client_settings nearest')`; `it('describes targets.cli.binary_name as not yet honoured by F30')`.
- **Commit:** `feat(core): describeConfigKey over the migrate classification (M11 task 843)`. **Depends on:** none.
  **Produces:** `describeConfigKey`, `IConfigKeyClassification`.

### Task 844: `init` dry-run (M)
- **Files.**
  - `IInitRequest.isDryRun: boolean`; `false` from every caller: the CLI, `apps/action`'s `build-mode.service.ts`
    and its spec, and `test/parity/adoption-regeneration-runner.ts`.
  - `IInitOutcome.configText: string | null`.
  - `InitCommandService.init` splits at `assertConfigLoads` into a private `writeAndLint` and a private
    `toDryRunOutcome`, to keep the function under 60 lines and complexity 8.
- **Behaviour.** A dry run writes no file and runs no post-write lint. It returns the guess findings, `configPath`
  (where it would write), `workspaceFilePath: null`, the diff against an existing config and `configText`.
  `isFailing` follows `--fail-on` over the guess findings. It refuses exactly as a real run does.
- **Tests** (`init-command.service.spec.ts`): `it('writes nothing on a dry run and returns the config it would
  write')`; `it('returns the same config text a real run writes')`; `it('renders the diff against an existing config
  on a dry run')`; `it('refuses a dry run where stainlex.init.yml exists')`.
- **Commit:** `feat(core): init dry-run that returns the proposed config (M11 task 844)`. **Depends on:** none.
  **Produces:** `isDryRun`, `configText`.

### Task 845: `ConfigSchemaPathService` (S)
- **Files.** `apps/cli/src/services/config-schema-path.service.ts`, with
  `resolveSubtree(schema: SchemaObject, keyPath: string): SchemaObject | null` and
  `resolveDescription(schema: SchemaObject, keyPath: string): string | null`. Tokens come from `KeyPathService.parse`
  (`@stainlex/config`).
- **Behaviour.**
  - A name follows `properties`; `*` follows `additionalProperties`; `[]` follows `items`.
  - `anyOf`/`oneOf`/`allOf` members are searched in order.
  - `$ref` to `#/$defs/<name>` is followed.
  - The subtree carries the root's `$defs` when it holds a `$ref`.
  - An unknown key returns `null`.
- **Tests:** `it('returns the organization.name subtree with its description')`; `it('follows a resources.*.methods
  ref and keeps $defs so the subtree compiles with Ajv')`; `it('follows [] into pagination items')`; `it('returns
  null for an undocumented key')`.
- **Commit:** `feat(cli): resolve a config schema subtree by key path (M11 task 845)`. **Depends on:** none.

### Task 846: `stainlex mcp`, command and lifecycle (M)
- **Files.**
  - `ICommandRun.createStainlexCore: () => IStainlexCore`, set in `CliProgramService.runProgram`. The factory records
    every core it creates; `handleSignal` and the `finally` stop (first signal) or kill (repeat) each recorded core.
    Any `ICommandRun` literal in a spec needs the new field (none today; `pnpm typecheck` finds any added since).
  - `apps/cli/src/services/mcp-command.service.ts`:
    - `register(program: Command, commandRun: ICommandRun): void`;
    - a constructor taking `createTransport: () => Transport`, defaulting to the SDK's `StdioServerTransport`.
  - `apps/cli/src/services/mcp-server.service.ts`: `createServer(version: string): Server`, with capabilities
    `{ tools: {}, resources: {} }`, no tools yet.
  - Register `McpCommandService` from `CommandRegistrationService.addServiceCommands`.
  - Exception `exceptions/mcp-cwd-invalid.exception.ts`, code `mcpCwdInvalid`, exit `2`.
- **Behaviour.**
  - `--cwd <dir>` must be a directory.
  - A non-default global flag is `stainlex.mcpGlobalFlag`, exit `2`.
  - The action connects, then resolves on the first of: transport close, stdin end, or `interruptSignal` abort.
    Abort closes the server.
- **Tests** (`mcp-command.service.spec.ts`, with `InMemoryTransport` and `CapturingReporter`):
  `it('initializes and answers ping')`; `it('stays open until the transport closes')`; `it('resolves when stdin
  ends')`, which uses `StdioServerTransport` over `PassThrough` streams, not `InMemoryTransport`; `it('closes on the
  interrupt signal and the run exits 130')`; `it('refuses --format json on mcp with exit 2')`; `it('never writes
  through the CLI reporter while serving')`; `it('a repeat SIGINT kills every core the run created')`. The
  first-SIGINT-during-a-call test needs tool dispatch, so it is 847's.
- **Commit:** `feat(cli): stainlex mcp command and stdio lifecycle (M11 task 846)`. **Depends on:** 840.
  **Consumes:** the SDK. **Produces:** `McpCommandService`, `McpServerService`.

### Task 847: tool dispatch, validation, queue and errors (M)
- **Files.**
  - `constants/mcp-tools.constant.ts`: `mcpTools: readonly IMcpToolDefinition[]`, in F47's order, each with `name`,
    `title`, `description`, `inputSchema`, `outputSchema` and `annotations`.
  - `interfaces/i-mcp-tool-definition.ts` and `i-mcp-tool-error.ts`, plus the input interfaces of design §4.
  - `schemas/mcp-tool-input.schema.ts` and `schemas/mcp-tool-output.schema.ts`, typed `JSONSchemaType<I…>`.
  - `services/mcp-tool-result.service.ts`, with:
    - `toToolResult(document: McpToolDocument, failure: IMcpToolError | null): CallToolResult`;
    - `toToolError(error: unknown, document: McpToolDocument | null): IMcpToolError`.
  - `exceptions/mcp-tool-input-invalid.exception.ts`, code `mcpToolInputInvalid`, exit `2`.
- **Behaviour.**
  - `tools/list` returns `mcpTools`. `tools/call` validates the input with Ajv, queues behind the previous call,
    creates a core, runs the handler, stops the core in `finally` and maps every throw per design §7.
  - Cancel stops that call's core. An unknown tool name is `McpError(InvalidParams)`.
  - Handlers come from 848–850 through `IMcpToolHandlers`. Until then, a stub handler serves the specs.
- **Tests** (`mcp-server.service.spec.ts`): `it('lists the ten tools in F47 order with closed input schemas')`;
  `it('returns a tool error for an unknown input field')`; `it('returns a Fatal as a tool error carrying its
  diagnostic code')`; `it('returns a PipelineStoppedException as its diagnostic code')`; `it('returns a
  DomainException with its own code and exit code')`; `it('answers the next call after an internal error')`;
  `it('runs a second call only after the first ends')`; `it('a cancelled build stops only its own core and the next
  build succeeds')`; `it('answers an unknown tool with -32602')`; `it('a first SIGINT during a call stops that
  call's core')` (moved from 846; the stub handler is the call).
- **Commit:** `feat(cli): MCP tool dispatch, input validation and error mapping (M11 task 847)`.
  **Depends on:** 846, 841. **Produces:** `mcpTools`, `McpToolResultService`, `IMcpToolHandlers`.

### Task 848: read tools, part 1 (M)
- **Files.** `services/mcp-read-tool.service.ts`, with `lint`, `schema`, `explainDiagnostic` and `lookupConfigKey`.
  Each takes `(core: IStainlexCore, input, cwd: string)` and returns a document. Also
  `interfaces/i-config-key-lookup.ts` (`IConfigKeyLookup extends IConfigKeyClassification`),
  `exceptions/mcp-diagnostic-code-not-found.exception.ts` (code `mcpDiagnosticCodeNotFound`) and
  `exceptions/mcp-config-key-not-found.exception.ts` (code `mcpConfigKeyNotFound`), both exit `2`.
- **Behaviour.**
  - `lint` builds the CLI's `IBuildRequest` (`allowRemoteRefs: false`) and returns
    `ResultDocumentService.toBuildReport(outcome, exitCode === failed)`.
  - `schema` returns `core.configSchema`, or `ConfigSchemaPathService.resolveSubtree`. A key with no subtree is
    `McpConfigKeyNotFoundException`.
  - `explainDiagnostic` reads `diagnosticCatalogue`; `fix` is the catalogue's where it has one, else `null`.
  - `lookupConfigKey` is `core.describeConfigKey`, plus `resolveDescription`.
- **Tests** (`mcp-read-tool.service.spec.ts`): `it('lint returns the CLI lint document')`; `it('schema without a key
  equals stainlex schema stdout')`; `it('explains Config/UndocumentedKey with its severities, owner and meaning')`;
  `it('refuses an unknown diagnostic code')`; `it('looks up organization.name with its schema description')`;
  `it('never sets allowRemoteRefs')`.
- **Commit:** `feat(cli): MCP read tools lint, schema, explain_diagnostic, lookup_config_key (M11 task 848)`.
  **Depends on:** 847, 842, 843, 845.

### Task 849: read tools, part 2 (M)
- **Files.** `mcp-read-tool.service.ts`, or a second service `mcp-history-tool.service.ts` if the file passes 300
  lines: `migrateCheck`, `diff` and `releaseStatus`.
- **Behaviour.**
  - `migrateCheck` calls `migrate({ …, isWrite: false, exportCheck: null })` and returns `toMigrateReport`.
  - `diff` calls `core.diff` and returns `DiffReportService.toJsonReport`.
  - `releaseStatus` returns `toReleaseStatusReport`.
- **Tests:** `it('migrate_check returns the CLI migrate document and writes nothing')`; `it('diff returns the CLI diff
  document for base HEAD~1')`; `it('release_status returns the CLI release status document')`; `it('a missing release
  file is a tool error with releaseFileInvalid')`.
- **Commit:** `feat(cli): MCP read tools migrate_check, diff, release_status (M11 task 849)`. **Depends on:** 847.

### Task 850: write tools and the `outputPath` guard (M)
- **Files.** `services/mcp-write-tool.service.ts`, with `build`, `init` and `migrate`. Also
  `exceptions/mcp-output-path-refused.exception.ts`, code `mcpOutputPathRefused`, exit `2`. Correct
  `IBuildRequest.scratchOutputRoot`'s JSDoc to name all three callers.
- **Behaviour.**
  - `build`:
    - guards `outputPath` per design §5, using `describeWorkspace`;
    - calls `build` with `scratchOutputRoot`, `selectedTargets` and `isTestStepSkipped`;
    - sets `isIntegrating`, `isPushing` and `isResuming` to `false`, and leaves `configBranch` absent.
  - `init` passes `isDryRun: !write` and returns `IMcpInitResult`.
  - `migrate` passes `isWrite: write` and returns `IMcpMigrateResult`.
- **Tests** (`mcp-write-tool.service.spec.ts`): `it('builds with isIntegrating, isPushing and isResuming false')`;
  `it('refuses an outputPath that overlaps a workspace output path')`; `it('refuses an outputPath whose target
  directory holds .git')`; `it('init without write: true writes nothing and returns the config text')`; `it('init
  with write: true writes stainlex.yml and the workspace file')`; `it('migrate with write: true renames
  targets.node')`.
- **Commit:** `feat(cli): MCP write tools build, init, migrate with the output path guard (M11 task 850)`.
  **Depends on:** 847, 844.

### Task 851: resources (S)
- **Files.**
  - `constants/mcp-resources.constant.ts`: `mcpResources: readonly IMcpResourceDefinition[]`, with `uri`, `name`,
    `title`, `mimeType`, and `wikiPath` or `null`.
  - `interfaces/i-mcp-resource-definition.ts`.
  - `services/mcp-resource.service.ts`, with `list(): Resource[]` and `read(uri: string): ReadResourceResult`.
  - Wire them into `McpServerService`. A build step in `apps/cli/package.json`'s `build` copies the principles and
    key-mapping pages into `dist/resources/`; the package gains a `files` field listing `dist`.
- **Behaviour.**
  - Pages are read from `dist/resources/`, by a path relative to `import.meta.url`; never from `wiki/` at call time.
  - The catalogue is `JSON.stringify(diagnosticCatalogue, null, 2)` plus a line feed.
  - An unknown URI is `-32602`.
- **Tests:** `it('lists the seven resources in a fixed order')`; `it('reads the principles page byte for byte')`;
  `it('reads the catalogue with a meaning on every code')`; `it('answers an unknown uri with -32602')`;
  `it('lists every copied resource file under the package files field')`.
- **Commit:** `feat(cli): MCP resources for principles, key mapping and the catalogue (M11 task 851)`.
  **Depends on:** 846, 842.

### Task 852: spec support (S)
- **Files.**
  - `apps/cli/src/services/mcp-workspace.spec-support.ts`, with
    `prepareMcpWorkspace(root: string): IMcpWorkspace` (`{ directory, bareRemote }`). It does the following:
    - copies `test/fixtures/acme/m0`;
    - `git init -b main` and commits;
    - adds the release config and manifest and tags them;
    - adds a later `feat:` commit;
    - adds `origin` as a local bare repository only.
  - Move the release config and `git` helper out of `cli-program.release.spec.ts` into that support file, and move
    `runEgressControl` out of `m7-releases-flow.e2e.spec.ts` into `test/support/egress-sentinel.mts`.
- **Tests.** The two moved-from specs pass unchanged. A support file holds no `it`; task 853's first test,
  `it('prepares a workspace where lint, diff and release status succeed')`, exercises it.
- **Commit:** `test(cli): MCP fixture workspace and the shared egress control (M11 task 852)`. **Depends on:** none.

### Task 853: in-process acceptance (M)
- **Files.**
  - `apps/cli/src/services/mcp.acceptance.spec.ts`: a real `createStainlexCore`, the SDK `Client` over
    `InMemoryTransport`, and the 852 workspace.
  - Add the spec to `processSpecs`.
- **Tests:**
  - `f47-acceptance-2`: `client_setings` gives `Config/UndocumentedKey` at its config location, as a Warning, with
    `isError: false`.
  - `f47-acceptance-3`: no `outputPath` is `mcpToolInputInvalid`. With one outside the workspace, `hashTree` of the
    workspace is unchanged and `<outputPath>/typescript` holds files. The client's request timeout is explicit.
  - `f47-acceptance-4`: `migrate` and `init` without `write` leave `hashTree` unchanged.
  - `f47-acceptance-5`: the sentinel starts, and `it('records the positive-control request')` passes. Every tool on
    the workspace then returns `isError: false`, and `attempts` is `[]`.
  - `it('returns identical bytes for two runs of every read-only tool and resource')`; `it('builds twice in one
    session')`.
- **Commit:** `test(cli): F47 acceptance 2-5 in process (M11 task 853)`. **Depends on:** 848–852.

### Task 854: over stdio (M)
- **Files.** `test/e2e/m11-stainlex-mcp.e2e.spec.ts`. It uses `StdioClientTransport` on
  `node apps/cli/dist/main.js mcp --cwd <workspace>` with `sentinel.environment`, and a request timeout of
  `testTimeoutMs`. Each CLI twin runs through `e2e-support`.
- **Tests:**
  - `f47-acceptance-1`: `tools/list` names all ten tools. The text of `lint`, `schema` (no key), `migrate_check`,
    `diff` and `release_status` equals the CLI twin's `--format json` stdout byte for byte. `build`: equal with
    `writtenTargets[].outputPath` set aside, and the two outputs' `hashTree` equal. `migrate`: `.report` equals.
    `init` with `write: true` in one fresh copy: `.report` equals CLI `init` in another. `explain_diagnostic`,
    `lookup_config_key` and keyed `schema` have no twin: compared with the catalogue row, `describeConfigKey` and
    `resolveSubtree`.
  - `it('writes only JSON-RPC lines to stdout across every tool')`: a raw spawn sends `initialize`, `tools/list` and
    every call, and every stdout line parses as JSON-RPC 2.0.
  - `it('exits 0 when the client closes stdin')`.
- **Commit:** `test(e2e): F47 acceptance 1 and stdout hygiene over stdio (M11 task 854)`. **Depends on:** 853.

### Task 855: wiki notes and names (S)
- **Files.**
  - A dated note on F47: `explain_diagnostic` returns a fix only where the catalogue has one, none today (M11-3); the `init` dry-run skips the
    post-write lint (M11-2); the tool list and resource URIs.
  - A dated note on F42: a `stainlex mcp [--cwd <dir>]` command row (the `mcp` "not applicable" row already has its
    2026-12-09 note: F47 provides `stainlex mcp`, D130). On F4: rows carry `meaning`.
  - `stainlex mcp` in `README.md`'s command list; a phase 3 names page entry per design §14 name; the indexes.
- **Commit:** `docs(wiki): F47 and F42 notes and the M11 names (M11 task 855)`. **Depends on:** 850, 851.

### Task 856: M11 proof and close (S)
- **Files.**
  - `wiki/07-implementation/phase-3/m11-proof-v1.md`, with each acceptance line, its test and the green run
    (commit, counts, date).
  - The F47 status in the spec index: "built; sign-off pending".
  - The folder index.
- **Gate.** `pnpm check` green on Windows; `verify-wiki`; `generate-exports`; `check-phase-gate.py --self-test`.
- **Commit:** `docs(wiki): M11 proof (M11 task 856)`. **Depends on:** 853–855.

---

## Self-review

| F47 line or design section | Tasks |
|---|---|
| Command `stainlex mcp [--cwd]` over stdio, no account, no network | 846, 853 (acceptance 5), 854 |
| The seven read-only tools return JSON from the existing core | 841, 843, 845, 848, 849 |
| Write tools: explicit `outputPath`; dry-run unless `write: true`; never the integrated branch | 844, 850 |
| Resources: principles, key mapping, catalogue | 842, 851 |
| Errors: a Fatal is a tool error carrying its code; never a crash | 847, 853 |
| Determinism | 853 |
| Acceptance 1, the stdio list and CLI equality | 841, 854 |
| Acceptance 2, `Config/UndocumentedKey` with location | 848, 853 |
| Acceptance 3, the `build` refusal and writes only under the path | 850, 853 |
| Acceptance 4, `migrate` without `write` writes nothing | 849, 850, 853 |
| Acceptance 5, no network on the fixture workspace | 852, 853, 854 |
| Design §3.1 placement, §3.2 lifecycle | 846, 847 |
| Design §3.4 shared builders; §3.5 the five new pieces | 841; 842, 843, 844, 845, 850 |
| Design §4 schemas; §7 errors | 847, 848–850 |
| Design §10 stdout; §11 the SDK pin | 846, 854; 840 |
| Design §13 decisions M11-1 to M11-10 | 840 (1), 844 (2), 842 and 855 (3), 843 (4), 851 (5), 850 (6, 10), 847 (7, 8), 847 (9) |
| Design §14 names | 855 |

**Consistency.** No "TBD"; names go to 855; a user ruling against a recommendation changes the briefs before dispatch.
