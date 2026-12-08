---
title: M5c method-name scope design (v1) — inferred type names scoped per resource family
version: 1
status: proposed 2026-11-10 (M5 task 491) for the controller's acceptance; task 492 builds it once accepted
milestone: M5
---

# M5c method-name scope design

This is the mini-design of the per-resource method-name scope, the M5c row of the [M5 design](m5-design-v1.md) §3.3,
written by M5 task 491. Stainlex is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. It changes how stainlex numbers an inferred method type name that another method already
has. Task 492 builds what this page says, in the files §5 names, and no more. No code is written here.

---

## 1. What it amends

- **The F7 ruling.** [F7](../../02-spec/f07-models-and-naming.md)'s builder's rulings (M1a task 16) say that a
  `Name/Collision` fallback appends the next free number from 2 (`AccountCreateParams2`). The code applies that
  against one set of every inferred name in the SDK, `claimedTypeNames`. The ruling was recorded under
  [D38](../../06-decisions/decision-log-phase-1.md) ("UNCONFIRMED Stainless behaviour is researched, then decided,
  labelled and recorded as a ruling").
- **What stays.** The nested-type ruling stays exactly as it is: a nested name that a sibling or an ancestor already
  has gets the numbered fallback (`Scope2`, `Address2`). The numbering itself (the next free `<name><n>` from 2) also
  stays. Only the *set* an inferred method type name is checked against changes.
- **Ownership.** [D89](../../06-decisions/decision-log-phase-1-m2.md) re-owned the scope to phase 2, because "it would
  change D38 and the benchmark". The [M4 design](m4-design-v1.md) decision 5 (D103 item 5) gave it this mini-design.

## 2. Evidence

The sources are pinned:
- **AN:** anthropic-sdk-typescript `43686025`;
- **CF:** cloudflare-typescript, the partial pinned cache `6dbe1fc4` that `test/parity/cloudflare-typescript/reference.json` lists;
- **A-py:** anthropic-sdk-python `40155da`;
- **A-go:** anthropic-sdk-go `80df704`.

The M4 recon R4 §7 counts come from the same pins. They were recorded on F7 by M4 task 308 (2026-11-10).

| # | Claim | Source | Status |
|---|---|---|---|
| E1 | One inferred name appears unnumbered in two resources that are not in one family (§3) | AN `MessageCreateParams` at `messages/messages.ts:2662` and `beta/messages/messages.ts:3531`; `BatchCreateParams` at `messages/batches.ts:351` and `beta/messages/batches.ts:416`; no `…Params2` in AN `src/resources` (R4 §7) | Observed |
| E2 | This is common | Names ending `Params` or `Response` declared in more than one file: AN 6 of 44, LI 3 of 203, OA 47 of 253, CF 626 of 3640 (R4 §7 script) | Observed. **The script did not record how the files are related** |
| E3 | Same-name pairs are cousins or uncle and nephew, never siblings or parent and child | A script over the CF cache, run for this design (53 resource files): 29 same-name pairs, all in different families. For example, `LogoCreateParams` is at `brand-protection/logos.ts:50` and `brand-protection/v2/logos.ts:97`, and `ExcludeGetParams` at `zero-trust/devices/policies/custom/excludes.ts:87` and `…/default/excludes.ts:81`. There are 0 sibling pairs and 0 parent-and-child pairs | Observed on a sample only |
| E4 | A TypeScript parent's namespace re-exports its direct children's types, and the client namespace and `src/resources/index.ts` re-export the top-level resources' types | `Anthropic.Beta.MessageCreateParams` and `Anthropic.Beta.Messages.BatchCreateParams` are in the reference surface (`test/parity/anthropic-0.85.0/surface-differences.json`); AN `resources/beta/beta.ts`, as cited by `ResourceNamespaceService` | Observed |
| E5 | Python's types package is per parent: one `types/<parent path>/` package, whose `__init__` re-exports its children's types | A-py `types/__init__.py:90` and `types/beta/__init__.py:44` each re-export a `MessageCreateParams`; `types/messages/batch_create_params.py:13` and `types/beta/messages/batch_create_params.py:15` each declare `BatchCreateParams` | Observed |
| E6 | Go has one package and names method types by the full resource path | A-go `message.go:9089` `MessageNewParams` against `betamessage.go:10624` `BetaMessageNewParams`; `messagebatch.go:490` `MessageBatchNewParams` against `betamessagebatch.go:511` `BetaMessageBatchNewParams` | Observed |
| E7 | The only numbered name in a pinned SDK is a nested sibling | CF `zones/settings.ts:1566,2331`: `SettingEditResponse.ZonesRocketLoader2` beside `ZonesRocketLoader` (R4 §7). This supports the nested ruling, not a method-level one | Observed |
| U1 | What Stainless does when two siblings, or a parent and its direct child, would get the same inferred name | No instance in any pinned SDK (R4: "No top-level `X2` appears") | **UNCONFIRMED** |

## 3. The rule

**A family** is one resource's direct children together with that resource's own methods. The client is the root,
so the root family is the top-level resources together with the client's own methods. Each resource belongs to two
families:
- its parent's family, as a child;
- its own family, as the parent.

**The rule.** An inferred method type name must be free in both families of its resource. When it is taken in
either, `Name/Collision` (Warning, message unchanged) gives it the next free `<name><n>` from 2, checked against both
families. Then the name joins both.

Inferred type names that are not in a common family are therefore never numbered against each other. That covers:
- first cousins, such as `a.batches` and `b.batches`, and first cousins once removed, such as `messages.batches` and
  `beta.messages.batches`;
- an uncle and his nephew, such as `brand-protection.logos` and `brand-protection.v2.logos`;
- a grandparent and his grandchild.

Two siblings, or a parent and its direct child, still are.

**Why the family, not the file.** E1 to E3 show names scoped per file. But E4 and E5 show that a file's types are
also re-exported one level up. So a per-file rule would let two sibling resources both export `AccountCreateParams`
into the parent namespace (TypeScript) or `__init__` (Python). That fails `tsc` and shadows a Python name. The family
is the smallest scope that compiles, and it agrees with every observed pair (E3). Numbering within a family is
stainlex's ruling, UNCONFIRMED (U1, D38): no Stainless source shows that case.

| Example | Today (SDK-wide) | Under the rule |
|---|---|---|
| `messages.create` and `beta.messages.create` (uncle and nephew) | `MessageCreateParams`, `MessageCreateParams2` | both `MessageCreateParams` |
| `models.list` and `beta.models.list` (uncle and nephew) | `ModelListParams`, `ModelListParams2` | both `ModelListParams` |
| `accounts.create` and `account.create` (siblings in the root family) | `AccountCreateParams`, `AccountCreateParams2` | unchanged |
| A parent `cards` and its child `cards.card`, each with `create` | `CardCreateParams`, `CardCreateParams2` | unchanged (both are in the `cards` family) |

**What stays SDK-wide**, and why:

- **Declared models.** `Model/DuplicateName`, and `Model/GeneratedNameClash` for an inferred name equal to any
  declared model's.
  - The TypeScript writer imports another resource's model by its bare name. For example, the parity build's
    `beta/messages/batches.ts` imports `ModelParam` from `messages/messages`. An inferred type of the same name in that
    file would clash.
  - Whether Stainless scopes this is UNCONFIRMED. No change.
- **`$shared` names (normalizer V2).** A shared type is imported wherever it is used, so its name still avoids every
  inferred name in the SDK, and every inferred name avoids it. No change.
- **Nested type names.** These are members of their parent type's namespace and keep their own ruling.

**Unaffected:**
- `use_namespace_in_type_names` and `standalone_api` decide the prefix before the claim, and the rule never changes
  the prefix.
- The claim order stays the config's method order (P3). The result depends only on the spec, the config and the
  edition.

## 4. Per target

The scope is an SDK-model fact. The model names types (F7; `ISdkModel`: "naming types is the normaliser's job"), and
two of the three targets share the family namespace shape.

| Target | Namespace observed | What it does |
|---|---|---|
| TypeScript | A resource file, re-exported into its parent's namespace; top-level types into `src/resources/index.ts` and the client namespace (E4) | Writes the SDK model's names as they are. Numbering is never needed between unrelated families, and within a family it keeps `tsc` clean |
| Python | `types/<parent path>/`, re-exported by its `__init__` (E5) | Writes the SDK model's names. A parent's own types sit one package up from its children's, so Python alone would not need parent-and-child numbering. That case is unobserved, and the shared rule numbers it (UNCONFIRMED, U1) |
| Go | One package. Method types are named by the full resource path (E6), and Go says `New` where the model says `Create` | **Keeps package-wide names.** The Go writer derives its own method type names from the full resource path and checks them package-wide. It never writes the SDK model's scoped names as Go type names. **Owner M5b (Go naming, task 442).** A package-wide clash after full-path prefixing is UNCONFIRMED. That is a gap in the Go plan, which does not yet say the full path is the prefix |

## 5. Code changes for task 492

All in `packages/sdk-model/src/`:

| File | Change |
|---|---|
| `interfaces/i-sdk-model-build-context.ts` | Add the per-family claimed-name map. `claimedTypeNames` stays as the SDK-wide union of every inferred and shared name, still used by the shared registry |
| `interfaces/i-shared-type-registry.ts` | Unchanged in meaning: `claimedTypeNames` is still the union. The inferred-name check needs to know the shared names apart from the union, so the registry's names must be visible as a set of their own (`namesByReference`'s values, or a set 492 adds beside it) |
| `services/sdk-model-builder.service.ts` | Creates the empty map with the set, in `createContext` |
| `services/method-type-naming.service.ts` | `claim` (params, response and stream event names, including an `x-stainless-param` name) and `claimSplitParamsBaseName` (all four split names together) check declared models, shared names and the method's two families, instead of `claimedTypeNames`. They add the winner to both families and to the union. `findFreeName` takes the "is taken" test. The family keys come from the method's resource key path (its config tokens without `methods`, `<name>`); an `x-stainless-method` method uses the resource it maps to |
| `services/page-alias.service.ts` | The alias clash test uses declared models, shared names and the method's two families, instead of the SDK-wide union. There is precedent in the same file: its `Name/Collision` claim is already keyed by the resource key path (`resourceTokens.join('.')`) |
| `services/normalizer.service.ts` | No change: `registerSharedType` still checks the union (§3) |

