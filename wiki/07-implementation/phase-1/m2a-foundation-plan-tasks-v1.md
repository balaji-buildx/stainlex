---
title: M2a foundation plan tasks (v1) — tasks 5–9
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a foundation plan — tasks 5–9

This page holds tasks 5–9 of the [M2a foundation plan](m2a-foundation-plan-v1.md) of **stainlex**, the open-source
SDK generator with the full functionality of Stainless and native `stainless.yml` migration. It was moved out for
the page budget. The plan page's [Global Constraints](m2a-foundation-plan-v1.md#global-constraints),
[decisions](m2a-foundation-plan-v1.md#decisions-this-plan-waits-on),
[cross-plan assumptions](m2a-foundation-plan-v1.md#cross-plan-assumptions) and
[Review Focus](m2a-foundation-plan-v1.md#review-focus) bind every task here. Rulings F-1 to F-5 are in its decisions table.

### Task 5: Build each shared service once (M17)

**Files:**
- Modify `typescript.module.ts`: it becomes
  `createTypescriptModule(modelNamingService: ModelNamingService): ITypescriptModule`, and
  `ITypescriptModule` gains `typeScriptNamingService`.
- Modify `artefacts.module.ts`: it becomes
  `createArtefactsModule(typeScriptNamingService: TypeScriptNamingService, specPointerService: SpecPointerService)`.
  The artefacts module today builds its own `ModelNamingService` and `SpecPointerService`.
- Modify `openapi.module.ts`: build one `TransformTargetService` in `createOpenapiModule` and pass it to
  `createSpecTransformService` through its parts.
- Modify `core.module.ts`: pass `sdkModelModule.modelNamingService`, `typescriptModule.typeScriptNamingService`
  and `openapiModule.specPointerService` down.
- Update every call site: 31 files call `createTypescriptModule()` and 6 call `createArtefactsModule()`
  (count with `grep -rln`).

**Interfaces:** `ITypescriptModule += typeScriptNamingService: TypeScriptNamingService`.

**Call sites in specs.** These are mechanical edits. A spec that already builds `createSdkModelModule`
passes its `modelNamingService`. Any other passes `new ModelNamingService()`, because the service is
stateless and a spec has no root to share. No spec-support helper and no optional parameter (no
unrequested flexibility).

- [ ] **Step 1: Write the failing tests:**
  - `typescript.module.spec.ts`, case `cases names with the ModelNamingService it is given` (a stub
    subclass's `toPascalCase` is used in a written type name);
  - `artefacts.module.spec.ts`, case `writes the README with the TypeScriptNamingService it is given`;
  - `openapi.module.spec.ts`, case `the transform stage uses the module's TransformTargetService`
    (a `vi.spyOn` on the returned `transformTargetService` is called when the loader applies a transform);
  - `module-instances.spec.ts` (in `packages/core/src/services/`), case `each shared service is built once`:
    the source check of Review Focus 5, run over the non-spec `packages/**/src` files.

  FAIL.
- [ ] **Step 2: Implement.** PASS. `pnpm check`; `pnpm test:parity` (42/2).
- [ ] **Step 3:** Commit `refactor(core,target-typescript,artefacts,openapi): build each shared service once (M17)`.

### Task 6: One process service for Prism, and the missing-toolchain exit (G47-I6)

**Files:**
- Create mock-server `ports/process-launcher.port.ts` (`IProcessLauncher`), plus
  `interfaces/i-launch-request.ts` and `interfaces/i-launched-process.ts`.
- Modify `prism.mock-server.ts`:
  - `launch()` calls the port instead of `spawn`;
  - `terminate()` becomes `launched.stop()`;
  - `killAll()` and `liveProcesses` are deleted.
- Modify `i-prism-process.ts` (it wraps `ILaunchedProcess` instead of a `ChildProcess`),
  `ports/mock-server.port.ts` (delete `killAll`), and `mock-server.module.ts`
  (`createMockServerModule(processLauncher: IProcessLauncher)`).
- Modify core:
  - `child-process.service.ts` gains `launch(request: ILaunchRequest): ILaunchedProcess`, tracked in
    `activeChildren`, so `stopAll` and `killAllNow` tree-kill it;
  - `core.module.ts`: `kill()` calls only `childProcessService.killAllNow()`.
- Modify `exceptions/check-command-unavailable.exception.ts`: it now extends `DomainException`, with
  `code = 'checkCommandUnavailable'` and `exitCode = 1` (**F-1**).
- Modify `index.ts` exports and the [architecture v2](../architecture-v2.md) "Ports" table (a dated
  amendment). Tick G47-I6 in pending work.

**Interfaces:**
```ts
// IProcessLauncher (mock-server port; bound by core to ChildProcessService)
launch(request: ILaunchRequest): ILaunchedProcess
// ILaunchRequest: command: string; args: readonly string[]; cwd: string; environment: Readonly<Record<string, string>>
// ILaunchedProcess: onOutput(listener: (chunk: string) => void): void; exited: Promise<void>;
//                   hasExited(): boolean; stop(): Promise<void>      // stop = the tree kill with its grace
```
Prism keeps `--multiprocess=false`, its readiness probe and its two attempts. Its environment now comes from
`EnvService.resolveChildEnvironment`, as the check commands' does.

Names to confirm: `IProcessLauncher`, `ILaunchRequest`, `ILaunchedProcess` (alternatives
`IProcessSupervisor`, `ISpawnRequest`, `IRunningProcess`).

- [ ] **Step 1: Write the failing tests:**
  - `child-process.service.spec.ts`, case `stop() on a launched process kills its child's child too`. A
    Node fixture spawns a grandchild that writes its pid. After `stop()`, `process.kill(pid, 0)` throws.
    Run it on the host OS.
  - Case `killAllNow() reaches a launched process`.
  - `prism.mock-server.spec.ts`, case `starts and stops through the launcher it is given`, with a fake
    launcher. No `spawn` is imported in mock-server (assert with `grep` in the spec's harness).
  - `check-command-runner.service.spec.ts`, case `a missing tsc is CheckCommandUnavailable with exit code 1`.

  FAIL.
- [ ] **Step 2: Implement.** PASS. `pnpm check`. Run `pnpm test:parity` (it starts Prism through the new
  path) with port 4010 free.
- [ ] **Step 3:** Commit `refactor(core,mock-server): start Prism through the one process service (G47-I6)`.

### Task 7: A scalar `allOf` path parameter is a scalar (F19; recon B finding 2)

**Files:**
- Modify `path-parameter-shape.service.ts` (from Task 2): it takes `ComposedTypeService`, and
  `typescript.module.ts` wires it.
- Modify the fixture `test/fixtures/sdk-model/path-parameter-types/openapi.yml`. Add:
  - `/identifiers/{identifier}`, `allOf: [$ref Identifier (type string), {type: string, readOnly: true}]`,
    mirroring CF `api-shield_identifier-2`;
  - `/uuids/{uuid}`, `allOf: [{type: string, minLength: 36}, $ref Uuid]`;
  - a declared model `Handle` whose schema is such an `allOf`.
- Modify `test/fixtures/sdk-model/refused-path-parameter-types/openapi.yml`: add `allOf [string, integer]`.
- Test: `path-parameter-types.acceptance.spec.ts`.

**Interfaces:** `PathParameterShapeService.describeNonScalarType(type: TypeReference, scope: ITypeScope, visited: Set<string>): string | null`.
It now takes the scope instead of `definitions`, because the composition rule reads it.

Pinned rule. This is one rule, `ComposedTypeService.resolveScalarComposition`, never a second copy. It
applies to an `object` type reference and to a declared model with `nonObjectType === null` (both are an
`IComposedTypeSource`). The rule takes the outcome:
- `null` (every part object-shaped) gives `an object`, as today;
- a `valueType` of kind `array` gives `a list`;
- any other `valueType` gives `null`, a scalar, which is written.

A `refusal` gives `a composition no one value satisfies (<refusal>)`, so the method stays refused under
`pathParameterType`.

The path is still `encodeURIComponent(<local>)`. The type is written by `ComposedTypeService.renderComposed`,
for example `Identifier & (string)`. Recon B says no CF path parameter in this group is a real object, so
`pathParameterType` drops from 89 diagnostics to 0, and any residue is listed in the ledger.

- [ ] **Step 1: Write the failing tests:**
  - `a scalar allOf path parameter is written, encoded with encodeURIComponent(identifier), and
    compiles`: `compileStrictly` gives `{ status: 0, output: '' }`;
  - `a declared model that is a scalar allOf is a scalar path parameter`;
  - `allOf [string, integer] stays refused as pathParameterType: a composition no one value satisfies`;
  - the 6 existing refusals' `toEqual` stays as it is (Review Focus 1);
  - `identifiers.retrieve sends GET /identifiers/<value> to the stub server` (`stub-server.spec-support.ts`).

  FAIL.
- [ ] **Step 2: Implement.** PASS. `pnpm check`; `pnpm test:parity`.
- [ ] **Step 3: Cloudflare check.** In `m2a-lint.json`, 0 `Unsupported/NotYetWritten` findings whose
  message contains `path parameter` and `is an object`. Record the count, with the expected 74 methods
  freed (recon B), in the ledger.
- [ ] **Step 4:** Commit `fix(target-typescript): write a scalar allOf path parameter as a scalar`.

### Task 8: The pattern walk raises inside an optional group, and says why it fails (F35; finding 3)

**Files:**
- Modify `pattern-value.service.ts` (`readQuantified`, plus a new public `explainFailure`), create
  `enums/pattern-failure.enum.ts`, and modify
  `scalar-value.service.ts` (`describeUnsatisfiable`).
- Modify the spec sites that hold today's message:
  - `scalar-value.service.spec.ts:252`;
  - `test-value.service.spec.ts:613`;
  - `test-values.acceptance.spec.ts:134`, `:139`.
- Test: `pattern-value.service.spec.ts`.

**Interfaces:** `PatternValueService.explainFailure(pattern: string, minLength: number | null, maxLength:
number | null): PatternFailure`, and the enum `enums/pattern-failure.enum.ts`. It is called only after
`generate` has given `null`.

**The walk rule.** In `readQuantified`, if reading the atom spent any of the raise (the cursor's
`extraRepetitions` or `extraBoundedRepetitions` fell while `readAtom` ran), the atom is written at least
once: `count = min(max ?? ∞, max(min + takeRaise(...), 1))`. Without this, a raise spent inside a group
whose quantifier is `?` or `*` writes nothing. Every candidate still passes `isAccepted` (Review Focus 2).

**The message (F-2).** `describeUnsatisfiable` gives one of three texts. The reason comes from a new
`PatternValueService.explainFailure(pattern, minLength, maxLength): PatternFailure`, where `PatternFailure`
is a new enum with the members `unwritableConstruct`, `unreachedLength` and `valueRejected`:
- `unwritableConstruct` (the walk at zero raise writes nothing): `a string whose pattern <p> holds a
  lookaround, a back-reference, a Unicode property or a class the generator writes no value for`;
- `unreachedLength` (no raise reaches minLength, or the shortest value passes maxLength): `a string whose
  pattern <p> has no value the generator reaches between minLength <n|none> and maxLength <m|none>`;
- `valueRejected` (a value of the right length is written but the pattern refuses it, for example a
  mid-pattern `` in `^ab$`): `a string whose pattern <p> refuses the value the generator writes for it`.

`isWalkable` is then the `unwritableConstruct` test inside `explainFailure`, not a public method.

- [ ] **Step 1: Write the failing tests:**
  - CF `r2-data-catalog_bucket-name`'s pattern, with minLength 3 and maxLength 63, gives `'aaa'`:
    ```ts
    expect(service.generate('^[a-z0-9]([a-z0-9\\-]*[a-z0-9])?$', 3, 63)).toBe('aaa');
    ```
  - `generate('^x(?:y+)?$', 3, null)` is `'xyy'`;
  - `generate('^(?:ab)?$', null, null)` is `'ab'` (today's empty-raise rule, unchanged);
  - `explainFailure('^(?=a)a$', null, null)` is `unwritableConstruct`;
  - `explainFailure('^[a-z]{3}$', 5, null)` is `unreachedLength`, described as `has no value the generator
    reaches between minLength 5 and maxLength none`;
  - `explainFailure('^a\\bb$', null, null)` is `valueRejected`;
  - the four existing message sites expect the lookaround text for `^(a)\\1$` and `^(?=.*\\d)…`.

  Every existing `pattern-value.service.spec.ts` case stays green. FAIL.
- [ ] **Step 2: Implement.** PASS. `pnpm check`; `pnpm test:parity`.
- [ ] **Step 3: Cloudflare check.** In `m2a-lint.json`, 0 `testValue` findings for
  `r2-data-catalog_bucket-name`, and none with the old message. Ledger: 30 methods freed (recon B).
- [ ] **Step 4:** Commit `fix(target-typescript): raise a quantifier inside an optional group and name the real cause`.

### Task 9: Honour `x-stainless-skip` and `x-stainless-deprecation-message` where the 60 Errors sit (F6, F7, F8; D73)

**Files:**
- Modify sdk-model:
  - `extension-scope.service.ts` (Task 4);
  - `extension-scan.service.ts` (`recordReferences` records each direct `$ref` with the kind of node that
    holds it);
  - `schema-extension.service.ts` (a new `readUseExtensions`);
  - `property-extension.service.ts` (`readPropertyExtensions`, `readParameterExtensions`);
  - `union-model.service.ts:207-212`;
  - `method-parameter.service.ts:309-310` (a parameter's own schema; pending row 25);
  - `body-parameter.service.ts:135-136` (F-5);
  - `object-model.service.ts:98-102` (F-4);
  - `interfaces/i-extension-walk.ts`, `i-parameter-model.ts` (the JSDoc of `deprecation` and
    `excludedTargets`), `constants/honoured-extensions.constant.ts` (the JSDoc task list), and
    `enums/honoured-extension-scope.enum.ts` (the JSDoc).
- Modify [F6](../../02-spec/f06-resources-and-methods.md), [F7](../../02-spec/f07-models-and-naming.md) and
  [F8](../../02-spec/f08-openapi-extensions.md): dated status notes.
- Fixture: new `test/fixtures/sdk-model/referenced-extensions/`.
- Tests: `extension-scan.service.spec.ts`, `schema-extension.service.spec.ts`, TS
  `target-inclusion.acceptance.spec.ts` and `deprecation.acceptance.spec.ts`.

**Interfaces:**
```ts
// SchemaExtensionService
readUseExtensions(written: OpenApiSchemaNode | undefined, jsonPointer: string, context: ISpecContext):
  Pick<IPropertyModel, 'deprecation' | 'excludedTargets'>
// IExtensionWalk += useReferences: ReadonlyMap<string, readonly SpecNodeKind[]>   // '#/components/schemas/X' → holder kinds
```
No new model field. `IParameterModel.deprecation` and `excludedTargets` are already there, and the
TypeScript writer already omits an excluded parameter (`MemberExclusionService.omitFromMethod`) and tags a
deprecated one (`type-declaration.service.ts:295`).

- [ ] **Step 0: Research (D38, as M1b Task 25).** In CF `cloudflare-typescript@6dbe1fc4`:
  - Is `app_count` present on the type that `$ref`s `access_app_count-2`?
  - Is `last_seen_at` typed `string`?
  - Does a property `$ref`ing `addressing_advertised` carry `@deprecated` with the message?

  Record each answer as a dated append to `typescript-output-observed.md`. Where CF answers, its answer
  replaces F-3, F-4 or F-5. Otherwise the fallback stands, UNCONFIRMED.

**Pinned (fallbacks F-3 to F-5).** The two extensions are honoured, in the scan and in the model, at these
sites:
1. **A component-schema root that is not a declared model, `$ref`'d by a property, a union variant or a
   parameter's schema, directly or as that schema's lone `allOf` entry** (CF `tunnel_is_pending_reconnect`).
   The use's own inclusion and the component's are each resolved to an excluded-target set by
   `TargetAttributeService.resolveExcludedTargets` (D47), and the two sets are united; `only` lists are never
   merged, so an `only` on one never widens the other. The component's deprecation applies when the use has
   none. The `$ref` chain is followed to the first schema
   that is not a bare `$ref`, and stops at a declared model, which carries its own. If any other node
   `$ref`s the same component (a response root, an array item, a body root), the scan still raises
   `Config/NotYetHonoured` at the component (P1, Review Focus 3).
2. **A parameter's own schema** (pending row 25). Excluded targets and deprecation go into the parameter.
   On a **path** parameter, a skip naming `typescript` stays `Config/NotYetHonoured`, because no source
   says how a URL segment is left out.
3. **An `allOf` entry with `x-stainless-skip: true`.** The entry is not merged (F-4). The list form there
   stays not honoured.
4. **A request-body schema** (F-5). Its skip is united into each body params field, or into the
   whole-body parameter.

The scan's scope checks gain sites 1–4. `HonouredExtensionScope` gains no member: `targetInclusionPlacement`
and `deprecationPlacement` widen.

- [ ] **Step 1: Write the failing tests:**
  - `a property $ref to a component with x-stainless-skip [terraform] raises no NotYetHonoured and changes
    no TypeScript`;
  - `x-stainless-skip: true on a $ref'd integer component omits the property from the interface and the
    test value`;
  - `a deprecated $ref'd component writes @deprecated <message> on the property; the property's own
    message wins`;
  - `a property whose schema is allOf [$ref DeprecatedFlag] carries the component's deprecation`;
  - `own only [go, typescript] beside a component's only [go] excludes typescript` (the sets unite);
  - `the same component also used as a response root keeps Config/NotYetHonoured there` (Review Focus 3);
  - `allOf [{type: string, x-stainless-skip: true}, $ref Timestamp] is Timestamp`;
  - `a query parameter whose schema has x-stainless-skip [typescript] is left out of the params type`;
  - `a path parameter's x-stainless-skip [typescript] stays NotYetHonoured`;
  - `x-stainless-skip [terraform] on a request-body schema raises nothing`.

  FAIL.
- [ ] **Step 2: Implement.** PASS. Re-measure `extension-scan.service.ts` and `schema-extension.service.ts`
  (≤ 300). `pnpm check`; `pnpm test:parity`.
- [ ] **Step 3: Cloudflare check.** In `m2a-lint.json`, 0 `Config/NotYetHonoured` Errors naming
  `x-stainless-skip` or `x-stainless-deprecation-message` (60 at `2b24b94`). The 11 `OAS/ExtensionMisplaced`
  Warnings are unchanged. Record both counts in the ledger.
- [ ] **Step 4:** Commit `feat(sdk-model): honour skip and deprecation on referenced components, allOf entries and parameters`.
