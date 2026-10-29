---
title: M0 foundations plan (v1) — tasks 1–5
version: 1
status: proposed 2026-10-28 — awaiting approval
milestone: M0
---

# M0 Walking Skeleton — Foundations Implementation Plan (tasks 1–5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. **Never commit:** the last step of every task stages its own files only. The user commits.

**Goal:** Lay the repository, gates and first four pipeline packages that M0's walking skeleton stands on.
The packages are `diagnostics`, `config` (with editions) and `openapi`. Stainlex is an open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration.

**Architecture:** A pnpm workspace of `@stainlex/*` packages wired by constructor injection
([architecture v2](../architecture-v2.md)). These five tasks build the bottom of the dependency chain:
`diagnostics ← config ← openapi`. Each package exports a `create…Module()` function, which
`@stainlex/core` will compose in [task 11](m0-generation-plan-v1.md).

**Tech Stack:** Node 24, TypeScript strict, pnpm 11, Vitest, Ajv, `yaml`, ESLint 9 with
`typescript-eslint` and `sonarjs`, Prettier ([stack decisions v2](../stack-decisions-v2.md)).

**Spec:**
- [phase 1 plan §3](../phase-1-plan-v1.md);
- [F4](../../02-spec/f04-diagnostics.md), [F2](../../02-spec/f02-config-file.md),
  [F3](../../02-spec/f03-editions.md), [F1](../../02-spec/f01-openapi-ingestion.md);
- [code conventions](../conventions/code-conventions-v1.md) and
  [naming conventions](../conventions/naming-conventions-v1.md).

## Global Constraints

- Node `>=24`. `"packageManager": "pnpm@11.20.0"`, the same as Amethyst. TS `target`/`lib` is `ES2024`.
- ESLint budget: file 300 lines, function 60, statements 15, cyclomatic 8, cognitive 10, depth 3,
  callbacks 3, params 4. Tests: 800, 400, 60 and callbacks 6. No `eslint-disable`.
- `I`-prefixed interfaces in `interfaces/i-*.ts`. No `any`. `unknown` is allowed only when narrowed at
  once. No inline object types. Detailed JSDoc on every export.
- No `console.*` and no `process.env` outside the places conventions §3 names.
- Every emitted string is LF. Paths are POSIX inside the pipeline.
- A diagnostic code is used only after it is in `diagnostic-catalogue.constant.ts`.

## Review Focus

1. **CRLF input.** A `stainless.yml` saved with Windows line endings must report the same line and column
   as its LF twin. Test: `config-loader … reports identical positions for CRLF input` (task 3).
2. **A BOM-prefixed spec or config file** parses, and is hashed over the raw bytes including the BOM, so
   the hash matches what is on disk. Tests in tasks 3 and 5.
3. **An empty `stainless.yml`** (zero bytes, or only comments) gives one schema Error for the missing
   `organization`, never a crash with exit 3. Test in task 3.
4. **A `$ref` cycle** (`Node → children → Node`) resolves without infinite recursion. Test in task 5.
5. **A workspace file above a git root** must not be found. Discovery stops at the first directory
   containing `.git`, so a parent project's workspace is never picked up. Test in task 3.

---

### Task 1: Workspace, gates and harness

**Files:**
- Create: `package.json` (replace the npm one), `pnpm-workspace.yaml`, `tsconfig.base.json`,
  `eslint.config.mjs`, `.prettierrc.json`, `.editorconfig`, `.gitattributes`, `.husky/pre-commit`,
  `.husky/pre-push`, `vitest.config.ts`
- Create: `tools/check-file-placement.mjs`, `tools/check-no-hosted-stainless.mjs`, `tools/harness.spec.ts`
- Create: `test/fixtures/harness/misplaced/packages/demo/src/demo.service.ts`,
  `test/fixtures/harness/hosted/packages/demo/src/services/leak.service.ts`
