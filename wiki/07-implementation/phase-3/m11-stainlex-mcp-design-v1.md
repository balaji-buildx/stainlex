---
title: M11 design (v1) — stainlex MCP server (F47)
version: 1
status: draft 2026-12-09, awaiting the user's approval
milestone: M11
---

# M11 design

This page describes what milestone M11 of **stainlex** must deliver. Stainlex is the open-source SDK generator with
the full functionality of Stainless and native `stainless.yml` migration. M11 builds
[F47](../../02-spec/f47-stainlex-mcp.md), `stainlex mcp`: an MCP server over stdio through which a coding agent
lints a config, explains a diagnostic, looks up a key, checks a migration and builds an SDK. It is stainlex's own
server, not the one stainlex generates for an API ([F31](../../02-spec/f31-mcp-server.md)).
[Phase 3 plan](../phase-3-plan-v1.md) §6 places it; [D130](../../06-decisions/decision-log-phase-3.md) (proposed)
adds the feature. Stainless had no such server, so there is no upstream to observe and nothing here is a Stainless
behaviour. The task plan is [M11 plan v1](m11-stainlex-mcp-plan-v1.md).

The design argues from the code at `62180c5b`: `apps/cli`, `packages/core/src/core.module.ts` (`IStainlexCore`), the
diagnostic catalogue generator, `packages/config`'s key ownership and honoured keys, and
[code conventions](../conventions/code-conventions-v1.md).

---

## 1. Decisions already taken

- **D130 (proposed):** local, stdio, no network (P8); write tools write only to an explicit path, dry-run unless
  asked, never the integrated branch (P5); no pipeline behaviour of its own.
- **Phase 3 plan §8:** `stainlex mcp` writes nothing by default.
- **Phase 2 decision log, amendment of 2026-12-04:** `@modelcontextprotocol/sdk` 1.24.2 is already approved as a
  seeded baseline *test* import ([decision log, phase 2](../../06-decisions/decision-log-phase-2.md)). It is not yet
  a dependency of stainlex itself. M8 task 712 pins `@modelcontextprotocol/sdk` once in `stack-decisions-v6.md`, for
  both the generated MCP server and `apps/cli` (M11); until 712 merges, M11 uses 1.24.2, the version the phase 2 log
  approves as a seeded test import.
- **The workspace supply-chain rules** (`pnpm-workspace.yaml`) bind the new dependency: a 7-day
  `minimumReleaseAge`, `trustPolicy: no-downgrade`, `blockExoticSubdeps`, no install scripts.

---

## 2. Goals and non-goals

**Goals.**
1. `stainlex mcp [--cwd <dir>]` serves MCP over stdio with ten tools: `lint`, `explain_diagnostic`,
   `lookup_config_key`, `schema`, `migrate_check`, `diff`, `release_status` (read-only), and `build`, `init`,
   `migrate` (write).
2. Each tool's JSON is the document its CLI command prints under `--format json`, built by the same code.
3. Three resource groups: the principles, the key mapping and the diagnostic catalogue.
4. Prove F47 acceptance 1–5 with named tests: one in-process suite, one over stdio against the built CLI.

**Non-goals.** HTTP or SSE transport; OAuth; progress notifications; `lint --watch`, `lint --fix`, `preview`,
`conformance`, `adopt`, `spec --transformed`, `workspace`, `migrate --out` and `migrate --check-export` as tools;
`build --integrate` in any form; remote `$ref`s. Any of these can be added later as a new tool without changing
the existing ones.

---

## 3. Architecture

### 3.1 Placement

The server lives in **`apps/cli`**, registered as one more command, as `ConformanceCommandService` is.
- F47 names it `stainlex mcp`, so it is a CLI command, and the CLI already depends on `@stainlex/core`,
  `@stainlex/config` and `@stainlex/diagnostics`.
- The CLI's `--format json` builders live in `apps/cli`. A separate app could not reuse them without an app
  importing an app.
