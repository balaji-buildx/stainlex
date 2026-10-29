---
title: M0 generation plan (v1) — tasks 6–11
version: 1
status: proposed 2026-10-28 — awaiting approval
milestone: M0
---

# M0 Walking Skeleton — Generation Implementation Plan (tasks 6–11)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. **Never commit:** each task ends by staging its own files. The user commits.

**Goal:** Turn the validated config and spec from [tasks 1–5](m0-foundations-plan-v1.md) into a
TypeScript SDK. The SDK compiles, its generated tests pass against Prism, and it is byte-identical
across runs. This proves the [phase 1 plan §3](../phase-1-plan-v1.md) acceptance criterion. Stainlex is
an open-source SDK generator with the full functionality of Stainless and native `stainless.yml`
migration.

**Architecture:** The SDK model (`@stainlex/sdk-model`) is the only input to a target writer.
`TypeScriptWriter` builds files from the SDK model plus static runtime files
([D12](../../06-decisions/decision-log.md)) and formats them with Prettier
([D24](../../06-decisions/decision-log-phase-1.md)). `@stainlex/core` is the composition root; `apps/cli` is a
thin front end over it ([architecture v2](../architecture-v2.md)).

**Tech Stack:** Node 24, TypeScript, Prettier 3 (in-process), `@stoplight/prism-cli`, and Jest plus `tsc`
for the generated SDK. These are pinned in the root `devDependencies`, so the end-to-end test runs
offline after `pnpm install`.

**Spec:**
- [F6](../../02-spec/f06-resources-and-methods.md), [F7](../../02-spec/f07-models-and-naming.md),
  [F10](../../02-spec/f10-client-and-environments.md), [F11](../../02-spec/f11-authentication.md),
  [F12](../../02-spec/f12-retries-timeouts-idempotency.md), [F16](../../02-spec/f16-errors.md);
- [F21](../../02-spec/f21-typescript.md), [F34](../../02-spec/f34-readme-and-repo-scaffolding.md),
  [F35](../../02-spec/f35-tests-and-mock-server.md), [F42](../../02-spec/f42-stainlex-cli.md);
- the [conventions](../conventions/index.md).

## Global Constraints