- Delete: `package-lock.json`
- Modify: rename the `docs` script to `wiki:serve`, matching Amethyst; update `README.md` and the
  `stainlex-docs` entry in the workspace `.claude/launch.json` to match

**Interfaces:**
- Produces: `pnpm harness | lint | typecheck | test | test:e2e | check | format | wiki:serve`.
- Both checkers take `--root <dir>`, which defaults to the repository, and exit `1` listing each
  violation as `<relative path>: <rule>`.

- [ ] **Step 1: Write the failing harness tests** in `tools/harness.spec.ts`:
  - `check-file-placement flags a service outside services/`: run on `test/fixtures/harness/misplaced`.
    Expect exit 1, and stdout containing `packages/demo/src/demo.service.ts: *.service.ts belongs in services/`.
  - `check-no-hosted-stainless flags pkg.stainless.com`: run on `test/fixtures/harness/hosted`. Expect exit
    1, and stdout naming `leak.service.ts` and `pkg.stainless.com`.
  - `check-no-hosted-stainless allows X-Stainless-Lang`: run on a temporary file containing
    `'X-Stainless-Lang'` only. Expect exit 0.
  - `check-file-placement skips runtime/ trees`: a temporary
    `packages/targets/x/runtime/src/core/error.ts`. Expect exit 0.
- [ ] **Step 2: Run them and confirm they fail.**
  Run `pnpm vitest run tools/harness.spec.ts`. Expected: FAIL, because the checkers do not exist yet.
- [ ] **Step 3: Write the workspace config.**
  - Copy Amethyst's `pnpm-workspace.yaml` supply-chain block verbatim:
    `minimumReleaseAge: 10080`, `trustPolicy: no-downgrade`, `blockExoticSubdeps: true`, `allowBuilds`.
    Its packages are `packages/*`, `packages/targets/*` and `apps/*`.
  - Copy Amethyst's `eslint.config.mjs` structure, with the `budget` and `testBudget` objects verbatim.
    Drop the Vue blocks.
  - Add a `packages/targets/*/runtime/**` block that turns off `naming-convention` and the size rules,
    and keeps the type-safety rules.
  - Add `no-console` and `no-restricted-properties` for `process.env`, with the exemptions from
    conventions §3.
  - `.gitattributes`: `* text=auto eol=lf`.
- [ ] **Step 4: Implement the two checkers.**
  - `check-file-placement.mjs` is Amethyst's checker. Its `folderBySuffix` table is the one in
    [code conventions §1](../conventions/code-conventions-v1.md). It scans `packages/*/src` and
    `apps/*/src`, and skips `runtime/`, `node_modules` and `dist`.
  - Add one more rule: a file under `packages/targets/*/src` may import only `@stainlex/sdk-model`,
    `@stainlex/writer-kit` and node built-ins.
  - `check-no-hosted-stainless.mjs` greps product source for `stainless-sdks`, `pkg.stainless.com`,
    `STAINLESS_API_KEY` and `stainless-app[bot]`, case-insensitively. It skips `wiki/`, `test/fixtures/`
    and `tools/`.
- [ ] **Step 5: Run the tests and confirm they pass.**
  Run `pnpm install && pnpm vitest run tools/harness.spec.ts`, then `pnpm check`. Expected: PASS. With no
  packages yet, `typecheck` and `test` have nothing to do.
- [ ] **Step 6: Stage.**
  `git add` the files above, `git rm --cached package-lock.json`, and stage the deletion. Do not commit.

### Task 2: `@stainlex/diagnostics`

**Files:**
- Create: `packages/diagnostics/{package.json,tsconfig.json}`, `src/index.ts`, `src/diagnostics.module.ts`
- Create: `src/enums/diagnostic-severity.enum.ts`, `src/enums/fail-on-threshold.enum.ts`
- Create: `src/interfaces/i-diagnostic.ts`, `i-diagnostic-location.ts`, `i-spec-location.ts`,
  `i-config-location.ts`, `i-diagnostic-definition.ts`