Unchanged: `NestedTypeNamingService`, the `Name/Collision` message text and location, and every target writer.

**Names (suggest-and-confirm).** The map:
- `claimedTypeNamesByFamily` (recommended: it reads beside `claimedTypeNames` and says what it holds);
- `familyTypeNames`;
- `typeNameScopes`.

The key is the parent resource's dotted key path, with `''` for the root. The helper that gives a method's two keys:
- `resolveTypeNameFamilies` (recommended);
- `listNameFamilies`.

**Cross-task constraints.**
- **Task 494** (resource class names join `claimedTypeNames`). A sub-resource class is exported into its parent's
  namespace, so a class name belongs to its parent's family, not the SDK-wide set. CF has two `Policies` classes
  under different parents (`zero-trust/access/applications/policies.ts:248`, `zero-trust/devices/policies/policies.ts:32`).
  An SDK-wide set would flag them falsely. 494 lands after 492, or follows this page's family keys.
- **Task 493** (`paginated-response-naming`) rewrites the alias name. It keeps 492's family check.

## 6. Gates

**Which output changes.** Only names in unrelated families that today carry a number. Lint was run over every fixture config on this
branch: the 55 under `test/fixtures` and the 20 under `packages/conformance/fixtures`. No method-level `Name/Collision`
was found in any of them. The parity build reports 10 (`test/parity/.tmp/anthropic-0.85.0/compile/build-report.json`).
So the predicted changes are these:

| Fixture | Change |
|---|---|
| Parity, AN full derivation (`compile.stainless.yml`) | Beta's `BatchCreateParams2`, `BatchDeleteResponse2`, `BatchListParams2`, `BatchListResponse2`, `MessageCountTokensParams2`, `MessageCountTokensResponse2`, `MessageCreateParams2` (with `…2Base`, `…2NonStreaming` and `…2Streaming`), `ModelListParams2`, `ModelListResponse2` and `ModelRetrieveParams2` lose the number. The changed files are `beta/beta.ts`, `beta/index.ts`, `beta/models.ts`, `beta/messages/{messages,batches,index}.ts` and `api.md` |
| Parity wire config (`stainless.yml`), every conformance fixture, every `test/fixtures` config, the Cloudflare benchmark | None |

None of these files is a golden file. The determinism manifest changes only for the parity derivation's output. A
manifest change anywhere else is a 492 bug.

**The 388 parity rows.**

| Rule | Rows | Predicted |
|---|---|---|
| `method-name-scope-types` | 343 | The numbered exports go. Their nested types gain twins, so each row either vanishes or reappears under an existing rule for the cause it also carries: OM-11, the undeclared component, which is config input |
| `method-name-scope-twins` | 20 | All vanish: the reference-only Beta names now have generated twins |
| `method-name-scope` | 14 | They vanish, or remain only under existing config-input rules (`response-model-names`, the stream event model) |
| `method-name-scope-reading` | 11 | Both sides now read a shared name by its path, so these rows vanish, or remain under the same config-input rules |