- `tools/check-file-placement.mjs` is satisfied with existing suffixes only: `services/mcp-*.service.ts`,
  `schemas/mcp-*.schema.ts`, `constants/mcp-*.constant.ts`, `exceptions/mcp-*.exception.ts` and
  `interfaces/i-mcp-*.ts`. No new role suffix, so the placement table and conventions §1 are unchanged.
- A package named `packages/mcp-server` is rejected: that is F31's generated package name (phase 3 plan §1).

### 3.2 Lifecycle

- `McpCommandService` registers `mcp`, with `--cwd <dir>` (default: where stainlex was run; must be a directory,
  else exit `2`). The global flags (`--spec`, `--config`, `--format`, `--fail-on`, `--verbose`,
  `--allow-remote-refs`) are per call here. A non-default one on `stainlex mcp` is a usage error
  (`stainlex.mcpGlobalFlag`, exit `2`), so none is silently ignored.
- The action connects a `StdioServerTransport` and **resolves only** when the transport closes, stdin ends, or the
  run's `interruptSignal` aborts. `CliProgramService` stops the run's core when the action resolves, and a stopped
  `ChildProcessService` refuses every later spawn. Resolving early would break every later `build`.
- **One core per tool call.** `ICommandRun` gains `createStainlexCore`, the factory `CliProgramService` already holds.
  Each call creates a core, runs, and calls `stop()` in `finally`, as the CLI does on exit. A cancelled call
  (`notifications/cancelled`, the handler's abort signal) calls `stop()` on its own core only. With one core per
  session, a cancel would kill every later call (decision M11-7).
- **Signals reach every core.** `CliProgramService` today stops or kills only the run's own core. The factory it hands
  out records each core it creates; the first SIGINT or SIGTERM stops them all, a repeat kills them all, and the
  `finally` safety net stops them again. Otherwise a repeat Ctrl+C during a `build` call could leave Jest or Prism
  running, which the CLI's rule forbids.
- **No progress notifications.** A long `build` may pass an MCP client's default request timeout (the SDK client's is
  about 60 seconds, UNCONFIRMED for 1.24.2 until task 840). Clients set their own; the tests set one explicitly.
- **Calls run one at a time** through a promise chain, as the CLI runs one command. Two `build`s never share an
  output path mid-write.
- **A failure never ends the server.** Each call is wrapped; see §7.

### 3.3 Each tool and the core call it makes

| Tool | Core call | CLI twin (`--format json`) | Output document and schema |
|---|---|---|---|
| `lint` | `IStainlexCore.lint(request)` | `stainlex lint` | `IJsonReport`, `cliResultSchema` |
| `explain_diagnostic` | `diagnosticCatalogue` (`@stainlex/diagnostics`) | none | `IDiagnosticExplanation`, new |
| `lookup_config_key` | `IStainlexCore.describeConfigKey(keyPath)` (new binding, returns `IConfigKeyClassification`) and `configSchema` | none | `IConfigKeyLookup`, new |
| `schema` | `IStainlexCore.configSchema` | `stainlex schema` | the schema or its subtree, `{ type: 'object' }` |
| `migrate_check` | `migrate({ …, isWrite: false, exportCheck: null })` | `stainlex migrate` | `IMigrateJsonReport`, `migrateResultSchema` |
| `diff` | `diff(request)` | `stainlex diff <base> [head]` | `IDiffJsonReport`, `diffResultSchema` |
| `release_status` | `releaseStatus(request)` | `stainlex release status` | `IReleaseStatusJsonReport`, `releaseStatusResultSchema` |
| `build` | `build({ …, scratchOutputRoot: outputPath, isIntegrating: false, isPushing: false, isResuming: false })` | `stainlex build` | `IJsonReport`, `cliResultSchema` |
| `init` | `init({ …, isDryRun: !write })` (new field) | `stainlex init` | `IMcpInitResult`, new |
| `migrate` | `migrate({ …, isWrite: write, exportCheck: null })` | `stainlex migrate [--write]` | `IMcpMigrateResult`, new |

