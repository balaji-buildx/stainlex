---
title: Phase 2 names to confirm (v1) — every proposed name still awaiting the user
version: 1
status: compiled 2026-11-14 from the SDD ledgers and task reports, refreshed 2026-11-14 against integration tip `d7b73108` (and `3908c972` for task 625); awaiting review
milestone: M4–M7
---

# Phase 2 names to confirm (v1)

**Stainlex** is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Its names are suggest-and-confirm
([naming conventions](../conventions/naming-conventions-v1.md)). This page lists the names the phase 2 task
reports proposed and nobody has confirmed, so the user can settle them in one pass, as for
[M1a](../phase-1/m1a-names-to-confirm-v1.md). "Task *N*" is that task's report under
`.superpowers/sdd/<plan>/`.

**Scope and rules of the list.**

- Names in the [D103 item 9](../../06-decisions/decision-log-phase-2.md) approval (`IToolchain`, `ToolchainKind`,
  `ILanguageProfile`, `Toolchain/NotFound`, `reference-sdks-v1.md`, the two seed tools, `check:matrix`,
  `test/reference/`) are confirmed and left out.
- Names a later task removed or renamed are left out; only the live name appears.
- A task not yet on the integration tip keeps its proposed names, taken from its report and lane commit: 421 (`p2-lane-b`), 424 (merge held on the 404 seeds), 436 (`p2-lane-m`), 437 (`p2-lane-e`), 438 (`p2-lane-a`), the executable flag (`p2-lane-k`) and 585 (not created). They are checked again when the task merges.
- One row is one name or one tightly related family. Private helpers inside one file are one row per task, because
  the user is not asked to rename a private helper by itself; the task report has each helper.
