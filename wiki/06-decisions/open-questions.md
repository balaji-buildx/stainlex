---
title: Open questions
count: 4
status: Q11–Q29 closed by the Task 25 research, 2026-11-02; Q30 open (Task 27); Q31 open (Task 29); Q32 open (Task 30); Q33 resolved 2026-11-05 (D56); reviewed at the M1b close, 2026-11-04
---

# Open questions

This page tracks the open questions about **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. All ten questions raised while writing
the specification were answered by the user on 2026-10-28. Each answer is recorded as a decision, D9–D18,
in [the decision log](decision-log.md). The questions M1 opened were answered on 2026-10-31 as D29–D42.
Nineteen questions about Stainless's own behaviour, Q11–Q29, were researched on 2026-11-02 and closed below,
each with its outcome.

This page is kept so the trail stays legible. Every question was flagged rather than assumed, and each
one carried a recommendation before it was answered.

---

## How the ten were resolved

| Was | Question | Resolved as |
|---|---|---|
| Q1 | Which licence? | **[D9](decision-log.md)**: Apache-2.0, as recommended |
| Q2 | Is the name "stainlex" safe? | **[D10](decision-log.md)**: it stays a working title; a trademark search is run before the first public release |
| Q3 | Which mock server do generated tests use? | **[D11](decision-log.md)**: upstream Prism behind `scripts/mock`, swappable; `steady` is accepted as an alias |
| Q4 | Templates or AST builders? | **[D12](decision-log.md)**: a hybrid of typed code models for declarations, static runtime files and canonical formatters |
| Q5 | Should any feature use an LLM? | **[D13](decision-log.md)**: an optional plugin, off by default; nothing in the build depends on it |
| Q6 | Where does the Studio keep its state? | **[D14](decision-log.md)**: **Postgres**, overriding the git-backed recommendation; git wins on import, and divergence raises a conflict |
| Q7 | Byte parity or public-surface parity? | **[D15](decision-log.md)**: public-surface parity |
| Q8 | How do we confirm the complete config schema? | **[D16](decision-log.md)**: the 2026-05-17 Wayback capture is the newest available, since the Open VSX extension (v0.4.0, 2026-04-06) is older |
| Q9 | Where Stainless SDKs disagreed, which behaviour wins? | **[D17](decision-log.md)**: reproduce Stainless under its editions, with uniformity through an opt-in stainlex edition; C# retries timeouts |
| Q10 | Provisional behaviours and names | **[D18](decision-log.md)**: all confirmed, except that an unknown target name became an **Error** |

---

## What these unblocked

- **The phase 1 implementation plan.** Emit technique (D12), mock server (D11) and the LLM boundary
  (D13) were the last design inputs it needed ([build order](../05-roadmap/build-order.md)).
- **The phase 3 Studio design.** It is now specified against Postgres with git winning on import
  ([F43](../02-spec/f43-studio.md)).
- **The public launch checklist.** It gains a trademark search before anything is published (D10).

New questions go on this page as `Q32` onwards, each with a recommendation, and move to the decision log
once they are answered.

---

## How the M1 questions were resolved

The [M1 design](../07-implementation/phase-1/m1-design-v1.md) (§9) found these items open in the wiki
or in the M0 rulings. The user answered them on 2026-10-31
([decision log, phase 1](decision-log-phase-1.md)).

| Was open in | Question | Resolved as |
|---|---|---|
| M1 scope | Does M1 make a real API build, and which later owners does that pull in? | **D29, D30, D41**: the Atoa SDK builds with all 41 operations; the TypeScript owners its criteria need come forward from M2 |
| D19, F23, F29, F45 | How are criteria needing Go, Terraform, docs or code samples proven before those targets ship? | **D31**: at the SDK-model level, re-checked on output later |
| F2 acceptance 1 | Where does a real customer `stainless.yml` come from? | **D32**: public GitHub repositories, licence permitting, plus a synthetic every-key config |
| F5 (S12) | Where do the worked transform examples come from? | **D33**: archive.org captures, paraphrased into fixtures |
| F3, G49 | Is normalizer `v2` refused or built? | **D34**: built, with a Warning that undocumented differences may remain |
| F1, F42, R26 | May any command fetch a remote `$ref`? | **D35**: only with `--allow-remote-refs`, HTTPS only, verified and cached per run |
| F42, G35 | Is there a default output path? | **D36**: no; a target without `output_path` is refused (exit `2`) |
| F37, G41 | Does the output-folder rule relax in M1? | **D37**: no, it stays strict until F37 |
| Every page | What happens where Stainless behaviour is UNCONFIRMED? | **D38**: research archive.org, else take the closest documented behaviour, label it UNCONFIRMED and record a ruling |
| F4, phase 1 plan §4 | Is `fail_on` a config key? | **D39**: no, a CLI flag only |
| M1 process | How is M1 executed? | **D40**: approved plans, then reviewed tasks committed on a local branch |
| F7 | Must `v1` reproduce Stainless's bugs? | **D42**: yes, with a Warning wherever a `v1` bug changes the output |