- Create: `src/constants/diagnostic-catalogue.constant.ts`
- Create: `src/services/diagnostic-collector.service.ts`, `fail-on-policy.service.ts`,
  `diagnostic-json.service.ts`
- Create: `src/exceptions/domain.exception.ts`, `pipeline-stopped.exception.ts`,
  `unknown-diagnostic-code.exception.ts`
- Test: a `*.spec.ts` beside each service

**Interfaces (produces):**
```ts
export enum DiagnosticSeverity { note = 'note', warning = 'warning', error = 'error', fatal = 'fatal' }
export enum FailOnThreshold { never = 'never', note = 'note', warning = 'warning', error = 'error', fatal = 'fatal' }
export interface ISpecLocation { file: string; line: number; column: number; jsonPointer: string }
export interface IConfigLocation { file: string; line: number; column: number; keyPath: string }
export interface IDiagnosticLocation { spec: ISpecLocation | null; config: IConfigLocation | null }
export interface IDiagnostic {
  code: string; severity: DiagnosticSeverity; message: string;
  location: IDiagnosticLocation; target: string | null; fix: string | null;
}
export interface IDiagnosticDefinition { code: string; allowedSeverities: readonly DiagnosticSeverity[]; owner: string }
export class DiagnosticCollector {
  constructor(catalogue: readonly IDiagnosticDefinition[]);
  add(diagnostic: IDiagnostic): void;      // throws UnknownDiagnosticCodeException if not catalogued or severity not allowed
  list(): readonly IDiagnostic[];          // sorted: severity desc, then file, line, column, code
  hasFatal(): boolean;
}
export class FailOnPolicyService { isFailing(diagnostics: readonly IDiagnostic[], threshold: FailOnThreshold): boolean }
export class DiagnosticJsonService { toJson(diagnostics: readonly IDiagnostic[]): string }  // fixed key order, 2-space, trailing LF
export abstract class DomainException extends Error { abstract readonly code: string; abstract readonly exitCode: 1 | 2 }
export class PipelineStoppedException extends DomainException { constructor(readonly diagnostic: IDiagnostic) }
```

The M0 catalogue (owner in brackets) holds exactly these codes:
- `Config/NotYetHonoured` [F2] — note, warning or error
- `Config/UndocumentedKey` [F2] — warning or error
- `Config/UnknownEdition` [F3] — error
- `Config/SchemaViolation`, `Config/DuplicateKey` [F2] — error (pending names, plan §10)
- `Migration/AmbiguousConfigFile` [F2] — fatal
- `OpenAPISpecFatalError` [F1] — fatal
- `OAS/ReferenceNotFound` [F1] — error
- `Endpoint/NotConfigured` [F6] — note
- `Endpoint/IsIgnored` [F6] — note
- `Endpoint/NotFound` [F6] — error
- `Endpoint/BothSpecifiedAndUnspecified` [F6] — error
- `Method/NameNotValid` [F6] — error
- `Parameter/NotFound` [F6] — warning
- `FormatterCommandError`, `LinterCommandError`, `TestCommandError` [F35] — error

- [ ] **Step 1: Write the failing tests:**
  - `sorts fatal before error before warning before note`;
  - `breaks severity ties by file, then line, then column, then code`;
  - `rejects an uncatalogued code with UnknownDiagnosticCodeException`;
  - `rejects Endpoint/NotConfigured raised as error` (its severity is not allowed);
  - `hasFatal is true after one fatal`;
  - `isFailing: warning threshold with one warning is true; error threshold with one warning is false; never is always false` (this is F4 acceptance 3);
  - `toJson is byte-identical across two calls and ends with \n` (F4 acceptance 4).
- [ ] **Step 2:** `pnpm --filter @stainlex/diagnostics test`. Expected: FAIL, because the modules are
  missing.
- [ ] **Step 3: Implement** the interfaces above. Severity order is
  `[fatal, error, warning, note]`, defined once in `diagnostic-catalogue.constant.ts` as
  `severityRank`. `toJson` writes the keys `code, severity, message, location, target, fix` in that order.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `pnpm check`.
