---
title: Phase 2 names page, to confirm, public types (v1) — interfaces, fields and profile members
version: 1
status: compiled 2026-12-06 at integration tip `4234a064`; continuation of the phase 2 names page; awaiting the user's picks
milestone: M4–M7
---

# Phase 2 names page, public types (v1)

Continuation of [the phase 2 names page](phase-2-names-to-confirm-v1.md), which has the scope, the rules and the
convention breaks. This page holds the **types**: interfaces, SDK-model and profile fields, enums, and the data
shapes the parity proof reads. Services and methods are on [the next page](phase-2-names-to-confirm-3-v1.md).
"(branch)" marks a name that lives on lane branch `p2-639-go4` and not yet on the integration tip.

## The close brief's types

| Name | Lives in | Holds | Alternatives | Tradeoff |
|---|---|---|---|---|
| `IModelDefinition.isMethodReached` and `IDeclaredModel` carrying it (branch, task 639 round 4c, D113) | `packages/sdk-model/src/interfaces/i-model-definition.ts`, set by `ModelWireUseService.recordWireUse` | Whether a method reaches the model: a request or response type names it at any depth, a bound operation names it in the spec, or, for an alias, its target is reached. Go reads it to leave out a declared model no method reaches unless `force_generation` keeps it | `isReachedByMethod`; `isUsedByMethod` | **Breaks the `owner.field` test.** `model.isMethodReached` reads as a method being reached. `isReachedByMethod` reads right. `isUsedByMethod` would collide with `wireUse`, which already means how a model is used on the wire. Pick `isReachedByMethod`. Its sibling `isForcedReached` follows (page 3 delta) **Applied 2026-12-08.** |
| `IModelDefinition.nameBeforeClassRename`, `IDeclaredModel.nameBeforeClassRename` (branch, task 639 round 4c) | `i-model-definition.ts`, `i-declared-model.ts` | The model's own declared name, before the shared SDK model renamed it to avoid a clash with a class (a TypeScript rule). `null` when it was not renamed. Go writes the original name | `declaredName` (the report's alternative); `unrenamedName` | Says what it holds, so it passes. `declaredName` is shorter but `name` is already the declared name on `IDeclaredModel`, so on that interface the pair `name` and `declaredName` would read as the same thing. `unrenamedName` negates a verb. Recommend keep |
| `ITypesVersionsManifest` (task ants5) | `test/parity/interfaces/i-types-versions-manifest.ts` | The one part of an installed package's `package.json` the TypeScript parity writer check reads: its `typesVersions`, which TypeScript's `node` resolution applies to a subpath import | `IPackageTypesVersions`; `IInstalledPackageManifest` | A manifest is the whole file; this is one field of it, so `IPackageTypesVersions` is exact. The wider name would let the next field join it, which is its point. Test support only, so cheap to rename. Not a convention break |
| `IMergeVetFailure` (task g2 vet 2) | `packages/repo/src/interfaces/i-merge-vet-failure.ts` | Post-merge vetting's `failed` judgement: the merged tree's failure is the merge's, with the merged check and the required `failureReason`, so the Warning never states a case vetting did not check | `IMergeVetBlame`; `IMergeCausedFailure` | The pair with `IMergeVetLanding` (next row) is one union, `IMergeVetJudgement`. The pair reads well as failure versus landing. No convention break |
| `IMergeVetLanding` (task g2 vet 2) | `packages/repo/src/interfaces/i-merge-vet-landing.ts` | The judgement of a merged tree that lands: it passes, or lands unvetted (`alreadyFailing`, `inconclusive`) and is logged for the run's Warning | `IMergeVetAcceptance`; `IMergeVetPass` | "Landing" is the lifecycle word the repo package already uses for a merge that goes in; "pass" would be wrong, since two of its three verdicts are not passes. Recommend keep |
| `treeModuleNames` (task g2 vet 2) | `IIntegratedTreeCheckOutcome.treeModuleNames`, `packages/repo/src/interfaces/i-integrated-tree-check-outcome.ts`; built by `IntegratedTreeCheckService.listTreeModuleNames` | The module names the checked tree itself defines, so an unresolved import of a local module is never mistaken for a missing third-party package | `localModuleNames`; `definedModuleNames` | `tree` is not defined elsewhere on the interface, so the reader must know it means "the checked tree". `localModuleNames` is exact and matches the vetting's own phrase "local module". Not a break; the first name is a mild under-name. Pick `localModuleNames` unless the user wants the tree word kept |
| `IParityCheckOwner` (task 639 round 4c, go3) | `test/parity/interfaces/i-parity-check-owner.ts` | Who owns one check's open rows when that owner is not the fixture's, for example a check 3 that phase 3 owns under D108 while the fix rounds own check 2 | `IParityCheckOwnership`; `IParityRowOwner` | Reads as "the owner of a check", which is what it holds. The alternatives are not clearer. Recommend keep |
| `IParityExpectation.checkOwners` | `test/parity/interfaces/i-parity-expectation.ts` | The checks whose open rows an owner other than the fixture's `owner` holds, in check order; empty when `owner` holds every check's rows | `ownersByCheck`; `checkOwnerOverrides` | **Convention break.** The name is verb-then-noun and reads as a call; and `check` is already the parity check, so `checkOwners` reads as "check the owners". `ownersByCheck` says what it holds. `checkOwnerOverrides` is more exact (it only lists exceptions to `owner`) and avoids implying a full map **Applied 2026-12-08.** |
| `ILanguageProfile.apiMdSharedGroupHeading` | `packages/writer-kit/src/ports/language-profile.port.ts`, read by `ApiMdFileService` (`packages/artefacts`) | The heading of the `$shared` group in `api.md` when the target titles it other than by its resource name, and lists its types with no `Types:` label (Python: `# Shared Types`). `null` for a target that titles it `Shared` | `apiMdSharedHeading`; `sharedTypesHeading` | `Group` is needed: the profile also has `apiMdTypesLabel`, and "heading" alone is ambiguous between the two. The `apiMd…` prefix is the family (`apiMdTypesLabel`, `hasApiMdTitle`). A `string or null` field is not a boolean, so the `is` rule does not apply. Recommend keep |

