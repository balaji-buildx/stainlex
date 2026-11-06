---
title: M1a names to confirm (v1) — every name the M1a model plan proposed
version: 1
status: awaiting review 2026-11-02
milestone: M1a
---

# M1a names to confirm (v1)

**Stainlex** is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Its names are suggest-and-confirm
([naming conventions](../conventions/naming-conventions-v1.md)). This page lists every name the
[M1a model plan](m1a-model-plan-v1.md) proposed, so the user can confirm them in one pass with the
[`ISdkModel` review](sdk-model-review-v1.md), before M1b. Rulings M*n* are in
`.superpowers/sdd/m1a-model-plan-v1/progress.md`, and "task *N*" is that plan's task report in the
same folder.

Names are suggest-and-confirm. The list below is every name the M1a model plan proposed: the plan's
own table first, then each task report's additions. Confirmed names move to the decision log.

## From the plan (task 24 brief)

| Kind | Proposed | For |
|---|---|---|
| Diagnostic | `OAS/ExtensionShapeInvalid` [W]; `OAS/ExtensionOverriddenByConfig` [N] | a wrong extension shape with no owner code (T14); config beats an extension with no documented code (T20) |
| Diagnostic | `Schema/NormalizerV1Difference` [W]; `Config/NormalizerV2Unverified` [W] | D42; D34 (T17); approved by the user, ruling M38 |
| Diagnostic | `Resource/SharedHasMethod` [E]; `Method/AliasTargetInvalid` [E] | a method under `$shared`; an alias to a non-HTTP method or another resource (T18) |
| Diagnostic | `Unsupported/NotYetWritten` [E] | every unwritable shape, with `target` (T23); alternative: one code per shape |
| Diagnostic | `Method/RequestBodyWithoutContent` [E]; `Response/OnlyDefaultResponse` [E]; `ReadmeExample/EndpointNotConfigured` [E]; `Unsupported/ConstantNotEmitted` [N] | silent drops; replaces `invalidReadmeExample`; reserved, as no shipped target lacks `constants.package` (T23) |
| CLI and schema | `schema [--result]`; `spec --transformed`; `workspace init [--spec]… [--config] [--output-path <target>=<dir>]…` (never overwrites); `workspace status`; `lint --watch` (200 ms, no stage cache, pretty only); `cliResultSchemaVersion` = 1 in `apps/cli/src/schemas/cli-result.schema.ts`, report keys `schemaVersion`, `isFailing` | T21, T22 |
| Code | `ExtensionScanService`, `ExtensionPlacement`, `honouredExtensions`, `UnionModelService`, `EnumModelService`, `NormalizerService`, `NormalizerDifferenceKind`, `ResourceTreeService`, `SpecBindingService`, `LintWatchService`, `IFileWatcher`, `NodeFileWatcher`, `WorkspaceFileWriterService`, `WorkspaceFileExistsException`, `UnwritableShapeFinderService`, `IUnwritableShape`, `UnwritableShapeKind`; every new model field ([`ISdkModel` review §1](sdk-model-review-v1.md#1-every-field)) | T14–T24 |

**New, from ruling M45:** a stainlex-only code for a key that can never apply to its variant, in place
of `Config/NotYetHonoured`. Options: `Config/KeyNotApplicable` [E] (recommended: says what is wrong)
or `Config/InapplicableKey` [E].

## Task 14: the extension catalogue

- `SpecReachabilityService`; `KeyOwnershipRegistryService.findNearestName`;
  `UnhonouredKeyReportService.resolveExtensionTier`.
- `IExtensionDefinition.shape`, the `ExtensionShape` enum and `extensionShapeRules` constant.
- `IExtensionScanTargets` and the field `ISdkModelSource.extensionScanTargets` (renamed from
  `extensionScanContext`), `IExtensionScanContext.writtenEndpoints` and `writtenModelReferences`.
- `IExtensionFinding`, the `SpecNodeKind` enum and the `specNodeChildren` constant. None of the four
  is a plan name.

## Task 15: unions, enums and type references

- Services: `ObjectModelService`, `SchemaDiagnosticService` (ruling M6).
- Interfaces: `ISchemaTypeBuilder`, `ISchemaWalk`, `ISchemaFinding`, `ITypeReferenceParts`,
  `IUnionVariantSource`, `IAmbiguousKeyPlacement`.
- Constants: `ambiguousKeyPlacements`, `primitiveKindBySchemaType`, `schemaTypingKeys`.
- Fields: `isHonoured`, `isVariantTitleFirst`, `reportedSchemaFindings`,
  `IModelDefinition.additionalProperties`, `composedModels`, `unmergedTypes`, `nonObjectType`,
  `IObjectTypeReference.unmergedTypes`, `ISdkModelSource.editions`.
- Methods: `ObjectModelService.buildSiblingUnion`, `TypeReferenceService.isPureUnion`.

## Task 16: models and names

- Services: `ModelDeclarationService`, `ModelAttributeService`, `MethodTypeNamingService`,
  `ModelExtensionService`, `NestedTypeNamingService` (ruling M26).
- Enum and interfaces: `HonouredExtensionScope`, `IHonouredExtension`, `IModelDeclarationContext`,
  `IModelDeclarationParts`, `IModelDeclarationSource`, `IMethodMappingParts`, `ILocatedMethod`,
  `INestedNamingScope`, `INestedTypeNameModel`, `IWriterGlobalTypeNames`.
- Config and openapi: `ICasingConfig`, `ICustomCasingConfig`, `IConstantsConfig`,
  `IOpenApiModelExtension`.
- Constants: `modelExtensionKeyRules`, `writerGlobalTypeNames`, `typeNamespace`.
- TypeScript: `NestedTypeDeclarationService`, `ITypeMemberWriter`, `INestedTypeDeclaration`.
- Fields: `IObjectTypeReference.nestedName`, `IMethodModel.responseTypeName`, `ISdkModel.casing`, `ISdkModel.packageConstants`, the
  schema context's `modelNamesByShape`, `ownModelPointer` and `casing`, the build context's
  `declaredModelNames` and `claimedTypeNames`.
- Spec support: `sdk-model-build.spec-support.ts`.

## Task 17: the normalizers

- Services: `NormalizerService`, `EditionSwitchDiagnosticService`, `PrimitiveModelService` (ruling
  M36).
- Interfaces: `ISharedTypeRegistry`, `ISharedTypeSource`, `INormalizerParts`,
  `INormalizerFindingWording`, `IEditionSwitchCaveat`, `IEditionSwitchFindingContext`.
- Fields and methods: `ISchemaContext.sharedTypes`, `IEditionSwitchDefinition.caveat`,
  `ReferenceResolverService.lookUp` (now public).
- Rename to consider: `EditionService.reportUnhonouredSwitches`, which now also reports the V2 caveat.

## Task 18: the resource tree

- sdk-model: `ResourceTreeService`, `MethodBindingService` (`bindMethod`), `TargetAttributeService`
  (`listTargets`, `readSkip`, `readOnly`, `resolveExcludedTargets`, `resolveDeprecation`),
  `IResourceScope` (`droppedMethodNames`), `IResourceTree`, `ITargetMessageModel`,
  `nodeTargetSynonyms`, `EndpointAccountingService.resolveEndpoint`,
  `ResourceTreeService.refuseUnappliedKeys` and `unappliedKeysByReservedName`,
  `ResourceMappingService.reportIgnoredKey`.
- TypeScript: `ResourceLayoutService` (`listPathClaims`, `findPathOwner`), `ResourceIndexFileService`,
  `ResourceTypeDeclarationService` (`listDeclaringMethods`), `IResourceLocation`,
  `IEndpointTestScope`, `IFilePathClaim`, `clientMemberNames`, `topLevelFilePath`,
  `constants/resource-file-paths.constant.ts`, `ResourceMethodService.buildDocComment`,
  `ResourceFileService.buildTopLevelFile` and `buildClientMethodImports`,
  `typescript-compile.spec-support.ts`.
- Model fields: `IResourceModel.description`, `excludedTargets`, `deprecation`, `isCustom`;
  `IMethodModel.aliasOf`, `excludedTargets`, `deprecation`, `isDocumented`; `IClientModel.methods`;
  `IDeprecationModel`.

## Task 19: parameters and envelopes

- `IMethodBindingSource`, `IMethodParameters`, `IResponseEnvelopeOutcome`, `IEnvelopePart`.
- `ResponseEnvelopeService` (`buildResponseType`), `EndpointAccountingService.reportUnspecified`.
- `MethodParameterService`'s `applyPositionalNames`, `buildWholeBodyParameter`, `findJsonBodySchema`.
- `IMethodModel.isResponseEnvelopePropertyRequired`, `TypeReferenceService.isObjectSchema`,
  `TypeDeclarationService.isRequiredInSignature`.
- The spec file `parameters-and-envelopes.acceptance.spec.ts`.

## Task 20: config versus spec

- Services: `MethodExtensionService`, `CarriedExtensionService`, `PropertyExtensionService`,
  `ExtensionValueService`.
- Module helpers: `createModelParts`, `createSpecBindingParts`.
- Interfaces: `IMethodDeclaration`, `IMethodExtensionValue`, `IExtensionChoiceRule`,
  `INamingOverrideModel`, `ISecuritySchemeConfig`, `ISecuritySchemeAuthConfig`,
  `IExtensionWalk.parameterSchemaReferences` and `overriddenPointers`.
- Enums and constants: `HonouredExtensionScope.requestMediaType` and
  `declaredModelSchemaOrOperation`, `ExtensionShape.objectOrArray`, `methodExtensionKeyRules`,
  `boundMethodKeys`, the shared rules `stringRule`, `booleanRule`, `languageListRule`,
  `deprecatedRule`, `skipRule`, `annotationPointer`, `paginationPurposes`.
- Fields: `IConstantTypeReference.isNominal`, `IParameterModel.paginationPurpose`,
  `IModelDefinition.namingOverrides`, `IMethodModel.namingOverrides`,
  `ISdkModelBuildContext.specMethodDeclarations`.
- Methods: `ReferenceResolverService.toSchema`, `TypeReferenceService.findSchema`,
  `PropertyExtensionService.readParameterExtensions`, `applyParameterEmptyObject` and
  `reportUncarriedTerraform`, `SpecBindingService.reportUnappliedConfigAuth`,
  `MethodExtensionService.reportUnreadKeys`, `TargetAttributeService.readText`, `readTextList` and
  `readDeprecated`.

## Task 21: the CLI result, `schema` and `spec --transformed`

- `WorkspaceRelativePathService` (alternatives `ReportedPathService`, `RootRelativePathService`), with
  `createStartScope`, `createWorkspaceScope`, `applyRelativePaths`; `IRelativePathScope`.
- `ICommandRun` (alternative `ICommandContext`), `ISchemaCommandOptions`, `cliResultSchema`.
- `BuildOutcomeService` (`toOutcome`, `toStoppedOutcome`, `toSpecOutcome`, `finaliseDiagnostics`),
  `noTargetsOutcome`, `IBuildRun.pathScope`.
- `DomainException.reportedPaths`, with constructor arguments `problemPaths` and `reasonPaths`.
- `CommandRegistrationService.register`, `DiagnosticsReporterService.reportSpecOutcome` and
  `reportSchema`, `BuildService.discoverWorkspace` and `createRun`.

## Task 22: `workspace init|status` and `lint --watch`

- Exceptions: `TooManyWorkspaceSpecsException` (`tooManyWorkspaceSpecs`),
  `WorkspaceFileWriteFailedException` (`workspaceFileWriteFailed`).
- Services: `WorkspaceService`, `BuildInputService` (`recordWorkspace`, `toLintWithInputs`).
- Interfaces: `ILintWithInputs` (`inputPaths`, `areInputPathsComplete`), `ILintWatchSession`
  (`changeCount`, `restartWait`), `IWorkspaceStatusReport`, `ILintCommandOptions`,
  `IWorkspaceInitCommandOptions`, `ISpecLoadScope`, `IRelativeWorkspace`, `IWorkspaceStatus`,
  `ILintWatchParts`, `IActiveWatch`, `INodeWatchApi`, `IDirectoryWatch`, `IPathStats`,
  `IDirectoryWatchTarget` (`names`, `holdsExistingPath`).
- Schemas and constants: `workspaceStatusSchema`, `diagnosticSchema`, `nullValueSchema`,
  `noHardLinkCodes`, `accessDeniedCodes`.
- Members: `ISpecLoadRequest.readPaths`, `IFileWatcher.watch`'s `onError`, `watchLint`'s fourth
  parameter `onFault` (ruling M64), `ICommandRun.interruptSignal`,
  `DiagnosticsReporterService.reportWorkspace`, `BuildService.lintCollectingInputs`,
  `WorkspaceDiscoveryService.findFallbackSpecPath`, `assertOutputPathsApart`, `listCandidatePaths` and
  `toPosixPath`, `WorkspaceFileReaderService.listSearchedDirectories`,
  `WorkspaceRelativePathService.toRelativeWorkspace`, `WorkspaceFileWriterService`'s `linkFile`
  parameter, the core module helper `createWorkspaceAndWatchMethods`, the spec support
  `uncalledWorkspaceMethods`.

## Task 23: no silent gaps

- The 32 `UnwritableShapeKind` members (alternative: fewer, coarser kinds), with
  `UnwritableShapeKind.unresolvedReference` and `UnmodelledShapeKind.unresolvedReference`.
- sdk-model: `EndpointShapeService` (`resolveParts`, `reportSpecShapes`), `ReadmeExampleService`
  (`resolveReadmeExamples`), `IEndpointBody` (`key`, `content`, `mediaType`, `isJson`, `jsonSchema`,
  `schemaLocation`, `isRequired`, `specPointer`), `IResolvedSpecNode<TNode>`,
  `IReadmeExampleTarget`, `IEndpoint` (`specPointer`, `parameters`, `requestBody`,
  `successResponse`, `unresolvedReferences`), `IEndpointResolution`.
- TypeScript: `ClientShapeService`, `MethodShapeService`, `TypeShapeService`, `ITypeShapeLister`, the
  listers `listMethodShapes`, `listClientShapes`, `listLayoutShapes`, `listTypeShapes`,
  `listObjectShapes`, `listNestedShapes`, `listExcludedModelShapes`; `isInterfaceResponse`,
  `toParamsProperties`, `toUnwritableShape`, `MethodShapeFactory`, `IUnwritableShapeFinderParts`,
  `createUnwritableShapeFinderService`, the `paramsArgumentByLocation` constant file.
- writer-kit and core: `IUnwritableShape.configKeyPath`, `ISecuritySchemeModel.specPointer`,
  `TargetBuildService.reportUnwritableShapes`, `ITargetBuildInputs.blockedTargets`.

## Task 24: this review and the M1a end-to-end test

- `test/e2e/e2e-support.ts` (the shared end-to-end helpers) with `resolveSuiteScratchRoot`,
  `copyFixture`, `runCli`, `runBin`, `runTool`, `runGeneratedTests` and `IGeneratedTestRun`.
- The fixture config `test/fixtures/acme/m1/stainless.buildable.yml`.
- The CLI line for a target not written: "Did not write typescript: it has a shape it cannot write
  yet (Unsupported/NotYetWritten) or a failed lint or test step, so its output path is unchanged."

---

## Sign-off

**Confirmed (2026-11-06).** The user accepted every name on this page as listed ([D59](../../06-decisions/decision-log-phase-1.md)). Names renamed later in M1b went through their own confirmation on the [M1b names page](m1b-names-to-confirm-v1.md).

## Related

- [`ISdkModel` review v1](sdk-model-review-v1.md) · [M1a model plan v1](m1a-model-plan-v1.md)
- [Phase 1 plan v1](../phase-1-plan-v1.md) §10, the phase 1 names confirmed in
  [D25](../../06-decisions/decision-log-phase-1.md)
