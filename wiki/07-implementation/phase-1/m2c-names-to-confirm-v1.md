---
title: M2c names to confirm (v1) — the names the M2c plan and its fixes proposed
version: 1
status: confirmed 2026-11-08 (see Confirmed (2026-11-08) below)
milestone: M2c
---

# M2c names to confirm (v1)

**stainlex** is the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration. Its names are suggest-and-confirm
([naming conventions](../conventions/naming-conventions-v1.md)). This page gathers the names the
[M2c TypeScript plan](m2c-typescript-plan-v1.md) proposed, and the names its implementation and fix rounds
added, so nothing depends on the SDD ledgers under `.superpowers/sdd/`.

## Names from the plan

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| Parity | `ICompileCase`, `ICompileOutcome`, `compile-runner.ts`, `compile.stainless.yml`, `reference.json` `testsCommit` and `testFiles` | 101 | `compile-case.ts` |
| Milestone | `Milestone.m2c = 'M2c'` | 135 | — |
| Service (TS) | `TestValueListService` (`test-value-list.service.ts`) | 102 | `TestValueCollectionService` |
| Service (config) | `TargetAliasService` (if split out) | 103 | inline in `ConfigValidationService` |
| Artefacts | `PackageJsonService`, `sdk-build-script.constant.ts`, `sdk-postprocess-script.constant.ts`, `scripts/utils/postprocess-files.cjs` | 105 | — |
| Artefacts | `MigrationFileService` | 106 | a method of `OrganisationFilesService` |
| Model | `IModelDefinition.wireUse`, `ModelWireUse` (`request`, `response`, `both`) | 108 | `isRequestUsed` and `isResponseUsed` |
| Naming | `TypeScriptNamingService.toParamVariantName`; `ParamsDeclarationService` | 109 | `toRequestVariantName` |
| Owner string | `F21 (phase 2)`, `F7 (phase 2)` | 116 | `(M3)` |
| Model | `IClientModel.browser`, `IBrowserModel { state, message, headers }` | 117 | — |
| Slot | `browserGuard` (design §5.1) | 117 | — |
| Format | `IScenarioClient.browserLike`; fixture `browser` | 117 | `browserGlobals` |
| Model | `IMethodModel.skipTestReason`, `ISdkModel.testSettings`, `ITestSettingsModel.isMockTestDisabled` | 121 | — |
| Service (TS) | `EndpointTestSkipService` (if split out) | 121 | — |
| Model | `IClientOptionModel.isRequiredInTests` | 122 | — |
| Model | `IParameterModel.example`, `IPropertyModel.example`, `IParameterModel.description` | 123, 114 | — |
| Runtime tests | `runtime/tests/` templates; `ClientCoreTestSlot` (`testClientImport`, `testClientOptions`, `testEnvironmentVariables`); `ClientCoreTestFileService` | 125 | `test-templates/` |
| Fixture | `endpoints-30`, `readme` | 127, 132 | — |
| Model | `ISdkModel.readme`, `IReadmeModel`; `IReadmeExampleModel.{slot, responseProperty, assignTo, fileParam, filePath, exampleProperties}` | 128 | — |
| Artefacts | `ApiMdFileService`, `OrganisationFilesService`, `ReadmeSectionService`; `tests/readme/<n>.ts` | 129, 131–133 | `RepoDocumentsService` |
| E2E | `test/e2e/m2-typescript-target.e2e.spec.ts` (design §4.5) | 103 | one per feature |
| Wiki | `m2c-names-to-confirm-v1.md` | 140 | — |

## Names added during implementation

| Kind | Name | Task | Alternatives |
|---|---|---|---|
| Model | `ModelWireUseService`, `wireUse` | 108 | — |
| Helpers | `toParamVariant`, `isPropertyWritten`, `resolveFieldScope`, `findModel` | 109 | — |
| Refusal kind | `paramVariantTypeNameClash` (owner `F7 (phase 2)`) | 109 | `modelTypeNameClash` |
| Service (TS) | `ParamsFieldNamingService` | 112 | — |
| Predicates | `isClientManaged`, `isClientManagedParameter`, `isHeaderSentByMethod` | 112, 135 | — |
| Model | `IClientOptionModel.isSetInTestClient` | 125 | — |
| Runtime tests | `retries.test.ts`, `idempotency.test.ts`, `pagination.test.ts` | 126 | — |
| Artefacts | `ReadmeReadOnlyService`, `ReadmeBlockUnitService`, `ReadmeBlockCheckService`, `TargetCheckService`, `ReadmeStreamingUploadSectionService`, `ReadmeExampleFitService`, the README section services | 131–133 | — |
| Form types | `listTypeNames`, `toParamFormType`, `buildModelForm`, `toModelHolders` | 110 | — |
| Model | `IMethodModel.isRequestBodyRequired` | 138 | — |
| Model | `IMethodModel.isResponseSchemaMaybeString` (proposed as `isResponseSchemaString`) | 138 | `mayResponseSchemaBeString` |

## Confirmed (2026-11-08)

The user confirmed every name on this page as listed, at the M2 sign-off ([D85](../../06-decisions/decision-log-phase-1-m2.md)).
Two were chosen from options: `isResponseSchemaMaybeString` over `isResponseSchemaString` (the field is true
whenever the success schema may be a string, including `$ref` and compositions), and
`paramVariantTypeNameClash` over `modelTypeNameClash`.
