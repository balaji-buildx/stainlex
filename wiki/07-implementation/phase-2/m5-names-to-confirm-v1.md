---
title: M5 names to confirm (v1) — every M5 name still awaiting the user
version: 1
status: written 2026-12-06 by task 520-G (the M5 close), from the M5 rows of the phase 2 names page and the M5 task reports; awaiting review
milestone: M5
---

# M5 names to confirm (v1)

**Stainlex** is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Its names are suggest-and-confirm
([naming conventions](../conventions/naming-conventions-v1.md)). This page is the M5 close's list (task 520 of the
[M5 TypeScript plan](m5-typescript-plan-v1.md)): every name the M5 task reports proposed that nobody has confirmed.

**How it was built.**

- The M5 Python, Go and TypeScript sections, and the M5 rows of the diagnostic section, moved here whole from
  [phase 2 names to confirm](names-to-confirm-v1.md), which now points here, so each name is listed once. The scope
  rules of that page apply unchanged (live names only, private helpers one row per task, test-only files left out).
- The plan's own list was checked against the tree on 2026-12-06: `ITargetException`, `TargetExceptionKind`,
  `ScenarioOutcomeKind`, `exceptedRows`, `IConformanceBuildVariant`, `targetOptions` and `ReadmeSectionKind` were
  already in the rows below, as were the matrix variables (`STAINLEX_PYTHON_VERSION`, `STAINLEX_PYDANTIC_MAJOR`,
  `STAINLEX_MATRIX_GO_SURFACE`; `STAINLEX_MATRIX_GO` and `STAINLEX_MATRIX_NODE<major>` are M4's, on the phase 2
  page). The three files it names were not, and are added under [Added at the M5 close](#added-at-the-m5-close).
- Names the task reports since 2026-11-14 proposed and the phase 2 page lacked are added there too: tasks 464-P, 466,
  467 and 520-P; 520-G proposes no new name.
- Confirmed names move to the decision log; the controller records the D-number.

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
| `STAINLEX_MATRIX_GO_SURFACE` | env var | 465, 520-G | `STAINLEX_MATRIX_GO_STYLE` | Selects the Go v1 or v2 matrix leg; since 520-G `m5-go-conformance.e2e.spec.ts` reads it and runs only that surface's gate |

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

## Diagnostic and error codes (M5)

User-facing, as on the phase 2 page. Moved from its diagnostic section; some rows there are refusal reasons,
constants and an exception code, kept as filed.

| Name | Kind | Task | Alt. | Purpose |
|---|---|---|---|---|
| `sent outside a header`, `a max_retries request default` | refusal reasons | 435 | none | Python client-core refusal texts |
| `GoModelShapeFinder`, `IGoModelShapeFinderParts`, `IGoUnwritableShapeFinderParts`, `IGoUnhonouredExtensionUse` | service, interfaces | 460 | none | the declared-model half of `GoUnwritableShapeFinder` (the plan's name), and one unhonoured extension use |
| `toGoNotYetWrittenShape`, `goPhase3Owner` | constants | 460 | none | the one builder of every Go refusal, and the owner design §5 re-owns to |
| `documentedDefaultKeys` | constant | 460 | none | unhonoured keys reported only off their documented default |
| `resolveGoClientName`, `defaultGoClientName`, `goClientNamePattern`, `sdkClient` (driver) | constants, Go alias | 460 | none | `client_name`: the struct's name, its default, the names written, and the driver's alias for it |
| `toOptionsMergeLine` | constant | 463 | none | the Go method line merging the service's options, a method's `default_request_options` and the call's |
| `--build-variant`, `IConformanceRequest.buildVariant`, `selectBuildVariants`, `ConformanceCommandService` | CLI flag, field, method, service | 463 | none | run one driver build variant, such as Go's `v2`; the `conformance` command moved out of `CommandRegistrationService` |
| `conformanceBuildVariantUnknown` (exit 2), `ConformanceBuildVariantUnknownException` | exception code, class | 463 | none | `--build-variant` names a variant the driver lacks |
| `listClientBehaviourRefusals`, `prependResourceHeaders`, `clientCoreRefusedKeys` (test) | constants | 463 | none | the client behaviours Go refuses (D105); a resource's default headers prepended per method; the client-core keys the specs expect refused |
| `Test/NotWritten` | Note | 466 | none | A target writer leaves out a generated test or test file because no pin lets it derive what it calls (Go's `client_test.go`, `usage_test.go`, the streaming client tests, an endpoint test with a path argument that has no value) |
| `Unsupported/ReadmeBlockOmitted` | Note | 467 | none | A README writer leaves out the code examples of sections that call an SDK method, because no pinned README states which method the example calls (owner F34) |
| `Test/ValueOmitted` (reuse by Go) | Warning | 466 | none | Go raises the existing F35 code for a test value it does not write, with its F35 meaning; the user is asked to confirm the reuse, not a new name |

## Added at the M5 close

| Name | Kind | Task | Alt. | Purpose |
|---|---|---|---|---|
| `python-runtime-provenance.constant.ts` | file | 405 | none | The file that holds `pythonRuntimeProvenance` (the constant's row is above) |
| `go-runtime-provenance.constant.ts` | file | 445 | none | The file that holds `goRuntimeProvenance` (the constant's row is above) |
| `tools/vendor-go-json.mjs` (and its `.d.mts`) | tool | 447 | none | Vendors Go 1.24.0's `encoding/json` into the Go v2 runtime, from the seeded toolchain module |
| `V1PaginationSchemeService`, `V1PaginationFileService` | services | 464-P | none | The v1 page types, named from the pagination scheme, and their files |
| `IGoV1PageScheme`, `IGoV1PageField`, `IGoV1PageStruct` | interfaces | 464-P | none | The v1 page-type shapes |
| `nextCursorSelector`, `itemCursorFieldName`, `cursorStruct` | fields | 464-P | none | Where a v1 page finds its next cursor |
| `v1WrittenScenarioIds` | constant (e2e) | 464-P | none | The v2 `notWritten` scenarios v1 writes (the gate compares lists with it) |
| `shell-script.constant.ts`, `buildShellScript`, `stampScriptFileHeader` | file, functions (writer-kit) | 466 | none | The target-neutral shell script parts Go and Python share |
| `steady-mock-scripts.constant.ts` | file (writer-kit) | 466 | none | The Steady mock script and its validator flags, shared by Go and Python |
| `ILanguageProfile.renderReadmeSection`, `ProfileReadmeSectionService` | port member, service | 467 | none | A profile that writes its own README sections, and the artefacts service that routes to it |
| `GoReadmeService`, `GoApiMdService`, `apiMdTypesLabel` | services, field | 467 | none | The Go README and `api.md`; the label of `api.md`'s types list |
| `initTargets` (`init-targets.constant.ts`) | constant, file | 520-P | none | The allow-list of targets `init` writes; TypeScript only (Python and Go are left off, F9 notes of 2026-12-05 and 2026-12-06) |
