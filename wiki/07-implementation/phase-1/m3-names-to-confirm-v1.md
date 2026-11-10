---
title: M3 names to confirm (v1) — the names the M3 tasks proposed
version: 1
status: confirmed by the user 2026-11-10 (D96)
milestone: M3
---

# M3 names to confirm (v1)

**stainlex** is the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration. Its names are suggest-and-confirm
([naming conventions](../conventions/naming-conventions-v1.md)). This page gathers every provisional name the
[M3 close plan](m3-close-plan-v1.md) tasks reported, grouped by task, so nothing depends on the SDD ledgers under
`.superpowers/sdd/`. Where a report gave alternatives they are listed; a dash means none was given. The user
confirmed every name as proposed at the phase 1 sign-off ([D96](../../06-decisions/decision-log-phase-1-m2.md), 2026-11-10).

## Wiki and gate (tasks 200, 201, 230)

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| Wiki | `-status` page suffix, front-matter `status: notes` | 200 | — |
| Front matter | `open_in_later_phase` | 201 | — |
| Script | `tools/check-phase-gate.py`, fixture layout under `tools/fixtures/` | 201 | — |
| Predicate | `isInUnshippedTarget` (renamed from `isInSkippedUnshippedTarget`) | 230 | — |
| Fixtures | `python-enabled-unknown-key.yml`, `python-enabled-valid-key.yml` | 230 | — |

## CI, determinism and runtime matrix (tasks 210 to 216)

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| CI jobs, action | `precheck`, `lint`, `typecheck`, `ci`; action dir `setup-workspace` (copied from Amethyst) | 210 | — |
| CI jobs | `build-and-unit`, `e2e`; shards `typescript-target`, `conformance`, `rest` | 211 | — |
| Tool | `tools/seed-sdk-store.mjs`; `planSeed`, `seedSdkStore`, `seedCacheKeyInputs`, `withOfflineSeedHint`, `offlineMissErrorCodes`, `seedCommand` | 212 | — |
| Types | `ISeedPlan`, `ISeedCommand` | 212 | — |
| CI | Cache key prefix `sdk-seed-`; step names "Restore the SDK seed cache", "Seed the pnpm store" | 212 | — |
| Tools | `tools/compare-determinism.mjs`, `test/support/tree-manifest.mts`, `test/support/compare-manifests.mts`, `determinism-checks.mts` (`tools/hash-build-output.mjs` was given) | 213 | — |
| Types, functions | `IDeterminismManifest`, `ITreeManifest`, `IManifestDivergence`; `requireWrittenOutputPath`, `requireExpectedFixtures`, `parseDeterminismManifest` | 213 | — |
| CI | Jobs `determinism`, `determinism-compare`; artifacts `determinism-Linux`, `determinism-Windows` | 213 | — |
| Env, CI | `STAINLEX_MATRIX_NODE22`, `STAINLEX_MATRIX_NODE18`; job `runtime-matrix`; the matrix spec file name | 214 | — |
| CLI flag | `--isolated` | 216 | `--fresh-fixtures`, `--own-fixtures` |
| Fields | `IConformanceRequest.isIsolated`, `IConformanceCommandOptions.isolated` | 216 | — |
| Type | `IFixtureDirectories` (`i-fixture-directories.ts`) | 216 | — |
| Runner | `isolatedRunDirectoryPrefix` (`run-`), `isolatedFixturesDirectoryName`, `isolatedBuiltFixturesDirectoryName`, `runIsolated`, `prepareAndRun`, `listFixtures` | 216 | — |
| E2E | `sharedMockAddressLockPort` (4011), `sharedMockAddressPollMs`, `lockSharedMockAddress` | 216 | — |
| Test fixtures | Root `/projects` and `C:/projects` (was `/work`); local `workingDirectory` | CI run 1 fix | — |

