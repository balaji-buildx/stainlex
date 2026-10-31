---
title: M1a config plan (v1) — tasks 1–6
version: 1
status: approved 2026-10-31
milestone: M1a
---

# M1a Pipeline — Config Implementation Plan (tasks 1–6)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one commit on the local branch `m1-pipeline` (D40). Never push.

**Goal:** Finish the config half of the M1 pipeline for **stainlex**, the open-source SDK generator with the
full functionality of Stainless and native `stainless.yml` migration: the complete diagnostic catalogue
(F4, model half), discovery and the full config schema (F2), `diagnostics.ignored` (F4, ignore rules) and
the full edition registry with generator pinning (F3).

**Architecture:** Every change extends an M0 package in place ([architecture v2](../architecture-v2.md)):
`@stainlex/diagnostics` gains the generated catalogue and the suppression service, `@stainlex/config` gains
coded discovery findings, the published schema, ignore-rule mapping and the edition rows, and
`@stainlex/core`'s `BuildService` applies suppression once, after the last stage that ran. No new package.

**Tech Stack:** Node 24, TypeScript strict, pnpm 11, Vitest, Ajv 8, `yaml` 2.9.1 through
`@stainlex/source-positions` ([stack decisions v2](../stack-decisions-v2.md)).

**Spec:** [M1 design v1](m1-design-v1.md) (binding) and D29–D42 in the
[decision log](../../06-decisions/decision-log-phase-1.md); [F4](../../02-spec/f04-diagnostics.md),
[F2](../../02-spec/f02-config-file.md), [F3](../../02-spec/f03-editions.md); the
[diagnostics catalogue](../../03-stainless-reference/diagnostics-catalogue.md),
[config reference](../../03-stainless-reference/config-reference.md) and
[editions](../../03-stainless-reference/editions.md); [M0 rulings](m0-rulings-v1.md) R3, R13, R14, R22.

## Global Constraints

These bind all three M1a plans ([spec plan](m1a-spec-plan-v1.md), [model plan](m1a-model-plan-v1.md)).
- ESLint budget, production: 300 lines/file, 60/function, 15 statements, cyclomatic 8, cognitive 10, depth 3,
  callbacks 3, 4 params. Tests: 800, 400, 60, callbacks 6. No `eslint-disable`; a hit cap means extract a
  named unit ([code conventions §2](../conventions/code-conventions-v1.md)).
- No `any`, no inline object types, no unnecessary `as`; `I`-prefixed interfaces in `interfaces/i-*.ts`;
  detailed JSDoc with `@remarks` on every export. Placement per conventions §1.
- A deliberate failure is a typed `DomainException` with a stable `code` and `exitCode` `1 | 2`; anything
  else is a plain `Error` and exits `3`. A finding about the user's input is an `IDiagnostic`, not an
  exception.
- A diagnostic code is used only after it is in F4's table (stainlex-only) or the Stainless catalogue, and
  in the generated catalogue constant (Task 1). New names are proposed below, never used unconfirmed.
- Determinism (P3): source order, never `Map`/object-key order in output; LF; POSIX paths in the pipeline;
  every path in a message or location is relative to the workspace root, POSIX-separated.
- Never invent a Stainless key, default or diagnostic. An unknown Stainless behaviour follows D38:
  research archive.org first, else the closest documented behaviour, labelled UNCONFIRMED, with a ruling
  and its cost if wrong recorded in the execution ledger.
- No network access anywhere except the `--allow-remote-refs` path (D35, [spec plan](m1a-spec-plan-v1.md)
  task 10). `fail_on` is a CLI flag only (D39); no config key.
- **Writer rule (builder's call):** a model field that changes TypeScript output is written by
  `TypeScriptWriter` in the same task, or, when a later item owns it (an M1b owner in design §3B, or an
  M2 feature), refused: through the M0
  `UnwritableSdkModelException` until [model plan](m1a-model-plan-v1.md) task 23, and as a located
  diagnostic raised at the SDK-model stage from then on. Never silently dropped or widened. One recorded
  exception: an enum keeps M0's output, its primitive type, until F21's literal unions in M1b (a ruling).
- A task that first raises a new diagnostic code adds its row to F4's table (or confirms it in the Stainless
  catalogue) and regenerates the catalogue constant (Task 1) in the same commit.
- Interface sketches are shorthand: `a, b: T` means each field has type `T`; every new enum is a string enum
  whose values equal its member names, as in M0.
