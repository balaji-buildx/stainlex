---
title: M3 parity report (v1) — the Anthropic 0.85.0 public surface against the full derivation
version: 1
status: final (D96)
milestone: M3
---

# M3 parity report

This page records output parity check 2 at the close of M3 ([M3 design](m3-design-v1.md) §3.1, D86). It
compares the public surface of `@anthropic-ai/sdk` 0.85.0 (its published `.d.ts`) with the SDK stainlex
builds from the full derivation, `test/parity/anthropic-0.85.0/compile.stainless.yml`. Both sides are
read with the TypeScript compiler API, which stands in for api-extractor (design §3.1).

Every difference is classed *fix*, *config input* or *phase 2* by the committed rationale table
`surface-classification.ts`. Each rule there gives a reason and an owner. The classed list is committed as
`surface-differences.json`.

The measurement was taken on branch `m3-lane-a-223d`. That branch integrates the generator lanes of tasks
223a (sub-resource namespaces, list paging, page exports), 223b (runtime shape and files) and 223c (the
naming measurement and the streaming params namespace) on top of `m3-close`.

## 1. Result

| Item | Result |
|---|---|
| `surface.check-2-classed-list` | passes: no row is unclassed, and the list equals the committed one |
| `surface.check-2-diff` | **passes**: 0 *fix* rows and all six checklist rows hold. Due at M2 since ruling OM-13, so it must pass and guards the list |
| Rows | 1706: 1021 config input, 685 phase 2, **0 fix** |
| `pnpm test:parity` | 9 files, 105 passed, 1 skipped (`wire.models.retrieve.request-id`, needs the real config) |
| M3 expected failures | 2 → **1**: only `wire.all-33-methods` is left |

The 1706 rows break down as follows.
- **Before the 223 lanes:** 1334 rows (task 221: 663 fix, 629 config input, 42 phase 2).
- **The beta re-exports added rows.** Task 223a's sub-resource re-exports made the `Beta` and
  `Messages.Batches` namespaces comparable. That added about 600 nested-name rows of the causes task 223c
  had measured on the non-beta half.
- **The 223b runtime work removed rows,** as did the harness fix below. The harness now reads a generic
  renaming alias (`type PageResponse<Item> = Pagination.PageResponse<Item>`) as its declaration.
- **The page body fields are now marked `required`** in the compile config, as the reference declares
  them (derivation log, task 223d). That removed 7 optionality rows.
- **A page response field is nullable only when its fragment is,** or when the page may lack it
  (fix round, OM-13 amendment). The writer had forced every response field nullable. The fix removed 6
  `has_more` rows, and the compile config marks the cursors `nullable` as the reference declares them.

## 2. Structural checklist (F21 acceptance 3)

Each row holds where the reference meets it ("generated meets it wherever the reference does",
`surface-checklist.ts`).

| Row | Result | Note |
|---|---|---|
| The same `src/` layout | holds | Five `internal/` modules (223b) and an always-written `resources/top-level.ts` (223b, AN-M3 7) |
| A default-exported client taking one options object with `apiKey` | holds | Reading `apiKey` from `ANTHROPIC_API_KEY` is behaviour, covered by `wire.models.retrieve.api-key-and-base-url-from-env` |
| The same error class names | holds | 13 classes |
| `for await` paging with `hasNextPage()`/`getNextPage()` | holds | Since 223a: every list returns `PagePromise`, and `Page`, `TokenPage`, `PageCursor` and `PagePromise` are exported |
| `.asResponse()`/`.withResponse()` | holds | |
| A per-call options last argument | holds | |

**Acceptance 3, the structural checklist, is met** against Anthropic 0.85.0. It is not checked against
lithic-node v0.143.0, because D61 made Anthropic 0.85.0 the runtime reference. The M3 gate's other parity
condition, no *fix* row, holds too since ruling OM-13, and `surface.check-2-diff` passes.

## 3. The classified list

### By class

| Class | Rows |
|---|---|
| config input | 1021 |
| phase 2 | 685 |
| fix | 0 |

### Config input (1021)

