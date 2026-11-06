---
title: M1b names to confirm (v1) — the M1b names, its UNCONFIRMED choices and the decisions it leaves
version: 1
status: confirmed 2026-11-05 (see Decisions (2026-11-05) below)
milestone: M1b
---

# M1b names to confirm (v1)

**Stainlex** is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Its names are suggest-and-confirm
([naming conventions](../conventions/naming-conventions-v1.md)). This page gathers, in one place, what
M1b leaves for the user to confirm, so nothing depends on the SDD ledgers under `.superpowers/sdd/`,
which are due for deletion:

1. every name M1b introduced, by package (§1), and the names its final fix wave added or changed (§2);
2. every choice M1b made that no Stainless source confirms, labelled UNCONFIRMED (D38), with where the
   code and the wiki carry the label (§3);
3. the decisions waiting on the user (§4).

It is drawn from the M1b whole-branch final review of 2026-11-04 (range `97920ce..0f97bc2`, §4–§6 of
`.superpowers/sdd/m1b-final-review.md`) and from that review's fix wave. Task numbers in brackets refer
to the [types](m1b-types-plan-v1.md), [methods](m1b-methods-plan-v1.md) and
[proof](m1b-proof-plan-v1.md) plans; P*n* are the proof plan's benchmark fixes. A ⚑ marks a name that
conflicts with the naming conventions, with a proposed alternative. Confirmed names move to the
decision log.

## 1. Names introduced in M1b, by package

### `@stainlex/writer-kit`

- `UnwritableShapeKind` members: `unsafeLocalName` [T37]; `contentSerialisedParameter` [T38, renamed
  in the fix wave, §2]; `pathParameterType` [P10-a]; `emptyUnion` [T35]; `testValue` [T44];
  `aliasCycle` [T48].
- ⚑ `scalarComposition` [P5]: it now covers lists and non-object parts. Merge it into `testValue`
  (final review M3), or rename it, for example `unsatisfiableComposition`.

### `@stainlex/sdk-model`

| Kind | Names |
|---|---|
| Services | `SchemaExtensionService` [T33]; `ModelReferenceService` [T36]; `ParameterSerialisationService` [T38]; `DefaultValueService` [T39]; `PaginationService`, `PaginationSchemeService`, `PaginationMatchService`, `PaginationPurposeCheckService` [T43] |
| Functions | `resolveTitleName` [T27]; `formatModelLink`, `parseModelLink` [T31]; `listModelOnlyResourcePaths`, `toModelOnlyFilePath` [T31]; `readDeprecationMessage`, `readDeprecation` [T34]; `mergeInclusions` [T35]; `isParameterFilledBySdk`, `isParameterRequiredInSignature` [T39]; `listVariantPointers` [T33]; `toDecodedPointer` [T41]; `completePropertylessObject` [T40] |
| Fields and enum members | `resourcePath` [T31]; `IObjectTypeReference.hasArraySuffix` [T33]; `IUnionVariantModel.reference` [T27]; `isParamsForced` [T36]; `IParameterModel.contentMediaType` [T38]; `IParameterModel.name` [T40]; `isEmptyObject`, `isAutoFilled` [T39]; `responseMediaTypes`, `successResponsePointers` [T40]; `securityAlternatives` [P12]; `HonouredExtensionScope.deprecationPlacement` [T34]; `HonouredExtensionScope.undeclaredSchema` [T33]; `targetInclusionPlacement` [T35]; `ExtensionPlacement.parameterSchema` [T40]; `IHonouredExtension.remainingOwner` [T40]; `QueryValueShape` [T38] |
| Interfaces | `INestedNameCollision`, `INestedNameSource`, `IReferencedUnionVariant` [T27]; `IModelDefinitionParts`, `IModelExtensionParts` [T31]; `IDeprecatableNode` [T34]; `ITargetInclusion`, `ISchemaReaderServices` [T35]; `IDuplicateEntryRefusal` [T36]; `IModelBuilderParts` [T38 merge] |
| Diagnostics (stainlex-only) | `Parameter/StyleNotHonoured` [T38; plan-approved, D52]; `Config/KeyNotApplicable` [T36; named by the user in D49, listed for completeness] |

- ⚑ `dropPathNull` [P10]: it says what it removes and reads acceptably verb-first, but
  `toNonNullablePathType` would follow the `toX` family for a pure mapping.

### `@stainlex/target-typescript`