- New dependencies: if `pnpm install` needs a `trustPolicyExclude` or `allowBuilds` entry, stop and ask the
  user (as G42).
- D36 and D37 stay as built: a missing `output_path` exits `2`; the output-folder guard stays strict.
- Commit per task with a conventional message and **no attribution trailer**; never push.
- Verification: `pnpm vitest run --project unit <path>`, `pnpm check`, `pnpm test:parity` (no M0 case
  regresses), `python tools/verify-wiki.py`. Acceptance tests are named `<feature>-acceptance-<n>`.
- Wiki edits in a task: feature pages are edited in place; versioned implementation pages get an appended
  **Errata (M1a)** section, never a rewrite.

## Review Focus

1. **A code key with a slash under `diagnostics.ignored`** (`Model/Recommended:`) must be read as one key,
   not split into a path, and never reported as `Config/UndocumentedKey`. Test in Task 5.
2. **A plain-string list entry** (`ignored: { Endpoint/NotConfigured: ["get /health"] }`), allowed by the
   config reference, must not crash or exit 3. Test in Task 5.
3. **A hand-edited workspace file with a trailing comma** gives one located Fatal at its line, exit `1`,
   never exit `3`. Test in Task 2.
4. **`.stainless/` in the current directory and `.stainlex/` one level up**: the nearer workspace wins,
   and the shadowing Warning is raised only when both sit in the same directory. Test in Task 2.
5. **`go.2026-2-3`**, an edition written unpadded in the Stainless source, is accepted with
   `Config/UnverifiedEdition`, not rejected as `Config/UnknownEdition`. Test in Task 6.

---

### Task 1: The complete diagnostic catalogue (F4, model half)

**Files:**
- Create: `tools/generate-diagnostic-catalogue.mjs`; `packages/diagnostics/src/constants/diagnostic-severity-amendments.constant.ts`
- Create (generated): `packages/diagnostics/src/constants/stainless-diagnostics.constant.ts`, `stainlex-diagnostics.constant.ts`
- Modify: `packages/diagnostics/src/constants/diagnostic-catalogue.constant.ts` (concatenates the two)
- Modify: `package.json` (`harness` gains `node tools/generate-diagnostic-catalogue.mjs --check`)
- Test: `packages/diagnostics/src/constants/diagnostic-catalogue.constant.spec.ts`, `tools/harness.spec.ts`;
  rename in `packages/diagnostics/src/services/fail-on-policy.service.spec.ts` and `diagnostic-json.service.spec.ts`

**Interfaces:**
- Consumes: `IDiagnosticDefinition { code; allowedSeverities; owner }` (M0, unchanged).
- Produces: `diagnosticCatalogue: readonly IDiagnosticDefinition[]` holding every row of the Stainless
  catalogue's "Every documented code" table (218) and every row of F4's "Stainlex-only codes" table, in
  that order. `owner` comes from the catalogue's "Owning feature by category" table (Misc codes: their
  stated owner); a stainlex-only code takes the F-number in its "Specified on" cell, else `F4`.
- Produces: `diagnosticSeverityAmendments` — rows `{ code, addedSeverity, source }` for decided
  deviations; the only M1a row is `{ code: 'OAS/NotValid', addedSeverity: warning, source: 'D28' }`.

The generator parses both markdown tables (single letters `F/E/W/N`; in F4's prose cells every
occurrence of Fatal, Error, Warning or Note), applies the amendments and writes the constant; `--check`
exits 1 when a file is stale, like `generate-key-ownership.mjs`. To stay under 300 lines with no lint
exemption it writes two files, one row per line — `stainless-diagnostics.constant.ts` (218 rows) and
`stainlex-diagnostics.constant.ts` — and `diagnostic-catalogue.constant.ts` concatenates them.

- [ ] **Step 1: Write the failing tests:**
  - `catalogue holds 218 Stainless codes and every F4 stainlex-only code, each once` (218 rows counted on
    2026-10-31);
  - `FormatterCommandError is fatal-only, as the Stainless catalogue says`;
  - `Config/NotYetHonoured allows note, warning and error`; `OAS/NotValid allows error and warning (D28)`;
  - `Model/Recommended is a note owned by F7`; `UserGeneratedFatalError is fatal-only`;
  - harness: `generate-diagnostic-catalogue --check fails when a wiki row is added`.
  - Rename the existing tests to `f4-acceptance-3: --fail-on warning with one warning fails, error does not`
    and `f4-acceptance-4: toJson is byte-identical across two calls and ends with \n`.
