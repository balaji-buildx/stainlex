---
title: M5 TypeScript plan (v1) — tasks 490–517 (the M5c carry-over) and 520 (the M5 close)
version: 1
status: written 2026-11-10 from the accepted M5 design (ON-16)
milestone: M5
---

# M5 TypeScript plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section below. Read
> the **global constraints and review focus on the [M5 Python plan](m5-python-plan-v1.md#global-constraints-all-of-m5)**,
> which apply here unchanged, then your task.

**Goal.** Build every TypeScript carry-over row that the M4 evidence verdicts admitted, or re-own it on its F-page with
a reason, without moving the TypeScript parity gate or the Cloudflare benchmark except by the measured delta of task
492. Then close M5. Stainlex is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration.

**Spec.** [M5 design](m5-design-v1.md) §3.3 and §4 (the M5c and M5 gate rows), [appendix](m5-design-appendix-v1.md)
§A (490–520); accepted as ON-16. The rows come from the dated 2026-11-10 M4 task 308 notes on F7, F8, F11, F13, F14,
F15, F19 and F21, and the M3 notes on F10, F18, F35 and F42. Branch: `p2-integration`. M5c runs from day one, beside
M5a and M5b.

**TS-specific constraints.**
- The TS parity gate (`pnpm test:parity`), the TS conformance e2e (120/120 on Node 24) and the Cloudflare benchmark
  (`pnpm benchmark`) are unchanged by every task except 492, whose delta is measured and recorded.
- TS runtime files (`packages/targets/typescript/runtime/src/`) follow the bannered AN (`43686025`), LI (`a443d3c3`)
  and OA v7.0.0 (`cf810ed5`) shape cited on F21; nothing from a Castiron-bannered file counts (after 2026-08-12).

## Task index (M5c)

| Task | Size | What | Depends on |
|---|---|---|---|
| 490 | M | Evidence triage of the unsourced rows, with the openai-node v7.0.0 read | — |
| 491 | M | Mini-design `m5c-method-scope-design-v1.md` (per-resource method-name scope) | — |
| 492 | L | Build 491; re-run the Cloudflare benchmark; re-baseline parity | 491 |
| 493 | M | `paginated-response-naming` (39 rows) | — |
| 494 | M | The sub-resource class-name clash diagnostic; the union-merge Note | — |
| 495 | M | The four F21 runtime rows (34) | — |
| 496 | S | F18 `.asResponse()` and `_thenUnwrap` | 495 |
| 497 | M | F15 NDJSON bodies; `paginatedMultipartBody` in the runtime | — |
| 498 | S | F8 `x-stainless-param` string form; `Unsupported/ConstantNotEmitted` | — |
| 499 | M | Node 20 matrix (D96); the Deno driver resolution; the matrix record | — |
| 500 | S | F35 `testValue` | — |
| 501 | M | F42 `lint --watch --format jsonl` | — |
| 502 | S | F42 `--fix` | 501 |
| 503 | S | F42 acceptance 1 amended to keep D36 | — |
| 504 | S | Test-file budgets | — |
| 505 | S | The composition-root duplicates | — |
| 506 | S | D51 UNC hardening | — |
| 507–516 | M each | The reserved pool, filled by 490 | 490 |
| 517 | S | The M5c lane proof | 490–516 |
| 520 | M | **The M5 close** | 433, 472, 517 |

**Order.** 491 first (it amends a ruling and the benchmark; 492 waits on the controller's acceptance of it), 490 in
parallel. 493–506 in any order, at most two code tasks at once on this lane. The pool after 490.

---

## Evidence and naming scope

### Task 490: evidence triage (M)
*Depends on:* none.
- Pin openai-node **v7.0.0 (`cf810ed5`)** with the M4 task 302 fetcher, as `test/reference/openai-node-7.0.0/
  reference.json` (network read; Stainless banner, release 2026-07-27, before the Castiron switch).
- For each item, apply the full provenance rule and write a dated F-page note with the verdict, citation and owner:
  `duplicateAuthHeader`, `ApiKeySetter`, the cookie API key, `missingCredentialOption` (F11; ON-5); the F10 option
  refusal kinds; the F13 spec-schema overlay and T43-a; F19 path, header and cookie parameters and `+json`; F6 row 25;
  F7 `namingOverride` and `paramVariantTypeNameClash`; the F21 refusal kinds; `enable_treeshaking`; the OD-71 gaps.
- Each admitted item gets the next free number in 507–516 and a brief written from the pool template below, in a new
  page `wiki/07-implementation/phase-2/m5-typescript-pool-v1.md` (index row added). Every other item is re-owned to
  "phase 3, re-check on new evidence" on its F-page and in `wiki/05-roadmap/pending-work.md`.
- No code. Commit: `docs(wiki): the M5c evidence triage and the pool briefs`.

### Task 491: the method-name scope mini-design (M)
*Depends on:* none.
Write `wiki/07-implementation/phase-2/m5c-method-scope-design-v1.md` (design decision 12's name), for the controller's
acceptance. It must cover:
- **What it amends.** The F7 `Name/Collision` rule (`wiki/02-spec/f07-models-and-naming.md`, "a `Name/Collision`
  fallback appends the next free number from 2" and the sibling/ancestor rule), recorded among F7's builder's rulings
  under D38 (`decision-log-phase-1.md:174`), and re-owned to phase 2 by D89 ("it would change D38 and the benchmark").
- **Evidence** (F7 note of M4 task 308, R4 §7): AN `MessageCreateParams` in both `messages/messages.ts:2662` and
  `beta/messages/messages.ts:3531`; CF `zones/settings.ts:1566,2331` for the one numbered case. Names are scoped per
  resource; a numbered fallback appears only between siblings of one parent.
- **The code it changes.** The SDK-wide `claimedTypeNames` set (`packages/sdk-model/src/services/
  method-type-naming.service.ts`, `page-alias.service.ts`, `normalizer.service.ts`, `sdk-model-builder.service.ts`,
  `interfaces/i-shared-type-registry.ts`), and whether the scope is an SDK-model fact or a per-target one: Python's
  types are per-resource modules, but a Go package is one namespace (go-observed "Naming"), so Go keeps package-wide
  names. Say what each target does and cite it.
- **Gates.** The 388 parity rows it targets; the expected Cloudflare benchmark effect (method count, compile errors,
  runtime); what re-baselining parity means and who signs it off; the `api.md` and README effects.
- Options and a recommendation, per the design pages' decision table form.
- No code. Commit: `docs(wiki): the per-resource method-name scope mini-design`.

### Task 492: build the method-name scope (L)
*Depends on:* 491.
Build what 491's accepted text says, in the files it names. Then:
- `pnpm benchmark` on the Cloudflare spec: record method count, `tsc` errors and wall time before and after in a
  dated section of `wiki/07-implementation/phase-1/m1b-benchmark-v1.md` (the benchmark page);
- `pnpm test:parity`: record the rows fixed of the 388 and any new row; re-baseline only as 491 accepted;
- the TS conformance e2e stays 120/120; the determinism manifest changes only where 491 predicts.
Tests: the two AN `MessageCreateParams` in two resources keep one name each; two siblings of one parent with the same
name get the fallback `…2`. Commit: `feat(sdk-model): per-resource method-name scope`.

---

## Builds with evidence

### Task 493: `paginated-response-naming` (M)
*Depends on:* none.
The page alias is the item name pluralised plus the page class; an inferred item is `<Method>Response` (F7 note; AN
`models.ts:55`, `beta/skills/skills.ts:132`; LI `disputes-v2.ts:29`; OA `audit-logs.ts:38`; CF
`bgp-prefixes.ts:154`). Through `page-alias.service.ts` and the profile's `toPageAliasName`. The exception cases stay
provisional (labelled on F7). Tests: four parity cases, one per SDK; the 39 rows re-measured. Commit:
`feat(sdk-model): paginated response naming`.

### Task 494: the sub-resource class clash and the union-merge Note (M)
*Depends on:* none.
- Resource class names join `claimedTypeNames`, so a declared model named like a sub-resource class (a model `Cards`
  beside `accounts.cards`) gets the existing `Name/Collision` fallback and diagnostic instead of a `tsc` failure
  (pending work, M3 task 223a review I-3). Test: that fixture builds and compiles; the diagnostic names both.
- The false Note of pending-work F7 row 16: when normalizer V1 merges a union in one place, overrides carried at a
  direct use elsewhere no longer produce "nothing carries them". Test: a `go`-only override at a direct use gives no
  Note; an override carried nowhere still does.

Commit: `fix(sdk-model): sub-resource class clashes and the union-merge Note`.

### Task 495: the four F21 runtime rows (M)
*Depends on:* none.
`runtime-typed-forms` (20), `page-runtime-departures` (6), `runtime-own-members` (5), `per-endpoint-base-url` (3),
from the F21 note's citations: `core/error.ts:11,61-63`, `core/api-promise.ts:33,87,93`,
`core/pagination.ts:148,230,295`, `client.ts:784-790`, `internal/request-options.ts:77`, `client.ts:522-524`.
`[Symbol.species]` is absent from every SDK and is not written; `__security` belongs to per-endpoint security (OA only).
The per-endpoint trigger (config `servers`) is unobserved, so the runtime member is written and the config trigger
stays refused. Tests: the 34 parity rows; TS conformance unchanged. Commit: `feat(target-typescript): the F21 runtime
rows with evidence`.

### Task 496: `.asResponse()` and `_thenUnwrap` (S)
*Depends on:* 495.
In `runtime/src/core/api-promise.ts`, per the same evidence (`core/api-promise.ts:33,87,93`): `.asResponse()` returns
the raw `Response` without reading the body; `_thenUnwrap` maps the parsed body and keeps `.withResponse()`. Tests:
runtime unit tests; F18 pending rows ticked. Commit: `feat(target-typescript): asResponse and _thenUnwrap`.

### Task 497: NDJSON bodies and `paginatedMultipartBody` (M)
*Depends on:* none.
- NDJSON request bodies (F15 note; CF-TS `vectorize/indexes/indexes.ts:210-223`): the raw body with
  `Content-Type: application/x-ndjson`; the `nonJsonRequestBody` refusal is lifted for NDJSON only (JSONL bodies keep
  it unless F15 cites more). Python and Go are not changed here (Python sends raw bytes, 413; Go stays refused, §5).
- `paginatedMultipartBody` (PARTIAL): the runtime `getAPIList` takes a promise of options (OA-TS `client.ts:2034-2045`,
  AN-TS `client.ts:771-781`). Whether Stainless emits such a method stays UNCONFIRMED, so the writer still refuses it.
- Tests: the 5 Cloudflare NDJSON methods build in the benchmark; a runtime test of `getAPIList` with a promise.
Commit: `feat(target-typescript): NDJSON request bodies and the paginated multipart runtime`.

### Task 498: `x-stainless-param` string form; `ConstantNotEmitted` (S)
*Depends on:* none.
- A string `x-stainless-param` on a nested schema property does not rename a header argument (F8 note; CF-SPEC
  `R2 Bucket.json` line 5620 with CF-TS `r2/buckets/buckets.ts:203-209`, `storage_class` sent as
  `cf-r2-storage-class`). `x-stainless-param: false` stays refused (no source).
- Raise `Unsupported/ConstantNotEmitted` (Note) once a target lacks `constants.package` (pending work).
- Tests: the R2 case; the Note on a target with no constants package. Commit: `feat(sdk-model): the x-stainless-param
  string form and ConstantNotEmitted`.

### Task 499: the runtime matrix (M)
*Depends on:* none.
- Add Node 20 to the TS runtime matrix (D96); run it locally where installed and record it.
- Fix the Deno driver's module resolution (0/120 in CI run 4: "driver module resolution, all 120"; F20 note). Node 18
  stays a documented gap (no global `File` or `WebSocket`, 8 scenarios).
- Record the matrix (runtime, pass, fail, cause) as a dated F21 status note. Tests: the driver compiles for Deno's
  resolution in a unit spec. Commit: `fix(target-typescript): Deno driver resolution and the Node 20 matrix`.

---

## Stainlex-own and hygiene

### Task 500: F35 `testValue` (S)
*Depends on:* none.
List the remaining `testValue` refusals (F35 status notes, `f35-tests-and-mock-server-status.md` lines 42–57 and 115)
on the fixtures and the Cloudflare benchmark. For each shape, derive a value by a stainlex rule written on F35 as
stainlex's own (UNCONFIRMED against Stainless), or keep the refusal with a reason. Tests: each newly derived shape;
the benchmark's refusal count before and after. Commit: `feat(target-typescript): test values for the remaining
shapes`.

### Task 501: `lint --watch --format jsonl` (M)
*Depends on:* none.
Today `--watch --format json` is a usage error (pending work). `--watch --format jsonl` prints one result object
(result schema v2, OM-5) per line per lint run, flushed per line; `--format json` with `--watch` stays a usage error
naming `jsonl`. Tests (`cli-program.acceptance.spec.ts` style): two edits give two lines that each parse; the usage
error text. Commit: `feat(cli): lint --watch --format jsonl`.

### Task 502: `--fix` (S)
*Depends on:* 501.
`stainlex lint --fix` applies the machine-applicable patches of F4 acceptance 6 (`fix-patch.acceptance.spec.ts`) to
the config file, then re-lints; it never edits a spec file (F4 note, OM-4). Tests: a fixable diagnostic is fixed and
not re-reported; an unfixable one is untouched. Commit: `feat(cli): lint --fix`.

### Task 503: F42 acceptance 1 keeps D36 (S)
*Depends on:* none.
Amend F42 acceptance 1 with a dated note: there is no default output path (D36), as phase plan decision 9 and ON-15
("F42: keep D36") rule. Remove the item from F42's `open_in_later_phase`; `python tools/check-phase-gate.py` passes.
Commit: `docs(wiki): F42 acceptance 1 keeps D36`.

### Task 504: test-file budgets (S)
*Depends on:* none.
Measured 2026-11-10: no spec is over the enforced cap (ESLint `max-lines` 800 counted lines, `eslint.config.mjs`
`testBudget`). The two pending-work rows (`option-transports.acceptance.spec.ts` 805, `method-parameter.service.spec.ts`
919) count raw lines. Re-measure every spec with the counted command; split any file over 800 counted lines by
`describe` block; then tick the pending-work row with the measurement. No split for raw length alone. Commit:
`chore(test): the test-file budget re-measured`.

### Task 505: the composition-root duplicates (S)
*Depends on:* none.
`TransformTargetService` is built twice in `openapi.module.ts`; `typescript.module.ts` and `artefacts.module.ts` each
build a `ModelNamingService` apart from `sdk-model.module.ts`'s (pending work, M1b review M17). Share one instance
each through the module factories. Tests: the module specs assert one instance (identity); outputs unchanged. Commit:
`refactor: one instance of each shared composition-root service`.

### Task 506: D51 UNC hardening (S)
*Depends on:* none.
A committed junction or symlink inside the repository that points at a UNC share is still realpath'd. Follow links one
hop at a time with a lexical check per hop, refusing a UNC target before any network access (pending work, M1a fix
wave residual 1). Tests: a stubbed file system with a junction to `\\host\share` is refused without a call to
`realpath`; a local junction resolves. Commit: `fix(core): refuse UNC link targets hop by hop (D51)`.

### Tasks 507–516: the reserved pool (M each)
*Depends on:* 490.
Each admitted row of task 490 gets one brief on `m5-typescript-pool-v1.md`, written to this template; unused numbers
lapse:
- **Row and evidence:** the F-page note and its citations (`repo path:line@sha7`), the provenance clause.
- **Files:** the services, runtime files and specs to change, by path.
- **Behaviour:** the shape to write, every value cited; what stays refused.
- **Tests:** the named unit or acceptance test with exact values; parity rows it moves; TS conformance unchanged.
- **Commit message** and dependencies.

### Task 517: M5c lane proof (S)
*Depends on:* 490–516.
A dated "M5c proof" section on [M5 design](m5-design-v1.md): every §3.3 row with its task and commit, or its re-owning
F-page note; the benchmark and parity deltas of 492; the matrix of 499; names to confirm. Tick the pending-work rows.
Commit: `docs(wiki): the M5c proof`.

---

## The M5 close

### Task 520: M5 close (M, controller)
- **Dated 2026-11-16 (controller, from the 584 review).** `stainlex build` runs shipped writers only; Python and Go are still preview. 520 promotes both to shipped once the M5a and M5b gates pass, then re-runs F39 acceptance 2 and 5 against a real Python build.
- **Dated 2026-12-05 (controller ruling, binding; task 520-P).** Python and Go are promoted together only once the M5a and M5b gates both pass. Python's gates have passed (the M5a proof, [m5a-proof-v1](m5a-proof-v1.md); F22 acceptance 5 met by task 427), and Go's lane proof (task 472) is not done. So Python is promoted now as 520-P, and Go stays `preview` until 472. 520-P flips `PythonWriter.releaseState` to `shipped`, lifts the Python `skipIf` of success criterion 7 and F41, and runs F39 acceptance 2 and 5 against a real Python build. The Go half of 520, and the M5 close below, wait for 472.
- **Dated 2026-12-06 (task 520-G).** Task 472 met the M5b gate, so the Go half ran: `GoWriter.releaseState` is `shipped`, the Go `skipIf` of success criterion 7 and F41 lifted, `check:matrix`'s Go cells run the M5b gates, and the M5 proof and names pages are written ([m5-proof-v1](m5-proof-v1.md), [m5-names-to-confirm-v1](m5-names-to-confirm-v1.md)). The ubuntu CI run is deferred by the user to the M7 close.
*Depends on:* 433, 472, 517.
- Run `pnpm check` (full, Windows), `pnpm check:matrix` (recorded), `python tools/verify-wiki.py`,
  `python tools/check-phase-gate.py`, `python tools/generate-exports.py`.
- Ask the user before one manual ubuntu CI run (`workflow_dispatch`); compare the ruff bytes SHA of task 418 there.
- Write the M5 proof section on [M5 design](m5-design-v1.md), mapping each §4 row to its test and result, from the
  three lane proofs (433, 472, 517).
- Write `m5-names-to-confirm-v1.md` (every name proposed in M5 reports, with this plan's: `ITargetException`,
  `TargetExceptionKind`, `ScenarioOutcomeKind`, `exceptedRows`, `IConformanceBuildVariant`, `targetOptions`,
  `ReadmeSectionKind`, `python-runtime-provenance.constant.ts`, `go-runtime-provenance.constant.ts`,
  `vendor-go-json.mjs`, the matrix environment variables) and the F-page status notes.
- The controller records the D-number. Commit: `docs(wiki): the M5 proof`.

---

## Self-review (M5c and the close)

| Design line | Task |
|---|---|
| F7 per-resource method-name scope (388), mini-design first, benchmark and parity re-baseline | 491, 492 |
| F7 `paginated-response-naming` (39) | 493 |
| F7 sub-resource class clash; the union-merge Note | 494 |
| F21 four runtime rows (34) | 495 |
| F18 `.asResponse()`, `_thenUnwrap` | 496 |
| F15 NDJSON bodies; `paginatedMultipartBody` | 497 |
| F8 `x-stainless-param` string form; `Unsupported/ConstantNotEmitted` | 498 |
| F21 Node 20 matrix and Deno | 499 |
| F35 `testValue`; F42 `--watch --format jsonl`, `--fix`; F42 acceptance 1 and D36 | 500, 501, 502, 503 |
| Hygiene (budgets, composition root, D51) | 504, 505, 506 |
| The evidence-triage row (F11, F10, F13, F19, F6, F7, F21, `enable_treeshaking`, OD-71), ON-5 | 490, 507–516 |
| M5c gate: every row built or re-owned; benchmark and parity unchanged except 492 | 517 |
| M5 gate: `pnpm check`, `check:matrix`, `verify-wiki`, `check-phase-gate`, one CI run asked first, proof and names | 520 |