## Parity harness (tasks 220, 221)

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| Files | `surface-extractor.ts` (named in the brief), `surface-declaration.ts`, `surface-type-text.ts`; `test/fixtures/parity-surface/`, `test/parity/exceptions/` | 220 | — |
| Functions, classes | `extractSurface`, `ExportWalker`, `describeDeclaration`, `describeSignature`, `isVisibleMember`, `isProtectedMember`, `describeTypeNode`, `describeTypeText`, `writeTypeText`, `compareOrdinal`, `SurfaceExtractionException` | 220 | — |
| Types | `ISdkSurface`, `ISurfaceExport` (`membersListedAt`), `ISurfaceDeclaration`, `ISurfaceMember`, `ISurfaceSignature`, `ISurfaceParameter`, `ISurfaceType` (`isNullable`, `isUndefinable`), `ISurfaceResourceMethod`, `SurfaceSymbolKind`, `SurfaceMemberKind` | 220 | — |
| Files | `surface-diff.ts`, `surface-classifier.ts`, `surface-checklist.ts`, `surface-diff-runner.ts`, `surface-export-walker.ts`; `anthropic-0.85.0/surface-classification.ts`, `surface-differences.json`; fixtures `parity-surface-diff/`, `parity-surface-ts/`, `parity-surface/pages.d.ts`; scratch `surface-differences.actual.json`, `surface-checklist.json` | 221 | — |
| Enums | `SurfaceDifferenceAspect` (15 members), `SurfaceDifferenceClass` (`fix`, `configInput`, `phase2`), `SurfaceChecklistItem`, `SurfaceCheck.publicSurfaceDiff`, `SurfaceCheck.publicSurfaceParity`, `SurfaceMemberKind.indexSignature`, `.callSignature`, `.constructSignature` | 221 | — |
| Interfaces | `ISurfaceDifference`, `IClassifiedSurfaceDifference`, `ISurfaceClassificationRule`, `ISurfaceChecklistRow`, `ISurfaceDiffCase`, `IWalkedExport`, `ISurfaceDiffOutcome`, `ISurfaceClassificationContext`, `IRuleCondition`, `IRuleCounts`, `IKeyedPair`; fields `ISurfaceExport.isTypeOnly`, `ISurfaceMember.isReadonly`, `ISurfaceDeclaration.declaredIn` | 221 | — |
| Functions, classes | `diffSurfaces`, `classifySurfaceDifferences`, `checkStructuralChecklist`, `SurfaceDiffRunner`, `ExportWalker.walkFrom`, `createReferenceNamer`, `resolveSurfaceSymbol`, `TypeTextWriter`, `DeclarationDescriber`, `ParityWorkspace.readReferenceFile`, `SurfaceRunner.listApiMdNamesWithoutComponent`, `listExportedNames`, `assertPortable` (renamed from `assertNoFileNames`) | 221 | — |
| Cases, exception | `surface.check-2-classed-list`; `SurfaceFixRowsRemainException` | 221 | — |
| Rule ids | The 16 ids in `surface-classification.ts` | 221 | — |

## Auth block (task 222)

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| Method | `SecuritySchemeSourceService.listClientAuthHeaderNames` (first pass), replaced by `mapClientAuthHeaderNames` (OM-9) | 222 | `listBoundAuthHeaderNames`, `resolveClientAuthHeaders` |
| Context field | `ISdkModelBuildContext.clientAuthHeaderNames`, renamed `clientAuthHeaderNamesByEndpoint` | 222 | — |
| Interface, helpers | `IClientAuthHeader { schemeName, headerName }`; private `listBoundAuthHeaders`, `SdkModelBuilderService.listModelReferences` | 222 | — |
| Derived name | Scheme `ApiKeyAuth`, after the reference's `apiKeyAuth()` (no Stainless source) | 222 | — |