Every request sets `allowRemoteRefs: false`, with no input that changes it. `isFailing` comes from `ExitCodeService`,
as in the CLI, so the documents match.

### 3.4 Shared result documents

The CLI builds its JSON in private code that also writes to stdout: `DiagnosticsReporterService.toJsonReport`,
`MigrateCommandService.toJsonText` and the inline report in `ReleaseStatusReporterService`. MCP must not call a
reporter, because its writes would corrupt the protocol stream. Task 841 moves the three builders into
**`ResultDocumentService`** (pure, no I/O). The reporters and the MCP tools both call it, so "the same result" holds by
construction. `diff` already has core's `DiffReportService.toJsonReport`. The move also takes lines out of
`diagnostics-reporter.service.ts`, which is at the file cap.

### 3.5 New code F47 needs, and why

Five F47 items have no existing core call. Each is built here rather than assumed.
1. **A diagnostic's meaning.** `IDiagnosticDefinition` holds `code`, `allowedSeverities` and `owner` only. The meaning
   is in the wiki: the Stainless catalogue's "Meaning (paraphrased)" column and F4's "Raised when" column.
   `tools/generate-diagnostic-catalogue.mjs` gains a `meaning` field, so the wiki stays the source and `--check`
   catches drift. One collision: F4's `Migration/HostedServiceKey` row names `stainless_api_key`, which the
   case-insensitive hosted-name guard bans in `packages/*/src`. Recommended (phase plan §10 row 26): the generator
   writes meanings with that identifier redacted, and a dated F4 note rewords the row; exempting it from the guard is
   the alternative (task 842). **No table has a fix column today.** A fix exists per instance (`IDiagnostic.fix`), not
   per code. F47 promises a fix, so `explain_diagnostic` returns `fix` where the catalogue has one and `null`
   otherwise (none today), with a dated note on F47 (decision M11-3).
2. **A key's classification.** `MigrationClassificationService.classifyKey` (via `migrateModule`) already judges a
   key as `UnhonouredKeyReportService` does. `migrate.wiring.ts` binds it as `describeConfigKey`, adding the phase
   from `keyOwnership` and `KeyOwnershipRegistryService.nearestDocumentedKey`. The meaning is the schema's
   `description` at that key (decision M11-4).
3. **`init` dry-run.** Core `init` always writes (`'wx'`) and writes the workspace file. `IInitRequest` gains
   `isDryRun`. When it is set, `InitCommandService` stops after `assertConfigLoads` and returns the config text, the
   path it would write, the diff against an existing config and the guess findings. It skips the post-write lint pass,
   which reads the config from disk (decision M11-2).
4. **A schema subtree.** `ConfigSchemaPathService` walks the bundled schema by key path. A name follows
   `properties`, `*` follows `additionalProperties`, `[]` follows `items`, and `anyOf`/`oneOf` members are searched in
   order. `$ref: '#/$defs/…'` is followed. The subtree is returned with the root's `$defs` when it contains a `$ref`
   (resources do, `resources-config.schema.ts:227`), so it validates on its own.
5. **The `outputPath` guard** (§5).

`IBuildRequest.scratchOutputRoot`'s doc comment says diff alone sets it. `adoption.service.ts:228` already sets it too.
Task 850 corrects the comment when `build` becomes its third caller.

---

## 4. Tool schemas

Inputs are I-prefixed interfaces in `apps/cli/src/interfaces/`. Each has a closed `JSONSchemaType<I…>`
(`additionalProperties: false`) in `schemas/mcp-tool-input.schema.ts`, validated with Ajv, as the CLI validates its
result schemas. An unknown or ill-typed field is a tool error (`mcpToolInputInvalid`), never ignored. MCP's
`tools/list` sends these same objects as `inputSchema`. The low-level `Server` API takes raw JSON Schema, so no
zod schema is written (decision M11-1).