These are all of [tasks 1–5's constraints](m0-foundations-plan-v1.md#global-constraints), plus:
- Runtime files under `packages/targets/typescript/runtime/` follow lithic-node v0.143.0's shapes and
  names, not generator conventions ([code conventions §0](../conventions/code-conventions-v1.md)).
- The generated SDK has **no runtime dependencies** in M0 ([F21](../../02-spec/f21-typescript.md)).
- The retry and timeout defaults are 2 retries, 500 ms initial, 8000 ms max and 60000 ms timeout
  ([F12](../../02-spec/f12-retries-timeouts-idempotency.md)).
- The mock server listens on `127.0.0.1:4010` ([F35](../../02-spec/f35-tests-and-mock-server.md)).

## Review Focus

1. **Path-parameter casing.** `account_id` becomes `accountID`, because `id` is a default initialism
   ([F7](../../02-spec/f07-models-and-naming.md)). Test in task 8.
2. **Windows paths in emitted imports.** No generated file contains a backslash in an import specifier.
   Test in task 8.
3. **Port 4010 already in use.** The Prism adapter raises `MockServerStartException` (exit 1) within
   10 s, never hangs. Test in task 10.
4. **An interrupted or failed build leaves the previous `output_path` contents untouched.** Test in
   task 7.
5. **No `dependencies` key with entries in the generated `package.json`**, and no hosted-Stainless
   identifier anywhere in the output. Test in task 11.

---

### Task 6: `@stainlex/sdk-model` — resources, methods, models, client

**Files:**
- Create: `packages/sdk-model/src/{index.ts,sdk-model.module.ts}`
- Create: `src/enums/http-method.enum.ts`, `primitive-kind.enum.ts`, `type-reference-kind.enum.ts`,
  `parameter-location.enum.ts`
- Create: `src/interfaces/i-sdk-model.ts`, `i-client-model.ts`, `i-client-option-model.ts`,
  `i-environment-model.ts`, `i-retry-policy-model.ts`, `i-resource-model.ts`, `i-method-model.ts`,
  `i-parameter-model.ts`, `i-property-model.ts`, `i-model-definition.ts`, and the four
  `i-*-type-reference.ts` files
- Create: `src/services/sdk-model-builder.service.ts`, `resource-mapping.service.ts`,
  `endpoint-accounting.service.ts`, `model-naming.service.ts`, `client-model.service.ts`
- Create: `test/fixtures/acme/m0/{openapi.yml,stainless.yml,.stainless/workspace.json}` (below)
- Test: a spec beside each service

**Fixture.** `openapi.yml` (OAS 3.0.3):
- `get /accounts/{account_id}` returns 200 with `Account`;
- `post /accounts` takes body `{name: string (required), nickname: string}` and returns 200 with
  `Account`;
- `get /internal/health` is deliberately not configured;
- `Account` is `{id: string, name: string, nickname: string|null}`, all required;
- `BearerAuth` is http bearer, and top-level `security: [{BearerAuth: []}]`.

`stainless.yml` is written exactly as a Stainless customer would write it:
```yaml
# yaml-language-server: $schema=https://app.stainless.com/config.schema.json
organization: { name: acme, docs: https://docs.acme.example, contact: dev@acme.example }
environments: { production: https://api.acme.example }
client_settings:
  opts:
    api_key: { type: string, read_env: ACME_API_KEY, auth: { security_scheme: BearerAuth } }
resources:
  accounts:
    models: { account: Account }
    methods:
      retrieve: get /accounts/{account_id}
      create: post /accounts
readme:
  example_requests:
    default: { type: request, endpoint: post /accounts, params: { name: Jane } }
targets:
  typescript: { package_name: acme }
```
`.stainless/workspace.json` is
`{"openapi_spec":"openapi.yml","stainless_config":"stainless.yml","targets":{"typescript":{"output_path":"out/typescript"}}}`.
Every key in this file is in `m0-honoured-keys.constant.ts` (task 3).

**Interfaces (produces):**
```ts
export type TypeReference = IPrimitiveTypeReference | IModelTypeReference | IArrayTypeReference | IObjectTypeReference;
export interface IPropertyModel { wireName: string; type: TypeReference; isRequired: boolean; description: string | null }
export interface IModelDefinition { name: string; properties: readonly IPropertyModel[]; description: string | null }
export interface IParameterModel { wireName: string; location: ParameterLocation; type: TypeReference; isRequired: boolean; isPositional: boolean }
export interface IMethodModel { name: string; httpMethod: HttpMethod; path: string; parameters: readonly IParameterModel[]; paramsTypeName: string | null; responseType: TypeReference | null }
export interface IResourceModel { name: string; methods: readonly IMethodModel[]; subresources: readonly IResourceModel[] }
export interface IRetryPolicyModel { maxRetries: number; initialDelayMs: number; maxDelayMs: number }
export interface IClientOptionModel { name: string; type: PrimitiveKind; environmentVariable: string | null; securitySchemeName: string | null; isRequired: boolean }
export interface IClientModel { className: string; environmentVariablePrefix: string; options: readonly IClientOptionModel[]; environments: readonly IEnvironmentModel[]; retryPolicy: IRetryPolicyModel; timeoutMs: number }
export interface ISdkModel { client: IClientModel; resources: readonly IResourceModel[]; models: readonly IModelDefinition[]; configuredEndpointCount: number; specHash: string; configHash: string }
export class SdkModelBuilderService { build(spec: ISpecDocument, config: IStainlessConfig, editions: IResolvedEditions, collector: DiagnosticCollector): ISdkModel }
export class ModelNamingService { resolveParamsTypeName(resourceName: string, methodName: string): string }  // accounts + create → "AccountCreateParams"
```

- [ ] **Step 1: Write the failing tests:**
  - `retrieve binds get /accounts/{account_id} with account_id positional` (F6 acceptance 1).
  - `get /internal/health raises Endpoint/NotConfigured and configuredEndpointCount is 2` (F6 acceptance 2, narrowed).
  - `a config method on get /nope raises Endpoint/NotFound`.
  - `retrieve and create both return the declared model Account` (F7 acceptance 1).
  - `resolveParamsTypeName('accounts','create') is AccountCreateParams; retrieve has paramsTypeName null`.
  - `client is Acme, prefix ACME, option api_key reads ACME_API_KEY bound to BearerAuth, first environment production`.
  - `retry policy is 2 / 500 / 8000 and timeoutMs 60000` (F12 defaults).
  - `building twice yields deep-equal models with identical array order`.
- [ ] **Step 2:** `pnpm --filter @stainlex/sdk-model test`. Expected: FAIL.
- [ ] **Step 3: Implement.** The order of resources, methods and models is the config's source order, and
  is never sorted alphabetically ([P3](../../01-principles/principles.md)). Singularising
  `accounts` → `Account` happens only inside `ModelNamingService`.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `pnpm check`.
- [ ] **Step 5:** Stage `packages/sdk-model/**` and `test/fixtures/acme/m0/**`.

### Task 7: `@stainlex/writer-kit` — ports, output files, atomic writing

**Files:**
- Create: `packages/writer-kit/src/{index.ts,writer-kit.module.ts}`
- Create: `src/ports/target-writer.port.ts`, `formatter.port.ts`, `clock.port.ts`, `random.port.ts`
- Create: `src/interfaces/i-output-file.ts`, `i-target-writer-context.ts`
- Create: `src/services/output-file-writer.service.ts`, `target-writer-registry.service.ts`
- Create: `src/exceptions/output-write-failed.exception.ts`
- Test: a spec beside each service

**Interfaces (produces):**
```ts
export interface IOutputFile { path: string; content: string }                 // path is POSIX, relative
export interface ITargetWriterContext { generatorVersion: string }
export interface ITargetWriter { readonly target: string; write(model: ISdkModel, context: ITargetWriterContext): Promise<readonly IOutputFile[]> }
export interface IFormatter { format(file: IOutputFile): Promise<IOutputFile> }
export interface IClock { now(): Date }
export interface IRandom { nextFloat(): number }
export class OutputFileWriterService { writeAtomically(outputPath: string, files: readonly IOutputFile[]): Promise<void> }
export class TargetWriterRegistryService { constructor(writers: readonly ITargetWriter[]); find(target: string): ITargetWriter | null }
```

- [ ] **Step 1: Write the failing tests:**
  - `normalises CRLF to LF and ensures one trailing newline`;
  - `writes files in path order regardless of input order`;
  - `a failing write leaves the previous output_path untouched` (Review Focus 4). The test puts a
    sentinel file in the output path and injects a write failure on the third file, then asserts that
    the sentinel is still present and no partial files remain;
  - `find('typescript') returns the writer; find('kotlin') returns null`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.** Write into a sibling temporary directory `<output_path>.stainlex-tmp-<random>`,
  then swap it in with `rename`. On failure, delete the temporary directory and throw
  `OutputWriteFailedException` (exit 1).
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `pnpm check`.
- [ ] **Step 5:** Stage `packages/writer-kit/**`.

### Task 8: `@stainlex/target-typescript` — writer and runtime files

**Files:**
- Create: `packages/targets/typescript/src/{index.ts,typescript.module.ts}`
- Create: `src/services/typescript.writer.ts` (implements `ITargetWriter`), `client-file.service.ts`,
  `resource-file.service.ts`, `type-declaration.service.ts`, `runtime-files.service.ts`,
  `prettier.formatter.ts` (implements `IFormatter`)
- Create: `src/interfaces/i-typescript-import.ts`, `i-typescript-declaration.ts` (the TS source model)
- Create: `runtime/src/core/error.ts` and `runtime/src/core/resource.ts`
- Create: `runtime/src/internal/request-options.ts`, `retry.ts`, `headers.ts`, `env.ts`
- Create: `runtime/.prettierrc.json`, taken from lithic-node at v0.143.0
- Test: specs beside the services

**Interfaces:**
- Consumes: `ISdkModel` (task 6); `ITargetWriter`, `IFormatter`, `IOutputFile` (task 7).
- Produces: `TypeScriptWriter` with `target = 'typescript'`, and `PrettierFormatter`.
- The generated public API:
  - `new Acme({ apiKey?, environment?, baseURL?, maxRetries?, timeout? })`;
  - `client.accounts.retrieve(accountID: string, options?: RequestOptions): APIPromise<Account>`;
  - `client.accounts.create(body: AccountCreateParams, options?: RequestOptions): APIPromise<Account>`.
- In M0, `APIPromise` is a plain `Promise` subclass. `.asResponse()` and `.withResponse()` land in M2
  (F18).

**Runtime contract in M0:**
- [F12](../../02-spec/f12-retries-timeouts-idempotency.md) retries: 408, 409, 429, ≥500 and connection
  errors; backoff `min(0.5·2ⁿ, 8)·(1 − 0.25·U)` seconds.
- [F16](../../02-spec/f16-errors.md) classes: `AcmeError` > `APIError` > status classes, with
  `"<status> <message>"` messages.
- [F11](../../02-spec/f11-authentication.md): bearer `Authorization: Bearer <apiKey>`.
- [F10](../../02-spec/f10-client-and-environments.md): `ACME_API_KEY` is read when `apiKey` is not passed,
  and construction fails without it, naming `ACME_API_KEY`.

- [ ] **Step 1: Write the failing tests:**
  - `writes exactly: src/client.ts, src/core/error.ts, src/core/resource.ts, src/index.ts, src/internal/env.ts, src/internal/headers.ts, src/internal/request-options.ts, src/internal/retry.ts, src/resources/accounts.ts, src/resources/index.ts`
    (task 10 adds `tests/api-resources/accounts.test.ts` to this list);
  - `client.ts declares export class Acme with baseURL default https://api.acme.example`;
  - `accounts.ts declares retrieve(accountID: string, options?: RequestOptions)` (Review Focus 1);
  - `no import specifier in any output file contains a backslash` (Review Focus 2);
  - `PrettierFormatter is idempotent: format(format(x)) equals format(x)`;
  - runtime unit tests in `runtime/src/internal/retry.spec.ts`: `delays are 0.5 s and 1.0 s at U=0 for 503, 503, 200`, and `400 is not retried` (F12 acceptance 1–2).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Declarations are built as `ITypeScriptDeclaration` objects and rendered once, then formatted by
    `PrettierFormatter` using the runtime `.prettierrc.json`.
  - `RuntimeFilesService` copies `runtime/src/**` verbatim, excluding `*.spec.ts`. Runtime unit tests
    never ship into an SDK.
  - The client and resource files are the only generated parts.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `pnpm check`. The runtime tree is linted under
  its own ESLint block.
- [ ] **Step 5:** Stage `packages/targets/typescript/**`.

### Task 9: `@stainlex/artefacts` — package files, `.stats.yml`, README

**Files:**
- Create: `packages/artefacts/src/{index.ts,artefacts.module.ts}`
- Create: `src/services/typescript-package-files.service.ts`, `stats-file.service.ts`, `readme-file.service.ts`
- Test: specs beside the services

**Interfaces (produces):**
```ts
export class StatsFileService { build(model: ISdkModel): IOutputFile }   // path '.stats.yml'
export class TypeScriptPackageFilesService { build(model: ISdkModel, config: IStainlessConfig): readonly IOutputFile[] }
// package.json, tsconfig.json, jest.config.ts, scripts/test, scripts/mock
export class ReadmeFileService { build(model: ISdkModel, config: IStainlessConfig): IOutputFile }
```

- [ ] **Step 1: Write the failing tests:**
  - `.stats.yml is exactly "configured_endpoints: 2\nopenapi_spec_hash: <md5 of fixture openapi.yml>\nconfig_hash: <md5 of fixture stainless.yml>\n"` (D24);
  - `package.json name is acme, version 0.1.0-alpha.1, and has no dependencies entries` (Review Focus 5);
  - `README usage block calls client.accounts.create({ name: 'Jane' }) from readme.example_requests.default`;
  - `no output contains stainless-sdks, pkg.stainless.com or STAINLESS_API_KEY` (F34 acceptance 6).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The `scripts/test` and `scripts/mock` bash files follow lithic-node's: Prism on `127.0.0.1:4010`, and
    skip starting it when `TEST_API_BASE_URL` is set ([F35](../../02-spec/f35-tests-and-mock-server.md)).
  - The README title is `Acme TypeScript API Library`. Check this form against lithic-node's README in
    M3.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `pnpm check`.
- [ ] **Step 5:** Stage `packages/artefacts/**`.

### Task 10: Generated endpoint tests and `@stainlex/mock-server`

**Files:**
- Create: `packages/targets/typescript/src/services/endpoint-test-file.service.ts` and its spec
- Create: `packages/mock-server/src/{index.ts,mock-server.module.ts}`, `src/ports/mock-server.port.ts`,
  `src/services/prism.mock-server.ts`, `src/exceptions/mock-server-start.exception.ts`
- Create: `packages/core/src/services/check-command-runner.service.ts` and its spec. It runs `tsc` and
  Jest as child processes and maps failures to `LinterCommandError` and `TestCommandError`.

**Interfaces (produces):**
```ts
export interface IMockServerHandle { baseUrl: string; stop(): Promise<void> }
export interface IMockServer { start(specPath: string, port: number): Promise<IMockServerHandle> }
export class PrismMockServer implements IMockServer {}   // spawns node <prism bin> mock <spec> -h 127.0.0.1 -p <port>; ready when GET / answers; 10 s limit
export class CheckCommandRunnerService { run(target: string, step: 'lint' | 'test', outputPath: string, collector: DiagnosticCollector): Promise<boolean> }
```
Generated tests go in `tests/api-resources/accounts.test.ts`. There are two per method: `'<method>: only
required params'` and `'<method>: required and optional params'`. The client is built as
`new Acme({ apiKey: 'My API Key', baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010' })`.

- [ ] **Step 1: Write the failing tests:**
  - `accounts.test.ts contains exactly 4 tests with those names`;
  - `PrismMockServer serves GET /accounts/acc_1 with status 200` (integration);
  - `PrismMockServer rejects with MockServerStartException when 4010 is taken, within 10 s` (Review Focus 3);
  - `a failing test step adds TestCommandError naming typescript` (F35 acceptance 5).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.** Child processes are launched with `process.execPath` and a resolved
  `node_modules` bin path, never through a shell, so Windows and Linux behave the same.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `pnpm check`.
- [ ] **Step 5:** Stage the new files.

### Task 11: `@stainlex/core`, `apps/cli`, and the M0 end-to-end test

**Files:**
- Create: `packages/core/src/{index.ts,core.module.ts}`, `src/services/build.service.ts`,
  `src/interfaces/i-build-request.ts`, `i-build-outcome.ts`, `i-written-target.ts`,
  `src/enums/build-stage.enum.ts`
- Create: `apps/cli/src/main.ts`, `src/services/cli-program.service.ts`,
  `diagnostics-reporter.service.ts`, `exit-code.service.ts`
- Create: `test/e2e/m0-walking-skeleton.e2e.spec.ts`

**Interfaces:**
- Consumes: every earlier task's module factory.
- Produces:
```ts
export interface IBuildRequest { startDirectory: string; configOverride: string | null; specOverrides: readonly string[]; failOn: FailOnThreshold }
export interface IWrittenTarget { target: string; outputPath: string; fileCount: number }
export interface IBuildOutcome { diagnostics: readonly IDiagnostic[]; writtenTargets: readonly IWrittenTarget[]; isFailing: boolean }
export function createStainlexCore(options: ICoreOptions): IStainlexCore;     // ICoreOptions { clock: IClock; random: IRandom }
export interface IStainlexCore { build(request: IBuildRequest): Promise<IBuildOutcome>; lint(request: IBuildRequest): Promise<IBuildOutcome> }
```

**Stage order** in `BuildService`:
1. discover
2. load config
3. validate
4. resolve editions
5. load spec
6. report unhonoured keys
7. stop on fatal
8. build the SDK model
9. for each enabled target that has a writer: write, format, write atomically to the output path, then
   lint and test

`lint` runs stages 1–8 only.

**CLI.**
- Commands are `build` and `lint`. Any later-phase command prints "lands in phase N" and exits `2`.
- Flags: `--spec`, `--config`, `--format pretty|json`, `--fail-on` (default `error`), `--debug`,
  `--version`.
- Exit codes: `0`; `1` for a diagnostic at or above the threshold, or a failed step; `2` for usage;
  `3` for an internal fault ([F42](../../02-spec/f42-stainlex-cli.md)).

- [ ] **Step 1: Write the failing end-to-end test.** `m0-walking-skeleton.e2e.spec.ts` copies
  `test/fixtures/acme/m0` to a temporary directory and asserts:
  1. `stainlex build --format json` exits 0 and writes `out/typescript`;
  2. `tsc --noEmit -p out/typescript` exits 0;
  3. with Prism started on the output's spec, Jest runs `out/typescript/tests` with `TEST_API_BASE_URL`
     set, and all 4 tests pass;
  4. a second build gives the same SHA-256 over the sorted list of `(path, bytes)`;
  5. adding `pagination: []` exits 1, and the JSON holds `Config/NotYetHonoured` at error severity naming
     `F13`;
  6. renaming `client_settings` to `client_setings` gives one `Config/UndocumentedKey` warning, and
     exit 0;
  7. `tools/check-no-hosted-stainless.mjs --root out/typescript` exits 0, and `package.json` has no
     dependencies (Review Focus 5).
- [ ] **Step 2:** `pnpm build && pnpm test:e2e`. Expected: FAIL.
- [ ] **Step 3: Implement** the core and CLI as specified. The reporter is the only writer to
  stdout and stderr. A non-`DomainException` exits 3, with its stack shown only under `--debug`.
- [ ] **Step 4:** Run the end-to-end test again. Expected: PASS. Then run the whole gate: `pnpm check`.
- [ ] **Step 5:** Stage the new files, and update
  [F42](../../02-spec/f42-stainlex-cli.md)/[F21](../../02-spec/f21-typescript.md) `status` only when
  their full acceptance is met, which is not in M0.

---

**M0 is done when** task 11's end-to-end test passes inside `pnpm check` on Windows and Linux. The
[phase 1 plan](../phase-1-plan-v1.md) then moves to M1, which gets its own versioned task plan.

---

## Errata (M0 execution, 2026-10-29)

The v1 text above is kept as approved. These corrections come from executing tasks 6–11; ruling
numbers refer to `.superpowers/sdd/m0-generation-plan-v1/progress.md`.

- **Task 6 fixture.** The workspace paths are `../openapi.yml`, `../stainless.yml` and
  `../out/typescript`: F2 resolves them relative to the workspace file, which sits in `.stainless/`
  (G31).
- **Task 7.** Swapping a whole directory into `output_path` was a plan defect: it would delete a `.git`
  or hand-written files there. A build refuses an `output_path` that equals or contains the workspace
  file's directory, the config, a spec, the current or home directory or a filesystem root (G48; one
  *inside* the current or home directory is allowed). Before any swap it also refuses one holding
  `.git`, any entry it does not write (empty directories included), or one it cannot list (G41, G50).
  `ITargetWriter` also declares
  its `checkCommands` (G2), and writing is split into `prepare`, then `commit` or `discard` (G32).
