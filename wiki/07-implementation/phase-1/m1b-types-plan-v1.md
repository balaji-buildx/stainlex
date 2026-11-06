---
title: M1b types plan (v1) — tasks 26–36
version: 1
status: approved 2026-11-02 (D52); amended by pre-flight rulings 2026-11-03
milestone: M1b
---

# M1b Real APIs — Types Implementation Plan (tasks 26–36)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one commit on the local branch `m1-pipeline` (D40). Never push.
>
> **Execution order (D48, D50).** M1b runs [proof plan](m1b-proof-plan-v1.md) **Task 25 (research) first**,
> then this plan's tasks 26–36, then the [methods plan](m1b-methods-plan-v1.md) (37–44), then the rest of the
> proof plan (45–48). M1b coding starts only after the M1a final review and its fix wave (D43).

**Goal:** Write every type shape the SDK model already carries for **stainlex**, the open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration: enums and unions
as TypeScript unions, `allOf` compositions and params models (D55), objects with an index signature, models under sub-resources, naming overrides, the
array suffix, a per-target naming hook, deprecation and target inclusion on every placement, and the last
model keys.

**Architecture:** `ISdkModel` stays the only writer input. Each task removes one or more
`UnwritableShapeKind`s from `TypeScriptWriter.findUnwritableShapes` by writing them, so a refusal
disappears only when its output exists, and `lint` and `build` keep agreeing. Two seams move: target
naming knowledge leaves `@stainlex/sdk-model` for an `ITargetWriter` hook (D46), and test values for enums
and unions move with the types that need them (F35's other parts are methods-plan Task 44).

**Tech Stack:** as the [config plan](m1a-config-plan-v1.md); no new dependency.

**Spec:** [M1 design v1](m1-design-v1.md) §3B (F7, F21 rows), §4, §5, §8; D41, D42, D44–D49 in the
[decision log](../../06-decisions/decision-log-phase-1.md); [F7](../../02-spec/f07-models-and-naming.md),
[F8](../../02-spec/f08-openapi-extensions.md), [F21](../../02-spec/f21-typescript.md),
[F19](../../02-spec/f19-serialisation-and-presence.md) (open enums); [`ISdkModel` review](sdk-model-review-v1.md)
§2.1, §2.2, §2.4–§2.7; [pending work](../../05-roadmap/pending-work.md) §1; rulings M7, M15, M20, M28–M30,
M33, M41, M43, M45, M55, M75, M76 (`.superpowers/sdd/m1a-model-plan-v1/progress.md`).

## Global Constraints

All of the [config plan's Global Constraints](m1a-config-plan-v1.md#global-constraints) and the
[model plan's](m1a-model-plan-v1.md#global-constraints) bind all three M1b plans, plus:
- **Research first.** Every pinned fallback marked "(T25)" is replaced by Task 25's outcome where the
  research settles it; the follow-up named in [Research tasks under D38](#research-tasks-under-d38) then
  runs inside the owning task, never as a later patch.
- **Writer rule, closed.** A task that writes a shape deletes its refusal from
  `packages/targets/typescript/src/services/{type-shape,method-shape,client-shape,unwritable-shape-finder}.service.ts`
  and, when no refusal of that kind is left, the `UnwritableShapeKind` member and its `ownerByKind` row
  (`packages/targets/typescript/src/constants/unwritable-shape-owners.constant.ts`). A kind narrowed, not
  cleared, gets its new owner string. After Task 44 no `ownerByKind` value says `(M1b)` (checked in Task 48).
- **Supersedes.** Each task names the M1a rulings it replaces; the ledger records each as superseded.
- **Parity never regresses.** Every task touching `packages/targets/typescript` runs `pnpm test:parity`:
  the 23 M0 cases stay green; an M1 or M2 case that passes early is promoted in that task (parity plan §3).
- **Budget splits are part of the task.** Counted lines (ESLint `max-lines`, blanks and comments skipped) at
  HEAD `99c031c`: `sdk-model.module.ts` 286, `resource-tree.service.ts` 299, `type-reference.service.ts`
  279, `union-model.service.ts` 231, `enum-model.service.ts` 229, `object-model.service.ts` 207,
  `model-naming.service.ts` 211, TS `type-declaration.service.ts` 208, `endpoint-test-file.service.ts` 209.
  Re-measure with `npx eslint --rule '{"max-lines":["error",{"max":250,"skipBlankLines":true,"skipComments":true}]}' <file>`
  before editing; a file that would pass 300 is split in the same task as named.
- **Stainless shapes are cited, never guessed.** Each TypeScript shape below cites the public
  `@anthropic-ai/sdk@0.85.0` (MIT, a Stainless-generated SDK, installed as the parity reference) as Task 25
  records it, or is UNCONFIRMED with a ruling.
- **`pnpm check` stays green between tasks.** The M1a e2e asserts that `test/fixtures/acme/m1/stainless.yml`
  fails only with M1b-owned refusals; each task that clears one updates that assertion's expected list, and
  the task that makes the fixture build flips it to "builds" (proof plan Task 48 replaces it). Until then, a
  task's "the acme fixture builds" test builds `stainless.buildable.yml`, which the task extends with the
  shapes it writes; Task 48 deletes it once `stainless.yml` builds.
- **No Atoa names in stainlex.** Fixtures are synthetic (`acme`) or the Anthropic parity reference.

## Review Focus

1. **An enum with a `null` member and an `x-stainless-const` single member** writes `'a' | 'b' | null` and
   the literal type respectively, never `string`. Test in Task 26.
2. **A discriminated union whose variant is an inline object** writes the object literal in place, with
   the discriminator constant, and its generated test value sets that constant. Task 27.
3. **A pure map (`additionalProperties` only) declared as a model** writes `interface X { [k: string]: T }`,
   and one with `additionalProperties: false` writes no index signature. Task 30.
4. **Two sub-resources declaring models with the same config key** get distinct names under the M15
   prefix rule, or `Model/GeneratedNameClash`, never a silent overwrite. Task 31.
5. **A schema named `Record`** declared as a model compiles: the writer never refers to a shadowed global.
   Task 32.

---

### Task 26: Enums written as TypeScript unions of literals (F21, F19 open enums; review §2.6)

**Files:** Modify TS `services/type-declaration.service.ts` (split `services/literal-type.service.ts` out:
literal and enum rendering), `services/type-shape.service.ts`, `unwritable-shape-finder.service.ts`,
`services/endpoint-test-file.service.ts` (split `services/test-value.service.ts` out: every test value, so F35 grows there), `resource-type-declaration.service.ts`; writer-kit
`enums/unwritable-shape-kind.enum.ts`; the owners constant. Test `type-declaration.service.spec.ts`,
`literal-type.service.spec.ts`, `test-value.service.spec.ts`. Fixture `test/fixtures/acme/m1/`.

**Interfaces:** Produces `TestValueService.renderValue(type: TypeReference, name: string, context: ITestValueContext): string | null`;
`LiteralTypeService.renderEnum(reference: IEnumTypeReference): string` and
`renderConstant(reference: IConstantTypeReference): string`; `TypeDeclarationService.buildModelDeclaration`
writes `export type <Name> = <type>;` for a model whose `nonObjectType` is an enum, constant, primitive or
array.

Pinned: an enum writes its members' literals in spec order joined by ` | `, `| null` when nullable
(`StopReason` in the reference SDK, T25). Widening with `(string & {})` is **not** an enum rule: it belongs to
a union of an enum and its open primitive (Task 27). A member's `name` (`x-stainless-renameMap`),
`description` and `deprecation` change no TypeScript output (T25: the reference SDK writes none on
literals); they stay model-carried. A declared model that is an enum, constant, primitive or array is a
type alias, clearing `nonObjectModel` for those kinds (a union model is Task 27's, an empty object
methods-plan Task 39's). **Test value:** an enum's is its first non-`null` member (F35, D41), a constant's
its own value. **Supersedes:** the config plan's writer-rule exception ("an enum keeps M0's output") and
model-plan Task 15's enum writer line.

- [ ] **Step 1: Write the failing tests:** `an enum [end_turn, max_tokens] writes 'end_turn' | 'max_tokens'`;
  `enum [a, b, null] writes 'a' | 'b' | null` (Review Focus 1); `a declared enum model writes export type
  StopReason = …`; `the test value of a role enum is 'user'`; `a declared array model writes export type Tags =
  Array<string>`; `the acme buildable config, extended with an enum model, builds and its generated tests compile`.
- [ ] **Step 2:** `pnpm vitest run --project unit packages/targets/typescript`; FAIL. **Step 3: Implement.**
- [ ] **Step 4:** PASS; `pnpm check`; `pnpm test:parity` (M0 `models.*` wire cases unchanged: `ModelInfo.type`
  stays a constant). **Step 5:** Commit `feat(target-typescript): write enums as unions of literals`.

### Task 27: Unions written, with v1 variant merging (F21, F7, D42)

**Files:** Modify sdk-model `services/union-model.service.ts` (split `services/union-variant.service.ts`:
naming, discriminator value), `services/normalizer.service.ts`, `constants/normalizer-differences.constant.ts`,
`interfaces/i-union-variant-model.ts`; TS `literal-type.service.ts`, `type-shape.service.ts`,
`nested-type-declaration.service.ts`, `test-value.service.ts`, the owners constant. Fixture
`test/fixtures/sdk-model/normalizer/` (a `$ref`'d union inside a union).

**Interfaces:** `LiteralTypeService.renderUnion(reference: IUnionTypeReference): string`;
`NormalizerService.mergeReferencedUnion(variants: readonly IUnionVariantModel[], isV2: boolean): IUnionVariantModel[]`.

Pinned: a union writes its variants' types in spec order joined by ` | ` (`ContentBlock`, `ToolChoice` in the
reference SDK, T25), `| null` when nullable. A union of an enum (or constants) and its own primitive writes
the literals first and `(string & {})` last (`Model` in the reference SDK; the rule's exact trigger, T25). An
inline object variant is written in place as an object literal (ruling M30: objects in unions stay inline;
cost if wrong: a named member). A declared model whose schema is a union is `export type X = …`, clearing
`nonObjectModel`. **v1 merging** (task 17 deferred minor): under v1, a variant that `$ref`s a schema which is
itself a union contributes that union's variants to the enclosing union, and `Schema/NormalizerV1Difference`
[W] is raised there naming v2; v2 keeps the reference. Its difference kind is the one Task 25 maps it to,
else `inconsistentSimplification` with `isPinned: true` (UNCONFIRMED, T25). **Test value:** the first variant
whose own test value exists; an object variant with a discriminator sets the discriminator property to its
`discriminatorValue`. Removes kind `union` (`intersection`, `composition`, `paramsModel` are Tasks 28–29, D55).
**Supersedes:** model-plan Task 15's "union refused" writer line; M75 only as Task 25 decides.

- [ ] **Step 1: Write the failing tests:** `a discriminated union writes TextBlock | ToolUseBlock`;
  `anyOf [string, enum] writes 'a' | 'b' | (string & {})`; `an inline object variant is written in place with
  type: 'card'` (Review Focus 2); `v1 merges a $ref'd union's variants and raises one
  Schema/NormalizerV1Difference; v2 keeps the reference`; `the union test value is the first variant with its
  discriminator set`; `the acme buildable config, extended with a union method, builds and its tests pass against Prism`.
- [ ] **Step 2:** Run the sdk-model and typescript projects; FAIL. **Step 3: Implement.**
- [ ] **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,target-typescript): write unions and merge referenced variants under v1`.

### Task 28: `allOf` compositions and intersections (F21, F7; D55)

**Files:** Modify TS `type-declaration.service.ts` (split `services/composed-type.service.ts`: extends and
intersections), `nested-type-declaration.service.ts`, `type-shape.service.ts` (`listObjectShapes`),
`resource-type-declaration.service.ts`, `test-value.service.ts`, the owners constant; sdk-model
`method-parameter.service.ts` (`buildBodyFields`: `hasUnnamedParts`), `interfaces/i-method-model.ts`.

**Interfaces:** `ComposedTypeService.renderComposed(reference: Pick<IObjectTypeReference, 'properties' |
'composedModels' | 'unmergedTypes'>, body: string): string`; `IMethodModel += paramsComposedModels: readonly
IModelTypeReference[]`.

Pinned (T25 row 18): a declared model whose `composedModels` are all interface-declared models writes
`export interface X extends A, B { …own properties }`; otherwise (a composed alias or union model, an inline
object, a response type, a nested type) it writes `A & B & { … }`. `unmergedTypes` (an `allOf` entry no object
merges, a `oneOf`/`anyOf` beside properties) join as `{ … } & (U)`, `U` rendered by `LiteralTypeService`. A
request body composing declared models gets `paramsComposedModels`, its params interface `extends` them, and
the destructured rest is sent as the body; a body with `unmergedTypes` is one whole-body argument typed as
the intersection (methods Task 40). The test value merges each part's value, the first union variant for an
unmerged union. A property two parts declare with different types stays refused: `intersection` narrows to
that case, owner `F21 (M2)`. Removes `composition`. **Supersedes:** model-plan Task 15's "`composedModels`
refused" line.

- [ ] **Step 1: Write the failing tests:** `allOf [$ref Base, {properties: {id}}] declared as Account writes
  interface Account extends Base { id }`; `an inline allOf of two models writes Base & Audit & { … }`;
  `oneOf beside properties writes { kind } & (A | B)`; `a body composing Base sends Base's fields`; `a conflicting
  property stays refused, owner F21 (M2)`; `the composed test value has every part's required fields`.
- [ ] **Step 2:** Run the sdk-model and typescript projects; FAIL. **Step 3: Implement.**
- [ ] **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,target-typescript): write allOf compositions and intersections`.

### Task 29: Params models (`param_model`; F7, F21; D55)

**Files:** Modify TS `type-declaration.service.ts`, `composed-type.service.ts`, `nested-type-declaration.service.ts`,
`resource-type-declaration.service.ts` (`buildParamsDeclarations`), `test-value.service.ts`,
`unwritable-shape-finder.service.ts` (`listModelShapes`), new `enums/type-position.enum.ts`, the owners
constant; writer-kit kind enum.

**Interfaces:** `TypePosition { request, response }`; `TypeDeclarationService.renderType(reference: TypeReference,
position: TypePosition = TypePosition.response): string`.

Pinned (T25 row 19; config reference: "the param version of this response model, with conversion helpers"):
a model with `paramsModelName` is written unchanged in responses; in every request position (params fields,
bodies, their nested types and test values) a reference to it is written as its params model. TypeScript's
structural types need no conversion helper, so none is written (UNCONFIRMED). Removes `paramsModel`.
**Supersedes:** model-plan Task 16's "`param_model` refused" line.

- [ ] **Step 1: Write the failing tests:** `card with param_model cards.card_param returns Card and takes
  CardParam in create`; `a nested request use of Card is CardParam`; `the test value of a CardParam field is
  CardParam's`; `param_model raises no Unsupported/NotYetWritten`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(target-typescript): write params models in request positions`.

### Task 30: `properties` with `additionalProperties` as an index signature (F7, D41)

**Files:** Modify TS `type-declaration.service.ts`, `nested-type-declaration.service.ts`,
`type-shape.service.ts`, `test-value.service.ts`, the owners constant. Test the same specs.

Pinned: an object or model with `additionalProperties: T` writes its properties and then
`[k: string]: T` (`InputSchema` in the reference SDK writes `[k: string]: unknown`, T25); `true` or `{}` is
`unknown`; under `strict`, every property must fit the index type (TS2411, checked: `source?: string` beside
`[k: string]: string` fails), so the signature widens to `T | <each property type that T does not cover>`, plus
`| undefined` when any property is optional (UNCONFIRMED how Stainless resolves it, ruling to record). A pure map stays `Record<string, T>` written in place; a declared
pure-map model is an interface with only the signature. `additionalProperties: false` writes none. The test
value has no extra keys. Removes kind `propertiesWithAdditionalProperties` (clears the two nested `Metadata`
findings of the Atoa check, proof plan Task 46). **Supersedes:** model-plan Task 15's "properties with `additionalProperties` refused".

- [ ] **Step 1: Write the failing tests:** `metadata { source: string } + additionalProperties string writes
  source?: string; [k: string]: string | undefined` and compiles under strict; `a declared map model writes an interface with one index signature`
  (Review Focus 3); `additionalProperties false writes no signature`; `a number property beside string extras
  widens the signature and compiles`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(target-typescript): write objects with an index signature`.

### Task 31: Models declared under sub-resources (F7; ruling M43, review §2.5)

**Files:** Modify sdk-model `services/model-declaration.service.ts`, `services/resource-tree.service.ts`
(split `services/resource-key-check.service.ts`: the reserved-key and conflict reports),
`interfaces/i-model-definition.ts`, `interfaces/i-declared-model.ts`, `model-recommendation.service.ts`; config
`honoured-keys.constant.ts`; TS `resource-type-declaration.service.ts`, `resource-layout.service.ts`,
`resource-file.service.ts`. Fixture `test/fixtures/acme/m1/` (a model under `accounts.cards`).

**Interfaces:** `IModelDefinition.resourceName: string` becomes `resourcePath: readonly string[]` (config
names root first, `['accounts', 'cards']`; `['$shared']` for shared models); every reader updated.

Pinned: `resources.*.subresources.*.models` at any depth is read like a top-level `models` map; the model is
declared in its sub-resource's file and exported through the same index chain as its methods' types. Its
name is the config key PascalCased (no ancestor prefix, as top-level models; M15 governs only inferred
names). Two models with one name anywhere in the tree are `Model/DuplicateName` [E] as today. Removes the
`Config/NotYetHonoured` refusal. **Supersedes:** M41, M43.

- [ ] **Step 1: Write the failing tests:** `a model under accounts.cards is declared in
  resources/accounts/cards.ts and exported from the package root`; `two sub-resources declaring card raise
  Model/DuplicateName` (Review Focus 4); `resources.*.subresources.*.models no longer raises NotYetHonoured`;
  `a sub-resource model used by its parent's method is imported, not redeclared`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,target-typescript): read models declared under sub-resources`.

### Task 32: The per-target naming hook (D46; review §2.1)

**Files:** Modify writer-kit `ports/target-writer.port.ts`; sdk-model `services/nested-type-naming.service.ts`,
`services/model-declaration.service.ts`, `interfaces/i-sdk-model-source.ts`, `index.ts`; core
`services/build.service.ts` (split `services/model-source.service.ts`: `toModelSource`, `listEnabledTargets`);
TS `typescript.writer.ts`, `type-declaration.service.ts`, new `constants/reserved-type-names.constant.ts`.
Delete sdk-model `constants/writer-global-type-names.constant.ts`, `interfaces/i-writer-global-type-names.ts`.

**Interfaces:**
```ts
// ITargetWriter += readonly reservedTypeNames: readonly string[]      // TypeScript: ['Array', 'Record']
// ISdkModelSource += reservedTypeNames: readonly string[]             // union over the generated targets, sorted
```
Pinned: core collects `reservedTypeNames` from every writer it will generate and passes their sorted union
into the SDK model build; nested and declared names equal to one get the numbered fallback with
`Name/Collision` [W] (M33's rule, now fed by the hook). `lint` passes the same set as `build`. The top-level
shadowing fix: a **declared** model named `Record` or `Array` keeps its Stainless name (renaming a declared
model would change public surface), and the TypeScript writer then refers to the built-in as
`globalThis.Record` / `globalThis.Array` in that file only (both compile in a type position under TypeScript
5 `strict`, checked against a local `interface Record`). **Supersedes:** M33's constant (rule kept).
The union of the generated targets' reserved names is D52's choice.

- [ ] **Step 1: Write the failing tests:** `a nested Record property gets Record2 with Name/Collision from the
  writer's reserved names`; `writerGlobalTypeNames is no longer exported from @stainlex/sdk-model`; `a declared
  model Record compiles, its file using globalThis.Record` (Review Focus 5); `lint and build pass the same
  reserved names`.
- [ ] **Step 2:** Run the sdk-model, typescript and core projects; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `refactor(writer-kit,sdk-model,core): name types against each writer's reserved names`.

### Task 33: TypeScript naming overrides and the array suffix (F7, F8, F21; Q14)

**Files:** Modify sdk-model `services/carried-extension.service.ts`, `services/property-extension.service.ts`
(split `services/schema-extension.service.ts`: schema-level extensions on any schema),
`constants/honoured-extensions.constant.ts`, `enums/honoured-extension-scope.enum.ts`,
`interfaces/i-{object,union,enum,array}-type-reference.ts`, `model-naming.service.ts`; TS
`typescript-naming.service.ts`, `type-declaration.service.ts`, `unwritable-shape-finder.service.ts`,
`method-shape.service.ts`, the owners constant.

**Interfaces:** `IObjectTypeReference`, `IUnionTypeReference`, `IEnumTypeReference`, `IArrayTypeReference`
`+= namingOverrides: readonly INamingOverrideModel[]` (model-only for other targets, D31).

Pinned (T25, Q14 and M55): `x-stainless-naming` is read on **any** schema and on operations
(`honouredExtensions` scope `anywhere`); the Anthropic spec's 15 go/python/ruby/php/java/csharp entries are
carried with no TypeScript effect. A `typescript` override on a declared model renames its type; on an
operation it renames the method's types by the categories Task 25 records; on a schema TypeScript writes
inline it is still refused (`namingOverride`, owner `F7 (M2)`) unless Task 25 shows its effect. Precedence:
Task 25's outcome, else `custom_casings` wins (M76). `x-stainless-typescript-use-array-suffix` writes the
model's array alias under Task 25's suffix rule, else stays refused with owner `F21 (M2)` and ruling M55
kept. **Supersedes:** M76 (if T25 settles), M55 (if T25 settles).

- [ ] **Step 1: Write the failing tests:** `x-stainless-naming go on an inline union is carried and changes no
  TypeScript`; `a typescript type_name on a declared model renames its interface and every use`; `the
  Anthropic spec's naming entries raise no Config/NotYetHonoured`; `the array suffix renames per Task 25's rule`
  (or `stays refused, owner F21 (M2)`).
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,target-typescript): honour naming overrides and the array suffix`.

### Task 34: Deprecation on every placement (F6, F7, F8; M20; review §2.7)

**Files:** Modify sdk-model `interfaces/i-{model-definition,property-model,union-variant-model}.ts`,
`services/model-attribute.service.ts`, `target-attribute.service.ts`, `property-extension.service.ts`,
`union-variant.service.ts`, `method-extension.service.ts`, `honoured-extensions.constant.ts`; config
`honoured-keys.constant.ts`; TS `type-declaration.service.ts`, `resource-method.service.ts`.

**Interfaces:** `IModelDefinition.deprecation: string | null` becomes `IDeprecationModel | null`;
`IPropertyModel += deprecation: IDeprecationModel | null`; `IUnionVariantModel += deprecation: string | null`.

Pinned: the model `deprecated` key in all its forms, the per-language map included (M40's `defaultMessage:
string | null`), builds `IDeprecationModel`; `x-stainless-deprecation-message` is read on properties, union
variants, enum members (already) and operations (F8 still-to-build), the config winning over the spec.
TypeScript writes `@deprecated <message>` on a deprecated model, property and method for the `typescript`
entry or the default (`temperature` in the reference SDK); a union variant or enum member writes nothing
(reference SDK `Model`, T25). **Supersedes:** M20; review §2.7 bullet 1.

- [ ] **Step 1: Write the failing tests:** `deprecated: {default: old, typescript: use v2} writes @deprecated
  use v2 on the interface`; `x-stainless-deprecation-message on temperature writes @deprecated on the
  property`; `a deprecated anyOf variant changes no output and raises no NotYetHonoured`; `a per-language map
  without typescript or default writes no tag`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,target-typescript): deprecate models, properties and variants`.

### Task 35: One target-inclusion rule, on every placement (D47; review §2.4)

**Files:** Modify sdk-model `services/target-attribute.service.ts`, `model-attribute.service.ts`,
`schema-extension.service.ts`, `union-variant.service.ts`, `honoured-extensions.constant.ts`,
`interfaces/i-{property-model,union-variant-model}.ts`; TS `type-declaration.service.ts`,
`literal-type.service.ts`, `test-value.service.ts`; [F6](../../02-spec/f06-resources-and-methods.md),
[F7](../../02-spec/f07-models-and-naming.md).

**Interfaces:** `TargetAttributeService.resolveExcludedTargets` is the one resolver for models, resources,
methods, properties and variants; `IPropertyModel`, `IUnionVariantModel += excludedTargets: readonly string[]`.

Pinned: the rule Task 25 confirms, else D47's: `skip` wins over `only` for every placement, with
`Unsupported/SkipAndOnly` [W] where both are set; models stop taking the union of the two.
`x-stainless-skip`, `-model-skip` and `-model-only` are read on any schema; TypeScript omits an excluded
property or variant from types and test values (the Anthropic `anyOf/0` `[go, cli]` entries change nothing
for TypeScript). F6 and F7 state the rule. **Supersedes:** task 18's split semantics (review §2.4).

- [ ] **Step 1: Write the failing tests:** `a model with skip [go] and only [go, typescript] excludes go only,
  as a method with the same keys does`; `x-stainless-skip [typescript] on a property omits it from the
  interface and the test value`; `x-stainless-skip [go, cli] on a union variant keeps it in TypeScript`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,target-typescript): resolve target inclusion one way everywhere`.

### Task 36: The last model keys, `Config/KeyNotApplicable` and alias pointers (M28, M29, D49, review §2.2)

**Files:** Modify sdk-model `services/model-declaration.service.ts`, `model-extension.service.ts`,
`type-reference.service.ts` (`findModelByShape` consults `deduplicate`), `resource-tree.service.ts` /
`resource-key-check.service.ts`, `interfaces/i-model-definition.ts`, `constants/model-extension-key-rules.constant.ts`;
config `honoured-keys.constant.ts`; [F4](../../02-spec/f04-diagnostics.md) stainlex-only table; regenerate the
catalogue (`node tools/generate-diagnostic-catalogue.mjs`); TS `unwritable-shape-finder.service.ts`.

**Interfaces:** `IModelDefinition.specPointer: string | null` (an alias's is `null`, not `''`);
`IModelDefinition += isParamsForced: boolean`.

Pinned: `deduplicate` lists schemas (pointer, bare name or JSONPath, as `openapi_uri`) that resolve to this
model wherever they appear (`Model/NotFound` [E] for one that matches nothing); the same keys under
`x-stainless-model` honoured likewise. `force_params_generation` → `isParamsForced`, model-only until a target
writes params forms of models (T25; as M19). `Config/KeyNotApplicable` [E] (D49), stainlex-only, replaces
`Config/NotYetHonoured` for `to` on an http method, `endpoint` on an alias and the resource keys on
`$client`/`$shared`. **Supersedes:** M28, M29, M45.

- [ ] **Step 1: Write the failing tests:** `deduplicate [#/components/schemas/LegacyAccount] makes it render
  as Account`; `force_params_generation sets isParamsForced and changes no TypeScript`; `to on an http method
  is Config/KeyNotApplicable`; `an alias model's specPointer is null and its findings carry the config key`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,config): honour deduplicate and force_params_generation and add Config/KeyNotApplicable`.

---

## Names to confirm and research tasks under D38

Both tables are on the [types plan appendix](m1b-types-appendix-v1.md): the
[names to confirm](m1b-types-appendix-v1.md#names-to-confirm) and the
[research follow-ups](m1b-types-appendix-v1.md#research-tasks-under-d38) (27-R1 to 36-R2), each run inside
its owning task when Task 25 overturns the fallback.

## Self-review

- **Coverage.** Design §3B F7 row: T30; F21 row (enums, unions, array suffix): T26, T27, T33. Pending work §1
  F21 bullets: T26, T27 (v1 merging), T33; musts: sub-resource models T31, naming hook T32, `deprecated` map
  T34, `deduplicate`/`force_params_generation` T36, one `excludedTargets` rule T35. Review §2.2 T36, §2.4 T35,
  §2.5 T31, §2.6 T26, §2.7 (deprecation T34, `snake` 31-R1, `KeyNotApplicable` T36; `isRequired` methods
  plan T42). The parity blockers seen on a derived M1 config at HEAD (13 unions, 12 enum or union models,
  one index signature, ten extension placements, sub-resource models) map to T26, T27, T30, T31, T33–T35.
- **Finder kinds.** Removed: `union` (T27), `composition` (T28), `paramsModel` (T29),
  `propertiesWithAdditionalProperties` (T30); narrowed: `intersection` (T28, conflicting properties only),
  `nonObjectModel` (T26, T27; cleared once T39 writes empty-object models), `namingOverride` (T33); possibly
  moved: `arraySuffix` (T33). D55's three shapes stay in M1b.
- **Type consistency.** `literal-type.service.ts` and `test-value.service.ts` are created in T26 and extended in T27–T29 and T35;
  `composed-type.service.ts` is created in T28 and reused in T29 and methods T40;
  `union-variant.service.ts` in T27, extended in T34 and T35; `schema-extension.service.ts` in T33, extended
  in T35; `resourcePath` (T31) is read by T32's declared-name check; `IDeprecationModel` is M1a's.

## Errata (Task 25 research)

Kept in the [appendix](m1b-types-appendix-v1.md#errata-task-25-research) for the page budget. It activates
27-R2, 33-R1, 33-R2, 33-R3 and 36-R2. The other research rows leave this plan's fallbacks standing.

## Pre-flight rulings

The [M1b pre-flight rulings v1](m1b-preflight-rulings-v1.md) (2026-11-03) override this page where they disagree.