| Kind | Names |
|---|---|
| Services | `NamingOverrideService`, `NamingOverrideShapeService` [T33]; `ScalarCompositionService` [P5]; `MemberExclusionService` [T35]; `RequestEntryService` [T39]; `PatternValueService`, `PatternCharacterService`, `ScalarValueService`, `TestValueFindingService` [T44]; `PageFieldService`, `PageNavigationService`, `PaginationFileService` [T43] |
| Functions | `isTypeAliasType`, `buildTypeAlias`, `createTypeValueServices` [T26]; `qualifyGlobalName` [T32]; `SourceFileRendererService.buildDocComment` [T34]; `listTestShapes` [P5]; `listUnsatisfiedSecurityShapes` [P12]; `narrowLists` [P9]; `findAliasedModelName` [T48] |
| Interfaces and parameters | the `ITypeRenderer` parameter [T27]; `ITestValueFindings` [P5]; `ITestValueParts` [T44]; `IResourceMethodParts` [T39]; `IOperationSecurity` [P12] |
| Constants, values and files | `reservedTypeNames`, `reservedTypeNamesByTarget`, `shadowedGlobalNames`, `arrayTypeName`, `mapTypeName` [T32]; `noValueConstraints` [T44]; `wholeBodyLocal` [T40]; the file `ignored-response.constant.ts` [T40]; the generated public path `src/pagination.ts` [T43-b] |

### `@stainlex/openapi`

- `resolveParameter`, `resolveRequestBody`, `resolveResponse`, `resolveAs` [T41].
- `buildKindGuard` [T41]: renamed in the fix wave from `kindGuard`, a noun (§2).

### `@stainlex/core`

- `outputExcerpt`, `outputHead`, `outputChars` [P10].

### Tests, fixtures and tools

- `stub-server.spec-support.ts` [T37].
- The fixtures `CardStatus`/`card_status` [T26] and `stainless.subresource-models.yml` [T31].
- The parity names `ISurfaceCase`, `SurfaceCheck`, `surface-runner.ts`, `ISurfaceExpectation`,
  `i-parity-reference.ts`, `i-api-md-surface.ts`, and the `reference.json` keys `apiMdUrl`,
  `apiMdSha256`, `apiMdCacheFile` [T45].
- The benchmark names `prunableCodes`, `addMisspeltClientSettings` [P12].

## 2. Names the final fix wave added or changed

| Name | Package | Why |
|---|---|---|
| `UnwritableShapeKind.contentSerialisedParameter` (was `contentSerialisedQuery`) | writer-kit | I5: the refusal now covers path parameters too. |
| `MethodShapeService.listContentParameterShapes` (was `listContentQueryShapes`) | target-typescript | I5, the same widening. |
| `isParamsField`, `isPositionalArgument` | sdk-model (`parameter-presence.constant.ts`) | I2: the one params-field and positional-argument rule. |
| `emptyPageStopPurposes`; `PaginationPurposeCheckService.checkEmptyPageStop` | sdk-model | I1: the stop fields an `offset` or `page_number` scheme needs under `continue_on_empty_items`. |
| `TestValueFindingService.recordUnfilledRequired`; `TestValueService.renderPropertyValue` | target-typescript | Row 39: a required property with no finite test value is recorded. |
| `TypeReferenceService.findUncarriedPointer` (replaces `isDeclaredModelSchema`) | sdk-model | Row 15: a body's uncarried overrides are located at the component its `$ref` names. |
| `ISchemaContext.generatedTargets` | sdk-model | M7: the generated targets choose the severity of an uncarried override. |
| `buildKindGuard` (was `kindGuard`) | openapi | M14: verb first. The other proposal was `requireKindKey`; `require…` is kept for helpers that narrow and return. |
| `listBoundFields`, `listParamsLocations`, `isParamsDestructured` in the new function file `constants/params-argument.constant.ts` (the last two were `TypeDeclarationService` methods; `MethodShapeService.listBoundFields` is gone) | target-typescript | M4: one rule for the locals a destructured `params` argument binds, read by the local-name refusal and the request writer. |

## 3. UNCONFIRMED register

Every choice M1b made that no Stainless source confirms (D38). "C" means the code carries the label and
"W" the wiki; ✓ was there at the review or added in its fix wave (marked "fix wave").