---

## Researched: Stainless behaviour under D38 (Q11–Q29)

M1a needed answers to these questions before any source gave them. Under
[D38](decision-log-phase-1.md), each one shipped the closest documented behaviour as a fallback. The
fallback was labelled UNCONFIRMED and recorded as a ruling, with its cost if wrong. Rulings M*n* are in
`.superpowers/sdd/m1a-model-plan-v1/progress.md`.

[M1b proof plan Task 25](../07-implementation/phase-1/m1b-proof-plan-v1.md) researched all of them on
2026-11-02. Q11–Q15 were the open questions. Q16–Q29 are its rows 6–19, recorded here so that each one
is closed the same way.

- **Evidence.** The raw notes and every dead end are in
  [raw evidence 09](../99-method/raw/09-m1b-research.md). The TypeScript shapes are in
  [TypeScript output observed](../03-stainless-reference/typescript-output-observed.md).
- **Outcomes.** Each question has one of three outcomes:
  - **confirmed:** a primary source (the docs, or an SDK compared against the exact spec or config) pins
    both what the behaviour means and its TypeScript form;
  - **partly:** what it means is documented, but its TypeScript form was not seen, or was seen only
    against a nearby spec;
  - **unconfirmed:** the fallback is kept.
- **Follow-ups.** Each follow-up named here runs in the owning M1b task. The plans' errata list them.