- [ ] **Step 5:** Stage `packages/diagnostics/**`.

### Task 3: `@stainlex/config` — discovery, loading, validation, key ownership

**Files:**
- Create: `packages/config/src/{index.ts,config.module.ts}`
- Create: `src/interfaces/i-workspace.ts`, `i-target-output-path.ts`, `i-config-document.ts`,
  `i-key-position-index.ts`, `i-stainless-config.ts`, `i-organization-config.ts`,
  `i-typescript-target-config.ts`, `i-key-ownership-entry.ts`
- Create: `src/schemas/stainless-config.schema.ts`, bound as `JSONSchemaType<IStainlessConfig>`, M0
  subset
- Create: `src/constants/key-ownership.constant.ts` (generated), `src/constants/m0-honoured-keys.constant.ts`
- Create: `src/services/workspace-discovery.service.ts`, `config-loader.service.ts`,
  `config-validation.service.ts`, `key-ownership-registry.service.ts`, `unhonoured-key-report.service.ts`
- Create: `tools/generate-key-ownership.mjs`, plus a harness step that fails when the generated constant
  is stale
- Test: a spec beside each service; fixtures under `test/fixtures/config/`

**Interfaces:**
- Consumes: `DiagnosticCollector`, `IDiagnostic`, `PipelineStoppedException` from task 2.
- Produces:
```ts
export interface ITargetOutputPath { target: string; outputPath: string }
export interface IWorkspace { rootDirectory: string; specPaths: readonly string[]; configPath: string; targetOutputPaths: readonly ITargetOutputPath[] }
export interface IKeyPositionIndex { positionOf(keyPath: string): IConfigLocation | null; keyPaths(): readonly string[] }
export interface IConfigDocument { path: string; rawBytes: Uint8Array; data: unknown; positions: IKeyPositionIndex }
export interface IKeyOwnershipEntry { keyPattern: string; feature: string; phase: number }
export class WorkspaceDiscoveryService { discover(startDirectory: string, configOverride: string | null, specOverrides: readonly string[]): IWorkspace }
export class ConfigLoaderService { load(path: string): IConfigDocument }
export class ConfigValidationService { validate(document: IConfigDocument, collector: DiagnosticCollector): IStainlessConfig }
export class KeyOwnershipRegistryService { ownerOf(keyPath: string): IKeyOwnershipEntry | null; nearestDocumentedKey(keyPath: string): string | null }
export class UnhonouredKeyReportService { report(document: IConfigDocument, enabledTargets: readonly string[], shippedTargets: readonly string[], collector: DiagnosticCollector): void }
// shippedTargets comes from core (the writer registry's target names): config sits below writer-kit and must not import it
```

**Notes:**
- The single source for key ownership is the `stainless_keys` front-matter of `wiki/02-spec/f*.md`, which
  `verify-wiki.py` already keeps at one owner per key. `tools/generate-key-ownership.mjs` turns it into
  `key-ownership.constant.ts`.
- `UnhonouredKeyReportService` applies [F2](../../02-spec/f02-config-file.md)'s tiers, checking these
  rules in order:
  1. A key owned by a target with no registered writer is a **Warning**, and that target is skipped.
  2. A key in the D22 undocumented-effect list is a **Warning**.
  3. Otherwise, if any target is enabled, it is an **Error**.
  4. Otherwise it is a **Note**.
- A key with no owner raises `Config/UndocumentedKey` (Warning) with `nearestDocumentedKey`. The match is
  the Levenshtein distance ≤ 3 among siblings at the same depth.
- An unknown name directly under `targets` raises the same code as an **Error** ([D18](../../06-decisions/decision-log.md)).