## Parity-round types the earlier page does not hold

Proposed by the M7 parity and fix rounds (tasks 636 to 639, ants5, seed-baseline, ts-qs, ts-suite-route). "Alt." is
what the report offered, or the convention-based alternative where one is needed, or "keep".

### Go target (tasks 636 to 639)

| Name | Lives in | Holds | Alt. and tradeoff |
|---|---|---|---|
| `IGoFormat`, `goFormats` (`i-go-format.ts`, `go-formats.constant.ts`) | `packages/targets/go/src` | A string `format` and the Go type and tag it takes | keep. Constant is `camelCase` via a `*.constant.ts` object, as the casing table says |
| `IGoWrittenResource` | go target interfaces | A resource Go writes, with its written children | `IGoResourceFile`. Mirrors M4's `IWrittenResource`, whose alternatives are already on the earlier page; pick the two together |
| `IGoMethodResponse` (`i-go-method-response.ts`) | go target interfaces | The result type of a method as Go declares it, and its imports | keep |
| `IGoV1InlineObject`, `IGoV1ResponseStruct`, `IGoV1MethodResponse` | go target interfaces | The v1 surface's inline object, response struct and method response | `IGoInlineObject` without `V1`. `V1` is the surface the shape belongs to, as in `V1TypeService`, so keep; drop it if v2 later shares the shape |
| `IGoParamsInlineObject.typePrefix`, `IGoParamsScope.isInlineObject`, `IGoParamsStruct.isBesideRawBody` | go params interfaces | The prefix an inline object's type takes; whether a scope is an inline object; whether a struct sits beside a raw body | `isBesideRawBody` is a boolean that starts `is`, so passes. `typePrefix` is a bare noun but its owner supplies the other half. keep |
| `GoParamsFieldRun.path` | go params field run | The path to a field within a params struct | `fieldPath`. `run.path` reads clearly enough; keep |
| `wholeBodyFieldName`, `bodyModelName` (field of `IMethodModel`, `IMethodParameters`) | `packages/sdk-model/src/interfaces/i-method-model.ts`, `i-method-parameters.ts` | The model a method's whole body is, and the field name Go gives it | keep. Fields that say what they hold |
| `unconfiguredEventStream` (field of `IMethodModel`) | `i-method-model.ts`, built by `MethodBindingService` | The event stream a method has in the spec but the config does not declare | `undeclaredEventStream`. "Configured" is the config's word (`streaming`), so keep |
| `goParityRefusals` (`go-parity-refusals.ts`) | `test/parity` | The Go fixtures' refusal lists, counted per row | keep |
| `goCasingOverridesBySurface`, `goWriterOwner`, `runtimeSpellingReason` | go target and parity constants | Casing overrides keyed by v1 or v2; the owner string for Go writer rows; why a runtime spelling differs | keep. `…BySurface` names the key, as the naming page asks |
| `IParityCompileFindings` (task 638 go) | `packages/migrate` parity | What the compile check found, per fixture | keep |