| Q | Question | Outcome | Rulings | Follow-up |
|---|---|---|---|---|
| Q11 | The four normalizer differences no source pins; the kind of v1 union merging | **Unconfirmed: fallback kept** (v1 = v2 for all four). The editions entry names the fixes without output. Turbopuffer's adoption diffs bundle a config change, so they cannot isolate a kind | M75 stands | none (27-R3 inactive) |
| Q12 | A `default`-only response; a schemaless JSON response | **Partly.** A **DELETE** whose JSON success response has no schema is written `APIPromise<void>` with `Accept: */*`. The evidence is two Cloudflare DELETEs, checked against a nearby spec. For every other verb a schemaless response is UNCONFIRMED, so it stays `unknown` with `Schema/TypeMissing`. Default-only is unconfirmed, so `Response/OnlyDefaultResponse` stays | the task 23 schemaless fallback is superseded for DELETE only and stands for every other verb (UNCONFIRMED); the default-only fallback stands | **40-R2** (schemaless DELETE only) |
| Q13 | Inferred names, `standalone_api`, `use_namespace_in_type_names`, JMESPath values | **Partly.** Confirmed: when the key is absent TypeScript drops ancestor prefixes (M15); an array item is named for its property's singular; numbering is 0-based (`UnionVariant0`, M7); variant titles are PascalCased (`CustomerPoBox`, M8). Superseded: a model covers only `$ref`s to its schema, and structural copies need `deduplicate` (M14); an array response's inline item is `<Response>Item` (M30, in part); `standalone_api` keeps the resource's own name in TypeScript (Isaacus `UniversalCreateParams`), so the fallback that drops it is wrong. JMESPath is a valid value, but stainlex reads it as a bare name. M16, M17 and M32 are not documented | M7, M8, M15 confirmed; M14 superseded; M30 superseded in part; M10 (no source gives the discriminator-value order), M16, M17, M32, M33 stand; M18 stands, but no source documents a plain-string `custom_casings` value (only initialism, casing or singular/plural objects), so it honours an undocumented shape | **33-R3** |
| Q14 | Where `x-stainless-naming` may stand, and its precedence | **Partly.** Documented on schemas and property schemas, and used by Anthropic on inline variants and array items. No source places it on an operation. Precedence against `custom_casings` is unconfirmed, so "config wins" stays | M76 partly superseded (operation placement) | **33-R1** (narrow the scope; precedence unchanged) |
| Q15 | `custom: true`, `suggest_all_potential_models`, `Endpoint/NotSpecified`, `x-stainless-auth` | **Partly.** `custom: true` uses `customer_code` content in place of the generated resource; recorded for [F37](../02-spec/f37-custom-code-preservation.md). `settings.suggest_all_potential_models` suggests every potential model. `NotSpecified` (Error) and `IsIgnored` (Note) share one trigger, and what decides between them is unconfirmed. `x-stainless-auth` belongs on `components.securitySchemes`, and the config's `security_schemes` overrides it, so config wins | M56 (config wins) confirmed; M46 stands | **36-R2**; 40-R3 and 42-R1 (spec reading) inactive |
| Q16 | One `skip`/`only` rule (review §2.4) | **Confirmed as documented:** when both are set, `skip` wins, and `Unsupported/SkipAndOnly` [W] is raised. The docs state no scope. D47 applies the rule everywhere | D47 confirmed as documented; its scope is D47's own | none (35-R1 inactive) |
| Q17 | Does `custom_casings.snake` reach file names (review §2.7)? | **Unconfirmed: fallback kept.** Isaacus's `snake: v1` matches the likely default, so it cannot tell | — | none (31-R1 inactive). Recommendation: check a corpus config whose `snake` on a multi-word term differs from the default |
| Q18 | Enum and union TypeScript rendering; the `(string & {})` trigger; inline object variants | **Partly.** A plain `enum` gives literals with no widening. A string beside `const`s gives the literals plus `(string & {})`, written last in Anthropic's `Model` although the string came first in the spec. Inline object variants are declared as `<Parent>.<Variant>` namespace members (openai-node `Custom.Text`). Variant names derived from titles are unconfirmed | the M30 "objects in unions stay inline" part is superseded | **27-R2**; 27-R1 inactive (match Anthropic's last-position widening in the T27 expectations) |
| Q19 | An index signature beside properties | **Partly.** `additionalProperties: true` beside properties gives `[k: string]: unknown`. The one typed case seen (`{type: object}`) reads as `unknown` anyway, so a typed index that a property breaks was not tested | the T30 widening fallback stands | none (30-R1 inactive) |
| Q20 | The array suffix (M55); `force_params_generation` in TypeScript | **Partly.** The suffix names an array's item as its singular plus `Item` (Cloudflare `Request.RequestItem`; the spec side is a third-party copy). `force_params_generation` forces an unused param class, but its TypeScript form was not seen | M55 superseded | **33-R2**; 36-R1 inactive |
| Q21 | Mixed-location params; query + body; whole bodies; `x-stainless-param: false` | **Partly.** Confirmed: `const { include, ...body } = params`, sent as `query: { include }, body`; with two path parameters, the last is positional. Superseded: `x-stainless-param` on a parameter (through its schema) renames the argument (Anthropic `betas`). Whole non-object bodies and `false` were not seen | M24 superseded; M48 stands | **40-R1** (the parameter placement); 37-R1 inactive |
| Q22 | Does Stainless read `style`/`explode`? | **Unconfirmed: fallback kept.** No source mentions them. Query encoding is described only by `query_settings`, and the bracket diagnostics key on a `[]` in the parameter name | — | none (38-R1 inactive) |
| Q23 | The TypeScript type of `x-stainless-empty-object` | **Partly** (Cloudflare, compared against a nearby spec, extension checked). A named empty interface (`export interface Everyone {}`) in both the response type and the `…Param` type, not `Record<string, never>` | the T39 fallback is superseded | **39-R1** |
| Q24 | Auth: an `apiKey` in the query; the header order of several schemes | **Partly.** `in: query` is documented, but no TypeScript output was found. Anthropic merges the API-key header first, then the bearer token; the rule behind the order is unconfirmed. Inputs for T42: per-endpoint security is the default from edition 2026-01-30, and openai-node passes a `__security` marker on each request | the T42 fallbacks stand | none (42-R1 inactive) |
| Q25 | Page classes; is plain `list` auto-paginated? | **Partly.** A page class is the PascalCased scheme `name` (the Knock config against knock-node). The pagination guide names only `list_`, but the config reference matches every method, and real configs opt plain `list` out with `paginated: false`, so `list` is matched | the T43 fallback stands | none (43-R1 inactive) |
| Q26 | Does the default initialism set upper-case `PDF`? | **Confirmed: no.** The documented default set has no `pdf` | D53 applies as planned | T45 derives `custom_casings` |
| Q27 | The benchmark spec's licence | **Confirmed.** `cloudflare/api-schemas` is BSD-3-Clause, so it is usable with its copyright notice kept | — | T47 uses Cloudflare's spec |
| Q28 | `allOf` composition in TypeScript: `extends` or `&` | **Partly.** A model entry is composed with `extends` (the requirements page; openai-node `ResponseFunctionToolCallItem extends ResponseFunctionToolCall`). With no model entry, the parts are flattened into one object. No `&` was observed | the T28 fallback stands | none (28-R1 inactive) |
| Q29 | `param_model` in TypeScript | **Partly.** Documented as generating conversion utilities from the response model to its param model. No TypeScript use was found, and the Anthropic SDK has no such helper | the T29 fallback stands | none (29-R1 inactive) |
| Q30 | Plural initialisms in union variant titles | **Open.** The editions reference shows one example, the title `CustomerPOBox` written `CustomerPoBox`, so a capital run before a lower-case letter splits. No source shows a title with a plural initialism (`URLs`, `APIs`, `iOS`, `Card3DS`) | stainlex writes `UrLs`, `ApIs`, `IOs`, `Card3Ds` (`ModelNamingService.resolveTitleName`, pinned by a test; UNCONFIRMED, D38) | a variant member named differently from Stainless; fixable with `x-stainless-variantName` |
| Q31 | Do a params model's own fields map their models to params models? | **Open.** No source shows how Stainless writes the fields of a `param_model` target. A model-typed field of a params model (`CardParam.holder`) may name the model its schema names, or that model's own params model | stainlex writes a declared model as its spec authors it, in every position, so `CardParam.holder` is `Person` even when `Person` has a params model; only a reference a request position names is swapped (`TypePositionService`; UNCONFIRMED, D38; pinned by a test) | a request field typed by a params model's own field that Stainless writes differently; fixable by swapping inside params models |
| Q32 | How does Stainless write an index signature that a property or a composed base's index breaks? | **Open.** `additionalProperties: true` beside properties gives `[k: string]: unknown` (Q19, confirmed). No source shows a typed index that a property, an inherited property or a composed model's own index does not fit | stainlex widens the signature to `T` plus each uncovered property type of the object and of the models it composes, plus `null` for a nullable member and `undefined` for an optional one, so the declarations compile for a plain-`strict` consumer too; a property or extras no widening fits under a composed model's index (an optional child property under a base index without `undefined`, an integer beside string extras) is listed as `indexSignatureConflict`, owner F21 (M2), and so is extras beside a `oneOf` part (`IndexSignatureService`; UNCONFIRMED, D38; pinned by tests). N1 for M2: member types compare as written, so an enum literal against a `string` index is over-refused | an index signature Stainless writes narrower, wider or differently; fixable by changing the widening or the refusal |
| Q33 | How does Stainless write a declared model whose schema is another declared model? | **Resolved 2026-11-05 ([D56](decision-log-phase-1.md)): the user keeps `type OnlyCard = Card`; no Stainless source confirms it, so it stays UNCONFIRMED.** Earlier text: the user was to choose the lone-`allOf` form. A lone `allOf` part or an `anyOf` of a declared model and `null` collapses to that model. No source shows Stainless's output for such a model. For an alias: the published Anthropic SDK writes a config alias model as a type alias (`export type MessageStreamEvent = RawMessageStreamEvent`), and only an alias can carry `\| null`. Against it, for the lone `allOf`: an `allOf` with a model entry is observed as `interface X extends Model { … }` ([TypeScript output observed](../03-stainless-reference/typescript-output-observed.md), the `allOf` row; Q28), which makes `interface OnlyCard extends Card {}` at least as well supported | stainlex writes `export type OnlyCard = Card` and `export type PrimaryCard = Card \| null` (`TypeDeclarationService.isTypeAliasType`; UNCONFIRMED, D38; pinned by a test). Until M1b task 48 it was refused as `nonObjectModel`. `anyOf [Card, null]` stays `Card \| null` whatever is chosen. Two models whose aliases lead back to each other are refused as `aliasCycle` | a model Stainless writes as an interface that `extends` the model, or inlines; fixable in `TypeDeclarationService` |

**Recording the supersessions.** The superseded rulings, M14, M24, M30 in part, M55 and M76 in part,
plus the task 23 and T39 fallbacks, are recorded here. The controller records them in the progress ledger,
which this research did not edit.

**At the M1b close (2026-11-04, task 48).** M1b closed no further question. The follow-ups Q11–Q29
named ran in their owning tasks: 27-R2 (task 27), 33-R1, 33-R2 and 33-R3 (task 33), 36-R2 (task 36),
39-R1 (task 39), 40-R1 and 40-R2 (task 40). Q30–Q32 stay open: no M1b task found a source for them.
Task 48 added Q33.

**Q33 resolved (2026-11-05).** The user kept `type OnlyCard = Card` for the lone-`allOf` form
([D56](decision-log-phase-1.md)). Q30–Q32 stay open.