So the four OM-12 rules must class **0 rows**. The total falls by at most 388, and **0 fix rows** remain. Task 492
must not promise that all 388 rows vanish.

**Re-baselining** means this (D90 keeps the list a guard):
1. Delete the four OM-12 rules. Then a regression to numbered names lands as *fix*, not as phase 2.
2. Drop `numberedNames` from `results-hand-written`'s rewrites, and delete `numberedNames`, the `hasNumberedTwin`
   condition and its interface field, all of which become orphaned. `pathReading` stays, because other rules use it.
3. Re-run the parity case. Copy `surface-differences.actual.json` over `surface-differences.json` only if no rule was
   widened, every remaining row is classed by an existing cited rule, and 0 rows are *fix*.
4. Record the rows fixed, and any row that reappeared under another rule, in a dated section of the
   [M3 parity report](../phase-1/m3-parity-report-v1.md).

The controller signs the re-baseline off in 492's review, and logs it for the user. A row that lands as *fix*, or a
rule that would need widening, stops 492 and goes back to the controller.

**The Cloudflare benchmark.** `test/benchmark/derive-benchmark-config.ts` declares every method as
`resources.<resource>.methods.<method>`, with no sub-resources. So every method type is in the root family, where the
family check equals today's SDK-wide check. The M2 lint of the derived config
(`test/benchmark/.tmp/m2-recon-lint.json`) also reports no method-level `Name/Collision` among its 5,303.

The prediction is **no change**:
- the method count stays 3,645 linted and 3,622 built;
- `buildFailedTargets` stays `[]`;
- the `Name/Collision` count does not move (6,256 in the 2026-11-08 `results.json`);
- wall time and RSS stay within run-to-run noise.

So the benchmark is a regression guard here, not the proof. The rule's effect shows only in an SDK with nested
resources (E2). 492 records before and after in a dated section of the
[benchmark page](../phase-1/m1b-benchmark-v1.md). It does not run `benchmark:fetch` unless the cache is missing,
because 491 and 492 have no network allowance.

**`api.md` and README.** `api.md` lists each type under its resource's heading and links the resource's file, so
Beta's entries lose the number and nothing else moves. No README writer reads an inferred method type name
(`readme-*.service.ts`), so the README is unchanged. Generated tests name no types, so they are unchanged too.

**The TS conformance e2e** stays 120/120: no conformance fixture has a method-level collision.

## 7. Tests task 492 must write

These go in `method-type-naming.service.spec.ts`, beside the existing collision test, and in the page-alias and
builder specs where noted:
1. **An uncle and his nephew, and first cousins once removed, keep one name each.** `messages.create` and `beta.messages.create` both give `MessageCreateParams`, and
   `messages.batches.create` and `beta.messages.batches.create` both give `BatchCreateParams`. Neither raises
   `Name/Collision`. This is the brief's AN test.
2. **Siblings are numbered.** The existing test (`accounts` and `account` give `AccountCreateParams` and
   `AccountCreateParams2`, with two warnings) passes unchanged. A sub-resource pair under one parent also gives `…2`.
   This is the brief's sibling test.
3. **A parent and its direct child are numbered.** A parent method and a child method with the same inferred name give
   `…2` on the later one.
4. **A grandparent and his grandchild are not numbered.**
5. **The split base is scoped.** A dual-mode uncle and nephew share `MessageCreateParams`, `…Base`, `…NonStreaming` and
   `…Streaming` unnumbered, and dual-mode siblings move all four names to `…2` together.
6. **Declared models stay SDK-wide.** An inferred name equal to a model declared under an unrelated resource is still
   `Model/GeneratedNameClash` (Error).
7. **Shared names stay SDK-wide.** Under normalizer V2, a shared type is still numbered against an inferred name in any
   family, and an inferred name against a shared one.
8. **Page aliases.** An alias name equal to an inferred name in a family the method is not in is written. Within the
   method's family, the name is still `Model/GeneratedNameClash`.
9. **It compiles.** A TypeScript acceptance spec builds an uncle and nephew, and first cousins once removed, with the
   same names, siblings with a number and parent-and-child with a number, and `tsc` reports no error. That proves E4's
   namespace re-export takes the names.
