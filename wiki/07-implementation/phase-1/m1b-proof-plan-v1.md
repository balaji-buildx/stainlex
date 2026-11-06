---
title: M1b proof plan (v1) — tasks 25 and 45–48
version: 1
status: approved 2026-11-02 (D52); amended by pre-flight rulings 2026-11-03
milestone: M1b
---

# M1b Real APIs — Proof Implementation Plan (tasks 25, 45–48)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one commit on the local branch `m1-pipeline` (D40). Never push.
>
> **Execution order (D48, D50).** **Task 25 runs first in M1b**, before any task of the
> [types plan](m1b-types-plan-v1.md) (26–36) and the [methods plan](m1b-methods-plan-v1.md) (37–44).
> Tasks 45–48 run last. M1b starts only after the M1a final review and its fix wave (D43).

**Goal:** Prove M1 against real input for **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration: settle the open Stainless behaviours
first, then turn the six M1 parity cases green, pass the Atoa check, measure a large public spec, and close
M1b in the wiki.

**Architecture:** Task 25 writes only wiki pages; the owning tasks consume its outcomes through the
follow-ups named in each plan's research table. Tasks 45–48 add checks, never workarounds: the parity
gate loses an adaptation, the Atoa check runs as a script outside the repository, and the benchmark is a
separate fetch-and-measure step outside `pnpm check`. A finding any check exposes is fixed in its owning
package, test first on a neutral fixture.

**Tech Stack:** as the [config plan](m1a-config-plan-v1.md); `typescript` (already a dev dependency) for the
surface check; the parity gate's runner.

**Spec:** [M1 design v1](m1-design-v1.md) §3E, §6, §11, §12; D26, D27, D38, D45, D48, D50 in the
[decision log](../../06-decisions/decision-log-phase-1.md); [parity gate plan v1](parity-gate-plan-v1.md) §3–§5
and §10; [open questions](../../06-decisions/open-questions.md) Q11–Q15; [`ISdkModel` review](sdk-model-review-v1.md)
§2.4, §2.7; [pending work](../../05-roadmap/pending-work.md) §1; ruling M74 (status rule).

## Global Constraints

