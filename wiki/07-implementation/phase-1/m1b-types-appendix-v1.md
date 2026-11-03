---
title: M1b types plan appendix (v1) — names and research
version: 1
status: approved 2026-11-02 (D52); amended by pre-flight rulings 2026-11-03
milestone: M1b
---

# M1b types plan appendix (v1)

The names to confirm and the D38 research follow-ups of the [M1b types plan v1](m1b-types-plan-v1.md)
(tasks 26–36), moved here to keep that plan within the wiki's page budget. Task numbers refer to the plan.

## Names to confirm

| Kind | Proposed | For |
|---|---|---|
| Code | `LiteralTypeService` (`renderEnum`, `renderConstant`, `renderUnion`), `TestValueService`, `ComposedTypeService`, `TypePosition`, `UnionVariantService`, `ResourceKeyCheckService`, `SchemaExtensionService`, `ModelSourceService`, `reservedTypeNames` (writer and source) | T26–T29, T31–T33 |
| Field | `IMethodModel.paramsComposedModels`; `IModelDefinition.resourcePath` (replaces `resourceName`), `isParamsForced`, `specPointer: string \| null`; `deprecation: IDeprecationModel \| null` on models and properties; `excludedTargets`, `deprecation` on properties and union variants; `namingOverrides` on object, union, enum and array references | T28, T31, T34–T36 |
| Owner moves | `intersection` narrowed to conflicting part properties → `F21 (M2)`; `namingOverride` on an inline schema → `F7 (M2)`; `arraySuffix` → `F21 (M2)` only if T25 cannot settle it | T28, T33 |
| Ruling | an index type that a property does not satisfy widens to the union of both (UNCONFIRMED) | T30 |

## Research tasks under D38

