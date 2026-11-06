---
title: M1a model plan (v1) — tasks 14–24
version: 1
status: approved 2026-10-31
milestone: M1a
---

# M1a Pipeline — Model Implementation Plan (tasks 14–24)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one commit on the local branch `m1-pipeline` (D40). Never push.

**Goal:** Build the SDK-model half of M1 for **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration: the extension catalogue (F8), models,
unions, enums and naming with both normalizers (F7), the full resource tree (F6), config-versus-spec
conflicts (F8), the M1 CLI commands and no silent gaps; then the `ISdkModel` design review.

**Architecture:** `@stainlex/sdk-model` stays the only writer input: every key and extension honoured here
becomes a typed, ordered `ISdkModel` field, written by `TypeScriptWriter` in the same task or refused (the
writer rule, [config plan](m1a-config-plan-v1.md#global-constraints)). From Task 23 a refusal is a located
diagnostic raised at the SDK-model stage, by asking each generated target's writer which shapes it cannot
write, so `lint` and `build` agree. Go, Terraform, docs and code-sample criteria are proven on the model (D31).
The order follows design §8 and the brief: F8 catalogue → F7 → F6 → F8 conflicts → CLI → no silent gaps.

**Tech Stack:** as the [config plan](m1a-config-plan-v1.md); `node:fs` `watch` for `lint --watch`.

**Spec:** [M1 design v1](m1-design-v1.md) §3A, §3C, §3D, §7, §9–§11; [F6](../../02-spec/f06-resources-and-methods.md), [F7](../../02-spec/f07-models-and-naming.md),
[F8](../../02-spec/f08-openapi-extensions.md), [F42](../../02-spec/f42-stainlex-cli.md); [OpenAPI extensions](../../03-stainless-reference/openapi-extensions.md),
[editions](../../03-stainless-reference/editions.md); D30, D31, D34, D36, D41, D42; rulings R15, G22, G47.

## Global Constraints

All of the [config plan's Global Constraints](m1a-config-plan-v1.md#global-constraints), plus:
- Model collections are arrays in config, then spec, source order. A writer needing a config or spec fact
  means the model lacks a field: add it, and list it for Task 24's review.
- Target inclusion is resolved once into `excludedTargets` (`node` read as `typescript`); writers never re-read `skip`/`only`.

## Review Focus

1. **`application/vnd.api+json; charset=UTF-8`** (parameters, upper case) is read as JSON. Test in Task 23.
2. **An enum `[a, b, null]`** is a nullable `a | b`; only an all-`null` enum is `Schema/EnumIsAmbiguous`. Task 15.
3. **A subresource and a method with one name** raise `Resource/HasConflict`, never one shadowing the other. Task 18.
4. **`lint --watch` across a breaking then a fixing edit** reports both, keeps running, never drops a burst's last change. Task 22.
5. **`workspace init` over an existing workspace file** exits `2` and leaves it byte-identical. Task 22.

---

### Task 14: The extension catalogue and placement checks (F8)

**Files:** Create in `packages/sdk-model/src/`: `constants/{extension-catalogue,honoured-extensions}.constant.ts`,
`enums/extension-placement.enum.ts`, `interfaces/i-extension-definition.ts`, `services/extension-scan.service.ts` (+ spec).
Modify `sdk-model-builder.service.ts`, artefacts `mock-spec-file.service.ts`.

**Interfaces:**
```ts
export enum ExtensionPlacement { operation, schema, property, parameter, requestBodySchema, mediaType,
  enumSchema, singleValueEnum, unionVariant, arrayProperty, paginationProperty, securityScheme }  // string values
export interface IExtensionDefinition { name: string; placements: readonly ExtensionPlacement[]; owner: string }
// ExtensionScanService.scan(spec: ISpecDocument, context: IExtensionScanContext, collector: DiagnosticCollector): void
export interface IExtensionScanContext { enabledTargets: readonly string[]; generatedTargets: readonly string[] }  // F2 tiers
```
Pinned: the catalogue is F8's 29 rows as written (`x-stainless-naming` on schema and operation, UNCONFIRMED). Another
placement is `OAS/ExtensionMisplaced` [W] naming the valid ones. An unknown `x-stainless-*` key is
`Config/UndocumentedKey` [W] suggesting `KeyOwnershipRegistryService.nearestDocumentedKey` (extension names are
registered keys). A catalogued extension missing from `honouredExtensions` is `Config/NotYetHonoured` at its spec
location with F2's tiers; Tasks 15–20 add rows until none is left. A wrong shape uses its owner's code where one
exists, else `OAS/ExtensionShapeInvalid` [W]. The mock spec strips `x-stainless-*`.

- [ ] **Step 1: Write the failing tests:** `f8-acceptance-3: x-stainless-modle warns suggesting x-stainless-model`;
  `x-stainless-variantName on an operation is OAS/ExtensionMisplaced naming the union-variant placement`;
  `x-stainless-terraform-configurability with terraform not enabled is a Config/NotYetHonoured note`;
  `an extension a transform adds is scanned, one it removes is not`; `the mock spec has no x-stainless keys`.
- [ ] **Step 2:** `pnpm vitest run --project unit packages/sdk-model`; FAIL. **Step 3: Implement** the placement classifier from each node's pointer context.
- [ ] **Step 4:** Re-run; PASS. `pnpm check`. **Step 5:** Commit `feat(sdk-model): catalogue x-stainless extensions and check their placement`.

### Task 15: Enums, unions, composition and value constraints (F7)

**Files:** Create `sdk-model/src/interfaces/i-{enum-type-reference,enum-member-model,union-type-reference,union-variant-model,constant-type-reference,value-constraints-model}.ts`,
`services/{union-model,enum-model}.service.ts`. Modify the type-reference enum and interfaces, `type-reference.service.ts`,
config `edition.service.ts`, TS `type-declaration.service.ts`. Fixture `test/fixtures/sdk-model/shapes/`.

**Interfaces:**
```ts
export enum TypeReferenceKind { primitive, model, array, object, enum, union, constant }   // string values
export interface IEnumTypeReference { kind: TypeReferenceKind.enum; primitive: PrimitiveKind; members: readonly IEnumMemberModel[]; isNullable: boolean }
export interface IEnumMemberModel { value: string | number | boolean; name: string | null; description: string | null; deprecation: string | null }
export interface IUnionTypeReference { kind: TypeReferenceKind.union; variants: readonly IUnionVariantModel[]; discriminatorProperty: string | null; isNullable: boolean }
export interface IUnionVariantModel { name: string; type: TypeReference; discriminatorValue: string | null }
export interface IConstantTypeReference { kind: TypeReferenceKind.constant; value: string | number | boolean; isNullable: boolean }
export interface IValueConstraintsModel { minimum, maximum, minLength, maxLength: number | null; isMinimumExclusive, isMaximumExclusive: boolean; pattern: string | null }
// IPrimitiveTypeReference += format: string | null; constraints: IValueConstraintsModel | null; IArrayTypeReference += minItems, maxItems: number | null
// IObjectTypeReference += additionalProperties: TypeReference | null; composedModels: readonly IModelTypeReference[]
```
Pinned (F7): `oneOf`/`anyOf` → union; a variant without the discriminator property is
`Schema/DiscriminatedUnionVariantMissingProperty` [W]. Variant names: model name → `x-stainless-variantName` → `title`
(switch `unionVariantNameFromTitle` on) → ref name → `UnionVariant<n>` with `Schema/CannotInferUnionVariantName` [W];
before 2026-02-23 title and ref name swap. `prefer_title_over_refnames` under `settings` is read with
`Migration/AmbiguousPlacement` [N], top level winning. `allOf` merges with its sibling `properties` (closes P12's
`allOf` drop); `$ref` model entries go to `composedModels`. Enums take `x-stainless-renameMap`, `x-enum-descriptions`,
`x-stainless-enum-deprecations`; a `null` member makes them nullable; mixed types `Schema/InconsistentEnumMembers`
[E]; only `null` `Schema/EnumIsAmbiguous` [W]; one member `Schema/EnumHasOneMember` [N]; `x-stainless-const` →
constant, on several members `Schema/ConstEnumHasMultipleMembers` [W]. Recursive non-model
`Schema/RecursiveMustBeModel` [E]; self-`$ref` `Schema/DirectlyReferencesSelf` [E]; `x-stainless-any` → `unknown`,
silencing `Schema/ObjectHasNoProperties` [N]. A 3.1 `const` is a constant; `anyOf`/`oneOf` of one schema plus
`{type: 'null'}` is that schema made nullable, never a union (Anthropic's `ModelInfo`, an M0 parity case, has both).
**Writer:** an enum keeps M0's primitive output (the ruling above); a constant writes its literal type, except a
required request-parameter constant (Stainless fills it), refused until F19; a pure map writes `Record<string, T>`;
union, `composedModels` and properties-with-`additionalProperties` (D41) are refused.

- [ ] **Step 1: Write the failing tests:** `f7-acceptance-4: title Card and title Bank name the variants Card and Bank
  under 2026-02-23, the ref names under prefer_title_over_refnames: false`; `enum [a, b, null] is a nullable enum of a
  and b` (Review Focus 2); `allOf beside properties keeps both sets`; `a recursive inline schema is
  Schema/RecursiveMustBeModel`; `pattern, minimum, minItems reach the model`; `the TS writer refuses a union`;
  `ModelInfo writes type: 'model' and capabilities: ModelCapabilities | null` (then `pnpm test:parity`: no M0 case regresses).
- [ ] **Step 2:** Run the sdk-model and typescript projects; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`. **Step 5:** Commit `feat(sdk-model): model enums, unions, allOf and value constraints`.

### Task 16: Declared models, naming and casings (F7, F8 acceptance 4)

**Files:** Create `sdk-model/src/interfaces/i-{casing-model,custom-casing-model,package-constant-model}.ts`,
`constants/default-initialisms.constant.ts` (moved from the TS target), `services/model-recommendation.service.ts`. Modify
the model-definition and naming services and interfaces; config model/resource/root interfaces, `honoured-keys.constant.ts`;
TS naming, client-file and resource-file services.

**Interfaces:**
```ts
export interface ICasingModel { initialisms: readonly string[]; overrides: readonly ICustomCasingModel[] }
export interface ICustomCasingModel { word: string; snake, pascal, capital, camel, singular, plural: string | null }
export interface IPackageConstantModel { name: string; value: string | number | boolean }
// ISdkModel += casing: ICasingModel; packageConstants: readonly IPackageConstantModel[]
// IModelDefinition += aliasOf, deprecation, paramsModelName: string | null; excludedTargets: readonly string[]; isForced: boolean
```
Pinned (F7): a model value is `#/components/schemas/X`, bare `X`, a JSONPath matching exactly one schema (else
`Model/NotFound` [E]) or the object form (`openapi_uri`, `deduplicate`, `force_generation`, `force_params_generation`,
`param_model`, `skip`, `only`, `deprecated`); `type: alias, to` → `aliasOf`; `$shared`; `x-stainless-model`, `-skip`,
`-model-skip`, `-model-only`, `-param` and schema `x-stainless-deprecation-message`. Names:
`<Resource><Method>Params`, `<Resource><Method>Response`, nested `<Parent><Property>`; `standalone_api`;
`use_namespace_in_type_names`; a placeholder raises `Schema/CannotInferName` [W]. A non-model schema used by three or
more methods is `Model/Recommended` [N] (S15); `settings.suggest_all_potential_models` is a D22 Warning. Conflicts:
`Model/DuplicateName` [E], `Model/GeneratedNameClash` [E], `Model/DuplicateDefinition` [W], `Name/Collision` [W],
`Schema/PropertyNameCollision` [E]. `custom_casings` in its three forms (`initialism: false` removes a default);
`constants.package` → `packageConstants`. **Writer:** TS applies `casing`, exports the constants from `src/index.ts`,
writes aliases and omits excluded models.

- [ ] **Step 1: Write the failing tests:** `f7-acceptance-1: retrieve, create and list all return Account`;
  `f7-acceptance-2: inlining Account with no config change gives byte-identical TypeScript output`;
  `f7-acceptance-3: custom_casings acme pascal ACME renders AcmeClient as ACMEClient`;
  `f7-acceptance-5: the synthetic fixture's exported type names equal the committed list, each name derived
  from an F7 rule` (Anthropic's `api.md` is the M1b parity case); `f8-acceptance-4: x-stainless-skip [go]
  excludes the model for go only`; `a schema used by three methods raises Model/Recommended`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`. **Step 5:** F7 page: acceptance 5 on both fixtures (§9). Commit `feat(sdk-model,target-typescript): declared models, inferred names and casings`.

### Task 17: Normalizer v1 and v2 (F7, F3 acceptance 2, D34, D42)

**Files:** Create in `sdk-model/src/`: `constants/normalizer-differences.constant.ts`, `interfaces/i-normalizer-difference.ts`,
`enums/normalizer-difference-kind.enum.ts`, `services/normalizer.service.ts`. Modify the type-reference and
model-definition services, config `edition.service.ts`. Fixture `test/fixtures/sdk-model/normalizer/`.

**Interfaces:** `NormalizerService.isV2(editions: IResolvedEditions, config: IStainlessConfig): boolean`; `INormalizerDifference { kind; summary: string; isPinned: boolean }`.

Pinned: the kinds are the six v1 bugs on [editions](../../03-stainless-reference/editions.md): `changedMeaning`,
`inconsistentSimplification`, `duplicatedInlinedTypes`, `droppedIntersectionMembers`, `orphanedDiagnosticLocations`,
`genericMetadataWins`. v1 reproduces each pinned one and raises `Schema/NormalizerV1Difference` [W] wherever it
changes the output, naming v2 (D42); v2 implements it, and when v2 is on one `Config/NormalizerV2Unverified` [W] at
the switch key says undocumented differences may remain (D34, replacing G49's Error). Pinned now:
`duplicatedInlinedTypes` (v1: one inline type per use of a `$ref`'d non-model schema; v2: one shared type) and
`genericMetadataWins` (v1: the referenced schema's `description` wins; v2: the referring site's). The research below
pins the other four; one still unknown keeps v1 equal to v2, `isPinned: false`, with a ruling on its parity cost.
**Writer:** TS writes the shared type.

- [ ] **Step 1: Write the failing tests:** `f3-acceptance-2: 2026-05-06 with settings.normalizer v1 writes output
  byte-identical to 2026-02-23` (fixture: a `$ref`'d non-model schema used twice); `v1 raises
  Schema/NormalizerV1Difference at both uses; v2 shares one type and raises one Config/NormalizerV2Unverified`;
  `genericMetadataWins: v1 keeps the referenced description, v2 the site's`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`. **Step 5:** Commit `feat(sdk-model): implement normalizer v1 and v2 with difference warnings`.

### Task 18: The resource tree (F6, R15)

**Files:** Create `sdk-model/src/interfaces/i-deprecation-model.ts`, `services/resource-tree.service.ts`. Modify
`resource-mapping.service.ts`, `endpoint-accounting.service.ts`, resource, method and client model interfaces; config
resource and method config, `honoured-keys.constant.ts`; TS resource-file, client-class, resource-method services.

**Interfaces:**
```ts
export interface IDeprecationModel { defaultMessage: string; byTarget: readonly ITargetMessageModel[] }  // ITargetMessageModel { target; message }
// IResourceModel += description: string | null; excludedTargets; deprecation: IDeprecationModel | null; isCustom: boolean
// IMethodModel += aliasOf: string | null; excludedTargets; deprecation: IDeprecationModel | null; isDocumented: boolean
// IClientModel += methods: readonly IMethodModel[]                       // resources.$client
```
Pinned (F6): `subresources` nest to any depth; `$client` methods sit on the client; a method under `$shared` is
`Resource/SharedHasMethod` [E]; the method object form (`type`, `endpoint`, `skip`, `only`, `deprecated`, `document`);
a malformed endpoint `Endpoint/NotHttp` [E], a path without `/` `Method/PathNotValid` [W]; `websocket` /
`webhook_unwrap` are `Config/NotYetHonoured` (F14, F17). An alias (`type: alias, to`) gets `aliasOf` and the same
endpoint and types; one pointing at a non-HTTP method or another resource is `Method/AliasTargetInvalid` [E]. `skip`
beats `only` with `Unsupported/SkipAndOnly` [W]; `Resource/HasConflict` [E], `Resource/HasEmptyName` [E],
`Name/NotSnakeCase` [N]. `custom: true` → `isCustom`, refused by TS until F37 (phase 2). No configured endpoint is
`NoHTTPMethodFound` [F] (§9). With several path parameters only the last is positional (the TS half is M1b).
**Writer:** TS writes nested resources, `$client` methods, aliases, `@deprecated`, descriptions; omits excluded ones.

- [ ] **Step 1: Write the failing tests:** `f6-acceptance-1: retrieve: get /accounts/{id} writes retrieve(id), id
  positional`; `f6-acceptance-3: create aliased to create_v2 calls the same endpoint with the same types`;
  `f6-acceptance-4: skip [go] excludes the method for go only and the build stays clean`; `accounts.cards as subresource
  and method is Resource/HasConflict` (Review Focus 3); `a $shared method is Resource/SharedHasMethod`; `no methods is NoHTTPMethodFound`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`. **Step 5:** Commit `feat(sdk-model,target-typescript): build the full resource tree with aliases and target inclusion`.

### Task 19: Parameters, envelopes and endpoint accounting (F6)

**Files:** Modify `method-parameter.service.ts`, `endpoint-accounting.service.ts`, `resource-mapping.service.ts`,
method and parameter model interfaces; config settings and method config, `honoured-keys.constant.ts`; TS
`resource-method.service.ts`. Fixture `test/fixtures/sdk-model/accounting/` (40 operations).

**Interfaces:** `IMethodModel += responseEnvelopeProperty: string | null; bodyParameterName: string | null`;
`IParameterModel += isSoftRequired: boolean`.

Pinned (F6): `positional_params` replaces the default list (unknown name `Parameter/NotFound` [W]);
`settings.positional_params: false` disables positionals. `unspecified_endpoints` → `Endpoint/IsIgnored` [N]; also
configured → `Endpoint/BothSpecifiedAndUnspecified` [E], still generated. Unwrapping:
`settings.unwrap_response_fields`, `unwrap_multiproperty_response_fields`, per-method `unwrap_response` (name or
`false`); `Method/MissingEnvelopeUnwrap` [W], `Method/AmbiguousEnvelopeUnwrap` [W],
`Response/TypeNotObjectForEnvelope` [E]; `responseType` is the unwrapped type. `body_param_name`, else `body` with
`Method/BodyRootParamUnnamed` [N]; `x-stainless-soft-required` → `isSoftRequired`. **Writer:** TS writes unwrapping
and soft-required params; non-path positionals and non-object bodies stay refused (F19).

- [ ] **Step 1: Write the failing tests:** `f6-acceptance-2: 40 operations, 30 configured, 5 unspecified: 5
  NotConfigured, 5 IsIgnored, configured_endpoints 30`; `f6-acceptance-5: unwrap_response_fields [data] makes
  retrieve return Account`; `positional_params [nope] is Parameter/NotFound`; `unwrap_response false keeps the envelope`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`. **Step 5:** F6 `status: built` here and in the spec index. Commit `feat(sdk-model,target-typescript): positional params, envelopes and accounting`.

### Task 20: Config versus spec, and every extension in the model (F8 acceptance 1, 2)

**Files:** Create `sdk-model/src/services/spec-binding.service.ts`, `interfaces/i-{terraform-property-model,code-snippet-model,method-example-model,media-type-model}.ts`.
Modify the model interfaces below, `client-model.service.ts`, `honoured-extensions.constant.ts`. Fixture
`test/fixtures/sdk-model/every-extension/`.

**Interfaces (D31 carriage):** `IPropertyModel += paginationPurpose: string | null; terraform: ITerraformPropertyModel
| null` (`configurability`, `collectionType`, `isAlwaysSent`); `ISecuritySchemeModel += authKeyword: string | null;
isBase64Disabled: boolean`; `IObjectTypeReference += isEmptyObject: boolean`; `IParameterModel += defaultValue:
JsonValue | null; isDefaultSent: boolean`; `IModelDefinition += hasArraySuffix, keepsGoParamsName: boolean`;
`IEnumTypeReference += isNominal: boolean`; `IMethodModel += snippets: readonly ICodeSnippetModel[]; examples:
readonly IMethodExampleModel[]; requestMediaTypes: readonly IMediaTypeModel[]`, where `ICodeSnippetModel { target; code }`,
`IMethodExampleModel { title; requests: readonly ICodeSnippetModel[]; response: JsonValue | null }`, `IMediaTypeModel {
mediaType; excludedTargets }` (from `x-stainless-only`).

Pinned (F8): `x-stainless-method` binds an operation from the spec side (counted as configured); on a config-bound
operation it is `Method/XStainlessAlreadyConfigured` [W] and the config wins; one value on two operations
`Method/XStainlessDuplicate` [W] (second skipped); malformed `Method/XStainlessInvalidSyntax` [W]; unusable
`Method/XStainlessInvalid` [E]. Models: `Model/XStainlessInvalidSyntax` [W], `Model/XStainlessInvalid` [E]; declared
in both places `Model/DuplicateDefinition` [W]. `x-stainless-auth` is read from config `security_schemes` and
`components.securitySchemes`, config winning with `OAS/ExtensionOverriddenByConfig` [N]. `x-stainless-override-schema`
replaces the schema for the model only. **Writer:** auth keyword, empty object, `useDefault`, array suffix and
pagination are refused until M1b; the Go, Terraform, snippet and example fields change no TypeScript output.

- [ ] **Step 1: Write the failing tests:** `f8-acceptance-2: x-stainless-method accounts.list on a configured
  operation raises exactly one Method/XStainlessAlreadyConfigured and the config binding is used`; `f8-acceptance-1:
  every catalogue extension at its placement gives zero extension diagnostics and sets its model field` (one assertion
  per extension; M1b follow-ups named for F11, F13, F19, F21); `honouredExtensions covers the whole catalogue`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`. **Step 5:** Commit `feat(sdk-model): resolve config-versus-spec conflicts and carry every extension`.

### Task 21: Result schema, `schema`, `spec --transformed` and the M1 flags (F42 acceptance 3, 5)

**Files:** Create `apps/cli/src/schemas/cli-result.schema.ts`, `constants/cli-result-schema-version.constant.ts`, core `i-spec-outcome.ts`.
Modify the CLI program (split out `command-registration.service.ts` if over budget), reporter, CLI interfaces and constants; core.

**Interfaces:**
```ts
export interface IJsonReport { schemaVersion: number; isFailing: boolean; /* M0 keys */ }
export interface ISpecOutcome { diagnostics: readonly IDiagnostic[]; document: IJsonObject | null; isFailing: boolean }
// IStainlexCore += transformSpec(request: IBuildRequest): Promise<ISpecOutcome>; readonly configSchema: SchemaObject
```
Pinned: `cliResultSchemaVersion = 1`, bumped only on a breaking change. `stainlex schema` prints the config schema,
`schema --result` the result schema (`JSONSchemaType<IJsonReport>`), two-space JSON, final LF. `stainlex spec
--transformed` prints the final document on stdout, YAML under `--format pretty` and JSON under `json` (builder's
call); diagnostics go to stderr; exit follows `--fail-on`. `--spec` repeats; `--allow-remote-refs` and `--verbose`
reach `IBuildRequest`; `schema`, `spec`, `workspace` leave `laterPhaseCommands`.

- [ ] **Step 1: Write the failing tests:** `f42-acceptance-3: lint --fail-on warning exits 1 with one warning and 0
  with --fail-on error`; `f42-acceptance-5: lint --format json validates against schema --result`;
  `f4-acceptance-4 (CLI): two lint --format json runs are byte-identical`; `spec --transformed prints YAML
  without the removed property`; `isFailing is true exactly when the exit code is 1`.
- [ ] **Step 2:** Run the cli project; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`. **Step 5:** F42
  documents `schemaVersion`, `isFailing` and both schemas (§9). Commit
  `feat(cli,core): publish the result schema and add schema and spec --transformed`.

### Task 22: `workspace init|status` and `lint --watch` (F42, F2)

**Files:** Create config `services/workspace-file-writer.service.ts`, `interfaces/i-workspace-init-request.ts`,
`exceptions/workspace-file-exists.exception.ts`; core `ports/file-watcher.port.ts`, `services/{node.file-watcher,lint-watch.service}.ts`,
`constants/watch-debounce.constant.ts`. Modify the CLI program and reporter; placement checker and conventions §1 (`.file-watcher.ts`).

**Interfaces:**
```ts
export interface IWorkspaceInitRequest { directory: string; specPaths: readonly string[]; configPath: string | null;
  targetOutputPaths: readonly ITargetOutputPath[] }
// IStainlexCore += initWorkspace(request: IWorkspaceInitRequest): IWorkspace; describeWorkspace(request: IBuildRequest): IWorkspace;
//   watchLint(request: IBuildRequest, onOutcome: (outcome: IBuildOutcome) => void, signal: AbortSignal): Promise<void>
export interface IFileWatcher { watch(paths: readonly string[], onChange: () => void): IFileWatchHandle }  // IFileWatchHandle { close(): void }
```
Pinned: `stainlex workspace init [--spec <p>]… [--config <p>] [--output-path <target>=<dir>]…` writes
`.stainless/workspace.json` in the current directory, paths relative to it (G31); spec and config default to F2's
fallback files. It never overwrites (`WorkspaceFileExistsException`, exit 2). Without `--output-path` it writes no
`targets` (D36: no invented default); output paths pass the overlap guard. `workspace status` prints the discovered
workspace (relative files, targets, `generator_version`), JSON under `--format json`. `lint --watch` watches the
workspace file, the config and every local spec source file, re-collected after each run; `watchDebounceMs = 200`,
trailing; each run is a whole `lint` (no stage cache in M1; remote refs re-fetched); a failed run, exception included,
is reported and watching goes on; SIGINT exits 130; `--watch --format json` is usage exit 2 until `jsonl` lands.

- [ ] **Step 1: Write the failing tests:** `workspace init writes .stainless/workspace.json with ../openapi.yml and
  the output path`; `workspace init over an existing file exits 2 and leaves it byte-identical` (Review Focus 5);
  `workspace status --format json lists the config, specs and targets`; `lint --watch reports a broken config, keeps
  running, then the fix; three edits in 50 ms give one run on the last content` (Review Focus 4; fake watcher, timers).
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`. **Step 5:** Commit `feat(cli,core,config): add workspace init and status and lint --watch`.

### Task 23: No silent gaps (design §3C, G22, G47-I3, G47-I5, P6, P12)

**Files:** Create writer-kit `interfaces/i-unwritable-shape.ts`, `enums/unwritable-shape-kind.enum.ts`; sdk-model
`interfaces/i-{readme-example-model,target-package-model}.ts`; TS `services/unwritable-shape-finder.service.ts`. Modify
`target-writer.port.ts`, the sdk-model interfaces below, `openapi.constant.ts`, parameter and resource-mapping services;
core build and target-build; TS writer and artefacts services. Delete `invalid-readme-example.exception.ts`.

**Interfaces:**
```ts
export interface IUnwritableShape { kind: UnwritableShapeKind; specPointer: string | null; owner: string; description: string }
// ITargetWriter += findUnwritableShapes(model: ISdkModel): readonly IUnwritableShape[]
// IMethodModel, IParameterModel, IPropertyModel, IModelDefinition += specPointer: string; IUnmodelledShape += specPointer
// ISdkModel += targetPackages: readonly ITargetPackageModel[] ({ target; packageName }); docsUrl: string | null; readmeExamples: readonly IReadmeExampleModel[]
export interface IReadmeExampleModel { name: string; resourcePath: readonly string[]; methodName: string; params: IJsonObject }
```
Pinned: after the SDK model, in `lint` and `build`, core asks each generated target's writer for its unwritable shapes
and raises one `Unsupported/NotYetWritten` [E] each, with `target`, mapped location and owner (feature, milestone);
that target is not written and lands in `failedTargets`. Every M0 assertion in the TS services moves into
`UnwritableShapeFinderService`; `UnwritableSdkModelException` stays only as an internal guard. P12: no or an invalid
`in` → `Parameter/InvalidLocation` [W], parameter ignored; no name `Parameter/MissingName` [W]; no schema
`Parameter/MissingSchema` [W] (string); `requestBody` with no or empty `content` `Method/RequestBodyWithoutContent` [E];
`default`-only response `Response/OnlyDefaultResponse` [E] (D38); JSON success with no schema → `unknown` with
`Schema/TypeMissing` [W]. One `isJsonMediaType`: essence `application/json` or `+json` suffix, case-insensitive,
parameters ignored. README examples resolve into the model (`ReadmeExample/UnknownProperty` [N], `/MissingParam` [N],
`/EndpointNotConfigured` [E]); artefacts and the TS writer read `targetPackages`, `docsUrl`, `readmeExamples`, never
the config; generated tests import the package by name; a resource with no method for the target gets no test file (P6).

- [ ] **Step 1: Write the failing tests:** `lint and build report the same Unsupported/NotYetWritten for a
  two-path-parameter method, located at its operation`; `application/vnd.api+json; charset=UTF-8 is JSON`
  (Review Focus 1); `in: body on a 3.0 parameter is Parameter/InvalidLocation`; `a default-only response is
  Response/OnlyDefaultResponse`; `an unknown README example param is ReadmeExample/UnknownProperty at lint`;
  `tests import from 'acme'`; `a resource with only subresources writes no empty test file`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity` (refuse cases
  now expect `Unsupported/NotYetWritten`; none demoted). **Step 5:** Commit `feat(writer-kit,sdk-model,core): report every unwritable shape at the SDK-model stage`.

### Task 24: The M1a end-to-end test, the wiki fixes and the `ISdkModel` review

**Files:** Create `test/e2e/m1a-pipeline.e2e.spec.ts`, `test/fixtures/acme/m1/stainless.buildable.yml`,
`wiki/07-implementation/phase-1/sdk-model-review-v1.md`. Modify the [spec index](../../02-spec/index.md), feature statuses,
[phase 1 plan](../phase-1-plan-v1.md), this folder's index, [open questions](../../06-decisions/open-questions.md).

- [ ] **Step 1: Write the failing e2e test** on `test/fixtures/acme/m1`: `lint` and `build --format json` report equal
  diagnostics bar check-command codes; every diagnostic is located; `build` fails only with `Unsupported/NotYetWritten`
  naming M1b owners; the buildable config builds and its tests pass; `f42-acceptance-4: two builds are
  byte-identical`; `f42-acceptance-2: project: acme gives one note and writes each output_path`.
- [ ] **Step 2:** `pnpm build && pnpm test:e2e`; FAIL. **Step 3:** Fix each finding in its owning package. **Step 4:**
  PASS; `pnpm check`; `pnpm test:parity` (no regression); `python tools/verify-wiki.py`.
- [ ] **Step 5: Wiki (§9).** `status: built` where every criterion passes (F7 and F8 stay `in-progress` for
  their M1b halves); phase-1-plan errata: §4 F4 is ignore rules only (D39), F7 acceptance 5 on both fixtures,
  M3's reference is Anthropic (D27); open questions records the M1 items resolved as D29–D42 and any new
  question as Q11+. Commit `test(e2e): prove the M1a pipeline end to end`.
- [ ] **Step 6: Review.** Write the review page (each `ISdkModel` field, its source key or extension, its consumer:
  TypeScript, M1b or model-only per D31; open questions such as per-target data in a neutral model, pointer fields,
  `JsonValue` defaults). Commit it, then stop for the user's review before M1b.

---

## Names to confirm

| Kind | Proposed | For |
|---|---|---|
| Diagnostic | `OAS/ExtensionShapeInvalid` [W]; `OAS/ExtensionOverriddenByConfig` [N] | wrong extension shape with no owner code (T14); config beats an extension with no documented code (T20) |
| Diagnostic | `Schema/NormalizerV1Difference` [W]; `Config/NormalizerV2Unverified` [W] | D42; D34 (T17) |
| Diagnostic | `Resource/SharedHasMethod` [E]; `Method/AliasTargetInvalid` [E] | a method under `$shared`; an alias to a non-HTTP method or another resource (T18, §10) |
| Diagnostic | `Unsupported/NotYetWritten` [E] | every unwritable shape, with `target` (T23, §10); alternative: one code per shape |
| Diagnostic | `Method/RequestBodyWithoutContent` [E]; `Response/OnlyDefaultResponse` [E]; `ReadmeExample/EndpointNotConfigured` [E]; `Unsupported/ConstantNotEmitted` [N] | silent drops; replaces `invalidReadmeExample` (T23, §10); §10's "constant not emitted", reserved (no shipped target lacks `constants.package` in M1a) |
| CLI and schema | `schema [--result]`; `spec --transformed`; `workspace init [--spec]… [--config] [--output-path <target>=<dir>]…` (never overwrites); `workspace status`; `lint --watch` (200 ms, no stage cache, pretty only); `cliResultSchemaVersion` = 1 in `apps/cli/src/schemas/cli-result.schema.ts`, report keys `schemaVersion`, `isFailing` | T21, T22 |
| Code | `ExtensionScanService`, `ExtensionPlacement`, `honouredExtensions`, `UnionModelService`, `EnumModelService`, `NormalizerService`, `NormalizerDifferenceKind`, `ResourceTreeService`, `SpecBindingService`, `LintWatchService`, `IFileWatcher`, `NodeFileWatcher`, `WorkspaceFileWriterService`, `WorkspaceFileExistsException`, `UnwritableShapeFinderService`, `IUnwritableShape`, `UnwritableShapeKind`; every new model field | T14–T24 |

## Research tasks under D38

| Item | Where to look | Fallback |
|---|---|---|
| The four unpinned normalizer differences | archive.org `/docs/reference/editions/` and changelog near 2026-05-06; public Stainless SDK diffs at the commit adopting 2026-05-06 | v1 equals v2 for that kind, with a ruling |
| `default`-only response; JSON response with no schema | archive.org `/docs/openapi/requirements/`; public SDK `api.md` | Error; `unknown` with `Schema/TypeMissing` |
| Inferred names, `standalone_api`, `use_namespace_in_type_names`; JMESPath model values | `api.md` of public Stainless SDKs; archive.org `/docs/sdks/configure/` and config reference | F7's stated patterns; JSONPath, pointer and bare name, else `Model/NotFound` |
| `x-stainless-naming` placement and precedence over `custom_casings` | archive.org `/docs/openapi/extensions/` | schema and operation; config wins |
| `custom: true`; `suggest_all_potential_models`; `Endpoint/NotSpecified` vs `IsIgnored`; `x-stainless-auth` under `components.securitySchemes` | archive.org config reference, diagnostics and extensions pages | refused until F37; D22 Warning; `IsIgnored`; read both, config wins |

## Self-review

- **Coverage.** §3A: F6 (T18, T19), F7 (T15–T17), F8 (T14, T20). §3C: T23 (`allOf`, `additionalProperties` in T15).
  §3D: T21, T22. §7: R15 (T18); G22, G47-I3, G47-I5, P6, P12 (T23); R3, R13, R14, R22 config plan; R26 spec plan.
  §9: `NoHTTPMethodFound` (T18), F7 acceptance 5 (T16, T24), plan text, open questions (T24), F42 flag (T21).
  §10: every code has a row here or in the config plan. §11: T24. F42 acceptance 1 cannot pass under D36 (not in M1's list).
- **Type consistency.** `excludedTargets` from T16 is reused in T18–T20; `JsonValue` is spec plan Task 7's; `IWorkspace` (config plan Task 2) backs T22; `specPointer` is added once, in T23.