10. **Determinism.** Two builds of the uncle-and-nephew fixture are byte-equal, and reordering the uncle and the
    nephew in the config changes no name.

## 8. Options

| # | Decision | Options | Recommendation | Cost if wrong |
|---|---|---|---|---|
| 1 | The scope unit | (a) the family (§3); (b) the file (R4's wording); (c) keep it SDK-wide | **(a)**. It agrees with every observed pair (E1 to E3), and it is the smallest unit whose names compile and import (E4, E5). (b) breaks `tsc` for two siblings with the same name. (c) leaves the 388 rows and numbers names Stainless leaves bare | If Stainless numbers no names within a family (U1), stainlex numbers names Stainless would leave bare. That is a `…2` only on a pair that does not compile under (b) anyway, and adoption shows it as `Adoption/PublicSurfaceDrift` |
| 2 | Where the scope lives | (a) an SDK-model fact, with Go naming its own; (b) per target, with each writer resolving its own collisions | **(a)**. TS and Python share the family shape (E4, E5), the model already owns type names, and Go's names differ in prefix and verb anyway (E6). (b) moves `Name/Collision` into three writers | Go's package-wide check is M5b's. If a target with another namespace shape arrives, it gets its own pass, as Go does |
| 3 | Declared and shared names | (a) stay SDK-wide; (b) scope them too | **(a)**. The writer imports models and shared types by bare name, and no source shows Stainless scoping them | A rare extra `Model/GeneratedNameClash` (Error) where Stainless might allow the name, worked around with `x-stainless-param` or a model rename |
| 4 | The page alias check | (a) use the method's families; (b) keep the SDK-wide union | **(a)**. It matches the rule, and the alias's own claim is already per file | Under (b), an Error is raised for a name that compiles |
| 5 | Re-baseline | (a) delete the four OM-12 rules and their orphaned rewrite and condition; (b) keep them as guards | **(a)**. A kept rule would class a numbering regression as phase 2 instead of *fix* (D90) | None: a regression lands as *fix* |
| 6 | Names (suggest-and-confirm) | `claimedTypeNamesByFamily` / `familyTypeNames` / `typeNameScopes`; `resolveTypeNameFamilies` / `listNameFamilies` | the first of each | Renames |

## 9. Proposed decision (for the morning review)

The controller adds this to the overnight log. The wording is proposed:

> **Proposed: the inferred method type name scope (amends the F7 `Name/Collision` ruling recorded under D38; closes
> D89's re-owned row).**
> - **Decided.** An inferred method type name (params, response, stream event, split params) must be free only in
>   the two resource families it belongs to: its parent's and its own. Otherwise it gets the numbered fallback, as
>   before.
> - **What stays SDK-wide.** Declared model names, normalizer V2 shared names and the nested-type ruling. Go keeps
>   package-wide names of its own.
> - **Why.** R4 §7 and E1 to E3 show the same inferred name unnumbered in unrelated resources (AN, CF). The family is
>   the smallest scope whose names compile in the TypeScript namespace and the Python package (E4, E5). Numbering
>   within a family is UNCONFIRMED (U1).
> - **Cost if wrong.** A `…2` on a sibling or parent-and-child pair that Stainless might name otherwise. No such pair
>   is observed.
> - **Effect.** The AN parity derivation's ten numbered Beta names lose the number, and the four OM-12 rules are
>   deleted. The Cloudflare benchmark is unchanged, because its derived config has no sub-resources.

## Correction (2026-11-10, task 492, controller ruling 4)

The design review corrected the kinship labels. `messages` and `beta.messages`, and `models` and `beta.models`, are
uncle and nephew, not cousins. `messages.batches` and `beta.messages.batches` are first cousins once removed. The rule,
the gates and the predicted changes are unchanged: none of them depended on the label. The test names in §7 follow
the corrected labels.

## Related

- [F7 models and naming](../../02-spec/f07-models-and-naming.md): the rulings this amends and the M4 task 308 note.
- [M5 design](m5-design-v1.md) §3.3 and the [M5 TypeScript plan](m5-typescript-plan-v1.md) tasks 491 and 492.
- [M3 parity report](../phase-1/m3-parity-report-v1.md) §3 and §4: the 388 OM-12 rows.
- [Benchmark page](../phase-1/m1b-benchmark-v1.md).