```ts
interface IMcpSourceInput {        // migrate_check; base of the rest
  directory?: string;              // resolved against --cwd; the CLI's start directory
  config?: string;                 // --config
  spec?: string[];                 // --spec, in order
  verbose?: boolean;               // --verbose, default false
}
interface IMcpPipelineInput extends IMcpSourceInput { failOn?: FailOnThreshold } // lint, release_status
interface IMcpDiffInput extends IMcpPipelineInput { base: string; head?: string; breaking?: boolean; sdkRepo?: string }
interface IMcpBuildInput extends IMcpPipelineInput { outputPath: string; targets?: string[]; skipTests?: boolean }
interface IMcpInitInput { directory?: string; spec?: string; org?: string; failOn?: FailOnThreshold; write?: boolean }
interface IMcpMigrateInput extends IMcpSourceInput { write?: boolean }
interface IMcpExplainDiagnosticInput { code: string }
interface IMcpConfigKeyInput { keyPath: string }   // key-ownership syntax: `targets.typescript.package_name`
interface IMcpSchemaInput { keyPath?: string }
```

Defaults equal the CLI's: `failOn: 'error'`, `verbose: false`, `skipTests: false`, `breaking: false`,
`write: false`. Outputs reuse the published result schemas (§3.3). The new ones are in `schemas/mcp-tool-output.schema.ts`:

```ts
interface IDiagnosticExplanation { code: string; allowedSeverities: DiagnosticSeverity[]; owner: string; meaning: string; fix: string | null }
interface IConfigKeyLookup {      // extends core's IConfigKeyClassification (every field but description)
  keyPath: string; status: MigrationKeyStatus; owner: string | null; phase: number | null;
  diagnosticCode: string | null; replacement: string | null; nearestDocumentedKey: string | null;
  description: string | null;      // the schema's description at the key
}
interface IMcpInitResult {
  isDryRun: boolean; configPath: string | null; workspaceFilePath: string | null;
  configText: string | null; diff: string | null; report: IJsonReport;
}
interface IMcpMigrateResult {
  isDryRun: boolean; report: IMigrateJsonReport;
  appliedRewrites: MigrationRewriteKind[]; droppedNodeEdition: string | null;
}
interface IMcpToolError { code: string; message: string; exitCode: number; result: McpToolDocument | null }
```

`McpToolDocument` is a type alias: the union of the ten output documents. The snippets compress the shapes. Each
real file is one interface with JSDoc on every field, written per
conventions §3.

**Result framing.** A tool returns `structuredContent` (the document) and one text block. The text is
`JSON.stringify(document, null, 2)` plus a line feed, the bytes the CLI prints. Tools carry annotations:
`readOnlyHint: true` on the seven read tools, `destructiveHint: true` on `build` (it replaces
`<outputPath>/<target>`), and `openWorldHint: false` on all ten.

---

## 5. Write rules

| Tool | Writes nothing unless | Writes only | Never |
|---|---|---|---|
| `build` | `outputPath` is given (schema-required) | `<outputPath>/<target>` per enabled or selected target, through `scratchOutputRoot` | integrates, pushes, resumes or takes a config branch: the four fields are fixed to `false`/absent |
| `init` | `write: true` | `stainlex.yml` (or `stainlex.init.yml`) and the workspace file in `directory`, never over a file (F9) | — |
| `migrate` | `write: true` | the config file, with F46's opt-in rewrites | the `--out` reports |

**The `outputPath` guard** (`McpOutputPathRefusedException`, code `mcpOutputPathRefused`, exit `2`, before
anything runs; decision M11-6):
- the path is resolved against `--cwd`;
- it is refused when it equals, contains or lies inside a target output path of the discovered workspace
  (`describeWorkspace`), since that may be the user's SDK clone with custom code;
- it is refused when `<outputPath>/<target>` holds a `.git` entry, so no clone's working tree is ever replaced.

---

## 6. Resources