All of these are owned by **the real Stainless config (phase 2, `stainlex adopt`)**.

| Rule | Rows | Cause |
|---|---|---|
| `api-md-name-without-component` | 499 | An `api.md` name that no spec component names (M1 `needsRealConfig`) |
| `undeclared-component-types` | 285 | OM-11: the derived config declares no model for the component, so V1 inlines it. Non-beta parents (223c) |
| `undeclared-component-nested-types` | 89 | The same cause, under the Beta and batches parents (223d) |
| `undeclared-component-reference-types` | 43 | The reference side of the same cause. Example: `CodeExecutionTool20250522` for `CodeExecutionTool_20250522` |
| `undeclared-component-holders` | 42 | Types holding such a component (223c, widened in 223d) |
| `completions-without-heading` | 21 | OD-51.1 |
| `response-model-name-uses` | 17 | Uses of `DeletedFile`, `FileMetadata` and `DeletedMessageBatch` |
| `api-md-name-uses` | 11 | `MessageBatchResult`, `BetaRawMessageDeltaEvent`, and the name-mapped `BetaContextManagementResponse` |
| `auth-headers` | 8 | `authToken`/`bearerAuth`, and `apiKey` nullability. Task 222 derived only the API key scheme |
| `response-model-names` | 4 | The method signatures of the above |
| `derived-environments` | 1 | UNCONFIRMED |
| `messages-create-overloads` | 1 | `Stream<RawMessageStreamEvent>` has no event model to derive from. The row also carries the OM-12 reading |

### Phase 2 (685)

| Rule | Rows | Owner | Cause |
|---|---|---|---|
| `method-name-scope-types` | 343 | F7 | OM-12: D38's SDK-wide name set numbers Beta's method types (`MessageCreateParams2`…), so every type nested in them has no twin |
| `batch-params-type-reuse` | 100 | F7 | OM-10: the reference reuses `MessageCreateParamsNonStreaming` for a batch request's params. No source gives the rule |
| `paginated-response-naming` | 39 | F7 | OM-10: the reference gives an inferred list item the response name (`SkillListResponse`, `…ResponsesPageCursor`) and declares no list body |
| `hand-written-modules` | 30 | F37 | `src/lib`, `helpers`, `tools`, `_vendor` |
| `param-form-of-both-sided-model` | 26 | F7 | TS-2/OD-6 `X` + `XParam` pairs (223c) |
| `error-type-field` | 21 | F21 | The M2a plan's Global Constraints |
| `method-name-scope-twins` | 20 | F7 | OM-12, the reference side |
| `runtime-typed-forms` | 20 | F21 | `Object`/`any` in the reference |
| `beta-param-form-of-both-sided-model` | 14 | F7 | Beta's `…Param` forms of declared models |
| `method-name-scope` | 14 | F7 | OM-12 numbered signatures |
| `method-name-scope-reading` | 11 | F7 | OM-12: the reference reads by path because Beta has a twin |
| `hand-written-methods` | 10 | F37 | `stream`, `parse`, `toolRunner` |
| `page-runtime-departures` | 6 | F21 | `body: unknown` and `PageConstructor`, recorded on the F21 status page (M1b task 43) |
| `nonstreaming-timeout` | 5 | F37 | UNCONFIRMED |
| `runtime-own-members` | 5 | F21 | `[Symbol.species]`, `__security`, `defaultQuery` |
| `results-hand-written` | 4 | F37 | Custom `batches.results`. UNCONFIRMED |
| `per-endpoint-base-url` | 3 | F21 | The M2a plan's Global Constraints |
| `api-key-setter` | 2 | F11 | OM-12 |
| `free-form-object-as-unknown` | 2 | F21 | OM-11 amendment |
| `nested-deprecated-model-alias` | 2 | F7 | UNCONFIRMED |
| `resource-namespace-omits-model` | 2 | F21 | `WebSearchToolResultErrorCode` and `BetaIterationsUsage`. UNCONFIRMED |
| `request-options-own-keys` | 1 | F21 | `__security` and `defaultBaseURL` |

### The last 11 rows (ruling OM-13)