Researched in [proof plan Task 25](m1b-proof-plan-v1.md#task-25-the-d38-research-q11q15-and-every-m1b-unknown);
each row's follow-up runs inside the owning task when the research overturns the fallback.

| Item | Fallback | Follow-up if the fallback proves wrong |
|---|---|---|
| Enum and union rendering, the `(string & {})` trigger | literals for enums; widening only for a union of literals and their primitive | **27-R1:** move widening into `renderEnum` or narrow its trigger; regenerate the acme expectations |
| Inline object union variants | written in place (M30) | **27-R2:** declare `<Parent>.<VariantName>` namespace members through `NestedTypeNamingService` |
| v1 merging's difference kind (Q11) | `inconsistentSimplification`, pinned | **27-R3:** relabel the kind; unpin any of the four Q11 kinds the research pins, implementing each in `NormalizerService` |
| `allOf` composition in TypeScript (`extends` versus `&`) | `extends` for interface models, else `&` | **28-R1:** write the published form in `ComposedTypeService` |
| `param_model` in TypeScript | params model in request positions, no helper | **29-R1:** add the helpers or positions the research shows |
| Index type that a property breaks | widened union | **30-R1:** write Stainless's form (for example `unknown`) and record it |
| `x-stainless-naming` placement and precedence (Q14) | any schema and operations; `custom_casings` wins | **33-R1:** narrow the honoured scope (others `OAS/ExtensionMisplaced`) or flip precedence in `ModelNamingService` |
| Array suffix effect (M55) | refused, owner `F21 (M2)` | **33-R2:** write the suffix rule and remove `arraySuffix` |
| Skip/only rule (§2.4, Q15 sources) | D47: skip wins everywhere | **35-R1:** implement the confirmed rule in the one resolver; update F6 and F7 |
| `force_params_generation` in TypeScript | model-only | **36-R1:** write the params form the research shows, or keep model-only with its cost |
| `custom_casings.snake` in file names (§2.7) | unused by `toFileName` | **31-R1:** apply `snake` in `TypeScriptNamingService.toFileName` for resource and model files |
| Inferred names, `standalone_api`, `use_namespace_in_type_names`, JMESPath values (Q13) | rulings M14–M17, M30, M32, M33 | **33-R3:** change `ModelNamingService` or `MethodTypeNamingService`; re-derive `exported-type-names.json` from the F7 rules |
| `suggest_all_potential_models` (Q15) | D22 Warning | **36-R2:** honour it in `ModelRecommendationService` |
| `custom: true` (Q15) | refused until F37 | none in M1b: F37 is phase 2; the outcome is recorded on F37's page |

## Errata (Task 25 research)

Task 25 researched these rows on 2026-11-02 ([open questions](../../06-decisions/open-questions.md)
Q11–Q29; [raw evidence 09](../../99-method/raw/09-m1b-research.md)). This erratum belongs to the
[types plan](m1b-types-plan-v1.md), which is at its page budget. A fallback that the research confirms, or
leaves unconfirmed, keeps its plan text and needs no follow-up.

| Follow-up | State | What the research found |
|---|---|---|
| **27-R2** | **active** | Inline object union variants are declared as namespace members, `<Parent>.<Variant>` (openai-node `Custom.Text \| Custom.Grammar`). Do not inline them, and update F7's naming paragraph. How variant names derive from titles is UNCONFIRMED, so keep the 2026-02-23 order (model, `x-stainless-variantName`, title, components name, `UnionVariant<n>`) |
| **33-R1** | **active** (scope only; narrowed on absence of evidence) | `x-stainless-naming` is documented on schemas and property schemas. Anthropic also uses it on inline variants and array `items`. No source places it on an operation, so an operation placement raises `OAS/ExtensionMisplaced`. Precedence is unchanged: `custom_casings` wins (UNCONFIRMED) |
| **33-R2** | **active** | `x-stainless-typescript-use-array-suffix` names the array item as its singular plus `Item` (`Request.RequestItem`). Write that rule and remove the `arraySuffix` refusal (M55 superseded) |
| **33-R3** | **active** | Three changes, plus one check: |
| | | (1) A model covers only `$ref`s to its schema; structural copies need `deduplicate`. Drop fingerprint matching (M14 superseded); `deduplicate` stays not yet honoured (M28). Keep the Anthropic parity case green: if the loader turns `$ref`s into inline copies, re-key the matching on `$ref` identity rather than deleting the matcher. |
| | | (2) An inline array response's item is `<Response>Item`, a namespace member (Cloudflare `ScanBulkCreateResponse.ScanBulkCreateResponseItem`). This supersedes part of M30; update F7's naming paragraph. |
| | | (3) `standalone_api: true` keeps the resource's own name in TypeScript (Isaacus `UniversalCreateParams`). `resolveTypePrefix` must not return `''` for TypeScript. |
| | | Check: a JMESPath `openapi_uri` is valid in Stainless. Raise `Config/NotYetHonoured`, not `OAS/ReferenceNotFound`. Then re-derive `exported-type-names.json`. |
| **36-R2** | **active** | `settings.suggest_all_potential_models` suggests every schema that could be a model as `Model/Recommended`, not only repeated ones |
| **27-R1** | **active** (expectation) | A plain `enum` is not widened, and a string beside `const`s widens. T27 matches Anthropic's last-position `(string & {})`, written last although the spec puts the string first. openai-node writes it first in one case, where the spec order is unknown (UNCONFIRMED) |
| 27-R3 | inactive | None of the four Q11 kinds is pinned (M75 stands) |
| 28-R1 | inactive | `extends` for a model entry is confirmed (requirements page; openai-node). No `&` was observed, so the fallback stands |
| 29-R1 | inactive | `param_model` is documented as generating conversion helpers, but no TypeScript use was found |
| 30-R1 | inactive | `[k: string]: unknown` is confirmed beside properties for `additionalProperties: true`. A typed index that a property breaks was not observed |
| 31-R1 | inactive | Whether `snake` reaches file names is UNCONFIRMED (Q17) |
| 35-R1 | inactive | D47 is confirmed: `skip` wins, with `Unsupported/SkipAndOnly` [W] |
| 36-R1 | inactive | `force_params_generation` semantics are confirmed, but its TypeScript form was not seen |

## Pre-flight rulings

The [M1b pre-flight rulings v1](m1b-preflight-rulings-v1.md) (2026-11-03) override this page where they disagree.