The [types plan's Global Constraints](m1b-types-plan-v1.md#global-constraints) bind this plan, plus:
- **Research output is wiki-only and in the wiki's formats.** Stainless facts are paraphrased, never copied,
  with URL and retrieval date, in `wiki/03-stainless-reference/`; raw notes go in a **new** file under
  `wiki/99-method/raw/` (existing raw files are never modified); each question closes in
  `open-questions.md` with its outcome. Archive.org and public Stainless-generated SDK repositories only;
  never `stainless-sdks` or any hosted Stainless service (P8).
- **The Atoa check lives outside stainlex.** Its script, config and results are in
  `C:\AtoaWorkspace\atoa-sdk`. Nothing under the stainlex tree names Atoa, its operations or its config,
  except wiki status lines that already refer to "the Atoa check" (design §3E).
- **Fetches are pinned and opt-in.** The parity `api.md` and the benchmark spec are fetched by explicit
  scripts, pinned by SHA-256, stored in git-ignored caches; `pnpm check` and `pnpm test:parity` never touch
  the network (D35).

## Review Focus

1. **An `api.md` type name the derived config cannot produce** (no spec component) is excluded by the
   derivation rule and counted, never reported as a stainlex failure. Test in Task 45.
2. **`Base64PDFSource` versus `Base64PdfSource`**: the surface case fails on the wrong casing, not only on a
   missing name. Task 45.
3. **The Atoa check run twice** gives byte-identical output and the same record. Task 46.
4. **A benchmark spec whose cache is missing or whose SHA-256 differs** stops with a message naming the fetch
   command, never fetches during the run. Task 47.
5. **A status line that claims `built`** for a feature with an unpassed own criterion fails review (M74). Task 48.

---

### Task 25: The D38 research (Q11–Q15 and every M1b unknown)

**Files:** Create `wiki/99-method/raw/09-m1b-research.md` (raw notes, dated),
`wiki/03-stainless-reference/typescript-output-observed.md` (paraphrased TypeScript shapes seen in public
Stainless-generated SDKs, each with package, version or tag, URL and retrieval date). Modify
`03-stainless-reference/{openapi-extensions,config-reference-resources,config-reference-client-and-runtime,editions,targets/typescript,index}.md`,
`06-decisions/open-questions.md`, `99-method/index.md` if it lists raw files; append an **Errata (Task 25
research)** section to each M1b plan naming the follow-ups the research activates.

Sources: archive.org snapshots of `stainless.com/docs/` (config reference, extensions, editions, diagnostics,
requirements, TypeScript); the installed `@anthropic-ai/sdk@0.85.0` (MIT) and its repository at tag
`sdk-v0.85.0`; other public Stainless-generated SDK repositories (for example `openai-node`, `lithic-node`)
and their edition-adoption commits. **Supersedes:** each D38 ruling it settles (M7, M8, M10, M14–M18, M30,
M48, M55, M75, M76 and the task 23 fallbacks), recorded as superseded in the ledger; the rest stand.

| # | Question | Where to look | Owning task, follow-up |
|---|---|---|---|
| 1 | Q11: the four unpinned normalizer differences; which kind v1 union merging is | editions page and changelog near 2026-05-06; adoption diffs | T27, 27-R3 |
| 2 | Q12: `default`-only response; schemaless JSON response | requirements page; `api.md` files | T40, 40-R2 |
| 3 | Q13: inferred names, `standalone_api`, `use_namespace_in_type_names`, JMESPath values | Anthropic `api.md` against the derived config; config reference | T45 (the surface case measures it), 33-R3 |
| 4 | Q14: `x-stainless-naming` placement and precedence | extensions page | T33, 33-R1 |
| 5 | Q15: `custom: true`, `suggest_all_potential_models`, `Endpoint/NotSpecified`, `x-stainless-auth` on `components.securitySchemes` | config reference, diagnostics, extensions | T42 42-R1; T36 36-R2; T40 40-R3; `custom: true` recorded for F37 |
| 6 | Review §2.4: one `skip`/`only` rule | config reference (models, resources, methods) | T35, 35-R1 |
| 7 | Review §2.7: `custom_casings.snake` in file names | config reference; SDK file trees | T31, 31-R1 |
| 8 | Enum and union TypeScript rendering; the `(string & {})` trigger; inline object variants | `@anthropic-ai/sdk` `StopReason`, `Model`, `ContentBlock` against their spec schemas | T26, T27; 27-R1, 27-R2 |
| 9 | Index signature beside properties | reference SDK (`InputSchema`); a spec with typed extras | T30, 30-R1 |
| 10 | Array suffix (M55); `force_params_generation` in TypeScript | extensions page; SDKs using either | T33 33-R2; T36 36-R1 |
| 11 | Mixed-location params, query + body shape, whole bodies, `x-stainless-param: false` | reference SDK `versions.retrieve`; `openai-node` | T37 37-R1; T40 40-R1 |
| 12 | Does Stainless read `style`/`explode`? | requirements page, `query_settings`; generated query code | T38, 38-R1 |
| 13 | `x-stainless-empty-object` TypeScript type | extensions page; SDKs using it | T39, 39-R1 |
| 14 | Auth: `apiKey` in query; header order of several schemes | reference SDK client; F11 sources | T42, 42-R1 |
| 15 | Page classes; whether plain `list` is auto-paginated | reference SDK `core/pagination.ts`; config reference | T43, 43-R1 |
| 16 | The default initialism set: does Stainless upper-case `PDF`? | archive.org config reference, casing section | T45 (D53) |
| 17 | The benchmark spec's licence (Cloudflare's published OpenAPI spec; else Stripe's) | the spec repository's licence file | T47 |
| 18 | `allOf` composition in TypeScript: `extends` or `&` | SDKs whose specs use `allOf` with `$ref`s | T28, 28-R1 |
| 19 | `param_model` in TypeScript: positions and conversion helpers | config reference; SDKs that use it | T29, 29-R1 |

- [ ] **Step 1:** For each row, find the sources and write raw notes (quotes kept short, URL, retrieval date)
  in `09-m1b-research.md`.
- [ ] **Step 2:** Paraphrase each confirmed fact into its reference page; label anything still unknown
  UNCONFIRMED there.
- [ ] **Step 3:** Close Q11–Q15 in `open-questions.md` with the outcome ("confirmed: …" or "unconfirmed:
  fallback kept, ruling M*n*"); record §2.4 and §2.7 and rows 8–17 as Q16 onward, closed the same way, or
  left open with a recommendation.
- [ ] **Step 4:** Append the Errata sections listing each activated follow-up (for example "27-R1 active:
  widening is an enum rule"). A fallback the research confirms needs no follow-up.
- [ ] **Step 5:** `python tools/verify-wiki.py` passes. Commit `docs(wiki): research the M1b Stainless unknowns`.

### Task 45: The M1 parity cases (parity plan §5 M1 row; design §3E)

**Files:** Modify `test/parity/anthropic-0.85.0/{stainless.yml,derivation-log.md,reference.json,cases.ts,adaptations.ts}`,
`test/parity/fetch-spec.ts` (also fetches `api.md`), `test/parity/parity-milestone.ts`,
`test/parity/parity.spec.ts`; create `test/parity/surface-runner.ts`, `test/parity/interfaces/i-surface-case.ts`,
`test/parity/enums/surface-check.enum.ts`. Append **§11 Amendments during M1b** to the
[parity gate plan](parity-gate-plan-v1.md).

**Interfaces:**
```ts
export enum SurfaceCheck { apiMdTypeNames, acronymCasing }   // string values
export interface ISurfaceCase extends IParityCaseBase { kind: ParityCaseKind.surface; check: SurfaceCheck;
  headings: readonly string[] }      // api.md headings in scope: 'Messages', 'Messages > Batches', 'Models'
```
Pinned:
- `currentMilestone = Milestone.m1`; `flattenSubresources` is deleted (`removedAt: m1`, F6), so the derived
  config keeps `messages.batches` nested. `stripHeaderParameters` stays (M2). (`dropBoundsExcludingZero` is
  already gone, methods-plan Task 44.)
- The derived config gains the M1 row of the derivation log: `messages` (`create`, `count_tokens`) and its
  sub-resource `batches` (`retrieve`), each with the `models` its `api.md` heading lists that the spec has as
  a component, keyed by the snake_case of the name; a name listed twice is kept once. The log records each
  rule. **Casing (D53):** each run of capitals an in-scope `api.md` name shows (`PDF` in `Base64PDFSource`) is
  declared as a `custom_casings` initialism, unless Task 25 row 16 finds it in Stainless's default list; the
  log records each one with the names that show it.
- `api.md` at tag `sdk-v0.85.0` (MIT) is pinned in `reference.json` (`apiMdUrl`, `apiMdSha256`,
  `apiMdCacheFile`) and fetched by `pnpm parity:fetch` into `.cache/`; a missing or changed file fails the
  run naming the command.
- `surface.api-md-type-names`: every `api.md` type name under the in-scope headings that is a spec component
  must be exported, with that exact spelling, as a type or interface by a generated `src/resources/**/*.ts`
  file (TypeScript compiler API, `ts.createSourceFile`, no type-check). Names with no component are
  `needsRealConfig` and counted in the case's output (Review Focus 1). `surface.acronym-casing` asserts the
  `api.md` names with a run of capitals (`Base64PDFSource`, `URLPDFSource`) exist exactly, and their
  re-cased spellings do not (Review Focus 2).
- The four M1 wire cases run unchanged. At HEAD the derived M1 config fails on 13 unions, 12 enum or union
  models, one index signature, 10 extension placements and the sub-resource models (types T26, T27, T30,
  T31, T33–T35); anything else found here is fixed in its owning package, test first on a neutral fixture.
- An M2 case that now passes is promoted with a recorded reason (parity plan §3).
- **Supersedes:** no M1a ruling; it retires the parity plan's §4 `flattenSubresources` row and the two
  planned surface cases of §10.

- [ ] **Step 1: Write the failing cases:** replace the two planned surface cases with `ISurfaceCase`s; widen
  the config; set `currentMilestone`; delete `flattenSubresources`.
- [ ] **Step 2:** `pnpm parity:fetch && pnpm test:parity`; the six M1 cases FAIL or pass, each failure named.
- [ ] **Step 3:** Fix each failure in its owning package, test first. **Step 4:** `pnpm test:parity`: 23 M0
  and 6 M1 cases pass, no case to promote; `pnpm check`.
- [ ] **Step 5:** Parity plan §11 records the tally, the config widening and the adaptation removal. Commit
  `test(parity): turn the M1 cases green and remove flattenSubresources`.

### Task 46: The Atoa check (D29, D41, D45), outside the repository

**Files (all in `C:\AtoaWorkspace\atoa-sdk`, none in stainlex):** Create `check-m1b.mjs`,
`check-results/` (one JSON record per run). Uses `openapi.yml`, `stainless.m1b-target.yml` and
`.stainless/workspace.json` as they are. `build-until-ok.mjs` is not used: it comments methods out, which
is a workaround.

Pinned: the script builds stainlex (`pnpm --dir C:/AtoaWorkspace/stainlex build`), removes the generated
`out/typescript`, runs `node C:/AtoaWorkspace/stainlex/apps/cli/dist/main.js build --config
stainless.m1b-target.yml --spec openapi.yml --format json`, and writes
`check-results/<date>-<stainlex short commit>.json` with each criterion. **Passes** means all of:
1. exit code `0`, `typescript` in `writtenTargets`, `failedTargets` empty;
2. zero `error` or `fatal` diagnostics (D45);
3. all 41 operations configured and generated: `.stats.yml` `configured_endpoints: 41`, and every method of
   the config present in the generated resources, the nested `customers.cards` included;
4. the build's own test step ran the generated tests against the mock and they passed (a failing test is
   `TestCommandError`, so exit `0` implies it), with the test count recorded;
5. Warnings are recorded by code and count; `Unsupported/PropertyNames` is expected (D45). Whether other
   Warnings never gate (D52): the check passes on 0 Errors and records every Warning.

**Supersedes:** no ruling. The check replaces the manual M1a run that found the eight refusals.

The eight `Unsupported/NotYetWritten` at HEAD and the silent gap clear in: `payments.list_transactions`
(query + body) and `customers.cards.retrieve/update/delete` (two path parameters) — methods T37; the
`authentication` union of `webhook_endpoints.create/update` — types T27; the two nested `Metadata` types —
types T30; the `metadata` deepObject query parameters, ignored silently today — methods T38; the test values
Prism rejected — types T26–T27, methods T44.

- [ ] **Step 1:** Write `check-m1b.mjs`; run it once on the current build to confirm the record names each
  failing criterion.
- [ ] **Step 2:** Run it on the M1b build. **Step 3:** Fix any stainlex finding in its owning package, test first
  on an acme fixture, never with an Atoa name.
- [ ] **Step 4:** Run twice; both records pass and the two outputs are byte-identical (Review Focus 3).
- [ ] **Step 5:** Record the passing run (date, stainlex commit, record path) in the SDD ledger. Commit only
  stainlex fixes, if any: `fix(<package>): …`.

### Task 47: The large-spec benchmark (design §3E, §6)

**Files:** Create `test/benchmark/{benchmark-reference.json,fetch-benchmark-spec.ts,derive-benchmark-config.ts,measure-cli.ts,run-benchmark.ts}`,
`test/benchmark/interfaces/i-benchmark-{reference,result}.ts`,
`wiki/07-implementation/phase-1/m1b-benchmark-v1.md`. Modify `.gitignore` (`test/benchmark/.cache/`,
`.tmp/`), `package.json` (`benchmark:fetch`, `benchmark`), this folder's `index.md`.

**Interfaces:** `IBenchmarkResult { command: 'lint' | 'build'; wallMs: number; maxRssKb: number;
methodCount: number; diagnosticCounts: readonly IDiagnosticCount[] }`.

Pinned: the spec is Cloudflare's published OpenAPI document if Task 25 row 17 confirms its licence allows
fetching and keeping a local copy, else Stripe's; `benchmark-reference.json` records its URL, SHA-256, licence
and size. The config is derived mechanically: one resource per first tag (snake_case), one method per
operation named by its snake_case `operationId`, clashes numbered. `lint` runs on the whole config; `build`
runs on the config pruned of methods with an `Unsupported/NotYetWritten`, reporting both method counts.
`measure-cli.ts` runs the CLI in a child process and reports wall time and `process.resourceUsage().maxRSS`.
Three runs each; the page reports the median, the machine (OS, CPU, Node) and the date. No gate.
**Supersedes:** no ruling.

- [ ] **Step 1:** `pnpm benchmark:fetch` stores the pinned spec. **Step 2:** `pnpm benchmark` without the cache
  stops naming the fetch command (Review Focus 4).
- [ ] **Step 3:** `pnpm benchmark`; write the page with the numbers, the licence and the pruned-method count.
- [ ] **Step 4:** `pnpm check`; `python tools/verify-wiki.py`. **Step 5:** Commit `test(benchmark): measure lint and build on a large public spec`.

### Task 48: The M1b end-to-end test, the wiki and the stop

**Files:** Create `test/e2e/m1b-real-apis.e2e.spec.ts`. Modify `test/e2e/m1a-pipeline.e2e.spec.ts` (its
build-fails assertion, if a task before has not), `test/fixtures/acme/m1/` (delete `stainless.buildable.yml`:
`stainless.yml` now builds); the [spec index](../../02-spec/index.md) and feature pages; the
[phase 1 plan](../phase-1-plan-v1.md) errata; [pending work](../../05-roadmap/pending-work.md);
[open questions](../../06-decisions/open-questions.md); this folder's index. **Supersedes:** the M1a e2e's
"build fails only with M1b owners" assertion and the deferred `stainless.buildable.yml` drift test (M77).

- [ ] **Step 1: Write the failing e2e test** on `test/fixtures/acme/m1/stainless.yml`: `build` exits `0` with no
  Error; its generated tests pass against Prism; `lint` and `build --format json` report equal diagnostics bar
  check-command codes; two builds are byte-identical; no `ownerByKind` value contains `(M1b)`.
- [ ] **Step 2:** `pnpm build && pnpm test:e2e`; FAIL where a gap remains. **Step 3:** Fix in the owning package.
- [ ] **Step 4:** PASS; `pnpm check`; `pnpm test:parity` (M0 and M1 all pass, nothing to promote);
  `python tools/verify-wiki.py`.
- [ ] **Step 5: Wiki.** Under ruling M74, `status: built` only where every acceptance criterion and every
  Must-do the page owns pass; the rest keep `in-progress` with an **M1b status** paragraph naming what is
  left and its owner (F6, F7, F8 are candidates; F11, F13, F19, F21, F35 keep their M2 parts). Pending work
  §1 items are deleted with where they went; §0 minors M1b resolved are deleted; anything moved gets a line
  in §2. Commit `test(e2e): prove M1b end to end and close it in the wiki`.
- [ ] **Step 6: Stop.** Request the whole-branch final review (D50), then stop for the user's review of M1b.

---

## Open questions for the user (closed 2026-11-02)

The user approved the plans on 2026-11-02 ([decision log](../../06-decisions/decision-log-phase-1.md)
D52–D55):

1. **`intersection`, `composition`, `paramsModel`:** stay in M1b, owner F21 (M1b) (**D55**, overturning the
   recommendation to move them to M2). Written by types-plan Tasks 28 and 29.
2. **Naming hook:** one model built against the union of the generated targets' reserved names (**D52**,
   recommendation accepted). Types-plan Task 32.
3. **Acronym casing:** `custom_casings` derived from each capital run Anthropic's `api.md` shows, unless the
   research finds the initialism in Stainless's defaults (**D53**). Task 45.
4. **Atoa Warnings:** the check gates on 0 Errors and records every Warning (**D52**, recommendation
   accepted). Task 46.
5. **Pagination scope:** all six page kinds in TypeScript (**D54**). Methods-plan Task 43.
6. **`query_settings`:** non-default formats stay refused until M2 (**D52**, recommendation accepted).
   Methods-plan Task 38.
7. **An `api.md` writer (F34):** not in M1b (**D52**, recommendation accepted); F34 and ruling M42 stay with M2.

## Names to confirm

| Kind | Proposed | For |
|---|---|---|
| Parity | `ISurfaceCase`, `SurfaceCheck` (`apiMdTypeNames`, `acronymCasing`), `surface-runner.ts`; `reference.json` keys `apiMdUrl`, `apiMdSha256`, `apiMdCacheFile` | T45 |
| Scripts | `pnpm benchmark:fetch`, `pnpm benchmark`; `test/benchmark/`; `IBenchmarkResult`, `IBenchmarkReference` | T47 |
| Atoa (outside stainlex) | `check-m1b.mjs`, `check-results/<date>-<commit>.json` | T46 |
| Wiki | `03-stainless-reference/typescript-output-observed.md`; `99-method/raw/09-m1b-research.md`; `m1b-benchmark-v1.md` | T25, T47 |

## Self-review

- **Coverage.** Design §3E: parity T45, Atoa T46, benchmark T47; §11: parity and Atoa green, benchmark page,
  verify-wiki, statuses (T48). D48: T25 first, Q11–Q15 closed, §2.4 and §2.7 researched, every fallback with a
  named follow-up in its plan. Pending work §1 "the rest of M1b" and the research must: T25, T45–T47.
- **Placed elsewhere, with reason.** The Prism 10 s start flake, the Linux leg and `_exports` regeneration are
  pending-work §0 items for the M1a close (D43), not M1b. `dropBoundsExcludingZero` goes with F35's bounds
  (methods T44). F34 stays M2 (D52).
- **Type consistency.** `ISurfaceCase` extends the existing `IParityCaseBase`; `ParityCaseKind.surface` exists;
  `Milestone.m1` exists.

## Errata (Task 25 research)

Task 25 ran on 2026-11-02. Its outcomes are recorded as Q11–Q29 in
[open questions](../../06-decisions/open-questions.md), with raw notes in
[raw evidence 09](../../99-method/raw/09-m1b-research.md). The follow-ups it activates in the other plans
are in the [types appendix](m1b-types-appendix-v1.md#errata-task-25-research) (27-R2, 33-R1, 33-R2, 33-R3,
36-R2) and the [methods plan](m1b-methods-plan-v1.md#errata-task-25-research) (39-R1, 40-R1, 40-R2).
This plan's own tasks change as follows.

- **Task 45 (D53).** `pdf` is not in Stainless's default initialism set (Q26). The parity case derives
  `custom_casings` from Anthropic's `api.md` as planned.
- **Task 45 (surface case).** Expect these names in the derived surface:
  - nested array items named for the singular of their property;
  - array-response items named `<Response>Item`;
  - inline union variants declared as namespace members.

  These are the 33-R3 and 27-R2 rules, so re-derive `exported-type-names.json` after those follow-ups land.
- **Task 47.** Cloudflare's published spec (`cloudflare/api-schemas`) is BSD-3-Clause (Q27). It is the
  benchmark spec, with its copyright notice kept beside the cached copy.
- **Ledger.** The superseded rulings, M14, M24, M30 in part, M55 and M76 in part, are recorded in the open
  questions. They are not yet in the progress ledger, which the controller owns.

## Pre-flight rulings

The [M1b pre-flight rulings v1](m1b-preflight-rulings-v1.md) (2026-11-03) override this page where they disagree.