After integration, 11 rows had no source for the reference's form and no cheap fix. Ruling OM-13
re-owns five of them to phase 2, each rule's reason citing OM-13 and the evidence. OM-13's amendment ruled
the other 6 (`has_more` written `boolean | null`) a writer bug; it is fixed (§1), and its rule is gone.

| Rule | Rows | Owner | Cause |
|---|---|---|---|
| `nullable-model-alias` | 3 | F21 | `BetaIterationsUsage`, a nullable component, is written `… \| null` in its alias, where the reference puts `\| null` at each use. D56 covers only the collapsing `allOf` alias |
| `input-schema-required-readonly` | 1 | F21 | The reference's `BetaTool.InputSchema#required` also accepts a readonly array. UNCONFIRMED, likely an edit to the reference |
| `reference-helper-type` | 1 | F37 | `BetaToolResultContentBlockParam`, an `Extract<…>` helper in a generated file. Design §3.1's hand-written rule is by module |

OM-13 also upholds three earlier choices:
- OM-10's re-owns of `batch-params-type-reuse` and `paginated-response-naming`;
- `page-runtime-departures`, on the recorded M1b task 43 departure;
- `BetaContextManagementResponse` as config input.

### The strongest phase 2 candidate: `paginated-response-naming` (39 rows, F7)

OM-13 names this pattern as the first to build. The evidence is the reference SDK alone; no wiki row records
it yet.
- **An inferred item takes the response name.** For a list method whose item is not a declared model, the
  reference names the item `<Method>Response` and its page alias `<Method>ResponsesPageCursor`. Examples:
  `SkillListResponse`, an interface with the item's fields `id`, `created_at`, `display_title`,
  `latest_version`, `source`, `type` and `updated_at`, beside `SkillListResponsesPageCursor =
  PageCursor<SkillListResponse>` (AN `src/resources/beta/skills/skills.ts`); likewise `VersionListResponse`
  and `VersionListResponsesPageCursor` (`beta/skills/versions.ts`).
- **No list body is declared.** For a declared-model item the reference declares no list body
  (`models.ts` has `ModelInfosPage` and no `ModelListResponse`; `messages/batches.ts` has no
  `BatchListResponse`), and the page alias follows the item (AN-T54-1).
- **What stainlex does instead.** It declares the raw list body (`ModelListResponse`, `BatchListResponse`,
  `FileListResponse`, `SkillListResponse` with `data`, `has_more` and `next_page`), nests the inline item
  under it (`SkillListResponse.Data`), and pages `PageCursor<SkillListResponse.Data>`.
- **Building it** would change how `MethodTypeNamingService` and `PageAliasService` name a paginated
  method's response. That moves every paginated SDK's names, the Cloudflare benchmark included. It needs
  first a D75 evidence row, then its own task.

Several rules in the table classify no rows against Anthropic 0.85.0. They stay as guards:
`list-method-unpaged` (checked first), `pagination-exports`, `runtime-files`, `runtime-shape`,
`list-methods`, `resource-method-signatures` and `resource-type-naming`. Any new difference that no cited
rule explains falls into one of them and fails the case. The two empty Task 222 rules are deleted.

### How the rules stay narrow (fix round)

A rule may class only what its cause explains, so a regression that a re-baseline would copy into the
list still lands as *fix*. The classifier gained four conditions (`surface-rule-conditions.ts`):
- **`causeRewrites`:** both sides must be present and equal once the cause is rewritten away. Examples:
  the reference's `Anthropic.…` path, the numbered `X2` names, `Object`/`any`, the config-named responses
  and the stream event model. Used by `method-name-scope`, `method-name-scope-reading`, `results-hand-written`,
  `runtime-typed-forms`, `messages-create-overloads`, `response-model-names` and the signature
  alternatives.
- **`alternatives`:** each measured shape gives its own aspect and side (and rewrites), so an export rule
  never classes a member or the other side. Used by `batch-params-type-reuse`, `paginated-response-naming`,
  `response-model-name-uses`, `api-md-name-uses` and `param-form-of-both-sided-model`.