- [ ] **Step 2:** `pnpm vitest run --project unit packages/diagnostics tools/harness.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the generator and regenerate the constant. Every code M0 raises keeps its
  current severity except `FormatterCommandError` (nothing raises it).
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check`.
- [ ] **Step 5:** In [F4](../../02-spec/f04-diagnostics.md) remove "and `fail_on` in config land in M1"
  from the M0 status and state that `fail_on` is CLI-only (D39). Commit
  `feat(diagnostics): generate the full Stainless and stainlex diagnostic catalogue from the wiki`.

### Task 2: Discovery findings as located diagnostics (F2, R13, R14)

**Files:**
- Modify: `packages/config/src/services/workspace-discovery.service.ts` (split the workspace-file reading
  into `workspace-file-reader.service.ts`: the file is already over budget),
  `config-loader.service.ts`, `config.module.ts`, `interfaces/i-workspace.ts`, `i-workspace-file.ts`,
  `schemas/workspace-file.schema.ts`, `constants/m0-honoured-keys.constant.ts` → `honoured-keys.constant.ts`
- Delete: `exceptions/config-syntax.exception.ts`, `exceptions/workspace-file-invalid.exception.ts`
- Modify: `packages/core/src/interfaces/i-build-request.ts`, `packages/core/src/services/build.service.ts`
- Test: `workspace-discovery.service.spec.ts`, `config-loader.service.spec.ts`; fixtures `test/fixtures/workspace/*`

**Interfaces:**
- Consumes: `DiagnosticCollector`, `PipelineStoppedException`, `YamlSourceService.parse`.
- Produces:
```ts
export interface IWorkspace { rootDirectory: string; workspaceFilePath: string | null; specPaths: readonly string[];
  configPath: string; targetOutputPaths: readonly ITargetOutputPath[]; generatorVersion: string | null }
// WorkspaceDiscoveryService.discover(request: IDiscoveryRequest, collector: DiagnosticCollector): IWorkspace
export interface IDiscoveryRequest { startDirectory: string; configOverride: string | null;
  specOverrides: readonly string[]; isVerbose: boolean }
// ConfigLoaderService.load(path: string, collector: DiagnosticCollector): IConfigDocument
export interface IBuildRequest { /* M0 fields */ isVerbose: boolean; allowRemoteRefs: boolean }
```
- `allowRemoteRefs` is declared here (one `IBuildRequest` change) and read in spec plan task 10.