## Generator lanes (tasks 223a to 223d)

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| Services | `ResourceNamespaceService` (`listExportedTypeNames`, `buildSubresourceAssignments`, `buildNamespaceDeclaration`, `listModelTypeNames` public, `listFileOnlyTypeNames` private); `PageParamsService` (`resolvePageParamsBase`, `listPageParamsNames`) | 223a, 223d | — |
| Interface, enum | `IPageParamsBase { typeName, location, wireNames }`; `TypeScriptDeclarationKind.assignment` | 223a | — |
| Parts fields | `resourceNamespaceService` and `pageParamsService` on `IResourceFileParts`, `IResourceIndexFileParts` (namespace only), `IResourceTypeDeclarationParts` (page only), `IDeclarationServices`, `IResourceServices` (namespace only) | 223a | — |
| Config scheme names | `token_page`, `page_cursor`, named after the classes as `page` was | 223a | — |
| Method | `PaginationSchemeService.buildNullableFragmentType` (private) | 223a | — |
| Rule ids | `error-type-field`, `per-endpoint-base-url`, `runtime-typed-forms`, `runtime-own-members`, `results-hand-written`, `response-model-names`, `method-name-scope`, `method-name-scope-reading`, `results-auth-header-params`, `request-api-list-page-constructor`, `request-options-own-keys`, `api-key-setter` (`top-level-file` was removed) | 223b | — |
| Files, type | `internal/utils.ts`, `internal/utils/bytes.ts`, `internal/utils/path.ts`, `internal/stream-utils.ts`, `internal/shim-types.ts` (the reference's names); `FilePropertyBag` replaces `FileOptions` | 223b | — |
| Other | Classifier field `generatedValuePattern`; specs `client-base-shape.spec.ts`, `anthropic-0.85.0/surface-classification.spec.ts`; runtime helpers `readRealmObjectToString`, `readPrototype`, `isObjectLike`, `writeValueText`; evidence rows AN-M3 1 to 9 | 223b | — |
| Rule ids | `param-form-of-both-sided-model`, `streaming-params-namespace`, `name-qualification-follows-sub-resources`, `list-response-follows-pagination`, `nested-deprecated-model-alias`, `resource-namespace-omits-model`, `free-form-object-as-unknown`, `undeclared-component-types`, `mode-alias-reading`, `messages-create-overloads`, `undeclared-component-holders` | 223c | — |
| Functions | `hasModeAliases`, `MethodTypeDeclarationService.addModeAliases`, `ResourceTypeDeclarationService.listFileOnlyTypeNames`, `toModuleAlias`, `MethodImportService.buildModuleImports` (replaces `buildSelfImport`), `MethodImportService.importModule` | 223c | — |
| Constants, enum, field | `topLevelModuleAlias = 'TopLevelAPI'`, `topLevelClassName`; `SurfaceDifferenceSide`; `ISurfaceClassificationRule.side` | 223c | — |
| Rule ids | `batch-params-type-reuse`, `method-name-scope-types`, `method-name-scope-twins`, `paginated-response-naming`, `response-model-name-uses`, `api-md-name-uses`, `page-runtime-departures`, `page-body-field-nullability`, `beta-param-form-of-both-sided-model`, `undeclared-component-nested-types`, `undeclared-component-reference-types`, `nullable-model-alias`, `input-schema-required-readonly`, `reference-helper-type`, `list-method-unpaged` | 223d | — |
| Files, interfaces | `surface-rule-conditions.ts`, `ISurfaceTextRewrite`, `ISurfaceRuleAlternative`; rule fields `causeRewrites`, `alternatives`, `hasNumberedTwin`, `hasEqualVariantCount`; context field `generatedPaths` | 223d | — |
| Functions | `isPassedThrough`, `isSameOnceRewritten`, `hasNumberedTwin`, `countUnionMembers`, `hasEqualVariantCount`, `listExportedPaths`, `listExcusedMethods`, `PageFieldService.isFieldNullable`, `MethodTypeDeclarationService.buildModeDeclarations`, `TypeDeclarationService.buildModeInterface`, `addModeAliases` (now exported from `streaming-method.constant.ts`) | 223d | — |
| Constants | `pathReading`, `numberedNames`, `streamEventModel`, `configResponseNames` | 223d | — |
| Page | `m3-parity-report-v1.md` | 223d | — |

## Features (tasks 231 to 236)

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| JSON | `patch`, with fields `operations`, `kind`, `keyPath`, `value`; result schema version 2 (OM-5) | 231 | — |
| Enum, interfaces | `FixOperationKind` (`set`, `remove`); `IFixPatch`, `IFixOperation`, `IEmptyMapping` | 231 | — |
| Services | `YamlEditService` (`setIn`, `removeIn`); `ConfigFixPatchService.applyFixPatch` | 231 | — |
| Test, criterion | `fix-patch.acceptance.spec.ts`; F4 "Acceptance 6" | 231 | — |
| Owner label | `F14 (phase 2)` (existing format; nothing new) | 232 | — |
| Service, types | `ResponsePropertyService` (`hasResponseProperty`, `resolveResponseProperty`, `reportUnknownDocsProperties`, `describeUnknownProperty`); `IResponsePropertyNames`, `IMethodDocsConfig`, `IMethodModel.docsResponseProperty` | 233 | — |
| Constants | `configAttributeDefaults`, `defaultStreamName` | 233 | — |
| Tests, fixture | `f3-acceptance-1-output`; `sdk-edition-package-manager.acceptance.spec.ts`; `response-kind-guard.yaml` | 234 | — |
| Wiki wording | The new F13 Note: "`x-stainless-pagination-property.<key>` is honoured in a pagination scheme's request and response fragments only, where Stainless documents it; on a spec schema it is ignored (F13: config placement only, a spec-schema overlay is phase 2)." | 234 | — |
| Constants | `maxRedactionDepth` (8, OM-3), `redactNested`, `encodedNamePattern` | 236 | — |

## Sign-off records (task 241)

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| Wiki | `m3-names-to-confirm-v1.md`, `m3-parity-report-v1.md`, section "8. M3 proof" on the M3 design page | 241 | `m3-proof-v1.md` as its own page |
| Decisions | D87 to D96 (drafts) | 241 | — |

Tasks 215, 235 and 240 and the F20 flake fix (OM-8) proposed no new names.

## Status

Awaiting the user. Confirm all as listed, or name the ones to change; the controller records the outcome here as
"Confirmed" with the date, as on the [M2c page](m2c-names-to-confirm-v1.md).