| # | Choice | Where | C | W |
|---|---|---|---|---|
| 1 | Single-carrier rule for `x-stainless-naming` overrides (type, else union variant, else `NotYetHonoured`) | `schema-extension.service.ts`; [F8](../../02-spec/f08-openapi-extensions.md) | ✓ fix wave | ✓ fix wave |
| 2 | `type_name` PascalCased with SDK casing, `custom_casings` winning (T33-b, M76/Q14) | `naming-override.service.ts`; [F7](../../02-spec/f07-models-and-naming.md) | ✓ | ✓ |
| 3 | Sent-default form `x === undefined ? d : x` (T39-a) | `request-entry.service.ts`; [F19](../../02-spec/f19-serialisation-and-presence.md) | ✓ | ✓ |
| 4 | `deepObject` with no `explode` read as exploded (T38) | `parameter-serialisation.service.ts`; F19 | ✓ | ✓ |
| 5 | `dropPathNull`: a path parameter's `nullable` dropped (P10) | `method-parameter.service.ts`; F19 | ✓ | ✓ |
| 6 | Untyped path parameter written as `encodeURIComponent(String(x))` (P10) | `request-entry.service.ts`; F19 | ✓ | ✓ |
| 7 | Whole bodies, and named query or body params, as positional arguments (M48, T40) | `body-parameter.service.ts`, `request-entry.service.ts`; F19 | ✓ | ✓ |
| 8 | Empty-object whole body written as its named empty interface (T40-b) | `body-parameter.service.ts`; F19 | ✓ | ✓ |
| 9 | Refusing a config with no option that supplies a required credential (P12-b) | `client-shape.service.ts`; pending work §2; [F11](../../02-spec/f11-authentication.md) | ✓ | ✓ fix wave (F11) |
| 10 | An undefined scheme name kept in its alternative (P12-d); the diagnostic is catalogued | `carried-extension.service.ts`; F11 | rule stated | rule stated (low risk: `Security/SchemeNotFound` is an Error either way) |
| 11 | Q33: a collapsing declared model written as a type alias (`type OnlyCard = Card`) | `TypeDeclarationService.isTypeAliasType`; [Q33](../../06-decisions/open-questions.md); [F21](../../02-spec/f21-typescript.md) | ✓ | ✓ |
| 12 | T27-a/Q30: hump rule for plural initialisms (`URLs` → `UrLs`) | `ModelNamingService.resolveTitleName`; Q30 | ✓ | ✓ |
| 13 | T28-a: a property declared with the same type but different optionality goes through `&`, not `extends` | composed-type writer; F21 | ✓ | ✓ |
| 14 | T29-b/Q31: a params model's own fields written as authored | `type-position.service.ts`; Q31 | ✓ | ✓ |
| 15 | T30-a/e and Q32: index-signature widening and its refusals | `IndexSignatureService`; Q32 | ✓ | ✓ |
| 16 | T31-a/b: nested model link `a.b.model` and nested `x-stainless-model` path | `formatModelLink`/`parseModelLink`; F7 | ✓ | ✓ (citations added in the fix wave) |
| 17 | T32-a: SDK-wide `globalThis.` qualification when `Record`/`Array` is declared | `TypePositionService.qualifyGlobalName`; F21 | ✓ | ✓ |
| 18 | R16: `isStandalone` takes the last resource name for every target | method-type-naming; F7 | ✓ | ✓ |
| 19 | R9: `deduplicate` as a JSON pointer or a bare name; T36-a: a `$ref` entry → `Config/NotYetHonoured` | `ModelReferenceService`; F7 | ✓ | ✓ |
| 20 | T36-b: whether `positional_params`/`unwrap_response`/`body_param_name` apply to an alias | method and alias messages; [F6](../../02-spec/f06-resources-and-methods.md) | ✓ | ✓ |
| 21 | Q22: whether Stainless reads `style`/`explode` at all; `Parameter/StyleNotHonoured` is stainlex-only | `query-style.constant.ts`; [F4](../../02-spec/f04-diagnostics.md); Q22 | ✓ | ✓ |
| 22 | T43-c: an offset empty page steps by page size, else stops; `fake_page` never pages. Without a stop field, `continue_on_empty_items` is refused (I1, fix wave) | `page-navigation.service.ts`, `pagination-purpose-check.service.ts`; [F13](../../02-spec/f13-pagination.md) | ✓ | ✓ |
| 23 | T35-a: a union with every variant excluded is refused (`emptyUnion`) | `member-exclusion.service.ts`; F7 | ✓ | ✓ |
| 24 | T42-b: two schemes writing one header name are refused | `client-shape.service.ts`; F11 | ✓ | ✓ |
| 25 | An API key in the query is refused (documented, but no TypeScript output seen) | `client-shape.service.ts`; F11 | ✓ | ✓ |
| 26 | `disable_base64` beside bearer or an API key refused; non-Latin-1 under `disable_base64` | `client-shape.service.ts` (`listMisplacedAuthKeys`); F11 | ✓ fix wave | ✓ |
| 27 | P1 (proof ledger): M18 plain-string `custom_casings` honoured | config reader; Q13 | ✓ | ✓ |
| 28 | P3 (proof ledger): a schemaless non-DELETE response stays `unknown` with `Schema/TypeMissing` | endpoint-shape report; Q12 | ✓ | ✓ |
| 29 | T37-b: the bare `Path param:` prefix without a description | `typescript-output-observed.md`; F21 | ✓ | ✓ |
| 30 | The owners the plan does not pin (verbs, media types, collisions, nesting) | `unwritable-shape-owners.constant.ts` | ✓ | ✓ |
| 31 | T33 R15/33-R2: the array suffix on a declared model's schema → `NotYetHonoured` | `schema-extension.service.ts`; F8 | ✓ | ✓ |
| 32 | The `x-stainless-naming` categories (snake_case names accepted unvalidated) | `schema-extension.service.ts` | ✓ | ✓ |