| URI | Source | MIME type |
|---|---|---|
| `stainlex://wiki/principles` | `wiki/01-principles/principles.md` | `text/markdown` |
| `stainlex://wiki/key-mapping` | `wiki/04-migration/key-mapping.md` | `text/markdown` |
| `stainlex://wiki/key-mapping-config`, `-resources`, `-targets`, `-extensions` | the four sub-pages | `text/markdown` |
| `stainlex://diagnostics/catalogue` | `diagnosticCatalogue` with `meaning`, rendered as JSON | `application/json` |

They are listed in one constant, `mcpResources`, in a fixed order. Reading `wiki/` at call time would break for an
npm-installed stainlex, because the published package has no `wiki/`. So a build step copies the resource files (the
principles page and the key-mapping pages) into `apps/cli/dist/resources/`, and the server reads them from there by
a path relative to `import.meta.url` (decision M11-5).
- `apps/cli/package.json` has no `files` field today; the task adds one listing `dist`, and a test asserts the copied
  resource files fall under it.
- The catalogue resource is rendered from the bundled `diagnosticCatalogue` constant, so it needs no copied file.
- An unknown URI is a protocol error (`-32602`); a missing file is an internal error naming the path.
- The catalogue resource and `explain_diagnostic` read the same constant.

---

## 7. Errors

| Case | Result |
|---|---|
| An outcome whose diagnostics hold a Fatal | `isError: true`; `IMcpToolError.code` is the first Fatal's diagnostic code; `result` is the full document |
| An outcome with `error` set (a deliberate failure) | `isError: true`; `code` is `error.code`; `result` is the document |
| `PipelineStoppedException` thrown | `isError: true`; `code` is `exception.diagnostic.code` |
| Any other `DomainException` | `isError: true`; `code` is its camelCase code, which is **not** a diagnostic code; `exitCode` is its own |
| Invalid input; an unknown diagnostic code (`McpDiagnosticCodeNotFoundException`) or schema key (`McpConfigKeyNotFoundException`); a refused `outputPath` | `isError: true`, `exitCode` `2` (decision M11-8) |
| Anything else thrown (a bug) | `isError: true`, `code: 'internal'`, `exitCode` `3`; the next call still runs |
| An unknown tool name | protocol error `-32602`, as MCP requires |

`lint` with Errors but no Fatal is **not** a tool error: the run worked, and `isFailing` says the config fails.
`UnknownDiagnosticCodeException` is a plain `Error` meant for a stage that raises a bad code. A lookup miss is a new
typed `DomainException` instead.

---

## 8. Determinism (P3)

- The server reads no clock and no randomness. Tool and resource lists come from constants in a fixed order.
- Documents are built by the CLI's builders, whose key order is fixed, and serialised the same way.
- Resource bytes are the files' bytes (LF).
- `release_status` reads `IClock` through core exactly as the CLI does, so it matches the CLI on the same day.
- Test: `it('returns identical bytes for two runs of every read-only tool')` and the same for every resource.

---

## 9. No network (P8)

- `allowRemoteRefs` is fixed to `false`; the spec loader refuses a remote `$ref` before any request.
- The proof reuses `test/support/egress-sentinel.mts`, with the positive control that `m7-releases-flow` runs, moved
  into the support file. An empty `attempts` list proves nothing without that control.
- In-process, the sentinel watches the test process's own sockets, and children get the proxy variables. Over stdio,
  the spawned CLI gets `sentinel.environment`.
- Known blind spot, as the sentinel documents: children started with an isolated environment, such as git. The
  fixture repository therefore has no remote but a local bare one.

---

## 10. Stdout hygiene

With stdio, stdout carries only JSON-RPC.
- The MCP services never touch `DiagnosticsReporterService`, and ESLint already bans `process.stdout` outside
  `*reporter*` files.
- The only stdout writer while serving is the SDK's `StdioServerTransport`, built with its defaults in
  `McpCommandService`. Tests inject the SDK's `InMemoryTransport` instead, except the stdin-end test, which runs a
  `StdioServerTransport` over `PassThrough` streams (only that transport reads stdin).