- **`hasNumberedTwin`:** `method-name-scope-twins` takes a reference-only name only when the generated
  SDK exports its numbered twin.
- **`hasEqualVariantCount`:** `undeclared-component-holders` takes a `type` row only when both unions
  have as many members.

The checklist also fails a reference method the generated SDK lacks, unless that method's own row is
classed config input or phase 2.

The review's probes are pinned as classifier tests, and each lands as *fix*:
- a dropped `models.retrieve` params argument;
- a deleted `Beta.Skills#list`;
- a missing `BetaMessage` export;
- a list that stops paging;
- a typed-forms signature with another change;
- a holder union that lost a variant.

## 4. The naming measurement (OM-10, OM-11)

**Task 223c measured the non-beta half: 324 naming rows.**

| Cause | Rows |
|---|---|
| Undeclared components (config input, OM-11) | 284 |
| `X` + `XParam` pairs | 25 |
| Streaming params namespace (the writer was fixed, AN-M2b 10) | 6 |
| Name readings | 3 + 2 |
| Deprecated alias | 2 |
| Namespace omission | 1 |
| Free-form object | 1 |

**Task 223d measured the half the beta re-export exposed: 700 rows that fell into `resource-type-naming`.**
Each row was checked by script against `adapted-openapi.json` and the models of `compile.stainless.yml`, not
matched by name shape.

| Group | Rows |
|---|---|
| Numbered (OM-12) | 343 + 20 + 5 |
| Batch params reuse | 100 |
| Undeclared component (OM-11) | 89 + 43 + 19 |
| Paginated naming | 33 |
| Config-named responses | 13 + 10 |
| Param forms | 16 |
| Smaller type-writer rows | 6 |
| Other (one OM-12 reading, two hand-written `results`) | 3 |

**How much of the naming difference is the config.** Over the whole list, 1021 rows are config input. In
the naming rows they are the OM-11 and `api.md` causes, and they come from the derived config, which
declares a model only where an `api.md` name equals a component name. The true v1 naming gap under
Anthropic's real config cannot be measured from this reference, because Stainless does not publish that
config (OM-11).

**What stainlex names differently whatever the config.** These rows are the F7 inheritance:
- **the D38 name scope (OM-12):** 388 rows;
- **the batch params type reuse:** 100;
- **paginated inferred names:** 39;
- **the `X`/`XParam` pairs:** 40.

## 5. Fixed in M3

| Task | What was fixed |
|---|---|
| **223a** | Sub-resource namespaces and class assignments. List params extend the page params. The compile config's three page schemes; a nullable page fragment |
| **223b** | Five `internal/` runtime modules; `static toFile`, `FilePropertyBag`, `BunFile`, `RequestOptions#method` and inline request shapes; `top-level.ts` always written (AN-M3 1–9) |
| **223c** | The dual-mode params' mode aliases in their namespace, with `<Base>Base` kept out of the re-exports (AN-M2b 10) |
| **223d** | The surface harness reads a generic renaming alias as its declaration. Beta's namespace leaves out a child's `<Base>Base`, as the reference's `beta.d.ts` does. The compile config marks the page body fields `required`. A page response field is nullable only when its fragment is (OM-13 amendment) |

## 6. UNCONFIRMED items

Each is labelled in its rule's reason. The list:
- `nonstreaming-timeout`, `derived-environments`, `results-hand-written` and `reference-helper-type`
  (custom or generated?).
- `batch-params-type-reuse` and `paginated-response-naming` (no recorded Stainless rule).
- That a page body field the scheme does not mark `required` stays nullable, because the page class
  stores an absent value as `null` and implements the response interface (fix round).