The non-Latin-1 note in the shipped runtime comment carries no UNCONFIRMED label on purpose: a label
must not ship into a customer's SDK runtime file, and F11 carries it (final review row 23).

## 4. Decisions waiting on the user

1. **F7 acceptance 2 rewrite** (task 33; matches 33-R3(1) and R8). Sign it off or overturn it.
2. **T38-a.** The plan's `IParameterModel.queryEncoding` and `QueryEncoding` were removed (no reader;
   query encoding is client-wide). Accept, or restore them.
3. **Q33, the lone-`allOf` form.** Choose between `type OnlyCard = Card` (current) and
   `interface OnlyCard extends Card {}` (Q28 counter-evidence).
4. **`scalarComposition`** (final review M3). Merge it into `testValue`, or rename it (§1).
5. **Kinds that carry several refusals** (M2). `securityScheme` carries three (a scheme the writer
   cannot send, a misplaced `x-stainless-auth` key, and P12-b) and `unsafeLocalName` two. Split them
   (names to confirm), or relax the enum's "one kind per distinct refusal" rule.
6. **Memo state on services** (M6). `TypePositionService`, `MemberExclusionService` and
   `NamingOverrideService` keep a WeakMap memo. Ratify a convention for a pure memo keyed by an
   immutable input, or have `write` compute the written model once and pass it to the finder.
7. **Digest and P12-b** (M10). A digest-only operation lints clean but cannot authenticate, because a
   bound digest option counts as supplying its scheme. Refuse it as `securityScheme`, or keep it and
   label the choice on F11.
8. **I1's fix shape**, built in the fix wave: `Config/NotYetHonoured`, with no `hasNextPage` override,
   for `continue_on_empty_items` without a stop field. Confirm it.
9. **The names** in §1 and §2, including the ⚑ items.
10. **The memory-heavy runs**, both sign-off conditions: the final benchmark numbers, and the Atoa
    check (D45) at the fix-wave HEAD (final review I4).
11. **Earlier items still open** in [pending work](../../05-roadmap/pending-work.md) §0: push or merge
    `m1-pipeline` (local only); keep `.superpowers/sdd/` until this page is confirmed, then decide
    whether to delete it.
12. **The UNCONFIRMED choices with the highest cost if wrong**, for an explicit accept: whole bodies as
    positional arguments (§3 row 7), the P12-b refusal (row 9), the single-carrier rule (row 1) and the
    `type_name` casing (row 2).

## Decisions (2026-11-05)

The user decided §4 on 2026-11-05, and this page is **confirmed**. The tables above are the 2026-11-04
record and are not rewritten (a versioned page takes dated appends only), so the renames below replace the
names in §1, §2 and §3. Recorded as [D56 and D57](../../06-decisions/decision-log-phase-1.md).