- [ ] **Step 1: Write the failing tests:**
  - `finds .stainless/workspace.json two levels up and resolves openapi_spec relative to it` (F2 acceptance 2).
  - `stops discovery at the first directory containing .git` (Review Focus 5).
  - `stainlex.yml beside stainless.yml raises Migration/AmbiguousConfigFile and throws PipelineStoppedException`.
  - `client_setings raises one Config/UndocumentedKey warning at its line suggesting client_settings` (F2 acceptance 3).
  - `targets.typscript raises Config/UndocumentedKey as an error`.
  - `pagination with typescript enabled raises Config/NotYetHonoured error naming F13 and phase 1`.
  - `targets.kotlin raises Config/NotYetHonoured warning naming F25 and phase 4`.
  - `client_settings.response_headers raises Config/NotYetHonoured warning` (D22).
  - `reports identical positions for CRLF input` (Review Focus 1).
  - `an empty stainless.yml yields one schema error for organization and no exception` (Review Focus 3).
  - `key-ownership constant is up to date with wiki front-matter`.
- [ ] **Step 2:** `pnpm --filter @stainlex/config test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Load YAML with `yaml`'s `parseDocument` (`keepSourceTokens: true`), and build the key-path → position
    index from its CST. A duplicate key raises `Config/DuplicateKey` [E].
  - Ajv (`allErrors: true`) maps each violation to its key path and position, and raises
    `Config/SchemaViolation` [E].
  - Both codes are pending names ([plan §10](../phase-1-plan-v1.md)). They are added to the catalogue
    once confirmed and before this task starts.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `pnpm check`.
- [ ] **Step 5:** Stage `packages/config/**` and `tools/generate-key-ownership.mjs`.

### Task 4: Editions registry (in `@stainlex/config`)

**Files:**
- Create: `src/enums/edition-switch.enum.ts`, `src/constants/edition-registry.constant.ts`
- Create: `src/interfaces/i-edition-definition.ts`, `i-resolved-editions.ts`
- Create: `src/services/edition.service.ts` and its spec

**Interfaces (produces):**
```ts
export enum EditionSwitch { perEndpointSecurity = 'perEndpointSecurity', unionVariantNameFromTitle = 'unionVariantNameFromTitle', normalizerV2 = 'normalizerV2', typescriptPnpm = 'typescriptPnpm' }
export interface IEditionDefinition { edition: string; scope: string; switchesOn: readonly EditionSwitch[]; optOutKeyPath: string | null }
export interface IResolvedEditions { topLevel: string; byTarget: readonly ITargetEdition[] }  // ITargetEdition { target: string; edition: string }
export class EditionService {
  resolve(config: IStainlessConfig, collector: DiagnosticCollector): IResolvedEditions;
  isSwitchOn(editionSwitch: EditionSwitch, editions: IResolvedEditions, config: IStainlessConfig, target: string | null): boolean;
}
```

The registry holds exactly the editions on [F3](../../02-spec/f03-editions.md):
- top-level: `2025-10-08`, `2025-10-10`, `2026-01-30`, `2026-02-23`, `2026-05-06`;
- TypeScript: `typescript.2025-10-08`, `typescript.2025-10-10`;
- Python: `python.2025-10-08`, `python.2025-11-20`.

A missing edition resolves to the oldest one in its scope. An opt-out key, when set, always wins.

- [ ] **Step 1: Write the failing tests:**
  - `edition 2026-01-30 with no typescript edition: perEndpointSecurity on, typescriptPnpm off` (F3 acceptance 1);
  - `edition 2026-13-01 raises Config/UnknownEdition listing the five valid dates` (F3 acceptance 3);
  - `settings.normalizer v1 turns normalizerV2 off under 2026-05-06`;
  - `the top-level edition does not cascade into targets`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.** The registry is data, so a new edition is one row ([P9](../../01-principles/principles.md)).
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `pnpm check`.
- [ ] **Step 5:** Stage the new files.

### Task 5: `@stainlex/openapi` — ingest one file

**Files:**
- Create: `packages/openapi/src/{index.ts,openapi.module.ts}`
- Create: `src/interfaces/i-spec-document.ts`, `i-pointer-position-index.ts`,
  `i-openapi-document.ts` (a typed subset: `openapi`, `info`, `paths`, `components.schemas`,
  `components.securitySchemes`, `security`)
- Create: `src/services/spec-loader.service.ts`, `reference-resolver.service.ts`,
  `input-hash.service.ts`
- Test: a spec beside each service; fixtures in `test/fixtures/openapi/`

**Interfaces:**
- Consumes: `DiagnosticCollector`, `ISpecLocation`, `PipelineStoppedException`.
- Produces:
```ts
export interface IPointerPositionIndex { positionOf(jsonPointer: string): ISpecLocation | null }
export interface ISpecDocument { path: string; rawBytes: Uint8Array; document: IOpenApiDocument; positions: IPointerPositionIndex; openapiVersion: '3.0' | '3.1' }
export class SpecLoaderService { load(path: string, collector: DiagnosticCollector): ISpecDocument }
export class ReferenceResolverService { resolve(spec: ISpecDocument, reference: string, collector: DiagnosticCollector): IOpenApiSchema | null }
export class InputHashService { md5Hex(rawBytes: Uint8Array): string }   // D24
```

- [ ] **Step 1: Write the failing tests:**
  - `loads YAML and JSON specs identically` (detection by content, not extension);
  - `reports the line of #/paths/~1accounts/get`;
  - `a 2.0 document raises OpenAPISpecFatalError naming Swagger 2 support in M1`;
  - `a missing #/components/schemas/Nope raises OAS/ReferenceNotFound with its position`;
  - `a self-referencing schema resolves without recursion` (Review Focus 4);
  - `md5Hex of a BOM-prefixed file equals md5 of its raw bytes` (Review Focus 2);
  - `two loads give the same hash and the same path order` (F1 acceptance 5).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Parse with `yaml` (which also accepts JSON). The pointer index is built from the CST.
  - A 3.1 `type: [T, "null"]` is normalised to T plus `nullable: true` on read.
  - Remote `$ref`s are out of M0 scope: one is reported with `OAS/ReferenceNotFound` and is never
    fetched.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `pnpm check`.
- [ ] **Step 5:** Stage `packages/openapi/**`.

---

**Next:** [M0 generation plan, tasks 6–11](m0-generation-plan-v1.md): the SDK model, writer kit,
TypeScript writer, artefacts, generated tests with Prism, and the CLI with the M0 end-to-end test.

---

## Errata (M0 execution, 2026-10-29)

The v1 text above is kept as approved. These corrections come from executing tasks 1–5; ruling numbers
refer to `.superpowers/sdd/m0-foundations-plan-v1/progress.md`.

- **Task 2, the M0 catalogue** gains two F1 codes, both Error: `OAS/DuplicateKey`, for a duplicate
  mapping key in the spec (R24, a name confirmed in D25), and Stainless's `OAS/NotValid`, for
  structural spec invalidity (R25). A structurally invalid but usable spec is reported, not Fatal;
  `OpenAPISpecFatalError` is kept for unparsable or non-3.x input.
- **Task 3** creates a package the plan does not list: `packages/source-positions`
  (`@stainlex/source-positions`, depending only on `yaml`). `YamlSourceService.parse` returns the
  parsed data, positions by path segments and the duplicate keys. Config maps segments to a key path,
  and task 5 maps them to a JSON pointer, so the YAML position index is built once (R5).
- **Task 3, `validate`** returns `IStainlessConfig | null`; `null` means schema Errors were reported and
  the run stops before the SDK model (R12). An unparsable config, an invalid workspace file and a
  missing config are typed exceptions in M0 (exit `1`, `1`, `2`), not coded diagnostics (R13).
- **Task 4, `EditionService.resolve`** takes the config's key positions as a third parameter, so
  `Config/UnknownEdition` points at the edition key (R20).
- **Task 5, `SpecLoaderService.load`** returns `ISpecDocument | null`; `null` follows `OAS/NotValid`
  Errors (R28). A remote `$ref` is `OAS/ReferenceNotFound` until M1 (R26).