- `nullable-model-alias` (D56's form against the reference).
- `input-schema-required-readonly`, `resource-namespace-omits-model` and `nested-deprecated-model-alias`
  (one or two instances each).
- The X/XParam key, and the free-form object (OM-11 amendment).
- That an auth block makes `apiKey` nullable.
- 223a's inherited-field rule for page params and the `anyOf` nullable page fragment.
- 223b's always-written `top-level.ts`.
- 223c's directory-index `<Base>Base` and `TopLevelAPI`.

## 7. What each phase 2 owner inherits

| Owner | Rows | What it inherits |
|---|---|---|
| **F7** | 569 | First, `paginated-response-naming` (39), the strongest candidate (§3, OM-13). Then the per-resource name scope (OM-12: 388 rows). It changes D38 and `Name/Collision` for every SDK, the Cloudflare benchmark included, so it needs its own design. Also the batch params reuse (100), the `X`/`XParam` key (40) and the deprecated alias (2) |
| **F21** | 64 | The error `type` field, the per-endpoint base URL, typed forms, own members, the page runtime departures, the nullable-model alias, namespace omissions, the free-form object, `InputSchema#required` (OM-13), and the `path` tag switch (OM-12, no rows) |
| **F37** | 50 | Hand-written modules and methods, the timeout, `batches.results` and the helper type (OM-13). `stainlex adopt` keeps them |
| **F11** | 2 | The async `ApiKeySetter` |
| **The real Stainless config (`stainlex adopt`)** | 1021 | Every config input. Once a migrated SDK brings its own `stainless.yml`, these rows should vanish; that is the acceptance 4 reading D86 re-owns |

## 8. F21 acceptance 4

Acceptance 4 asks for "the last Stainless build of a migrated SDK". Anthropic's published package against a
derived config is not a migration. D86 therefore re-owns acceptance 4, read against a migrated SDK, to
phase 2 with `stainlex adopt`. M3 delivers the surface comparison itself: the extractor, the diff, the
classifier and the two cases. Phase 2 can run them against a migrated SDK's last build.

## 9. Re-measured after the per-resource method-name scope (2026-11-11, M5 task 492)

M5 task 492 built the per-resource method-name scope ([M5c design](../phase-2/m5c-method-scope-design-v1.md);
rulings ON-24, ON-28, ON-30 and ON-32). It was measured on `p2-lane-a` rebased onto `p2-integration`
`d6a3bc48`, which already holds Task 493's paginated response naming. The baseline is the list that Task
493 re-baselined: 1666 rows, 1024 config input and 642 phase 2.

**Result.**
- **The list.** 1628 rows: 1366 config input, 262 phase 2 and **0 fix**.
- **The parity run.** Every case passes, `surface.check-2-diff` included.
- **The committed list.** `surface-differences.json` was regenerated from the run, not edited by hand.

**What became of the 384 OM-12 rows** (traced by symbol, with the `Params2`/`Response2` digit removed):

| Where the rows went | Rows | Why |
|---|---|---|
| Vanished | 57 | Both sides now have one unnumbered name |
| `undeclared-component-nested-types` (config input) | 311 | Beta's inline copies of the components the derived config declares no model for (OM-11). They are found by cause: a holder member names a copy exactly where the reference names a type only the real config declares (`listUndeclaredComponentCopies`; ON-28) |
| `undeclared-component-types` (config input) | 6 | The Beta twin of a measured non-Beta row (ON-30) |
| `multi-cause-difference` (config input) | 8 | A signature whose every difference is path reading, the stream event model or a config-only response name (ON-28) |
| `response-model-name-uses` (config input) | 2 | The Beta twin (ON-30) |

The 19 newly aligned Beta rows went to:

| Rule | Rows | How |
|---|---|---|
| `undeclared-component-holders` | 14 | By cause |
| `param-form-of-both-sided-model` | 4 | Three by the Beta twin, and `Beta.Messages.BatchCreateParams.Request.Params#model` by the reused type's member (ON-32) |
| `multi-cause-difference` | 1 | `Request#params`, path reading only |

**What did not move.** No row outside OM-12 changed rule or class. Four rows kept their rule, and their
text changed only by losing a number.

**Rule changes.**
- **Deleted:** the four OM-12 rules, the `numberedNames` rewrite and the `hasNumberedTwin` condition.
- **Added:** the `multi-cause-difference` rule, and three conditions: undeclared-component copies and
  holders, the segment twin, and the reused-type member.
- **Unchanged:** no measured symbol pattern was widened. Each new condition is its own alternative beside
  the measured one.

**Per rule.**

| Rule | Before | After |
|---|---|---|
| The four OM-12 rules | 384 | 0 |
| `undeclared-component-nested-types` | 89 | 400 |
| `undeclared-component-types` | 285 | 291 |
| `undeclared-component-holders` | 42 | 56 |
| `param-form-of-both-sided-model` | 26 | 30 |
| `response-model-name-uses` | 20 | 22 |
| `multi-cause-difference` | 0 | 9 |

§7's F7 row loses the OM-12 rows: 384 on this baseline, against the 388 before Task 493 (493 closed 4). The per-resource scope is built (F7, 2026-11-11 note).

## 10. The 1021 config-input rows re-measured on a real config (2026-12-05, M7 task 640)

**Not closeable on Anthropic, and only partly closed elsewhere.** Stainless publishes no Anthropic config, so the
1021 rows in §7 cannot be closed on Anthropic. Task 640 ran the 13 config-input rules of
`test/parity/anthropic-0.85.0/surface-classification.ts` on the one TypeScript tier A pin that builds,
`hypeman-ts-22f83f9d`, with its real config. The outcome is per rule, not for the set.

**How it was measured.** Each rule ran alone, not first-match, over the pin's check 2 surface diff, against its
`api.md` and spec (`test/parity/config-input-rules.spec.ts`). The table names the Anthropic client in its patterns
(`Anthropic.*`, `BaseAnthropic`), so it was read for the pin's namespace (`Hypeman.*`, `BaseHypeman`) before the
run (`retarget-surface-rules.ts`). Only the namespace changes, and for `Anthropic` the retargeted table equals the
original, so Anthropic's own classification is unchanged. The other two pins, `isaacus-typescript-3c85fd30` and
`grid-js-sdk-f876a478`, have refused builds (D107, phase 3) and could not be measured.

| Rule | On `hypeman-ts-22f83f9d` | Owner |
|---|---|---|
| `undeclared-component-nested-types`, `undeclared-component-holders`, `multi-cause-difference` | 0 rows | closed: measured on the real-config fixture `hypeman-ts` (one pin) |
| `auth-headers` | 1 row, `Hypeman#bearerAuth` | open: a fix row, owned by the M7 fix rounds. The real SDK declares it on `BaseHypeman` (the client split) |
| `derived-environments` | 1 row, `ClientOptions#environment` | open: a fix row, owned by the M7 fix rounds. The real config declares one environment and the real SDK has no `environment` option; whether Stainless leaves it out for one environment is UNCONFIRMED |
| `api-md-name-without-component` | 2 rows, `InstanceLogsResponse` (twice) | open: a fix row, owned by the M7 fix rounds. It is the inferred response of the streaming method `instances.logs`, which stainlex writes as a binary `Response`: a writer row, not a name only a config gives |
| `completions-without-heading`, `response-model-name-uses`, `api-md-name-uses`, `response-model-names`, `messages-create-overloads`, `undeclared-component-types`, `undeclared-component-reference-types` | not applicable | stays owned by "phase 3, re-check on new evidence": each names something only the Anthropic SDK has (its completions resource, Files and batches response types, `messages.create`, its component names), so no other SDK's surface can give it a row, and it needs an SDK that has them |

**What this does and does not show.** The three rules at 0 are measured on one pin, so the claim is that they
match nothing on `hypeman-ts`, not that the 1021 rows are config inputs. The 1021 rows stay a measurement of the
derived config against a published SDK, as §3 says. The pass condition (each rule at 0) is not met: three rules
match rows, and seven could not be measured.

**The Anthropic Python and Go rows are counted, not claimed.** The rules read TypeScript surfaces. Anthropic
Python's check 2 on the derived config has 1102 differences, Anthropic Go's build is refused (150
`Unsupported/NotYetWritten`), and neither is claimed as 0.

## 11. Pointer (2026-12-06, M7 task 655)

The M7 close continues this report for all three languages in the [parity report v2](../phase-2/parity-report-v2.md). Its text above is unchanged.