| §4 item | Decision | Where it landed |
|---|---|---|
| 1. F7 acceptance 2 rewrite | **Accepted.** | [F7](../../02-spec/f07-models-and-naming.md) |
| 2. T38-a `queryEncoding` | **Removal accepted.** `IParameterModel.queryEncoding` and `QueryEncoding` stay removed. | F19 |
| 3. Q33 lone-`allOf` form | **Keep `type OnlyCard = Card`.** Still UNCONFIRMED (D38). [Q33](../../06-decisions/open-questions.md) is resolved. | D56 |
| 4. `scalarComposition` | **Renamed `unsatisfiableComposition`**, which covers lists and non-object parts too. Owner F35 (M2), unchanged. | enum, owners constant, tests; [F35](../../02-spec/f35-tests-and-mock-server.md) |
| 5. Kinds with several refusals (M2) | **Split**, keeping "one kind per distinct refusal" (below). | enum, owners constant, `client-shape.service.ts`, `method-shape.service.ts`; F11, F21 |
| 6. Memo state on services (M6) | **Convention ratified**: a `WeakMap` memo is allowed only when it is pure, keyed by an immutable input object and the service's only state. `TypePositionService`, `MemberExclusionService` and `NamingOverrideService` use it. | [code conventions](../conventions/code-conventions-v1.md) |
| 7. Digest and P12-b (M10) | **Refuse a digest-only operation**, as `missingCredentialOption`. A digest scheme does not count as supplied for TypeScript, and the message says digest is not written for TypeScript. | `listUnsatisfiedSecurityShapes`; [F11](../../02-spec/f11-authentication.md) |
| 8. I1's fix shape | **Confirmed**: `Config/NotYetHonoured`, with no `hasNextPage` override, for `continue_on_empty_items` without a stop field. | [F13](../../02-spec/f13-pagination.md) |
| 9. The names | **Accepted**, with one rename: `dropPathNull` becomes `toNonNullablePathType`. Every other §1 and §2 name stands, including the ⚑ items other than the two renames here. | `method-parameter.service.ts` |
| 10. Memory-heavy runs | The **benchmark is to be restarted**; the controller runs it. The Atoa check (D45) is still to run. | [pending work](../../05-roadmap/pending-work.md) |
| 11. Earlier open items | **Agent worktrees removed.** Pushing or merging `m1-pipeline`, and keeping `.superpowers/sdd/`, stay open in pending work. | pending work |
| 12. Highest-cost UNCONFIRMED choices | **Accepted**: whole bodies as positional arguments (§3 row 7), the P12-b refusal (row 9), the single-carrier rule (row 1) and the `type_name` casing (row 2). | see below |

### The split kinds (decision 5)

| Was | Becomes | Raised for | Owner |
|---|---|---|---|
| `securityScheme` | `unsupportedSecurityScheme` | a scheme whose credentials the TypeScript writer cannot send (only bearer, basic and header API keys are written) | F11 (M2) |
| | `misplacedAuthKey` | an `x-stainless-auth` key on a scheme it does not apply to | F11 (M2) |
| | `missingCredentialOption` | operations that need credentials no client option supplies (P12-b), including a digest-only operation (decision 7) | F11 (M2) |
| `unsafeLocalName` | `unsafeLocalName` (kept) | a reserved, or already used, local name | F21 (M2) |
| | `duplicateParamsField` | two params fields of one name | F21 (M2) |

`securityScheme` no longer exists as a kind. (`SpecNodeKind.securityScheme` and
`ExtensionPlacement.securityScheme` are other enums and are unchanged.)

### Renames that replace §1 names

| Was | Is |
|---|---|
| `UnwritableShapeKind.scalarComposition` | `UnwritableShapeKind.unsatisfiableComposition` |
| `dropPathNull` (§1 sdk-model, §3 row 5) | `toNonNullablePathType` |
| `UnwritableShapeKind.unsafeLocalName` (§1 writer-kit) | `unsafeLocalName`, plus the new `duplicateParamsField` |

### UNCONFIRMED rows accepted (decision 12)

Rows 1, 2, 7 and 9 of §3 were **accepted 2026-11-05**. They stay labelled UNCONFIRMED, because the user's
acceptance is not a Stainless source (D38): row 1 (single-carrier rule), row 2 (`type_name` casing), row 7
(whole bodies as positional arguments) and row 9 (the P12-b refusal, now `missingCredentialOption`).

### Found while applying the splits (not decided)