- Core spawns every child with piped stdio (`child-process.service.ts:232`), so check commands cannot leak.
- Node's warnings, such as the experimental `util.diff` that `init` uses, go to stderr.
- Proof: `it('writes only JSON-RPC lines to stdout across every tool')` spawns `apps/cli/dist/main.js mcp` and parses
  every stdout line. Also `it('never writes through the CLI reporter while serving')` with `CapturingReporter`.

---

## 11. The SDK dependency

`@modelcontextprotocol/sdk`, exact, in `apps/cli/package.json`. M8 task 712 pins `@modelcontextprotocol/sdk` once in
`stack-decisions-v6.md`, for both the generated MCP server and `apps/cli` (M11); until 712 merges, M11 uses 1.24.2,
the version the phase 2 log approves as a seeded test import. Task 840 is a spike that confirms the parts this
design leans on:
- it installs under the supply-chain rules;
- `zod` resolves. The phase 2 log records the SDK's own `zod` range as `^3.25 || ^4.0`; whether it is a peer
  dependency is UNCONFIRMED. If pnpm reports it unmet, it is added at 4.1.11, the locked version the log records;
- `server/index.js`, `server/stdio.js`, `inMemory.js` and `types.js` import under NodeNext;
- the low-level `Server` accepts raw JSON Schema `inputSchema` and `outputSchema`;
- the client skips output validation when `isError` is set;
- how `StdioServerTransport` behaves when stdin ends.

What it reports is recorded and fed back into tasks 846–847 before they start.

---

## 12. Acceptance mapping

| F47 acceptance | Test | Task |
|---|---|---|
| 1. Over stdio, every tool is listed, and each returns the same result as its CLI command on the fixture workspace | `f47-acceptance-1`: built CLI, `StdioClientTransport`. The text of `lint`, `schema` (no key), `migrate_check`, `diff` and `release_status` equals `stainlex <cmd> --format json` stdout. `build` is compared with `writtenTargets[].outputPath` set aside, plus `hashTree` of the two outputs. `migrate` and `init` (with `write: true`, in separate fresh copies) are compared on `.report`, since their results wrap it. `explain_diagnostic`, `lookup_config_key` and a keyed `schema` have no CLI twin and are compared with the catalogue, `describeConfigKey` and the schema walker | 854 |
| 2. `lint` with an unknown key returns `Config/UndocumentedKey` with its location | `f47-acceptance-2`, `client_setings`, as the CLI acceptance spec does | 853 |
| 3. `build` without `outputPath` is refused; with one it writes only under that path | `f47-acceptance-3`: refusal, then `hashTree` of the workspace unchanged and files present under the path | 853 |
| 4. `migrate` without `write: true` writes nothing | `f47-acceptance-4`: `hashTree` before and after equal; the same for `init` | 853 |
| 5. With networking disabled every tool succeeds on the fixture workspace | `f47-acceptance-5`: egress sentinel plus positive control; every tool returns `isError: false`; `attempts` is `[]` | 853, 854 |

---

## 13. Decisions for the user and the controller