- **Task 8.** The output file list gains `src/core/api-promise.ts`, because `APIPromise`'s import
  path is public surface (G23). Runtime files are written fresh to lithic-node's surface, not copied
  from it, and two placeholder class names are renamed on copy (G20).
- **Task 10.** Inside the build, Prism runs on an OS-assigned free port, so a mock already on 4010
  cannot collide; the SDK's own scripts keep `127.0.0.1:4010` (G36).
- **Task 11, stage order.** Stage 9 is: write and format in memory, write to a temporary sibling
  directory, run lint and test there, and swap into `output_path` only when both pass (G32). A failing
  build keeps the previous good SDK.
- **Task 11, toolchain.** Checks get `tsc` and Jest from stainlex's own installation, by absolute
  path, through check-only configs held outside the SDK tree; the mock-server adapter resolves Prism.
  Nothing links `node_modules` into the SDK (G42).
- **Task 11, `--fail-on`.** For `build`, a run that stops before the SDK model (an invalid config or
  spec, nothing written) fails whatever `--fail-on` says; `lint` is unchanged (G45).
- **Task 11, outcome.** `IBuildOutcome` also carries `failedTargets` and the deliberate `error` that
  ended the run. With no workspace `output_path` the build stops with `missingOutputPath`, exit `2`
  (G35). SIGINT and SIGTERM exit `130` and `143` (G39).
- **Task 11, e2e.** Assertion 6 runs `lint`, since under `build` the misspelt `client_setings` drops
  the API key and the generated tests then fail for that reason (G33).