- Test-only spec files and fixtures are left out unless a report asked for confirmation of them.
- "Alt." is the alternative the report offered, or "none" when it offered none.
- Diagnostic codes are in [their own section](#diagnostic-and-error-codes) because users see them.
- Confirmed names move to the decision log, as on the M1a page.

## M4 (names still open from the evidence and seams plans)

| Name | Kind | Task | Alt. | Purpose |
|---|---|---|---|---|
| `reference-fetcher.ts`, `fetch-reference.ts`, `pnpm reference:fetch` | file, script | 302 | none | The pinned-fixture fetch tool and its command |
| `IReferenceFixture`, `ReferenceHashMismatchException`, `fetchPinnedFile`, `fetchFixture`, `pinSourceFiles`, `downloadBytes`, `isReferenceFixture` | interface, class, methods | 302 | none | Fixture pinning and the hash check |
| `ExternalToolchainKind`, `IExternalToolchain`, `externalToolchains` | type, interface, constant | 313 | none | Toolchains found on the host rather than built |
| `resolveRunExecutable`, `conformance-runner.toolchain.spec.ts` | method, file | 315 | none | Pick the executable a conformance run launches |
| `IWrittenResource` | interface | 316 | `IResourcePlacement`, `IResourceFileLocation` | A resource a target writes, and where |
| `TypeScriptLanguageProfile` (`typescript.language-profile.ts`) | class, file | 316 | none | The TypeScript profile, matching `TypeScriptConformanceDriver` |
| `toMemberName`, `toArgumentName`, `toClientOptionName` | methods | 316 | one `toIdentifierName` | Casing split by role, since Go and Python differ by role |
| `toTypeName` | method | 316 | `toClassName` | Replaces `toPascalCase` |
| `toScalarLiteral` | method | 316, 317 | `renderLiteral`, `toLiteral` | Scalar literal rendering without clashing with the README service |
| `clientMethodsFilePath` | profile member | 316 | `topLevelFilePath` | Name the value, not the TypeScript file; the comment marker is no longer a profile member |
| `isStreamedResponseKind`, `findResponseBodyTypeName` | methods | 316 | `isStreamedResponse`, `resolveBodyTypeName` | Profile queries on a response |
| `buildCommentBlock`, `buildSourceFileHeader` | functions (writer-kit) | 316 | none | The shared file-header builder; it replaced the profile method `buildFileHeaderBlock`, and `buildCommentBlock` was the alternative offered |
| `createTypeScriptWriter`, `src/test-support/` | function, folder | 318 | none | Test-only entry that artefacts specs may import |
| `IConfiguredTargetModel`, `IGoOptionsModel`, `licenseClassifier` | interfaces, field | 320 | none | A sibling base without `packageName`; Go option types; the Python licence option |
| `ITargetWriter.buildCheckConfigFiles` | method | 319 | `listCheckConfigFiles`, `buildCheckOnlyConfigs` | Writer hook for check-only config files |
| `ITargetWriter.readmeCheckCommand` | method | 319 | `readmeTypeCheckCommand` | Command that checks the README; `null` means not checked |
| `requirePackageName` (writer-kit `target-package.constant.ts`) | function | 319 | home in sdk-model | Guard that a target has a package name |
| `IWriterArtefacts`, `writerArtefacts` | interface, constant | 319 | `ITargetArtefacts`, `IWriterWithArtefacts` | A writer paired with its artefacts |
| `nodeMigrationTarget` | constant | 319 | `migrationGuideTarget` | The config fact the migration guide uses |
| `test-support-folder-note-v1.md` | wiki file | 319 | `code-conventions-v2.md` | One-row note on the test-support folder |
| `RuffFormatter`, `FormatterFailedException`, `ruffSettings`, `importSortRuleCode`, `IRuff*Settings` | class, exception, constants | 325 | none | The Python formatter and its settings |
| `createPythonModule`, `IPythonModule`, `IPythonWriterParts`, `PythonWriter`, `PythonLanguageProfile`, `PythonConformanceDriver` | Python target core | 325 | none | The Python target skeleton, mirroring the TypeScript one |
| `PythonLayoutService`, `IScopeRule`, `IShapeSubject`, `IMethodScopeContext` | services, interfaces | 325 | none | What the Python skeleton writes and refuses |
| `UnwritableShapeKind.outsideSkeleton`, `pythonSkeletonOwner`, `isWritablePythonName`, `toModuleName`, `findScalarAnnotation` | enum member, constant, functions | 325 | none | Skeleton scope and naming helpers |
| `initialSdkVersion`, `codeFenceLanguage`, `renderClientConstruction`, `renderEnvironmentRead`, `renderParamsObject`, `renderIteration`, `IRenderedArgument` | writer-kit helpers | 325 | none | Shared README and example rendering |
| `createTargetModules`, `ITargetModules` | function, interface | 325 | none | Core wiring of the target modules |
| `@stainlex/target-go`, `TargetReleaseState` (`shipped`, `preview`) | package, type | 326 | none | The Go package; which targets are shipped or preview |
| `ToolchainKind.builtBinary`, `UnresolvableToolchainException` | enum member, exception | 326 | none | Toolchain built from source; its failure |
| `ScenarioSelectionService` | service | 326 | none | Picks scenarios per target |
| `goSdkDirectoryName` (`sdk-go`), `// stainlex:slot <name>`, `stainlex.invalid/runtime`, `stainlexsdk`, `StainlexClient` | constant, marker, placeholders | 326 | none | Go skeleton directory, slot marker and placeholders |
| `pnpm check:toolchains` | command | 327 | `pnpm toolchains` | Probe the host toolchains |
| `STAINLEX_MATRIX_GO` | env var | 327 | none | Pick the Go matrix leg; follows `STAINLEX_MATRIX_NODE<major>`. The Python pair is replaced by task 426's row |
| `tools/check-toolchains.mjs`, `tools/check-matrix.mjs`, `matrixLegs`, `IToolchainProbes`, `IMatrixLeg`, `IMatrixOutcome`, `IResolvedToolchain` | files, constant, interfaces | 327 | none | Toolchain and matrix checks |
| `go-build-limit.mts`, `goColdBuildTimeoutMs`, `trySpawnChild`, `toExitedLaunch`, `resolveRunEnvironment` | file, constant, methods | 327 | none | Go cold-build timeout; child-process launch outcome |

## M5 Python (plan tasks 400–439)

| Name | Kind | Task | Alt. | Purpose |
|---|---|---|---|---|
| `ConformanceFixtureService`, `TargetExceptionService` | services | 401 | none | Fixture loading; per-target scenario exceptions |
| `ScenarioOutcomeKind`, `TargetExceptionKind`, `ITargetException`, `ILoadedScenario.fixtureEditions` | enums, interfaces, field | 401 | none | Outcome and exception vocabulary for the conformance runner |
| `scenarioVerdicts` (words `DIVERGENCE`, `NOT-APPLICABLE`, `NOT-WRITTEN`, `EXCEPTED`) | constant, strings | 401 | none | The verdict words the report prints |
| `isFixtureSkipped`, `isRefusalExpected`, `toExceptedResult`, `failStaleException`, `findTargetException` | methods | 401 | none | Apply an exception to a scenario result |
| `IConformanceReport.exceptedRows`, `IPreparedFixtures`, `coveringScenarioOutcomes`, `compileOutputLimitChars` | field, interface, constants | 401 | none | Report and limit plumbing |
| `listExceptedRows`, `assertFixturesIsolated` | methods | 401 | none | Exceptions listing; fixture isolation guard |
| `IToolEnvironmentVariable`, `IConformanceBuildVariant`, `targetOptions` | interfaces, field | 402 | none | Build variants and tool environment of a conformance run |
| `singleConformanceRunVariants`, `singleConformanceBuildVariants`, `IBuildVariantRun`, `IScenarioVariantRun`, `IFixturePreparation` | constants, interfaces | 402 | none | Variants of a run |
| `toToolEnvironment`, `assertVariantsNamed`, `assertVariantBuilt`, `isShadowing`, `writeFixtureSources`, `fixtureConfigName`, `stainlessWorkspaceFileName`, staging folder `source/` | methods, constants | 402 | none | Fixture staging helpers; Go's one build variant is named `default`, not `v1` |
| `pythonRuntimeProvenance`, `STAINLEX_ENV_PREFIX`, `readRuntimeFiles(packageName, environmentVariablePrefix)` | constants, function | 405 | none | Python runtime provenance and package-name substitution |
| `RuntimeAdmissionClause`, `IRuntimeProvenanceEntry` (moved to writer-kit) | type, interface | 405 | none | Shared with Go; names unchanged, new package |
| `renderConnectionLimits` | method | 406 | none | Package-file connection limits (`DEFAULT_CONNECTION_LIMITS`) |
| `RuntimeTemplateService`, `StreamingHandlerRenderService`, `RuntimeTemplateSlot` | services, enum | 407 | none | Slotted Python runtime templates and streaming handlers |
| `RuntimeTemplateSlotFault`, `RuntimeTemplateSlotException`, `IRuntimeSlotFill`, `IRuntimeTemplateFiles`, `banneredTemplateNames` | exception, interfaces, constant | 407 | none | Slot fill errors and the bannered/slotted split |
| `readJsonLinesFiles`, `isJsonLinesMethod`, `hasJsonLinesMethod` | methods | 407 | none | JSON Lines runtime selection |
| `PythonNamingService`, `toAsyncResourceClassName`, `findNameNote` | service, methods | 408 | none | Python naming and its Name Notes (the finding is an `ITargetWarning`) |
| `PythonTypeSide` (`model`, `params`; `argument` in 410) | enum | 409, 410 | none | Which side of a type is being written |
| `PythonAnnotationService`, `PythonClassService`, `TypesModuleService`, `ITypesFileParts` | services, interface | 409 | none | Annotations, classes and the types module |
| `IPythonModuleBody`, `IPythonModuleSource`, `IPythonCodeBlock`, `mapModelsByName` | interfaces, method | 409 | none | Module body shapes; model ordering |
| `toParamTypeName`, `toStreamingSplitNames`, `toNestedTypeName` | methods | 409 | none | Param and nested type naming |
| `ResourceMethodService`, `ResourceMethodPartsService`, `ResourceStreamPartsService`, `ResourceWrapperService` | services | 410 | none | Resource method, stream and wrapper rendering |
| `IResourceClassNames`, `toResourceClassNames`, `IResourceMethodParts`, `IResourceStreamParts`, `IResourceStreamSource`, `IResourceMethodContext`, `IPythonArgument`, `IResourceFileParts`, `IPythonScopeParts` | interfaces, function | 410 | none | Resource file shapes |
| `requireWrittenPurposes` | method | 412 | none | Guard that every page purpose is written |
| `IClientFlavour`, `IClientFileParts`, `syncClientFlavour`, `asyncClientFlavour` | interfaces, constants | 411 | none | Sync and async client generation |
| `ClientConstructorService`, `ClientCopyService`, `ClientEnvironmentService` | services | 411 | none | Client constructor, copy and environments |
| `PaginationSchemeService`, `PaginationFileService`, `IPythonPageScheme`, `IPythonPageCursor`, `IPageKindPurposes` | services, interfaces | 412 | none | Page classes; names derive via `toTypeName` (`SyncCursorIDPage`, item protocol `CursorIDPageItem`) |
| `UploadBodyService`, `IUploadBodyParts`, `IUploadBodySource`, `IBodyResponseParts`, `IMethodBodySource`, `IResourceWrapperMethod`, `IWrapperKind`, `wrapperKinds` | service, interfaces, constant | 413 | none | Upload bodies and wrapper kinds |
| `ClientAuthService`, `ClientSecurityService`, `IClientServices`, `IClientAuthScheme`, `IAuthSchemeRefusal` | services, interfaces | 414 | none | Auth and per-endpoint security |
| `auth-scheme-shapes.constant.ts`, `schemeScopeRules`, `readOAuthFiles`, `runtime/oauth/_oauth.py` | files, constant, method | 414 | none | Auth scheme shapes and the OAuth runtime |
| `ClientHeadersService` | service | 415 | none | Custom, idempotency and omitted headers |
| `IStreamingLoopDialect`, `sseLoopDialect`, `jsonLinesLoopDialect`, `RuntimeTemplateSlot.jsonlLineHandlers` | interface, constants, slot | 415 | none | One streaming loop for SSE and JSON Lines |
| `hasIdempotencyHeader`, `hasIdempotencyKey`, `takesIdempotencyKey` | fields | 415 | none | Idempotency flags |
| `SensitiveValuesFilter`, `redaction_filter`, `register_credential_names`, `REDACTED_HEADER_NAMES`, `REDACTED_QUERY_NAMES` | Python runtime | 415 | none | Log redaction |
| `WebhookFileService`, `WebhookClassRenderService`, `WebhookScopeService`, `IWebhookClassSource`, `IWebhookScopeParts` | services, interfaces | 416 | none | Webhook class generation |
| `webhook-method.constant.ts`, `pythonPhase3Owner`, `webhookKeyOptionScopeRules`, `listWebhookResources` | file, constants, method | 416 | none | Webhook scope and phase 3 owner marker |
| `PythonUnwritableShapeFinder` | class | 417 | none | Finds shapes Python does not write |
| `UnwritableShapeKind.notYetWritten` | enum member | 417 | `unobservedShape` | Shape refused for lack of evidence |
| `ITargetWarning.severity`, `DiagnosticSeverity` re-export | field, type | 417 | none | Severity on target warnings |
| `unwritable-shape-rules.constant.ts`, `request-options.constant.ts` (`requestOptionNames`, `findShadowingParameter`) | files, constants | 417 | none | Replaces `skeleton-scope-rules.constant.ts`; request option names |
| `assertNoShadowingParameter`, `listNameNotes`, `listShadowingParameterErrors` | methods | 417 | none | Shadowing and Name Note listing |
| `PyprojectFileService`, `RepositoryToolingFileService`, `PythonVersionRangeService` | services | 419 | none | `pyproject.toml`, tooling files, Python version range |
| `observedPythonMinors`, `observedPythonPins`, the `*Lines` and `*Token` constants | constants | 419 | none | Observed-value tables for package files |
| `PythonScriptsService`, `ICiPackageManagerSteps`, `steadyPackage`, `steadyCommand` | service, interface, constants | 420 | none | The `scripts/` files and CI workflow |
| `PythonTestFileService`, `PythonMethodTestService`, `PythonTestValueService` | services | 421 | none | Generated Python SDK tests |
| `ISdkTestFiles`, `ITestFileParts`, `IMethodTestContext`, `IMethodTestScope`, `IPythonTestValueContext`, `IPytestRun` | interfaces | 421 | none | Test file shapes and one pytest run |
| `PythonTestValueTypeReader`, `createTestValueModule`, `ITestValueModule` (was `ITestValueDeriverSetup`), `IMethodTestContext.typeReader`, `IMethodTestContext.model`, `IPythonTestCall.leftOut`, `IPythonTestCall.blocking`, `PythonMethodTestService.listOmissionWarnings`, `PythonTestValueService.writeValue`, `test-value.module.ts` | class, function, interface, fields, methods, file | 474 | none | Python test values through the writer-kit deriver; `IPythonTestValueContext` is removed |
| `runtime/sdk-tests/`, `readTestFiles`, `runGeneratedPytest`, `createRuntimeParts`, `createResourceMethodPartsService` | folder, functions | 421 | none | The runtime tests folder and the helpers that load and run it |
| `__TEST_OPTION_CONSTANTS__`, `__TEST_OPTION_ARGUMENTS__` | template slots | 421 | none | Option constants and arguments in the generated tests |
| `ReadmeSectionKind` (writer-kit enum; adds `documentation`, `asyncUsage`, `usingTypes`, `nullOrMissing`, `httpResources`) | enum | 422, 423 | `httpAgent` to `httpClient` | README section vocabulary |
| `readmeSectionPlan`, `pythonReadmeSectionPlan`, `IReadmeSectionSource`, `ReadmeSectionBuilder`, `ReadmeSectionBuilders`, `IPythonCallVia` | constants, types | 422, 423 | none | Ordered README plan |
| `PythonReadmeIntroSectionService`, `PythonReadmeBehaviourSectionService`, `PythonReadmeAdvancedSectionService`, `PythonReadmeSnippetService`, `PythonApiMdLineService` | services | 422 | none | Python README and `api.md` |
| `hasApiMdTitle`, `nullLiteral`, `renderArrayLiteral`, `renderObjectLiteral`, `apiMdImportLineLimit`, `pythonReadmeTarget` | functions, constants | 422 | none | README helpers |
| `renderAsyncIteration`, `IApiMdMethodOwner`, `IRenderedArgument.comment`, `TypeScriptApiMdLineService.renderMethodLine`, `openingFence` | function, interface, fields | 423 | none | TypeScript side of the shared README plan |
| `IPythonConformanceMethodName`, `IPythonConformanceNameMap`, `webhookUnwrapArgumentNames`, `repositoryRoot` | interfaces, constant, parameter | 424 | none | Driver name maps |
| `driver_support.py`, `driver_sync.py` (with `DriverFault`, `PreparedCall`, `RecordingHandler`) | files, classes | 424 | none | The Python driver, split to stay under the cap |
| `IWebhookParameterNames`, `webhookParameterNames` | interface, constant | 424 | none | Webhook argument names declared once |
| `STAINLEX_PYTHON_VERSION`, `STAINLEX_PYDANTIC_MAJOR` (`pythonVersionVariable`, `pydanticMajorVariable`), `resolvePythonRuntimeLeg`, `PythonRuntimeLegInvalidException` (`pythonRuntimeLegInvalid`), `IPythonRuntimeLeg`, `defaultPythonRuntimeLeg`, `pydanticMajorRequirements` | env vars, constants, function, exception, interface | 426 | `STAINLEX_MATRIX_PYTHON`, `STAINLEX_MATRIX_PYDANTIC` (task 327's, unread since 424) | Pick the Python runtime leg the conformance driver and the process specs run on |
| `ResourcePagePartsService`, `findPageParts`, `findPageRefusal`, `IResourcePageParts` | service, methods, interface | 434 | none | Page parts of a paginated method |
| `IMethodShapeReaders` | interface | 434 | `IResourceMethodReaders` | The three shape readers a method service takes |
| `IPythonPageScheme.itemsPosition`, `.totalPageCountField`, `findTotalPageCountField` | fields, method | 434 | none | Page-number scheme support |
| `listPageArguments`, `toOptions`, `toCallee`, `isAwaited`, `renderFieldBody`, `renderPageNumberBody`, `pythonImports.asyncPaginator` | methods, constant | 434 | none | Paginated method rendering |
| `IResourceMethodContext.resourceHeaders`, `renderRequestDefaults`, `renderDefaultHeaders` | field, methods | 435 | none | Client-core request defaults; the last moved from `ClientFileService` |
| `pythonImports.isGiven`, `pythonImports.defaultTimeout` | constants | 435 | none | Imports for request defaults |
| `wiki/02-spec/f22-python-client-core.md` | wiki file | 435 | none | F22 client-core detail page |
| `findResponseAliasName` (`constants/method-responses.constant.ts`), `PythonLayoutService.toMethodResponseModulePath`, `ModelFileService.buildResponseModules`, `.buildResponseModule`, `ResourceMethodPartsService.toModelResponse` | function, methods | 436 | none | Response alias modules for a list or map response |
| `isAliasedListItem`, `PythonModelShapeFinder.listResponseAliasModuleNames`, `.isTakenByResponseAlias`, the refusal reason `a module name a response alias has` | private functions, reason | 436 | none | Which list responses become aliases; the module-name collision refusal |
| `wiki/02-spec/f22-python-responses.md` | wiki file | 436 | none | F22 responses detail page |
| `ResourceStreamPartsService.findJsonLinesResponse`, `.findJsonLinesRefusal`, `.hasLineRules`, module constant `switchlessRefusal` | methods, constant | 437 | none | JSON Lines method writing and its refusals |
| `IResourceMethodParts.isJsonLinesStream`, `IResourceMethodContext.streamingHandlers`, `IMethodScopeContext.streamingHandlers`, `pythonImports.jsonlDecoder`, `pythonImports.asyncJsonlDecoder` | fields, constants | 437 | none | JSON Lines stream flag, handler plumbing and decoder imports |
| `ClientAuthService.mapSharedHeaders`, `ClientSecurityService.renderOmissions`, `.renderSharedHeader` | methods | 438 | none | Shared auth headers and omissions |
| `withSecuredMethods`, `ISecuredMethod` (`test/i-secured-method.ts`), `wiki/02-spec/f22-python-auth-bodies.md` | test helper, interface, wiki file | 438 | none | Test helper for several security alternatives; F22 auth and bodies detail page |
| `ITargetException.runVariant`, `ITargetVariantNames`, `IVariantPair`, `IVariantClaim`, `IExceptionScope`, `variantsByTarget` | field, interfaces, parameter | 425 prep | none | A target exception can name one run variant |
| `pythonRawStreamingSlot`, `ReadmeExampleName`, `listReadmeExampleKeyTokens`, `findReadmeExampleConfig`, `IReadmePythonExampleRequestsConfig` | constant, type, functions, interface | raw-streaming key | none | The Python `raw_streaming_response` README example: key path and config lookup |
| `IClassifiedError`, `IClientSettingRefusalCheck`, `IFlowOptionNames`, `IModuleImportNames`, `IRefusalCheck`, `IResourceExportedNames`, `ISdkVariant`, `IStatusErrorClass`, `IStreamOverload`, `IWrapperProperty` | interfaces | type sweep | none | Named-field interfaces for the refusal tables and tuple types in the Python target |
| `IOutputFile.isExecutable`, `IFileSystem.makeExecutable`, `executableMode` | field, method, constant | executable flag | none | An output file can be executable (mode `0o755`), as the Python `scripts/*` are |
| `f20-target-contract-notes.md`, `f22-python-notes.md` | wiki files | wiki split | none | The F20 and F22 spec pages split under the line budget |
| `client-core-static`, `client-quiet-static`, `pagination-cursor`, `serialisation-plain`, `serialisation-plain-repeat-dots`, `streaming-jsonl`, `uploads-files`, `uploads-files-repeat` | conformance fixtures | 425 | none | Siblings of eight fixtures without the shapes Python refuses; the suffixes `-static`, `-cursor`, `-plain`, `-jsonl` and `-files` are the ones the ledger asks to confirm |
| `pnpm seed:pyright`, `STAINLEX_TOOLCHAIN_PYRIGHT`, `ToolchainKind.pyright` | script, env var, enum member | 427 | none | The pyright 1.1.399 toolchain, seeded offline from npm |
| `raise_on_error_property`, `event_error` (were `_raise_on_error_property`, `_event_error`) | Python runtime functions | 427 | keep the underscore and write each helper only in the file that calls it | The `_streaming.py` error helpers, public so pyright strict does not report them unused |
| `renderExceptionsImport`, `linkSdkIntoVenv`, `_stainlex_checked_sdk.pth`, `f22-python-typecheck.md` | method, test helper, file, wiki file | 427 | `_<package>.pth`, as hatchling names it | The client's `_exceptions` import; the development-mode install the type-check gate writes; the gate's notes |
| `renderFieldDocstring`, `renderClassDocstring`, `IPythonClassHeader`, `IObjectTypeReference.description` | functions, interface, field | 432 | none | Python model and params docstrings; an inline object's own description |
| `f22-python-m5a.md`, `m5a-proof-v1.md` | wiki files | 432, 433 | none | The F22 corrections after the M5a build; the M5a proof |

## M5 Go (plan tasks 440–472)

| Name | Kind | Task | Alt. | Purpose |
|---|---|---|---|---|
| `toEnumConstantName`, `toServiceConstructorName`, `goEnumValueInitialisms` | functions, constant | 442 | none | Go naming; the `json` initialism (`JSONContent` vs `JsonContent`) is open |
| `GoSourceRenderer`, `renderFile`, `renderStruct`, `renderValueBlock`, `GoValueKeyword` | class, methods, type | 441 | none | The gofmt-canonical renderer |
| `IGoSourceFile`, `IGoStructDeclaration`, `IGoStructFieldDeclaration`, `IGoValueBlock`, `IGoValueEntry` | interfaces | 441 | none | Renderer inputs |
| `blankLineBefore`, `description`, `comment`, `fillColumnWidths` | fields, method | 441 | none | Entry flags, doc and trailing comments, column alignment |
| `ModulePathService.resolveModulePath`, `requireModuleIdentity` | methods | 443 | none | Resolve the Go module path |
| `derivedModuleHost`, `productionRepoPattern`, `IGoTargetModel.productionRepo` | constants, field | 443 | none | Module host and production repo |
| `SurfaceSelectionService`, `selectSurface`, `resolveNamingContext`, `listUnwrittenSelectionShapes` | service, methods | 444 | none | Pick the v1 or v2 surface |
| `enableV2ContradictedByCodeStyle`, `EditionSwitch.goNullableMapItems`, `IGoConformanceDriverParts` | function, member, interface | 444 | none | Surface contradiction and edition switch |
| `runtimeLayerNames`, `goTestFileSuffix`, `IGoRuntimeFile`, `RuntimeFileInTwoLayersException` | constants, interface, exception | 445, 453 | none | Go runtime layers (now per surface) |
| `RuntimeAdmissionClause` values `a`, `b`, `c`, `contract`; `goRuntimeProvenance` (surface-keyed, citation key `L`) | enum values, constant | 445, 453 | none | Provenance of runtime files |
| `buildClientCoreSdkContext` | function | 445 | none | Test-model builder for client core |
| `goSurfaceTemplateSlots` and the three slot names (`surface-imports`, `query-encoding`, `surface-functions`) | constant, slots | 453 | none | Per-surface runtime template slots |
| Private Go runtime helpers of 445 and 453 (`sendResult`, `encodeBody`, `appendQuery`, `structDecoder`, `unionDecoder`, `planStructFields` and others) | private functions | 445, 453 | none | Unexported runtime helpers; the reports list each |
| `V1TypeService`, `V1StructService`, `V1UnionService`, `V1ResourceFileService` (files `v1-*.service.ts`) | services | 454 | none | The v1 surface writers |
| `IGoTypeContext`, `IGoV1Union`, `IGoV1SharedUnionType`, `IGoShapeFinderParts`, `IGoV1ResourceFileParts`, `GoV1ModelKind`, `goV1SharedUnionTypes` | interfaces, enum, constant | 454 | none | v1 type shapes |
| `V1TypeService` methods `toResponseType`, `toParamsFieldType`, `toInlineTypeName`, `toUnionName`, `toFieldName`, `toEnumConstantNames`, `resolveModelKind`, `listWrittenVariants`, `findModel`, `isWrittenResponseUnion`, `isWrittenParamUnion`, `isPrimitiveVariant` | methods | 454 | none | v1 type mapping |
| `renderModel`, `renderParams`, `renderEnum`, `listInlineUnions`, `renderUnion`, `renderModelMarker`, `buildSharedUnionFile`, `listFiles` | methods | 454 | none | v1 struct, union and file rendering |
| `go-output-observed-v1-4.md` | wiki file | 454 | none | Go v1 observed-output page |
| `GoServiceRenderer` (`go-service-renderer.service.ts`), `IGoSharedServices` | service, interface | 455 | none | The one service renderer for both surfaces; it replaced `V1ServiceFileService` (alternative `GoV1ServiceFileService`) |
| `renderService`, `listImports`, `toMethodResultType`, `findNameNote`, `listNameNotes`, `toPointerPrefix` | methods | 455 | none | v1 service rendering and Name Notes |
| `listResponseProperties`, `listRequestProperties`, `IGoV1EnumUse`, `IGoBehaviourWarningParts`, `test/go-tests/` | constants, interfaces, folder | 455 | none | v1 property lists; test support |
| `GoBehaviourWarningService` | service | 455 | `GoWarningService` | It now lists every `ITargetWarning` inspect raises, so the name may be too narrow |
| `listMethodNameCollisions`, `IGoMethodNameCollision` | function, interface | 455 | none | Refuse a method-name clash (`retrieve` and `get`) |
| `STAINLEX_MATRIX_GO_SURFACE` | env var | 465 | `STAINLEX_MATRIX_GO_STYLE` | Selects the Go v1 or v2 matrix leg |

## M5 TypeScript (plan tasks 490–520)

| Name | Kind | Task | Alt. | Purpose |
|---|---|---|---|---|
| `claimedTypeNamesByFamily` | constant | 491, 492 | none (the design's recommendation) | Type names claimed per resource family (ON-24) |
| `resolveTypeNameFamilies` | method | 491, 492 | none (the design's recommendation) | The families a method's type names are checked against |
| `ISharedTypeRegistry.typeNames` | field | 492 | `sharedTypeNames`, `names` | SDK-wide declared type names |
| `isInferredTypeNameTaken` | method | 492 | none | Is an inferred type name taken in its family |
| `multi-cause-signature` | parity rule id | 492 | none | Matches a signature row only when all causes are known (ON-28) |
| `fillResourceTemplate`, `IEndpointTestFileLayout`, `renderEndpointTestFile` | function, interface, function | 507 | none | Endpoint test file generation |
| `auth-shared-header` (fixture), `f11-shared-header` (scenario) | fixture, scenario | 508 | none | A header shared by security alternatives |
| `listSharedHeaderAlternativeShapes`, `listSecurityOperations`, `listWebSocketSecurityAlternatives`, `headerPlacementPrefix` | methods, constant | 508 | none | Shared-header alternatives |
| `CredentialReferenceService.toApiKeyHeaderName` | method | 509 | `resolveApiKeyHeaderName`, `toCredentialHeaderName` | Header name an API key is sent in |
| `headerNamePattern` (config; re-exported by sdk-model) | constant | 509 | `httpTokenPattern` | The one valid HTTP header-name check |

## M6 (tasks 530–599)

| Name | Kind | Task | Alt. | Purpose |
|---|---|---|---|---|
| `SurfaceSymbolKind` (`class`, `interface`, `typeAlias`, `enum`, `function`, `method`, `property`, `constant`, `variable`, `namespace`) | enum | 532 | none | Neutral surface symbol kinds; path separators `.` and `#` |
| `gitIdentityEnvironment` (`stainlex <stainlex@stainlex.invalid>`), `gitCommandTimeoutMs`, `gitOutputLimitChars`, `breakingChangeBaselineTag`, `releaseBranchRemote` | constants | 533 | none | Git service settings |
| `GitRepositoryService` parameters `repositoryPath`, `revision`, `targetDirectory` | parameters | 533 | none | Read-only git access |
| `SurfaceDeclarationKind`, `ISurfaceSignatureParameter`, `requireEntryModule` | type, interface, function | 534 | none | TypeScript reader shapes |
| `IKeyedPair` fields `base`, `head`; `IRenameCandidates`; `identifyDeclaration`; `listMemberOwners` | interfaces, functions | 535 | none | Surface diff pairing and rename detection |
| `IChangeSurfaces` | interface | 540 | none | Port that supplies the changed surfaces |
| `GitCommandService`, `ScratchWorktreeService`, `MergeChainService` (`integrate`, `listQueue`) | services | 558 | none | Git commands, scratch worktree, merge chain |
| `cherryPick`, `findNewestTrailerValue`, `listCommitsAfter`, `ICherryPickOutcome`, `IScratchWorktree`, `generatedCommitTrailerKey` | methods, interfaces, constant | 558 | none | Cherry-pick plumbing |
| `IntegrationChainService` | service | 564 | `MergeChainRunService`, `IntegratedBranchService` | Per-clone merge chain |
| `GitBranchService` | service | 564 | `BranchRefService` | Branch primitives the review needs |
| `IIntegrationBaseline`, `IConflictReviewState`, `IBranchTip`, `IIntegrationConflict`, `IBranchUpdate`, `IIntegrationChainRequest`, `IIntegrationChainParts` | interfaces | 564 | none | Chain and review state |
| `Stainlex-Conflicting-Path` | trailer | 564 | none | Records a conflicting path on a review commit |
| `ConflictReviewCloseService`, `ConflictReviewService.closing` | service, property | 564 | none | Closing a resolved review |
| `markChecked`, `close`, `fetchFastForward`, `assertOnlyPickedCommits`, `isOnRemote`, `openReview` | methods | 564 | none | Review lifecycle |
| `reviewPicksRef` (`refs/stainlex/review-picks`), `recordPick`, `requireNewestTip`, `findBaselineOf`, `assertReviewIntegrated`, `findRecords` | constant, methods | 564 | none | Record of picked review commits |
| `ConflictReviewMismatchReason` (`differentReviews`, `divergedTips`), `ICustomCodeInvariantRequest.isClosingReview`, `reportHeldBack` | enum, field, method | 564 | none | Mismatch reasons; closing invariant; held-back report |
| `userStateOverrides` | constant | 565 | none | The git config every command runs with (rerere and auto-gc off, ON-59) |
| `GithubGitHost`, `GithubApiClient`, `requestReviewers`, `requestOrNull`, `IGithubHostSettings` | classes, methods, interface | 568 | none | GitHub forge adapter |
| `ConfigBranchService` (`prepare`, `integrate`, `mergeIntoParent`), `ConfigBranchCopyService` (`copy`, `assertNotMerged`) | services | 569 | none | Config branch flow and the copy flow |
| `GitBranchService.commitSnapshot`, `.isLinearSince`, `.listTrailerValues`, `.isValidBranchName` | methods | 569 | `listKeyedLineValues` for `listTrailerValues` | Git plumbing for config branches |
| `MergeChainService.pickQueue`, `IQueuePickOutcome.base`, `.landed`, `ConfigBranchStep`, `IConfigBranchConflict`, `IConfigBranchTips` | method, fields, types | 569 | none | Queue pick outcome and config branch steps |
| `IConfigBranchRequest`, `IConfigBranchNames`, `ICommitTrailerValue` | interfaces | 569 | none | Config branch inputs |
| `Stainlex-Config-Branch-Commit` (value `<B> <commit>`) | trailer | 569 | none | Records the config branch commit a copy came from |
| `codegenBranchPrefix`, `integratedBranchPrefix`, `configBranchTrailerKey`, `configBranchCopyText` | constants | 569 | none | Branch prefixes, trailer key, copy subject |
| `isAbsentEverywhere`, `canFastForward`, `assertPickedWhole`, `CustomCodeInvariantService.subtract` (now public) | methods | 569 | none | Copy checks |
| `@stainlex/release` | package | 571 | none | Versions, changelog, release files |
| `ConventionalCommitService` (`parseMessage`, `listCommitsSince`), `VersionRulesService.resolveNextVersion`, `GitRepositoryService.readCommitMessage` | services, methods | 571 | none | Commit parsing and next version |
| `GitCommitReaderService`, `listCommitsIncludingMerged`, `observedChangelogCommitTypes` | service, method, constant | 571 | none | Commit reader and observed types |
| `IVersionRules.prereleaseType`, `.changelogCommitTypes`, `VersioningStrategy`, `VersionBump` | fields, types | 571 | none | Version rule model |
| `ReleaseJsonService`, `IReleaseFileFormat`, `IFindingTarget`, `ReleaseExtraFile`, `defaultReleaseFileFormat`, `withVersion`, `findVersion`, `ExtraFilesUpdaterService.update` | services, types, methods | 572 | none | Release files and extra-file version updates |
| `CommitMessageService.writeMessage`, `IBreakingChangeAcknowledgement`, `ICommitMessageSection` | service, interfaces | 574 | none | Commit messages with breaking-change footers |
| `ITargetPackageModel.registries`, `IRegistryPublishingModel` | field, interface | 579 | `publishing`, `IPackageRegistryModel` | Registries a package publishes to |
| `RegistryAuthMethod` (`oidc`, `token`), `npmRegistry`, `IDoctorCheck` | enum, constant, interface | 579 | none | Publish auth; `access-token` and `api-token` both map to `token` |
| `NpmRegistryPublisher`, `ITargetRegistryPublisher`, `createRegistryPublishers` | class, interface, function | 579 | none | npm publisher and registry |
| `observedCheckoutActionReference`, `pinnedCheckoutActionReference`, `observedSetupNodeActionReference`, `pinnedSetupNodeActionReference` (writer-kit), `buildNpmPublishScript`, `publishNpmVersion`, `npmTokenVariable` | constants, function | 579 | none | npm publish workflow pieces |
| `PypiRegistryPublisher`, `pypiRegistry`, `pypiPublishScript`, `pypiPublishUvVersion`, `pypiTokenVariable` | class, constants | 580 | none | PyPI publisher and registry |
| `EditionSwitch.pythonUv`, `ITargetEditionDefaults` (`isNullableMapItemsDefault`, `isPythonUvDefault`) | member, interface | 580 | none | uv edition switch |
| `IPypiPublishConfig`, `IPythonPublishConfig`, `pinnedSetupUvActionReference` | interfaces, constant | 580 | none | PyPI publish config |
| `ReleaseDoctorService`, `releaseDoctorWorkflowPath`, `releaseDoctorScriptPath`, `buildReleaseDoctorScript`, `toPypiPublishing` | service, constants, methods | 582 | none | The release doctor workflow and script |
| `hostedStainlessApiKeyInput`, `hostedStainlessRegistryName` | constants | 585 | none | Hosted-Stainless identifiers beside the live `hostedStainlessIdentifiers` (proposed, none created yet) |
| `ActionInputService`, `ActionMode`, `IActionInputs`, `IActionModeRunner`, `EnvService.resolveProcessEnvironment` | service, enum, interfaces, method | 585 | none | The action's inputs and modes (proposed, none created yet) |
| `GitlabReviewRequestHost` (`gitlab.review-request-host.ts`), `GitlabApiClient`, `IGitlab*` interfaces (`i-gitlab-*.ts`), `gitlab-api.constant.ts` (`gitlabApiBaseUrl`, `gitlabTokenEnvironmentVariable`, `gitlabNotesPageSize`) | classes, interfaces, file | 593 | none | The GitLab review-request adapter; the GitHub adapter is `GithubGitHost`, so the family differs |
| `.review-request-host.ts` | file suffix | 593 | none | New `check-file-placement` suffix and conventions row for `IReviewRequestHost` adapters |
| `ForgeReviewerNotFoundException` | exception | 593 | none | A requested reviewer is not on the forge (exit 2) |
| `TypeScriptMergeGrammar`, `TreeSitterMergeGrammar`, `.merge-grammar.ts`, `IDeclarationParse`, `IDeclarationShape`, `IShapedNode` | classes, file suffix, interfaces | 561 | none | The TypeScript grammar of the AST merge and the web-tree-sitter base |
| `ConflictResolutionService.createResolver`, `IConflictResolver` (`canResolve`, `resolve`), `IConflictedFile`, `IMergeGrammarSource`, `mergeGrammarSources` | service, interfaces, constant | 561 | `AstConflictResolverService` | The AST merge as the cherry-pick's resolver, and the grammar list |
| `GitConflictService` (`listUnmergedPaths`, `settle`), `ICherryPickRequest`, `IConflictedPick`, `IQueuePickOptions`, `ICherryPickOutcome.resolvedPaths`, `IQueuePickOutcome.resolvedPaths`, `ICherryPickOutcome.notes`, `IQueuePickOptions.resolution`, `IQueueConflictResolution` (`resolver`, `collector`), `IConflictResolution` (`mergedByPath`, `notes`), `MergeChainService.recordLanded` | service, interfaces, fields | 561 | none | Reading and staging a pick's unmerged files |
| `IGoMergeScope` (`checkout`, `target`, `notes`, `collector`), `ConflictResolutionService.mergeGoFiles` | interface, method | 561-Go | `IGoMergeContext` | The Go merge of one pick's Go files, and where its diagnostics go |
| `build --config-branch <name>`, `IBuildRequest.configBranch`, `IIntegrationClone.configBranch`, `IIntegrationParts.configBranchService`, `IWrittenTarget.committedBranch`, `IConfigBranchConflict.isMergeVetFailure`, `IntegrationService.integrateConfigBranch`, `ConfigBranchService.pickCodegenQueue` | CLI flag, fields, methods | 569-W | `--branch` | How `build --integrate` names the config branch it builds (stainlex-own, UNCONFIRMED), and its wiring |
| `goTarget` moved to writer-kit (`go-target.constant.ts`), re-exported by the Go target; `ConflictResolutionService.createResolver(target, collector)` | constant, method signature | 561-Go | keep `goTarget` in `targets/go` and compare to a literal in repo | One source for the Go target name, which repo needs and cannot import from the Go target; the run's collector passed to `createResolver` (Warnings at once) and to `IQueueConflictResolution.collector` (notes on landing), deliberately |

## M7 (tasks 600–660)

| Name | Kind | Task | Alt. | Purpose |
|---|---|---|---|---|
| `hypeman-ts-22f83f9d`, `grid-js-sdk-f876a478`, `isaacus-typescript-3c85fd30`, `honcho-python-core-9be4f056`, `lumaai-python-6360134a` | fixture directories | 600, 600b | none | Parity fixtures; the task author chose them |
| `createBootstrapModule`, `createMigrateModule` | functions | 602 | none | Module factories the brief proposed |
| matcher wire names (documented as stainlex's own) | strings | 607 | none | Names the matcher writes; see the task report |
| option and environment naming rules (`<scheme>_username` and similar) | rules | 608 | none | Auth guess naming |
| `InitYamlEmitterService`, `IInitEmitInput`, `IAssistProvider` (`ports/assist-provider.port.ts`) | service, interfaces | 609 | none | `init` emitter and the assist port |
| `InitCommandService`, `IInitRequest`, `IInitOutcome`, `createTargetBuildWiring`, `createInitMethod` | service, interfaces, functions | 609 | none | `init` command and core wiring |
| `YamlEditService.stringify`, `IYamlComment`, `ConfigLoaderService.loadBytes`, `init-rule-ids.constant.ts` | methods, interface, file | 609 | none | YAML writing and loading from bytes |
| `stainlex.yml`, `stainlex.init.yml`, `sdks/<target>` | file names | 609 | none | Files `init` writes |
| `MigrationClassificationService`, `IClassifiedKey`, `MigrationKeyStatus`, `IMigrationKeyMap`, `IHonouredLocalKey` | service, interfaces, enum | 612 | none | Classify Stainless keys for `migrate` |
| `migration-report.md`, `migration-report.json` | output files | 613 | none | `--out` file names |
| `MigrationRewriteService`, `MigrationRewriteKind`, `MigrateWriteService`, `appliedRewrites`, `isWrite` | services, enum, fields | 614 | none | `migrate --write` rewrites |
| `YamlEditService.renameKey` | method | 614 | none | Rename a key |
| `ExportCheckService`, `IExportCheckRequest`, `IExportCheckParts`, `IExportCheckResult`, `IManualExportItem`, `manualExportItems` | service, interfaces, constant | 615 | none | `migrate --check-export` |
| `IExportConfigRepository`, `IStainlessRepoOptions`, `IStainlessRepository`, `buildStainlessRepository`, `defaultStainlessRepoOptions` | interfaces, functions | 615 | `IMirrorTarget` for `IExportRepository` | Read the Stainless repository |
| `listUnintegratedCommits`, `listTags`, `listRootEntries`, `readFileAt` | repository methods | 615 | none | Reads the export check needs |
| `AdoptionLayoutService`, `AdoptionLayoutVariant`, `IAdoptionRun`, `IAdoptionLayout`, `IAdoptionLayoutSignals`, `IAdoptionStatsFile`, `IAdoptionIntegratedBranch` | service, enum, interfaces | 617 | none | `adopt` layout detection |
| `IAdoptOutcome`, `IAdoptRequest`, `AdoptCommandService`, `StainlessTestLayout`, `stlcCrossCheckLine` | interfaces, service, type, constant | 617 | none | `adopt` command shapes |
| `foreignGeneratorStatsFile`, `foreignGeneratorBranchPrefixes`, `listBranchRefs`, `listDirectoryEntries` | constants, methods | 617 | none | Foreign-generator detection |
| `AdoptionPreconditionService`, `IAdoptionPreconditions`, `IAdoptionPreconditionRequest`, `IAdoptionPreconditionParts` | service, interfaces | 618 | none | `adopt` preconditions |
| `appAccessManualStep`, `hostedStainlessBotName`, `listAuthoredCommitsAfter`, `readWorkingTreeStatus`, `IWorkingTreeStatus`, `IAdoptCommandOptions`, `describeSteps`, `frozenAt` | constants, methods, interfaces | 618 | none | Precondition checks and step text |
| `AdoptionInputPinningService.pin`, `IRungResult`, `AdoptionRungOutcome` (`datePaired = 'date-paired'`) | service, interface, enum | 619 | none | The input pinning ladder |
| `AdoptionDatePairingService.pairByDate`, `findPairedCommit`, `isHashless` | service, methods | 619, 620 | none | Pair config commits to generated commits by date |
| `IAdoptionInputCandidate` (`.origin`), `IAdoptionInputPinning`, `IAdoptionInputPinningRequest`, `IAdoptionInputPinningParts`, `IAdoptionDatePairingParts`, `IConfigWorkspacePaths`, `IGeneratedTipWindow` | interfaces | 619, 620 | none | Pinning shapes |
| `configWorkspaceFiles`, `specUrlHashPattern`, `reasonedConfirmation` | constants | 619 | none | Workspace files and hash pattern |
| `GitPathHistoryService`, `readDatedCommit`, `listCommitsChanging`, `readBlobId`, `computeBlobId`, `IDatedCommit`, `ICommitWindow` | service, methods, interfaces | 619 | none | Path history and blob ids |
| `InputHashService.sha256Hex`, `BuildService.inspectModel`, `IInspectedModel`, `AdoptionInputService.measureCandidate`, `IAdoptionInputs`, `IAdoptionInputParts`, `IAdoptRequest.candidateSources` | methods, interfaces | 619 | none | Measure candidate inputs |
| `IHashComparison`, `IBlobPairing`, `describeShortfall` | interfaces, function | 619 | none | Hash comparison outcome |
| `stainlex.adoptCandidate`, `stainlex.adoptInputPath`, `resolveInputPath` | config keys, method | 619 | none | Candidate sources and input path for `adopt` |
| `AdoptionWorkspaceService` (`createScratchClone`, `writeRegeneratedTree`, `rollback`), `AdoptionReleasePathService.writeManifestVersion` | services | 620 | none | Scratch clone and release path |
| `GitCloneService` (`cloneAllRefs`, `fetchRevision`, `detachAt`, `resolveRepositoryRoots`, `listChangedPaths`, `archiveWorkingTree`), `IRevisionFetch` | service, methods | 620, 621 | none | Cloning and diffing for `adopt` |
| `GitCommandService.readFile`, `gitFileLimitChars` | method, constant | 620 | none | Bounded file read |
| `IPairedConfigCommit`, `IConfigWindow`, `IConfigRevision`, `IAdoptionRegeneration`, `IAdoptionTreeRequest`, `IAdoptionWorkspace` (`.createdRoot`), `IAdoptionWorkspaceRequest`, `IAdoptionWorkspaceParts`, `IReleasePathRequest`, `IAdoptionReleasePathParts` | interfaces | 620 | none | Workspace and pairing shapes |
| `AdoptionInputService.measureConfigCommit`, `IAdoptionInputs.sources`, `.productionRepositories`, `IAdoptionRun.regeneration`, `IAdoptionPreconditionRequest.sourcePath`, `IAdoptRequest.startDirectory` | method, fields | 620 | none | Inputs from a config commit |
| `configRepositoryRef` (`refs/stainlex/config-repository`), `adoptionDirectoryName`, `scratchDataDirectory`, `scratchOutputDirectoryName`, `scratchInputsDirectoryName`, `mirrorSuffixPattern` | constants | 620 | none | Adopt refs and scratch layout |
| `changelogPath`, `nodePackageManifest`, `pythonPackageManifestPath`, `pythonProjectTable`, `pythonVersionLinePattern`, `drivePrefixPattern`, `worktreeFieldPrefix`, `noOptionalWritesEnvironment` | constants | 620 | none | Version-file and path patterns |
| `ReleaseConfigService.assertInsideRepository`, `isLeavingRepository`, `createAdoptRoot`, `resolveInsideClone`, `assertOutsideRepository`, `createCloneDirectory`, `listWorktrees` | methods | 620 | none | Path safety (private except where noted in the report) |
| `AdoptionDriftService.classify`, `DriftClass` (`publicSurface`, `scaffolding`, `cosmetic`, `internal`) | service, enum | 621 | none | Classify drift between regenerated and adopted trees |
| `IParityCheck` (`ports/parity-check.port.ts`), `IParityCheckRequest`, `IParityDifference`, `ParityCheckKind` (`compiledTests`, `surface`, `wire`) | port, interfaces, enum | 621 | none | Parity check port |
| `IAdoptionDrift`, `IAdoptionDriftRequest`, `IAdoptionDriftParts`, `IClassifiedDriftPath`, `IDriftComparison` | interfaces | 621 | none | Drift result shapes |
| `ISourceSyntax` (`.scriptKind`, `.tokenTable`), `IStringQuote`, `ICommentDelimiters`, `ISourceToken`, `ITokenTable` (`.formattedStringPrefix`) | interfaces | 621 | none | Language-aware cosmetic normaliser |
| `describeSurfaceChange`, `normaliseCosmetics`, `AdoptionReleasePathService.writeGeneratedVersion`, `decodeStrictly`, `strictUtf8` | functions, methods | 621 | none | Drift helpers; `describeSurfaceChange` moved from core |
| `publicSurfaceDriftCode`, `parityCheckNumbers`, `scaffoldingPathPrefixes`, `scaffoldingPaths`, `sourceSyntaxByExtension`, `scratchBaselineDirectoryName`, `scratchRegeneratedDirectoryName`, `listedPathLimit`, `typescriptKeptComments`, `parsedSyntax` | constants | 621 | none | Drift tables |
| `adoption-drift-text.ts` | file | 621 | none | Drift text helpers |
| `AdoptionWorkflowScanService.scan`, `IAdoptionWorkflowScanRequest`, `IAdoptionWorkflowScanParts` | service, interfaces | 625 | none | `adopt` scan of custom workflows for hosted names; the service name is from the brief |
| `hostedReferenceCode`, `scannedWorkflowDirectory`, `hostedReferenceFix`, `redactedPathSegment` (`<hosted name>`) | constants | 625 | none | Scan settings; the placeholder for a hosted name in a printed path (follow-up `3908c972`) |
| `GitCloneService.listAddedLines`, `IAddedLine`, private `readWhole`, `readAddedLines`, `hunkNewStartPattern`, `plainDiffOptions` | method, interface, private | 625 | none | The lines a commit adds, with their line numbers |
| private `namesHostedIdentifier`, `redactPath` | methods | 625 | none | Redact hosted names in a printed path (follow-up `3908c972`) |
| `build --target <target>`, `IBuildCommandOptions.target`, `IBuildRequest.selectedTargets`, `BuildSourceService.selectTargets`, private `describeUnbuildableTarget`, `IAdoptionRegenerationFixture.selectedTargets` (test) | CLI flag, fields, methods | D110 | `--only`, `targetSelection` | Build, and with `--integrate` integrate, only the named targets |

## Diagnostic and error codes

These are user-facing: they appear in `lint` and `build` output and exit codes. Codes the approved designs already list
(for example the nine adoption codes, `Go/ModulePathConflict` and `Publish/OidcRequiresUv`) are confirmed and left out.

| Name | Kind | Task | Alt. | Purpose |
|---|---|---|---|---|
| `Unsupported/BehaviourNotWritten` | diagnostic | 326 | none | A behaviour the target does not write yet (the shape is `Unsupported/NotYetWritten`) |
| `Repo/IntegratedBranchStarted` | Note | 564 | none | The integrated branch did not exist and was started at the `generated` tip |
| `Repo/ConflictPrCloseDeferred` | Note | 564 | none | A resolved review is kept open because the run had no `--push` |
| `Repo/IntegratedBranchHeldBack` | Note | 564 | none | A paused `--push` run found the local integrated tip is not what `origin` shows |
| `Repo/ConfigBranchRecordUnreadable` | Warning | 569 | none | A config branch record in a commit could not be read |
| `Release/ExtraFileNotUpdated` | Warning | 572 | none | An extra file has no version marker, so it is returned unchanged |
| `inputsUnpinnedCode` | constant | 620 | none | Holds the `Adoption/InputsUnpinned` code (private helpers `areInputsConfirmed`, `suppress`) |
| `gitCommandFailed`, `revisionNotFound` | exception codes | 533 | none | Git failures; F42's code list does not name them yet |
| `surfaceExtractionFailed` | exception code | 534 | none | A surface reader could not extract; separate from `Breaking/SurfaceUnreadable` |
| `integrationBaseNotFound` | exception code | 558 | none | No integration base for the merge chain |
| `conflictReviewNotResumable`, `conflictReviewMismatch` | exception codes | 564 | none | A review cannot continue; local and remote reviews differ |
| `customCommitAfterResolution`, `remoteBranchRewound` | exception codes | 564 | none | Custom commit after a resolution; remote branch moved backwards |
| `configBranchConflict`, `configBranchRefused` (`.rewritten`, `.notLinear`, `.untraceable`, `.alreadyMerged`, `.invalidName`) | exception codes, reasons | 569 | none | Config branch refusals; each text says to start a new config branch |
| `forgeTokenMissing`, `forgeRequestFailed` | exception codes | 568 | none | GitHub token missing; request failed |
| `forgeReviewerNotFound` | exception code | 593 | none | A requested reviewer user name is unknown to the forge (exit 2) |
| `versionInvalid` | exception code | 571 | none | A version or pre-release is invalid under the strategy |
| `releaseFileInvalid` | exception code | 572 | none | A release JSON file is not in the expected format |
| `actionInputInvalid` | exception code | 585 | none | An action input is invalid (class `ActionInputInvalidException`; proposed, not created yet) |
| `initConfigExists` (exit 2), `initConfigInvalid` (exit 1) | exception codes | 609 | none | `init` refuses to overwrite; the config is invalid |
| `adoptionRepositoryUnsafe`, `adoptionWorkspaceUnavailable`, `gitFileTooLong` | exception codes | 618, 620 | none | `adopt` safety, workspace and file-size refusals |
| `adoptionPublicDrift` (exit 1), `adoptionConflictBranches` (exit 2) | exception codes | 622 | none | `adopt` step 5 refusals: public-surface drift; Stainless merge-conflict branches still present |
| `adoptionGeneratedMoved` (exit 2), `adoptionRevertConflict` (exit 1) | exception codes | 623 | none | rollback after `--push` refusals: `generated` is past G1; N1's revert conflicts with the integrated tip |
| `stainlex/revert-adopt`, the revert PR's body | branch name, wording | 623 | none | the branch and PR a rollback after the merge proposes N1's revert from (M7 appendix §C names no branch) |
| `closeReviewRequest` | port method | 623 | none | `IReviewRequestHost` method closing a request without merging (rollback before the merge) |
| `Stainlex-Adoption-Revert` | commit trailer | 623 | none | marks each rollback commit with the commit it reverts, so a re-run resumes |
| `adoptionRevertBranchTaken` (exit 2) | exception code | 623 | none | `stainlex/revert-adopt` exists and is not this adoption's revert |
| `IPushOptions` (`redoStep`, `isAtomic`) | interface | 623 | none | `pushFastForward`'s options; `isAtomic` sends `--atomic` |
| `AdoptionRollbackStateService`, `isFinished` | service, field | 623 | none | the rollback's read side; a re-run after the rollback finished on the integrated branch |
| `adoptionAlreadyReverted` (exit 1); `RevertStatus` (`reverted`, `conflicted`, `nothingToRevert`), `IRevertOutcome` | exception code; enum, interface | 623 | none | N1's change is already gone from the integrated branch; `revertCommit`'s three outcomes |
| `AdoptionPushService`, `push`; `IAdoptionPush`, `IAdoptionPushRequest`, `IAdoptionPushParts` | service, method, interfaces | 626 | none | `adopt --push`: publishes G1 and N1 from the scratch clone |
| `adoptionPushRefused` (exit 1), `adoptionPushRemoteMissing` (exit 2) | exception codes | 626 | none | `--push` refusals: an unsuppressed Error or Fatal remains; the adopted repository has no `origin` |
| the adoption PR's body (title is G1's subject) | wording | 626 | none | the PR from `stainlex/adopt` into the integrated branch |
| `adoptionPushBranchMoved` (exit 2) | exception code | 626 | none | `--push` refusal: the clone's `generated` is not at G1, or a `stainlex/adopt` in the clone or on the remote is not at N1 |
| `readPushTarget`, `deleteRemoteBranchAtTip` | repo methods | 626 | none | where `git push <remote>` would push (`get-url --push`, relative path resolved); a plain remote delete guarded by a live read |
| `--bot-identity '<name> <email>'`, `--resume`, `--rollback` | CLI flags | 628-W | none | `adopt`: G1's author (without it the run stops after the drift); act on the recorded adoption; undo it |
| `adoptionPushTargetMismatch` (exit 2), `adoptionRecordMissing` (exit 2) | exception codes | 628-W | none | the push target names another `owner/repo` than the forge's; no scratch clone or record to resume or roll back |
| `.git/stainlex/adoption.json`, `IAdoptionRecord`, `recordAdoption`, `reopenScratchClone` | file, interface, methods | 628-W | none | the adoption record a run leaves once G1 is committed, and its reopening |
| `refs/stainlex/reviewed-integration`, `.stainlex/adopt/<repo-name>-rollback/` | ref, directory | 628-W | none | the merged conflict review fetched by `--resume`; the fresh clone `--rollback` reverts in |
| `AdoptionService`, `AdoptionStepsService`, `AdoptionResumeService`; `resumeAdoption`, `rollBackAdoption` | core services, core methods | 628-W | none | `adopt` steps 0–3, 4–9 and the report, `--resume` and `--rollback` |
| `createAdoptionForgeSteps`, `IAdoptionForgeSteps`, `createWriterCheck` | factory, interface, wiring | 628-W | none | step 5, `--push` and the rollback for one forge; T1's writer check for parity check 1 |
| `sent outside a header`, `a max_retries request default` | refusal reasons | 435 | none | Python client-core refusal texts |
| `GoModelShapeFinder`, `IGoModelShapeFinderParts`, `IGoUnwritableShapeFinderParts`, `IGoUnhonouredExtensionUse` | service, interfaces | 460 | none | the declared-model half of `GoUnwritableShapeFinder` (the plan's name), and one unhonoured extension use |
| `toGoNotYetWrittenShape`, `goPhase3Owner` | constants | 460 | none | the one builder of every Go refusal, and the owner design §5 re-owns to |
| `documentedDefaultKeys` | constant | 460 | none | unhonoured keys reported only off their documented default |
| `resolveGoClientName`, `defaultGoClientName`, `goClientNamePattern`, `sdkClient` (driver) | constants, Go alias | 460 | none | `client_name`: the struct's name, its default, the names written, and the driver's alias for it |
| `toOptionsMergeLine` | constant | 463 | none | the Go method line merging the service's options, a method's `default_request_options` and the call's |
| `--build-variant`, `IConformanceRequest.buildVariant`, `selectBuildVariants`, `ConformanceCommandService` | CLI flag, field, method, service | 463 | none | run one driver build variant, such as Go's `v2`; the `conformance` command moved out of `CommandRegistrationService` |
| `conformanceBuildVariantUnknown` (exit 2), `ConformanceBuildVariantUnknownException` | exception code, class | 463 | none | `--build-variant` names a variant the driver lacks |
| `targetSelectionInvalid` (exit 2), `TargetSelectionInvalidException` | exception code, class | D110 | `targetNotSelectable` | `--target` names a target the config does not list, skips, or stainlex has no writer for |
| `listClientBehaviourRefusals`, `prependResourceHeaders`, `clientCoreRefusedKeys` (test) | constants | 463 | none | the client behaviours Go refuses (D105); a resource's default headers prepended per method; the client-core keys the specs expect refused |
| `Config/KeyNotApplicable` (M1a option) | diagnostic | M1a | `Config/InapplicableKey` | Listed on the M1a page, not repeated here |
| `Test/NotWritten` | Note | 466 | none | A target writer leaves out a generated test or test file because no pin lets it derive what it calls (Go's `client_test.go`, `usage_test.go`, the streaming client tests, an endpoint test with a path argument that has no value) |
| `Unsupported/ReadmeBlockOmitted` | Note | 467 | none | A README writer leaves out the code examples of sections that call an SDK method, because no pinned README states which method the example calls (owner F34) |
| `branch` (build mode) → `IBuildRequest.configBranch`, `mainProjectBranch` | action input reading, constant | C-branch-merge | `default_branch` as the comparison | `branch` other than `main` builds that config branch, with no push (stainlex's reading of the upstream input, UNCONFIRMED) |
| `merge_branch` (merge mode) → `IBuildRequest.mergedConfigBranch`, `IIntegrationRun.mergedConfigBranch`, `IConfigBranchMergeOptions` (`treeCheck`, `isPushing`) | action input reading, fields, interface | C-branch-merge | `configBranchToMerge`; take the upstream default `preview/<head ref>` | The config branch merged into each integrated branch after the integration, and how the copy is vetted and pushed (UNCONFIRMED) |
| `Test/ValueOmitted` (reuse by Go) | Warning | 466 | none | Go raises the existing F35 code for a test value it does not write, with its F35 meaning; the user is asked to confirm the reuse, not a new name |