Two kinds still carry two distinct refusals, which the enum's rule forbids. Neither was in the user's list,
so neither was changed:

- `multipleSecuritySchemes`: more than one scheme under per-endpoint security, and two schemes that write
  one header (`client-shape.service.ts`).
- `intersection`: an `allOf` whose parts declare one property with different types, and an index-signature
  conflict (extras beside an `allOf` part no object can merge, or a property no widened index fits;
  `index-signature.service.ts`).

`unsatisfiableComposition` and `testValue` each list several reasons, but each is one refusal: no test value
can be derived.

### Second split (2026-11-05)

The user split the two kinds listed under "Found while applying the splits" above, keeping the rule "one
kind per distinct refusal". That earlier note is a record of the moment and is not rewritten: as of this
dated line, **no kind carries two distinct refusals for those two**.

| Was | Becomes | Raised for | Owner |
|---|---|---|---|
| `multipleSecuritySchemes` | `multipleSecuritySchemes` (kept) | more than one security scheme under per-endpoint security | F11 (M2) |
| | `duplicateAuthHeader` | two security schemes that would write the same HTTP header | F11 (M2) |
| `intersection` | `intersection` (kept) | an `allOf` whose parts declare one property with different types | F21 (M2) |
| | `indexSignatureConflict` | a property or an index signature that does not fit the index a composed model declares, or extras beside an `allOf` part no object can merge | F21 (M2) |

Each new kind has the owner of the kind it split from, an enum member with JSDoc, and a test that asserts
the new kind in its case and the old kind in the remaining case.

## Related

- [M1a names to confirm v1](m1a-names-to-confirm-v1.md), the page this one follows.
- [M1b pre-flight rulings v1](m1b-preflight-rulings-v1.md) and the
  [phase 1 decision log](../../06-decisions/decision-log-phase-1.md).
- [Pending work](../../05-roadmap/pending-work.md) §0 and §2.

## Test-value fix names (2026-11-06)

The benchmark test-value fix (tasks T0–T18 of the M1b test-value plan, batches D1–D5) introduced these
names. Diagnostic codes are listed first because users see them; the rest are internal. Names the user
already chose are marked ✓.

### Diagnostic codes (stainlex-only)

| Code | Severity | Meaning |
|---|---|---|
| `Test/ValueOmitted` ✓ | Warning | a test value with no valid derivation was left out, or its test skipped |
| `Build/TestsSkipped` ✓ | Note | `build --skip-tests` skipped a target's test step |
| `Schema/KeywordIgnoredForType` ✓ | Warning | a keyword that does not apply to the schema's type was ignored |
| `Unsupported/NotKeyword` | Warning | a `not` form other than `not: {required}` is not modelled |
| `Schema/SiblingKeywordNotApplied` | Warning | a keyword beside a composition could not be applied (a second `pattern` or `format`, or a scalar keyword beside a model) |

T14 reuses Stainless's catalogued `Method/RequestBodyNotSupported` (user ruling 2026-11-06).

### SDK model (`@stainlex/sdk-model`)

- Fields: `IPropertyModel.isReadOnly` ✓, `requiredAlternatives` ✓, `IObjectConstraintsModel` / `objectConstraints`,
  `undeclaredRequired`, `forbiddenSets`, `IRequiredAlternativesModel` (`alternatives`, `isExclusive`),
  `IMethodModel.paramsObjectConstraints`, `IMethodModel.responseStatuses`, `IUnionTypeReference.isExclusive`,
  `IObjectTypeReference.isClosed` / `IModelDefinition.isClosed`, `IPrimitiveTypeReference.isRecursionCut`,
  `composedRequired`.
- Services and functions: `ObjectConstraintService` (`isReadOnly`, `listRequired`, `buildConstraints`,
  `requireProperties`, `hasOnlyUntypedAlternatives`), `PrimitiveModelService.applySiblingConstraints` and
  `toRecursionCut`, `ObjectModelService.buildLoneAllOf`, `ISchemaTypeBuilder.expandUndeclared`,
  `mergeStrictestConstraints`, `readValueConstraints`, `isRequestReadOnly`, `isNullSchema`, `isShareableSchema`,
  `declaresSuccessResponse`, `toPropertySnakeName`, `listUnionRequired`, `fieldKeywords`, `reportIgnoredFields`.
- Files: `constants/value-constraint-merge.constant.ts`, `constants/schema-shape.constant.ts`.
- `@stainlex/openapi`: `isForbiddenPropertySet`.

