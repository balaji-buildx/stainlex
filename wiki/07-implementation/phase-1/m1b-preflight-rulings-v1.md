---
title: M1b pre-flight rulings (v1)
version: 1
status: in force 2026-11-03
milestone: M1b
---

# M1b pre-flight rulings (v1)

Before coding M1b, its three plans were scanned once for conflicts. The scan covered the
[proof plan](m1b-proof-plan-v1.md), the [types plan](m1b-types-plan-v1.md) with its
[appendix](m1b-types-appendix-v1.md), and the [methods plan](m1b-methods-plan-v1.md). Each plan was checked
against itself, against the other plans, against the [M1 design](m1-design-v1.md) and D43–D55, and against
the code as the M1a final-review fix wave left it (`99c031c..52db12a`).

**Precedence.** These rulings override plan text and the Task 25 errata where they disagree. Each ruling
names the tasks it binds and says what it costs if it turns out wrong.

## Paths and services moved by the fix wave

| # | Tasks | Ruling | Cost if wrong |
|---|---|---|---|
| R1 | 28, 40 | Body code moved to `body-parameter.service.ts` (commit `63d64cc`). Point both tasks there. `method-parameter` keeps only `toParameterModel`, which Tasks 38 and 39 use. | Edits land in the wrong file and the review catches it. |
| R2 | 32 | `toModelSource` and `listEnabledTargets` now live in `BuildSourceService`. Add the targets' reserved names to `IBuildSourceParts` and take their union in `toModelSource`. No new service. | One more field on the parts. |
| R3 | 31, 36, appendix | Drop the planned `ResourceKeyCheckService`, which duplicates `ResourceTreeReportService`. Extend `resource-tree-report` instead. | None; it removes a duplicate. |
| R4 | 41 | Extend `@stainlex/openapi`'s existing `ReferenceResolverService` rather than add a second class of that name. If the extension crosses a package boundary, the implementer stops, and a new name is suggested to the user and confirmed before use. | A short stop at Task 41. |
| R5 | 42 | Extend `SecuritySchemeAuthService` rather than add `SecuritySchemeService`. Split it by responsibility only if it passes 300 lines. | None. |
| R6 | 31, 32, 38 | The line counts in the plans are from `99c031c`. Re-measure at HEAD with the probe set to `max:1`. A split whose only reason was the line budget is dropped if the file is now under budget. | A file split later than planned. |
| R7 | 31, 40, 48 | Each task lists every file it changes, including readers of a renamed symbol. Task 31's `resourceName` → `resourcePath` rename has 8 readers; Task 40 adds `endpoint-shape-report`, `response-envelope`, `resource-method` and `method-request`. Tasks that clear end-to-end refusals update both end-to-end lists. | Missed readers fail typecheck. |

## Plan text against errata and decisions

| # | Tasks | Ruling | Cost if wrong |
|---|---|---|---|
| R8 | 33, 36 | Erratum 33-R3(1) conflicts with Task 36. Task 36 wins: it honours `deduplicate` and supersedes M28. Task 33 matches models by `$ref` identity, and Task 36 either uses the fingerprint for the schemas it lists or deletes it. **Note (2026-11-04):** Task 36 deleted `fingerprintSchema` and its cache; a listed schema is matched by its `$ref` and by its own pointer, never by shape. | `deduplicate` stays a NotYetHonoured key a little longer. |
| R9 | 36 | Accept `deduplicate` entries as a JSON pointer or a bare model name, both labelled UNCONFIRMED. A query-form entry (JSONPath or JMESPath) raises `Config/NotYetHonoured`. | A real Stainless form stays unhonoured until research confirms it. |
| R10 | 31 | Task 31 wins over Review Focus 4: no prefix, and a clash raises `Model/DuplicateName`. Reword Review Focus 4 to match. | None. |
| R11 | 32 | Only nested names get a numbered fallback; a declared name such as `Record` keeps its name. Every file that declares or imports a name that clashes with a global writes `globalThis.<X>`. Task 32 does not depend on Task 31. | A wrong clash rule shows in snapshot tests. |
| R12 | 32 | Keep the D52 order. At its start, Task 32 greps and replaces every read of `writerGlobalTypeNames`, including `i-type-shape-lister.ts`. Tasks 26–31 keep using the existing reads. | Tasks 26–31 touch the old API once more. |
| R13 | 27 | Fold in erratum 27-R2: union variants become namespace members (`Parent.Card`). Apply it to Task 27's text, its test and Review Focus 2, and add `nested-type-naming` and F7's page to the Files. Ruling P2's `CustomerPOBox` → `CustomerPoBox` test stays. | Union naming differs from Stainless. |
| R14 | 33 | Fold in erratum 33-R1. `x-stainless-naming` is honoured on schemas only. Remove `IMethodModel.namingOverrides` and its `method-shape` refusal; placing the extension on an operation raises `OAS/ExtensionMisplaced`, with a test. | An operation-level override is refused. |
| R15 | 33 | The array-suffix test asserts `Request.RequestItem`. The extension is read on any schema, and `arraySuffix` is deleted. | None. |
| R16 | 33 | Erratum 33-R3(3), applied target-neutrally: for every target, `isStandalone` returns `resourceNames.slice(-1)`. UNCONFIRMED. | A per-target difference added later. |
| R17 | 33, 45 | Task 33 owns every part of 33-R3 (`type-reference`, `sdk-model-builder`, `method-type-naming`, `model-declaration`) and the acme `exported-type-names.json`. Task 45 re-derives only the parity surface expectations. | None. |
| R18 | 39 | Fold in erratum 39-R1: an empty object becomes a named empty interface `<Parent>.<Property>`, not `Record<string, never>`. Add a test and the nested-naming and `type-shape` files. The extension is read in `schema-extension`. | Empty-object output differs from Stainless. |
| R19 | 40 | Erratum 40-R1 (parameter rename) is honoured in the SDK model for every location and tested on a query parameter. Header parameters stay refused. | A header rename waits for M2. |
| R20 | 40 | Erratum 40-R2 applies to DELETE only. Report it in `endpoint-shape-report`, and test that a DELETE gives `APIPromise<void>` with `Accept: */*`. | None. |
| R21 | 36 | Add erratum 36-R2 (`suggest_all_potential_models`) to Task 36, with `model-recommendation` and a test. The diagnostic is a Note, as the catalogue says. | Severity noise. |
| R22 | 38 | Following D52, `query_settings` honours the default formats `comma` and `brackets`. Every other value stays refused until M2. | A default that is not truly default gets honoured. |
| R23 | 26, 27 | Erratum 27-R1 is inactive, because the research confirmed the fallback. The Task 26 and 27 enum rules stand. | None. |
| R24 | 34 | Apply the `deprecated: true` precondition (`Schema/DeprecationMessageWithoutDeprecation`) at every new placement. Fix the test and add `IDeclaredModel.deprecation` to the Files. | A message with no flag is accepted. |
| R25 | 43 | `src/core/pagination.ts` has one owner, the runtime copy. Drop the UNCONFIRMED label from `list`, which 43-R1 confirmed. Derive the page kind from the existing `paginationPurpose` fields; add no parallel type. | None. |

