---
title: M3 parity report (v1) — the Anthropic 0.85.0 public surface against the full derivation
version: 1
status: draft 2026-11-10 (M3 task 223d), for the controller's review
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
| `surface.check-2-diff` | still an M3 expected failure: all six checklist rows hold, but **11 named *fix* rows** await a ruling (§3) |
| Rows | 1712: 1021 config input, 680 phase 2, **11 fix** |
| `pnpm test:parity` | 9 files, 96 passed, 1 skipped (`wire.models.retrieve.request-id`, needs the real config) |
| M3 expected failures | still **2** (`wire.all-33-methods` and `surface.check-2-diff`). Once the 11 rows are ruled, the case can be promoted and the tally goes to 1 |

The 1712 rows break down as follows.
- **Before the 223 lanes:** 1334 rows (task 221: 663 fix, 629 config input, 42 phase 2).
- **The beta re-exports added rows.** Task 223a's sub-resource re-exports made the `Beta` and
  `Messages.Batches` namespaces comparable. That added about 600 nested-name rows of the causes task 223c
  had measured on the non-beta half.
- **The 223b runtime work removed rows,** as did the harness fix below. The harness now reads a generic
  renaming alias (`type PageResponse<Item> = Pagination.PageResponse<Item>`) as its declaration.
- **The page body fields are now marked `required`** in the compile config, as the reference declares
  them (derivation log, task 223d). That removed 7 optionality rows.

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
condition is no *fix* row, so `surface.check-2-diff` passes; that waits on the four rulings in §3.

## 3. The classified list

### By class

| Class | Rows |
|---|---|
| config input | 1021 |
| phase 2 | 680 |
| fix | 11 |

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

### Phase 2 (680)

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

### Fix (11): each needs a ruling

No recorded decision covers these rows, and none is a cheap, sourced fix. Each rule's owner reads
"Task 223 (needs a ruling; proposed …)".

| Rule | Rows | Proposed owner | Cause |
|---|---|---|---|
| `page-body-field-nullability` | 6 | F13 | `has_more` is `boolean \| null` on the page classes and their response interfaces, because stainlex writes every response field of a scheme nullable. The reference writes `has_more: boolean` |
| `nullable-model-alias` | 3 | F21 | `BetaIterationsUsage`, a nullable component, is written `… \| null` in its alias, where the reference puts `\| null` at each use. D56 covers only the collapsing `allOf` alias |
| `input-schema-required-readonly` | 1 | F21 | The reference's `BetaTool.InputSchema#required` also accepts a readonly array. UNCONFIRMED, likely an edit to the reference |
| `reference-helper-type` | 1 | F37 | `BetaToolResultContentBlockParam`, an `Extract<…>` helper in a generated file. Design §3.1's hand-written rule is by module |

To promote once ruled:
1. Reclass the four rules.
2. Set `surface.check-2-diff` to `dueAt: m2` in `cases.ts`.
3. Run `pnpm test:parity` once, and copy `.tmp/anthropic-0.85.0/surface-differences.actual.json` over
   `surface-differences.json`.

Several rules in the table classify no rows against Anthropic 0.85.0. They stay as guards.
- **The *fix* rules:** `pagination-exports`, `runtime-files`, `runtime-shape`, `list-methods`,
  `resource-method-signatures` and `resource-type-naming`. Any new difference that no cited rule explains
  falls into one of them and fails the case.
- **The two Task 222 rules:** `auth-header-params` and `results-auth-header-params` are now empty too.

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
| **223d** | The surface harness reads a generic renaming alias as its declaration. Beta's namespace leaves out a child's `<Base>Base`, as the reference's `beta.d.ts` does. The compile config marks the page body fields `required` |

## 6. UNCONFIRMED items

Each is labelled in its rule's reason. The list:
- `nonstreaming-timeout`, `derived-environments`, `results-hand-written` and `reference-helper-type`
  (custom or generated?).
- `batch-params-type-reuse` and `paginated-response-naming` (no recorded Stainless rule).
- `page-body-field-nullability` (where Stainless writes a page body field nullable).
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
| **F7** | 569 | The per-resource name scope (OM-12: 388 rows). It changes D38 and `Name/Collision` for every SDK, the Cloudflare benchmark included, so it needs its own design. Also the batch params reuse (100), paginated inferred names and the omitted list body (39), the `X`/`XParam` key (40) and the deprecated alias (2) |
| **F21** | 60 | The error `type` field, the per-endpoint base URL, typed forms, own members, the page runtime departures, namespace omissions, the free-form object, and the `path` tag switch (OM-12, no rows) |
| **F37** | 49 | Hand-written modules and methods, the timeout and `batches.results`. `stainlex adopt` keeps them |
| **F11** | 2 | The async `ApiKeySetter` |
| **Awaiting a ruling** (*fix*) | 11 | §3: proposed F13 (6), F21 (4), F37 (1) |
| **The real Stainless config (`stainlex adopt`)** | 1021 | Every config input. Once a migrated SDK brings its own `stainless.yml`, these rows should vanish; that is the acceptance 4 reading D86 re-owns |

## 8. F21 acceptance 4

Acceptance 4 asks for "the last Stainless build of a migrated SDK". Anthropic's published package against a
derived config is not a migration. D86 therefore re-owns acceptance 4, read against a migrated SDK, to
phase 2 with `stainlex adopt`. M3 delivers the surface comparison itself: the extractor, the diff, the
classifier and the two cases. Phase 2 can run them against a migrated SDK's last build.
