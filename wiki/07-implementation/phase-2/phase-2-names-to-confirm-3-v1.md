---
title: Phase 2 names page, to confirm, services and methods (v1) — services, methods and functions
version: 1
status: compiled 2026-12-06 at integration tip `4234a064`; continuation of the phase 2 names page; awaiting the user's picks
milestone: M4–M7
---

# Phase 2 names page, services and methods (v1)

Continuation of [the phase 2 names page](phase-2-names-to-confirm-v1.md) and of [its types page](phase-2-names-to-confirm-2-v1.md).
The verbs follow [the naming conventions](../conventions/naming-conventions-v1.md#verbs-mean-behaviour): `assertX`
throws, `requireX` narrows and returns, `toX` is a pure mapping that returns, `buildX` constructs from parts,
`resolveX` decides by precedence, `applyX` mutates. "(branch)" marks a name on lane branch `p2-639-go4`, not yet on
the integration tip.

## The close brief's services

| Name | Lives in | Holds or does | Alternatives | Tradeoff |
|---|---|---|---|---|
| `V1InlineEnumService` (task 457-E) | `packages/targets/go/src/services/v1-inline-enum.service.ts` | Names and types the inline enums a Go v1 params field declares, its own or its list's items: one rule for the type writer, the struct writer, the name-clash check and the `Go/NameNotAllowed` findings | `V1ParamsEnumService`; `V1EnumTypeService` | Sibling of `V1InlineObjectService` and `V1TypeService`, so the `V1` prefix is the family. "Inline" is the spec's word for an enum declared at the property. `V1ParamsEnumService` says where it is used but the service also serves a list's items and the clash check. Recommend keep |
| `MergeVetComparisonService` (task g2 vet 2) | `packages/repo/src/services/merge-vet-comparison.service.ts` | Compares a failing merged tree's check with its failing parent's, by errors as multisets or by the files flagged, and tells a follow-on of a missing third-party package from the code's own error | `MergeVetJudgementService`; `MergeVetErrorComparisonService` | Used by `PickVetService` and `MergeChainService`. "Vet" is the repo package's word for post-merge checking. The class compares and also classifies follow-ons, so `Judgement` is closer, but it does not decide the verdict (the caller does). Recommend keep |
| `ComputedCommitMessageService` (F38, task build-mode-messages) | `apps/action/src/services/computed-commit-message.service.ts` | Computes the commit message of each target a `build --integrate` is about to commit, from the SDK-model diff between a base revision and the checkout, through `CommitMessageService` and `PreviewCommentService.writeCommitMessage` | `CommitMessageFromDiffService`; `DerivedCommitMessageService` | **Reads as a duplicate of `CommitMessageService`** (task 574), which holds the header rule this one calls. "Computed" is an adjective-first noun and says how, not what. `CommitMessageFromDiffService` says what it takes in and separates it from the rule. Pair the pick with the code `Action/CommitMessageNotComputed` ([first page](phase-2-names-to-confirm-v1.md#diagnostic-and-error-codes)): if the user picks `NotDerived` there, use `DerivedCommitMessageService` here, so one word runs through |

## The close brief's methods and functions

| Name | Lives in | Holds or does | Alternatives | Tradeoff |
|---|---|---|---|---|
| `isWrittenModel` (branch, D113) | `packages/targets/go/src/constants/go-written-scope.constant.ts`, read by `go.language-profile.ts` | Tells whether Go writes a declared model: it is reached by a method, forced, or reached by a forced model. TypeScript writes every model | `isModelWritten`; `isGoWrittenModel` | A boolean starting `is` passes. The subject is the model, which `isModelWritten(definition)` reads naturally and `isWrittenModel` does as an adjective phrase. Its TypeScript twin is `toWrittenModel`, which maps, so the two share only the word `Written`. Mild; recommend keep unless the user wants subject-first |
| `restoreClassClashNames` (branch, D113) | `packages/targets/go/src/services/go-naming.service.ts`, called by `go-driver-file.service.ts` | Returns the SDK model as Go names it: a declared model renamed by the shared model to avoid a class clash (a TypeScript rule) gets its original name back. Declared models only; the same model comes back when nothing was renamed | `toModelWithDeclaredClassNames`; `undoClassClashRenames` | **Convention break.** It builds a new model and mutates nothing, so `restore…` suggests `apply…`. A `to…` name is pure and returns, which is what it does. `undoClassClashRenames` says what it reverses but is still a verb that hides the new model. Fix: `toModelWithDeclaredClassNames` |
| `isNullableSchema` (task ants5) | `packages/sdk-model/src/constants/null-schema.constant.ts` | Whether a schema is nullable: `nullable: true`, a `null` in its `type` array, or a `null` schema among its `oneOf` or `anyOf` members; used so a nullable component is declared without `null` and each property use takes it | `isNullableComponent`; keep | `Schema` is the word the OpenAPI node uses, and the naming page reserves it for a node, so this is correct. Its use side, `applyComponentNullability`, is already built. Not a break |
| `mapTypesVersions` (task ants5) | `test/parity/typescript-writer-check.ts` | Builds the `paths` entries for each installed package's `typesVersions` `*` range, so TypeScript resolves `@modelcontextprotocol/sdk/types.js` under `moduleResolution: node` | `buildTypesVersionsPaths`; `toTypesVersionsPaths` | **Convention break.** A bare `map…` is not in the verb table. It constructs a record from several packages, which is `build…` (`toX` would be a one-to-one mapping). Fix: `buildTypesVersionsPaths` |
| `listInstalledPackages` (task ants5) | `test/parity/typescript-writer-check.ts` | Lists the packages installed at the top of a `node_modules`, a scope's packages by scoped name, in sorted order | none needed | `list…` returns a list; it reads the file system, which `list` does not hide. Passes |
| `isFollowOnError` (task g2 vet 2) | `MergeVetComparisonService.isFollowOnError` | Tells whether a merged tree's error is a follow-on of an unresolved third-party import: its rule is an unknown or untyped kind, and its text names a module that no local file defines | `isCascadedImportError`; keep | `follow-on` is the report's and the ruling's word. The alternative names the mechanism (cascade) and not the effect. Keep. Its constants `followOnRulePattern` and `unresolvedImportModulePattern` follow, as `…Pattern` is the family for regular expressions |
| `respellTypeNames` (M5 Python) | `packages/writer-kit/src/services/model-rename.service.ts` | Respells every type name in the SDK model through a target's pure respelling function, inferred names too; Python calls it for its `id` words. Returns a new model | `renameTypeNames`; `toRespelledModel` | The sibling in the same class is `renameModels`, so the family is `rename…`. `respell` is not a synonym: `renameModels` applies a given map, this applies a function to every name. Both return new models and are pure, so neither follows `apply…`. Not a break, since `rename…` is the established family; `respell…` is a deliberate distinction. Recommend keep |
| `carryCustomCodeRequirements` (task 639 round 3) | `IPreviewParityTarget.carryCustomCodeRequirements`, `test/parity/interfaces/i-preview-parity-target.ts`; Go's is `carryGoModuleRequirements` | Returns the baseline manifest lines a target's laid custom code builds with, so the new SDK's manifest keeps them as `adopt`'s merge keeps a user's own manifest edits (P5). Absent for a target that lays no custom code | `listCustomCodeRequirements`; `readCustomCodeRequirements` | **Convention break.** It returns lines and writes nothing, so `carry…` hides that it only reads, and the caller does the carrying. `list…` says it returns. Fix: `listCustomCodeRequirements`, and `listGoModuleRequirements` for Go |

## Parity-round services and methods the earlier page does not hold

Proposed by tasks 636 to 639, ants5, ts-qs, seed-baseline and ts-suite-route. "Alt." is the report's alternative, a
convention fix, or "keep".

### Go target (tasks 636, 638, 639)

| Name | Lives in | Does | Alt. and tradeoff |
|---|---|---|---|
| `GoTypeService.toFormattedType`, `.toFormatTag`, `.toParamsPrimitiveType`, `.toMapType`, `.hasFormat`, `.findMapValues` | go target | Type and tag rendering for a format, map or params primitive | keep. Verbs match: `to…` maps, `has…` is boolean, `find…` returns or null |
| `ResponseStructService.usesTimePackage`, `GoResourceFileService.usesFieldPackage` | go target | Whether a response struct or a resource file imports Go's `time` or a field package | **Convention break**: a boolean must start `is` or `has`. Fix: `hasTimePackageUse`, `hasFieldPackageUse` (or `isTimePackageUsed`) |
| `ResponseUnionVariantService`, `toParamsMethodLines` | go target | Union variant writing; the lines of a params method | keep |
| `toInlineObjectType`, `toObjectFieldType`, `isPlainInlineObject`, `buildStruct`, `buildInlineStruct`, `go-params-scope.constant.ts`, `go-params-struct.constant.ts` | go params writers | Inline object and struct writing | keep. `buildStruct` constructs from parts, which `build…` means |
| `listWrittenChildResources`, `isDeclaredInResource`, `listPathParameters`, `listPathFields`, `isWrittenPathFieldScope`, `describePathFieldScope` | go resource writer | The written child resources and the path fields of a resource | keep |
| `toSecurityLines`, `toPathExpression`, `toRequestLines`, `describeNameCollisions`, `toFileFieldType`, `listProblemParameterTypes`, `go-name-collision.constant.ts` | go method writer | Method body lines and collision text | keep |
| `findMethodResponseObject`, `toMethodResponse`, `toDeclaredResultType`, `toMethodResponseTypeName`, `listMethodResponseImports`, `toSharedModelNames`, `camelHumpPattern`, `splitCamelHumps` | go response writer | A method's response type, its imports and name splitting | keep |
| `V1InlineObjectService` (also holds `toMethodResponse`), `toListItemName`, `listMethodResponseTypeNames`, `renderResponseStruct`, `toConstantAliasComment`, `selectModelWriter`, `go-v1-union-scope.constant.ts`, `hasDistinctVariants` | go v1 writers | v1 inline objects and response structs | `V1ResponseStructService` for the class (the report's alternative), since it holds the response struct writing. `selectModelWriter` is `select…`, which is not a defined verb: `resolveModelWriter` (decides by precedence) is the fix |
| `ParamInlineObjectService`, `findInlineObject`, `toValidatedEnumType`, `toFieldValidatorLines`, `toParamsFieldTag`, `toEncodedArgumentName`, `toMapOrListType` | go params writer | Params inline objects, validators and tags | keep |
| `findWholeBodyModelName`, `listWholeBodyModelNames`, `toWholeBodyMarshalMethodLines`, `listWholeBodyImports`, `toParamsStructFields`, `listStructImports` | go params writer | Whole-body models | keep |
| `buildUnconfiguredEventStream`, `streamUnconfiguredEventStream(s)`, `toV2Model` | sdk-model, go v2 | Event streams in the spec the config does not declare | `streamUnconfiguredEventStream` has a verb `stream` that does not say what happens; `listUnconfiguredEventStreams` if it returns a list |
| `recordSpecReach`, `listOperationReferences`, `isForcedReached` (branch, D113) | `ModelWireUseService` | Records which models a bound operation names in the spec; lists those models; whether a forced model reaches one | `isForcedReached` **breaks the `owner.field` test** like `isMethodReached`: fix `isReachedByForcedModel`. `recordSpecReach` mutates and says so; keep |
| `toWrittenModel` (branch) | go language profile | Maps a model to the model Go writes | keep. `to…` is a pure mapping, which it is, and it mirrors TypeScript's |
| `writePluralIds`, `compareMethodOrder`, `standardMethodOrder`, `errorsOnlyWithFile` | parity spec support | Parity checks' helpers | `errorsOnlyWithFile` is a field named for its shape: **fix** `keepErrorsWithFile`. The rest keep |

### TypeScript target and the parity proof (tasks 636 ts, 639 ts, 639 ts2, ts-qs, seed-baseline, ts-suite-route)

| Name | Lives in | Does | Alt. and tradeoff |
|---|---|---|---|
| `isParamsBodyRequired`, `describeUnreadable`, `isIteratedBody`, `findLineEnd`, `toParameterName` | typescript target | Params body and unreadable-source helpers | keep |
| `isNameKeptBesideClass`, `toClientBaseClassName` | `ModelDeclarationService`, typescript client | Whether a model keeps its name beside a class; the client base class name | keep |
| `isQueryStringLibraryShipped`, `addQueryStringLibrary`, `isShippedAsWritten`, `isNonPrimitiveQueryType`, `isNonPrimitiveQueryModel`, `query-qs.ts`, `stringifyQuery-qs.test.ts`, `sourcePath` | typescript runtime files | The query-string library shipped in place of the plain stringifier when a query has non-primitive values | `addQueryStringLibrary` returns a new file list and mutates nothing, so `add…` is soft; `buildRuntimeFilesWithQueryStringLibrary` is the strict form. Keep unless the user wants strict verbs |
| `planBaselineTestInstall`, `toBaselineTestManifest`, `listLockedPackages`, `resolveBaselineSource`, `computeBaselineSeedKey`, `baselineMissHint` | `tools/seed-baseline-tests.mjs` | Plans and seeds baseline test installs | `computeBaselineSeedKey`: `compute` is not defined; `buildBaselineSeedKey` constructs a key from parts. Others keep |
| `runInInstalledTrees`, `compareTestChecks`, `compareJestRecordings`, `readJestReport`, `compareWireRecordings`, `requireTreeRecordings`, `listSeededBaselines` | `test/parity` | Run the baseline's tests and compare the recorded calls | keep. `requireTreeRecordings` narrows and returns, as `require…` should |