## Tests and evidence

| # | Tasks | Ruling | Cost if wrong |
|---|---|---|---|
| R26 | 26, 29, 32, 35, 40, 41, 45 | Each test that asserts only an absence, passes today, or leaves out the expected text is rewritten to assert positively and fail before the change. Task 40 adds the `excludedResponseMediaType`, 40-R1 and 40-R2 tests. | None. |
| R27 | 31 | Task 31's fixture uses a new neutral sub-resource whose methods are already writable, not `accounts.cards`. | None. |
| R28 | 37, 48 | Add new shapes to both `stainless.buildable.yml` and the e2e config. The last refusal clears at Task 37, so Task 37 flips its case to "builds" if its build passes. Task 48 deletes the drift test. | None. |
| R29 | 48 | Move the owner check out of the e2e test into a unit spec beside the owners constant. The spec runs every kind through `toUnwritableShape`. | None. |
| R30 | all | Evidence may come from any SDK recorded in [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md), cited with its evidence grade, not only `@anthropic-ai/sdk@0.85.0`. | A weakly graded observation is followed; the grade makes that visible. |
| R31 | 28 | Task 27 gave `LiteralTypeService.renderUnion` a second parameter, an `ITypeRenderer`, because a union writes non-literal variants. Task 28's intersection `U` is rendered through `renderUnion(reference, renderer)`. | None. |
| R32 | 34, 35 | Task 27 did not split out `union-variant.service.ts`; `union-model.service.ts` stayed under budget. Tasks 34 and 35 edit variant handling in `union-model.service.ts`. | None. |
| R33 | 29, 30 | After Task 28: Task 29 adds the type position to `buildHeritage`, `renderComposedObject` and `renderComposed`. Task 30 retires both `propertiesWithAdditionalProperties` and the `composition` kind Task 28 keeps for an `allOf` beside `additionalProperties`. `type-declaration.service.ts` is near its budget: split it by responsibility when a task would push it over. | None. |
| R34 | 40 | After Task 30: a request body with `properties` beside `additionalProperties` is still reported as `jsonBodyWithoutFields` (F19), because `buildParamsDeclaration` has no extras. Task 40 writes it with Task 30's `IndexSignatureService`, or keeps it reported. Task 40 also tests a model-typed positional parameter in the request scope (deferred from Task 29). | None. |
| R35 | 31–48 | After Task 30: generated declarations must compile for a consumer whose tsconfig is only `{ "strict": true }` (so `skipLibCheck` is off and `exactOptionalPropertyTypes` is off), as well as under the SDK's own flags. Every acceptance and acme compile runs both. The published Anthropic 0.85.0 declarations meet this bar. The consumer keeps the `lib` the SDK runtime needs (its `Promise` and `Headers`), as any consumer of a fetch-based SDK must. | A form valid only under the SDK's flags is refused until M2. |

## Amendments

Dated record of the changes made to this page after its first version (2026-11-03, `77103c4`). The
rows above are left as they stand; git keeps each version (M1b final review M11).

| Date | Change | Commit |
|---|---|---|
| 2026-11-03 | R31 and R32 added, for the Task 27 interface changes. | `004d5a8` |
| 2026-11-03 | R33 added, for the Task 28 hand-off to Tasks 29 and 30. | `76400ba` |
| 2026-11-03 | R34 added, for request bodies with extra properties. | `2933412` |
| 2026-11-03 | R35 added, the plain-strict consumer compile bar. | `d026fb6` |
| 2026-11-03 | R35 clarified in place: the consumer keeps the `lib` the SDK runtime needs (its `Promise` and `Headers`). | `8570005` |
| 2026-11-04 | R8 edited in place: Task 36 either uses the fingerprint or deletes it, with a dated note that it deleted `fingerprintSchema` and matches a listed schema by `$ref` and pointer, never by shape. | `f8c3cbe` |

## Related

- [M1b types plan v1](m1b-types-plan-v1.md), [appendix](m1b-types-appendix-v1.md),
  [methods plan v1](m1b-methods-plan-v1.md), [proof plan v1](m1b-proof-plan-v1.md).
- [Decision log, phase 1](../../06-decisions/decision-log-phase-1.md): D43–D55.