Pinned behaviour:
- An unparsable config or workspace file raises **`UserGeneratedFatalError`** (Stainless's Fatal for "a
  config or spec error"; name to confirm) at the parser's line and column, then throws
  `PipelineStoppedException`; exit `1`. `configFileNotFound` stays an exception (exit `2`).
- `.stainlex/workspace.json` and `.stainless/workspace.json` in the **same** directory: the stainlex one
  wins and `Config/WorkspaceFileShadowed` [W] names both. Discovery stops at the nearest directory holding
  either (or the legacy `stainless-workspace.json`).
- `project` in a workspace file raises **`Migration/HostedServiceKey`** [N] at its key; name to confirm.
- With `isVerbose`, each discovery step that matched raises `Config/DiscoveryStep` [N] naming the step
  (`--config`, workspace `stainless_config`, current-directory fallback) and the relative POSIX path.
  Without it, no Note: otherwise `--fail-on note` could never pass.
- `generator_version` is read only from `.stainlex/workspace.json`; under `.stainless/` it raises
  `Config/UndocumentedKey` [W].

- [ ] **Step 1: Write the failing tests:**
  - `a trailing comma in .stainless/workspace.json raises one UserGeneratedFatalError at line 3` (Review Focus 3);
  - `an unclosed YAML flow map in stainless.yml raises UserGeneratedFatalError at its line, never an exception`;
  - `.stainlex and .stainless in one directory: .stainlex wins with one Config/WorkspaceFileShadowed warning`;
  - `.stainless here and .stainlex one level up: the nearer wins and nothing is shadowed` (Review Focus 4);
  - `project: acme raises one Migration/HostedServiceKey note at the project key` (half of F42 acceptance 2);
  - `isVerbose true yields Config/DiscoveryStep notes with workspace-relative paths; false yields none`;
  - `generator_version in .stainless/workspace.json is Config/UndocumentedKey`.
- [ ] **Step 2:** `pnpm vitest run --project unit packages/config`. Expected: FAIL.
- [ ] **Step 3: Implement.** Delete the two exceptions and their `error` codes; the core passes
  `isVerbose`. Rename the honoured-key constant to `honouredKeys` (it now grows every task).
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check` (the e2e test's error-code assertions move with it).
- [ ] **Step 5:** Update [F2](../../02-spec/f02-config-file.md) M0 status (R13/R14 built; the node alias is
  M2 with F21, §9; the hash is settled by D24, §9) and [F42](../../02-spec/f42-stainlex-cli.md)'s `error` code
  list. Commit `feat(config): report config and workspace syntax and discovery as located diagnostics`.

### Task 3: The published config schema (F2, R3)

**Files:**
- Create: `packages/config/src/schemas/client-runtime-config.schema.ts`, `resources-config.schema.ts`,
  `targets-config.schema.ts`, `readme-openapi-settings-config.schema.ts`, `diagnostics-config.schema.ts`
  (one per [config reference](../../03-stainless-reference/config-reference.md) page, each ≤ 300 lines)
- Create: `src/constants/deprecated-keys.constant.ts`, `src/constants/default-sections.constant.ts`,
  `src/interfaces/i-deprecated-key.ts`, `i-diagnostics-config.ts`, `i-diagnostic-ignore-entry-config.ts`
- Modify: `schemas/stainless-config.schema.ts` (assembles the sections), `services/config-validation.service.ts`,
  `interfaces/i-stainless-config.ts`, `src/index.ts`
- Test: `config-validation.service.spec.ts`; `stainless-config.schema.spec.ts`; fixtures `test/fixtures/config/*`

**Interfaces:**
- Produces: `stainlessConfigSchema: SchemaObject` (exported from `@stainlex/config`), validated through
  `ajv.compile<IStainlessConfig>()` — a hand-aligned type guard, as R27 did for the recursive OpenAPI subset.
- Produces: `IStainlessConfig.diagnostics?: IDiagnosticsConfig`, where
  `IDiagnosticsConfig { readonly ignored?: Record<string, true | readonly DiagnosticIgnoreEntryConfig[]> }` and
  `DiagnosticIgnoreEntryConfig = string | IDiagnosticIgnoreEntryConfig` (`{ location?, target?, reason? }`).
- Produces: `deprecatedKeys: readonly IDeprecatedKey[]` — `{ keyPath, replacement, source }` for exactly the
  [S]-flagged renames: `openapi.transformations` → `openapi.transforms`, `settings.disable_tests` →
  `settings.disable_mock_tests`.

Pinned behaviour:
- **Tighten, never close (R3).** Every documented key's value is typed (type, enum, item shape) and carries
  a paraphrased `description`. Objects keep `additionalProperties: true`: whether a key is documented stays
  the registry's decision, so an unknown key is still one `Config/UndocumentedKey` Warning, never a
  `Config/SchemaViolation`.
- `settings.normalizer` accepts `v1` and `v2` (D34 reverses R23).
- A deprecated key raises Stainless's `Config/Deprecated` [N] naming the replacement; both spellings are
  read, the new one winning.
- A missing `environments`, `resources` or `readme` raises `Config/DefaultApplied` [N] and is filled from
  `defaultSections` (empty map, empty map, no examples). The config reference documents no default
  values, so the empty values are UNCONFIRMED under D38 (see research below).

- [ ] **Step 1: Write the failing tests:**
  - `every keyOwnership key outside x-stainless-* and the workspace file resolves to a schema node`;
  - `f2-acceptance-4: the schema offers read_env with a description under client_settings.opts.*`
    (asserts `properties.client_settings.properties.opts.additionalProperties.properties.read_env.description`);
  - `client_setings is one Config/UndocumentedKey warning and no Config/SchemaViolation` (keeps f2-acceptance-3);
  - `timeout: "fast" is Config/SchemaViolation at its line`; `settings.normalizer: v2 validates`;
  - `openapi.transformations raises Config/Deprecated naming openapi.transforms`;
  - `a config with only organization raises Config/DefaultApplied for environments, resources and readme`;
  - `a BOM-prefixed CRLF config with the Stainless $schema modeline validates with zero diagnostics`.
- [ ] **Step 2:** Run the config project. Expected: FAIL.
- [ ] **Step 3: Implement** the section schemas from the config-reference tables (paraphrased, never
  copied from the Stainless schema capture). `IStainlessConfig` types only keys a task honours; the schema
  types every documented key.
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check`.
- [ ] **Step 5:** Commit `feat(config): publish a schema typing every documented stainless.yml key`.

### Task 4: Real and synthetic configs (F2 acceptance 1, D32)

**Files:**
- Create: `test/fixtures/config/real/<owner>-<repo>/stainless.yml` and `source.json` per config found;
  `test/fixtures/config/every-key/stainless.yml`
- Create: `packages/config/src/services/real-config.acceptance.spec.ts`

**Interfaces:**
- Consumes: `ConfigValidationService.validate`, `UnhonouredKeyReportService.report`, `stainlessConfigSchema`.
- `source.json` is `{ "url", "commit", "path", "licence", "retrieved" }`; a config is used only under a licence
  that permits redistribution (MIT, Apache-2.0, BSD, ISC, MPL-2.0, CC0); otherwise it is not committed.

**Search procedure (run by the implementer, not in the test):** GitHub code search, in this order, recording
every hit and the reason it was used or not:
1. `filename:stainless.yml organization targets` and `filename:stainless.yaml`;
2. `"stainless-api/upload-openapi-spec-action"` in `.github/workflows/*.yml`, following its `config_path`;
3. `path:.stainless filename:workspace.json`, following `stainless_config`;
4. `"yaml-language-server: $schema=https://app.stainless.com/config.schema.json"`.
Copy each file byte-for-byte at a pinned commit. Raw 01 and D27 found none in SDK repositories, so zero
hits is possible: then the every-key synthetic config carries acceptance 1 alone, and the execution
ledger records F2 acceptance 1 as partly met, for the user.

- [ ] **Step 1: Write the failing tests** (one `it` per fixture, generated from the directory listing):
  - `f2-acceptance-1: <fixture> validates with zero errors and every documented key is honoured or reported`.
    The invariant: zero Errors from validation; and for every key path the document holds that the registry
    calls documented, either `honouredKeys` matches it or the collector holds a `Config/NotYetHonoured` for
    it or for an ancestor (R19), naming the owning feature. An undocumented key is a `Config/UndocumentedKey`
    Warning and passes. No frozen list of reported keys.
  - `every-key config contains every keyOwnership config key at least once`.
- [ ] **Step 2:** Run it. Expected: FAIL (fixtures missing).
- [ ] **Step 3:** Run the search, add fixtures and the every-key config (synthetic values, `acme` names).
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check`.
- [ ] **Step 5:** Commit `test(config): prove real and every-key configs validate (F2 acceptance 1)`.

### Task 5: `diagnostics.ignored` (F4, ignore rules)

**Files:**
- Create: `packages/diagnostics/src/services/diagnostic-suppression.service.ts`,
  `src/interfaces/i-suppression-rule.ts`, `i-suppression-scope.ts`, `src/enums/suppression-kind.enum.ts`
- Create: `packages/config/src/services/diagnostic-ignore-rule.service.ts`
- Modify: `diagnostics.module.ts`, `config.module.ts`, both `index.ts`, `honoured-keys.constant.ts`,
  `packages/core/src/services/build.service.ts`
- Test: specs beside both services; `packages/core/src/core.module.spec.ts`

**Interfaces:**
```ts
export enum SuppressionKind { everywhere = 'everywhere', location = 'location', target = 'target' }
export interface ISuppressionRule { code: string; kind: SuppressionKind; value: string | null;
  ruleLocation: IConfigLocation | null }
export interface ISuppressionScope { reportsUnused: boolean; unreachedCodes: readonly string[] }
export class DiagnosticSuppressionService {
  apply(diagnostics: readonly IDiagnostic[], rules: readonly ISuppressionRule[], scope: ISuppressionScope): IDiagnostic[];
}   // returns the kept diagnostics plus one Config/UnusedIgnore per unmatched rule, re-sorted
export class DiagnosticIgnoreRuleService {
  toSuppressionRules(config: IStainlessConfig, positions: IKeyPositionIndex, collector: DiagnosticCollector): ISuppressionRule[];
}
```
Pinned behaviour:
- `<Code>: true` suppresses every instance. A list entry matches by `location` or `target`. A **location**
  is a spec JSON pointer (matches a diagnostic whose pointer equals or descends from it), a config key path
  (same, on the config location), or `<verb> <path>` (matches `#/paths/<escaped path>/<verb>` and below).
  A plain-string entry is read as a location (D38, UNCONFIRMED).
- A list entry without `reason` raises `Config/IgnoreWithoutReason` [W]; the entry still applies.
- A rule naming a fatal-only code raises `Config/FatalNotSuppressible` [E] and is dropped; a Fatal is
  never suppressed (f4-acceptance-5).
- Suppression runs **once**, in `BuildService`, over the final list, before `--fail-on`. Suppressed
  diagnostics are omitted from the outcome and the JSON.
- `Config/UnusedIgnore` [N] names the stale entry. It is not raised when the config is invalid (no rules),
  when a Fatal stopped the run (`reportsUnused: false`), or, under `lint`, for codes owned by F35 (the
  target checks never ran: `unreachedCodes`).

- [ ] **Step 1: Write the failing tests:**
  - `f4-acceptance-1: Model/Recommended: true suppresses exactly those notes and no others` (diagnostics
    injected into the input list; model plan task 16 makes F7 raise them);
  - `f4-acceptance-2: a location entry that matches nothing yields one Config/UnusedIgnore naming the entry`;
  - `f4-acceptance-5: ignoring OpenAPISpecFatalError is Config/FatalNotSuppressible`;
  - `Model/Recommended as a key is one key path, not reported as Config/UndocumentedKey` (Review Focus 1);
  - `a plain-string entry "get /health" suppresses Endpoint/NotConfigured at #/paths/~1health/get` (Review Focus 2);
  - `an entry without reason raises Config/IgnoreWithoutReason and still applies`;
  - `lint never reports an ignore of TestCommandError as unused`.
- [ ] **Step 2:** Run the diagnostics and config projects. Expected: FAIL.
- [ ] **Step 3: Implement.** Mapping lives in config (it reads the config vocabulary); matching lives in
  diagnostics, which must not import config. Core passes the F35 codes from `diagnosticCatalogue`.
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check`.
- [ ] **Step 5:** Commit `feat(diagnostics,config,core): honour diagnostics.ignored with stale-ignore notes`.

### Task 6: The full edition registry and generator pinning (F3, R22)

**Files:**
- Modify: `packages/config/src/constants/edition-registry.constant.ts`, `interfaces/i-edition-definition.ts`,
  `services/edition.service.ts` (extract the switch report into `edition-switch-report.service.ts` if the
  file passes 300 lines), `packages/core/src/services/build.service.ts`
- Test: `edition.service.spec.ts`, `packages/core/src/core.module.spec.ts`

**Interfaces:**
- Produces: `IEditionDefinition.isVerified: boolean`; `EditionService.reportResolvedEditions(editions:
  IResolvedEditions, positions: IKeyPositionIndex, collector: DiagnosticCollector): void`.
- Consumes: `IWorkspace.generatorVersion` (Task 2), `IStainlexCore.version`.

Pinned values: the registry gains every edition on [editions](../../03-stainless-reference/editions.md):
`node.2025-10-08`, `go.2025-10-08`, `go.2026-2-3`, `go.2026-03-10`, `go.2026-04-15`, `java.2025-10-08`,
`kotlin.2025-10-08`, `ruby.2025-10-08`, `php.2025-10-08`, `csharp.2025-10-08`, `terraform.2025-10-08`,
`cli.2025-10-08`, `openapi.2025-10-08`, `sql.2025-12-08`. `isVerified` is false only for the three later Go
editions, whose changes are UNCONFIRMED; an initial edition changes nothing, so it is verified.
- A used unverified edition raises `Config/UnverifiedEdition` [W] at its key.
- `generator_version` must equal `IStainlexCore.version` exactly; otherwise `Config/GeneratorVersionMismatch`
  [E] at the workspace key, and `build` stops before the SDK model, writing nothing (as a null config, G45).
- With `isVerbose`, `Config/EditionsResolved` [N] lists each scope's edition and its active switches.

- [ ] **Step 1: Write the failing tests:**
  - rename M0's tests to `f3-acceptance-1: 2026-01-30 without a typescript edition: perEndpointSecurity on,
    typescript.2025-10-08, typescriptPnpm off` (yarn on output is F21, M2) and `f3-acceptance-3:
    2026-13-01 raises Config/UnknownEdition listing the five valid dates`;
  - `go.2026-2-3 raises Config/UnverifiedEdition, not Config/UnknownEdition` (Review Focus 5);
  - `f3-acceptance-4: a workspace pinned to 0.0.0-other stops build before any file is written`;
  - `with isVerbose, Config/EditionsResolved names 2026-01-30 and perEndpointSecurity`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement** as data rows; no date comparison outside the registry (P9).
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check`.
- [ ] **Step 5:** Update [F3](../../02-spec/f03-editions.md) M0 status (R22 built, pinning built). F3
  acceptance 2 is proven in model plan task 17. Commit `feat(config): register every edition and pin the
  generator version`.

---

**Next:** [M1a spec plan](m1a-spec-plan-v1.md), tasks 7–13 (F1, F5).

## Names to confirm

| Kind | Proposed | For | Alternative |
|---|---|---|---|
| Diagnostic (Stainless, reused) | `UserGeneratedFatalError` [F] | unparsable config or workspace file (R13) | `Config/SyntaxError` [F] and `Workspace/FileInvalid` [F] |
| Diagnostic (reused) | `Migration/HostedServiceKey` [N] | workspace `project` (R14) | `Config/ProjectIgnored` [N]: "local meaning" vs "ignored" |
| Diagnostic | `Config/WorkspaceFileShadowed` [W] | `.stainlex` beats `.stainless` (R14) | `Migration/WorkspaceShadowed` |
| Diagnostic | `Config/DiscoveryStep` [N] | verbose discovery steps (R14) | — |
| Diagnostic | `Config/EditionsResolved` [N] | the resolved-editions report | a JSON `editions` field instead of a code |
| CLI flag | `--verbose` → `IBuildRequest.isVerbose` | the verbose-only Notes | `--debug` (conventions forbid it adding noise) |
| Code | `tools/generate-diagnostic-catalogue.mjs`, `diagnosticSeverityAmendments` | Task 1 | — |
| Code | `WorkspaceFileReaderService`, `IDiscoveryRequest`, `honouredKeys` (rename of `m0HonouredKeys`) | Task 2 | — |
| Code | `stainlessConfigSchema`, `deprecatedKeys`, `defaultSections`, `IDiagnosticsConfig` | Task 3 | — |
| Code | `DiagnosticSuppressionService`, `ISuppressionRule`, `ISuppressionScope`, `SuppressionKind`, `DiagnosticIgnoreRuleService` | Task 5 | — |
| Code | `IEditionDefinition.isVerified`, `reportResolvedEditions` | Task 6 | — |

## Research tasks under D38

| Item | Where to look | Fallback if still unknown |
|---|---|---|
| Meaning of a plain-string `diagnostics.ignored` entry; the `location` format (`oas_path`, `config_path`) | archive.org copies of `stainless.com/docs/reference/config/` and `/reference/diagnostics/` before 2026-05-18; Stainless changelog | read a string as a location; accept pointer, key path and `<verb> <path>` |
| Whether Stainless required `reason` | same pages | require it with a Warning, as F4 says |
| Default values behind D21's `Config/DefaultApplied` | archive.org `config.schema.json` capture [S] `default` fields; `/docs/reference/config/` | empty map / empty map / no examples |
| `UserGeneratedFatalError` scope | `/docs/reference/diagnostics/` wording | use it for unparsable config/workspace only |
| Go edition changes (`go.2026-2-3`, `go.2026-03-10`, `go.2026-04-15`) | archive.org `/docs/sdks/go/`, Stainless changelog | `Config/UnverifiedEdition` Warning |

## Self-review

- **Spec coverage.** F4: catalogue (T1), acceptance 1, 2, 5 (T5), 3, 4 (T1, CLI level in model plan task 21);
  D39 text (T1, T5). F2: discovery Notes and Warning (T2, R14), coded syntax findings (T2, R13), schema and
  acceptance 4 (T3, R3), `Config/Deprecated` and `Config/DefaultApplied` (T3), acceptance 1 (T4),
  acceptance 2 and 3 (M0 tests kept), `stainlex schema` (model plan task 21). F3: R22, the registry, pinning,
  the report, acceptance 1, 3, 4 (T6); acceptance 2 (model plan task 17). §9: F4 `fail_on` (T1), F2 node
  alias and hash wording (T2).
- **Type consistency.** `IBuildRequest.isVerbose` and `allowRemoteRefs` are added once here and consumed by
  spec plan task 10 and model plan task 21; `IWorkspace.workspaceFilePath` is consumed by model plan task 22;
  `ISuppressionRule` is defined in diagnostics and built only by config.