| # | Decision | Options | Recommendation | Cost if wrong |
|---|---|---|---|---|
| M11-1 | **(User)** New runtime dependency and its pin | (a) `@modelcontextprotocol/sdk` exact at 712's pin (1.24.2 until 712 merges), low-level `Server`, Ajv schemas; (b) newest version older than 7 days; (c) hand-written JSON-RPC over stdio | (a) | Low: one version bump. The SDK pulls `zod` and HTTP-server packages that stdio never loads; (c) avoids them but re-implements the protocol |
| M11-2 | **(User)** `init` dry-run | (a) `isDryRun` in core: config text, path, diff and guess findings, no post-write lint; (b) run in a scratch copy (temp paths leak into findings, breaking P3); (c) `init` only with `write: true`; (d) drop the `init` tool | (a) | Medium: (a) is a small core change; (c) breaks F47's "dry-run unless `write: true`" |
| M11-3 | **(User)** `explain_diagnostic`'s fix | (a) meaning from the generated catalogue; `fix` only where the catalogue has one (none today), else `null`; a dated note on F47; (b) write a fix column for all 331 codes; (c) meaning `null` too | (a) | Low: a fix column can be added to the wiki tables later, and the generator picks it up |
| M11-4 | Where `lookup_config_key` gets its answer | (a) a core binding of `classifyKey`; (b) re-derive in the MCP layer from the exported constants | (a): one judgement, as migrate's | Low |
| M11-5 | **(User)** How resources are bundled | (a) read from `wiki/` at call time; (b) a generated copy with `--check`; (c) copied into `dist` at build, read from there, listed in `files` | (c) | High if (a): an npm-installed stainlex has no `wiki/`, so every resource read fails |
| M11-6 | **(User)** The `outputPath` guard | (a) refuse overlap with a workspace output path and a `.git` at the target directory; (b) also refuse anything inside the workspace root; (c) no guard | (a) | High if (c): a build could replace an SDK clone's working tree |
| M11-7 | Core lifetime | (a) one core per call; (b) one per session | (a): a cancel stops only its own call | Low |
| M11-8 | Invalid input | (a) a tool error with `isError`, which the agent can read and correct; (b) JSON-RPC `-32602` | (a), stainlex's own choice | Low: one mapping line |
| M11-9 | `migrate_check` and `migrate` both exist, and `migrate` without `write` is the same call | (a) keep both, since `readOnlyHint` lets a client approve the read tool automatically; (b) fold into `migrate` | (a), as F47 lists them | Low |
| M11-10 | Does `build` also need `write: true`? | (a) no: `outputPath` is the explicit consent, and a dry-run build is `lint`; (b) yes | (a) | Low |

---

## 14. Names to confirm

Proposed, for the [phase 3 names page](m11-stainlex-mcp-plan-v1.md#task-855-wiki-notes-and-names-s), with an
alternative each:
- `McpCommandService` (`McpServeCommandService`);
- `McpServerService` (`McpSessionService`);
- `McpReadToolService` / `McpWriteToolService` (`McpQueryToolService` / `McpEffectToolService`);
- `McpToolResultService` (`McpToolOutcomeService`);
- `McpResourceService` (`McpWikiResourceService`);
- `ConfigSchemaPathService` (`SchemaSubtreeService`);
- `ResultDocumentService` (`JsonResultService`);
- `describeConfigKey` (`classifyConfigKey`), `IConfigKeyClassification` (`IConfigKeyVerdict`) and
  `IConfigKeyLookup` (`IConfigKeyAnswer`);
- `IInitRequest.isDryRun` (`isWriteSkipped`);
- `IInitOutcome.configText` (`proposedConfigText`);
- `IDiagnosticDefinition.meaning` (`summary`);
- the URI scheme `stainlex://` (`stainlex+wiki://`);
- the codes `mcpOutputPathRefused`, `mcpToolInputInvalid`, `mcpDiagnosticCodeNotFound`,
  `mcpConfigKeyNotFound`, `mcpCwdInvalid` and `stainlex.mcpGlobalFlag`.

The tool names are F47's, in snake_case, and are not renamed.

---

## 15. Plan shape

Seventeen tasks, 840–856, in three lanes:
- **L0, foundations:** tasks 840–845. The SDK spike, shared builders, meanings, `describeConfigKey`, `init`
  dry-run and the schema walker. All but 840 need no SDK, so they start at once.
- **L1, the server:** tasks 846–851. Command and lifecycle, dispatch and errors, read tools, write tools, resources.
- **L2, proof and close:** tasks 852–856. Spec support, the in-process acceptance, the stdio e2e, wiki notes, and
  the proof.

Tasks 857–869 are spare. The plan is [M11 plan v1](m11-stainlex-mcp-plan-v1.md).