### TypeScript target (`@stainlex/target-typescript`)

- Value tree: `TestValue`, `TestValueKind` (`scalar`, `list`, `object`, `ambiguous`, `omitted`),
  `ITestScalarValue`, `ITestListValue`, `ITestObjectValue`, `ITestAmbiguousValue`, `ITestOmittedValue`,
  `ITestValueEntry` (`isOptional`), `ITestValueOutcome` (`result`, `leftOut`, `blocking`), `ITestValueOmission`
  (`wireName`, `cause`), `ITestEntryCollection` (`entries`, `marks`, `omissions`), `ITestValueScope`,
  `ITestValueMatchScope` (`typeScope`, `enteredModels`, `isCoerced`), `ITestValueContext.isCoerced`.
- Union choice: `IVariantOption`, `IVariantProbe`, `IVariantChoice`, `IUnionPart`, `IVariantCandidate`.
- Services: `TestValueObjectService`, `TestValueEntryService` (`applyOwnEntries`), `TestValueVariantService`
  (`chooseValue`, `toDiscriminator`), `TestValueMatchService` (`matches`, `matchesSource`),
  `TestValueCandidateService`, `ScalarMatchService` (`matchesPrimitive`, `matchesLiteral`),
  `TestValueOmissionService` (`pruneValue`, `pruneObject`, `holdsBlockingOmission`), `FieldSelectionService`
  (`markNeeded`), `ObjectVariantService` (`findObjectUnion`, `mergeProperties`, `hasNoCommonValue`,
  `listLiteralValues`).
- Methods: `deriveValue`, `deriveObject`, `deriveModel`, `deriveVariantObject`, `derivePrimitive`,
  `deriveUnconstrained`, `deriveEnumValue`, `derivePrunedValue`, `collectComposedEntries`, `renderPrunedValue`,
  `renderQueryValue`, `writeOutcome`, `holdsObjectInList`, `selectParamsFields`, `mergeEntries`,
  `TestValueFindingService.toOmittedValue`, `toPropertyValue` (was `recordUnfilledRequired`),
  `findOperationSkip`, `describeOperationSkip`, `PatternValueService.rejects`, `formatShapePatterns`,
  `resolveAcceptMediaType`, `toMediaTypeEssence`, `bodilessHttpMethods`, `listOptionEntries`,
  `reportIgnoredBody`, `dropBodilessRequestBodies`, `dropOperationBodies`, `ITestField`, `ITestFieldSelection`.
- Writer port: `ITargetWriter.inspect`, `ITargetInspection`, `ITargetWarning` (`code`, `specPointer`,
  `description`), `UnwritableShapeFinderService.inspect` / `inspectMethod`, `EndpointTestFileService.inspectTests`,
  `TargetBuildService.reportTargetWarnings`, `testValueOmittedCode`, `IResourceMethodParts.literalTypeService`.
- Files: `constants/accept-media-type.constant.ts` (was `ignored-response.constant.ts`, which row 39-era tables
  above still name), `constants/jest-worker-count.constant.ts` (`resolveJestWorkerCount`).
- Literal test values chosen by stainlex (UNCONFIRMED): ipv4 `192.0.2.1`, ipv6 `2001:db8::1`, hostname
  `example.com`, `byte` as `A`×4k, the map key `key`, padding with `x`, the appended `.` then space, and the
  skipped-test form `// skipped: <reason>` + `test.skip(title, async () => {})`.

**Confirmed (2026-11-06).** The user kept `Unsupported/NotKeyword` and `Schema/SiblingKeywordNotApplied`, and
accepted every internal name and literal test value in this section as listed.

## Benchmark fix names, D6 (2026-11-06)

The last benchmark fix round (a `readOnly` only on a `$ref` target, and a `not` over `anyOf` alternatives) added:

- `@stainlex/openapi`: `listForbiddenPropertySets`, which replaces the exported `isForbiddenPropertySet` listed
  above (that name is now a private type guard in the same file), the private guard `isForbiddenAlternatives`,
  the constant `forbiddenAlternativesKeys`, and the interfaces `IForbiddenPropertySetSchema` and
  `IForbiddenAlternativesSchema`.
- `@stainlex/artefacts`: `MockSpecFileService.dropTargetReadOnlyMarkers`.

**Confirmed (2026-11-06).** The user accepted all of these names as listed.