### Custom code and the parity run (tasks 639 go2, go3)

| Name | Lives in | Holds | Alt. and tradeoff |
|---|---|---|---|
| `customCodeDirectories`, `custom-code.json` | `IPreviewParityTarget`; fixture files | The directories of a baseline that are the user's own code, laid back after regeneration | keep. Field and file differ by shape only; see the earlier row on `custom-code.json` |
| `ILaidCustomCode` (`i-laid-custom-code.ts`) | `test/parity/interfaces` | What was laid back: the files and the manifest lines carried | `ICustomCodeLaying`; keep. A past participle says it holds the result |
| `IGoModuleFile`, `IGoModuleRequirement`, `IGoModuleReplacement`, `IGoModuleVersion` | `test/parity` Go support | A parsed `go.mod`, its requirements and replacements | keep. Typed, not inline, as the type rules require |
| `carriedRequirements`, `wireReownedReason` | `test/parity` | The requirement lines carried; the reason a wire row is re-owned to phase 3 | keep |

### TypeScript target and the parity toolchain (tasks 639 ts2, ts-qs, seed-baseline, ts-suite-route)

| Name | Lives in | Holds | Alt. and tradeoff |
|---|---|---|---|
| `IRuntimeShipping` | `packages/targets/typescript/src/interfaces` | What runtime files ship and from where, including the query-string library | `IRuntimeFileShipping`; keep. "Shipping" is the target's word |
| `ParseSlot` (`pageImport`, `pageExclusion`), slots `paginationImport`, `listMethods`, `clientClassDoc`, `clientMembers` | `packages/targets/typescript/src/enums/parse-slot.enum.ts` | The slotted points of the client base template | keep. Slots name the place, not the content |
| `SurfaceDifferenceClass.versionDifference` | `packages/surface` | A surface difference class for a change that follows the version, not the code | `isVersionBound` (it is an enum member, so a bare noun is right); keep |
| `IParityTestToolchain` (`installTree`, `testToolchain`), `BaselineTestToolchain` (`installBaselineToolchain`) | `test/parity` | The toolchain the parity proof installs a baseline's test dependencies with | keep. Two classes for two roles (parity tree, baseline) read as a pair |
| `IBaselineTestsManifest`, `IBaselineTestsEntry`, `IBaselineSource`, `IBaselineTestInstallPlan`, `ISupportedArchitectures`, `IPnpmManifestSettings` | seed tools types | The seeded baselines' test dependency manifest, one entry, its source, the install plan, the supported architectures and the pnpm settings | `ISupportedArchitectures` is pnpm's own word, so keep. The rest follow the seed command's family |
| manifest field `unseeded` | the baseline-tests manifest | The baselines whose test dependencies were not seeded | `unseededBaselines`. A bare adjective is not a name (workspace rule: an adjective is not a name); pick the alternative if the field is a list, as the report shows **Applied 2026-12-08.** |
