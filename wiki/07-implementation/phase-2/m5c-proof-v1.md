---
title: M5c proof (v1) — the TypeScript carry-over lane
version: 1
status: written 2026-11-14 by task 517; pending the user's review
milestone: M5
---

# M5c proof

This page closes M5c, the TypeScript carry-over lane of [M5](m5-design-v1.md), as task 517 of the
[M5 TypeScript plan](m5-typescript-plan-v1.md) asks. It maps every row of the design's §3.3 to the task that built
it and its commit on `p2-integration`, or to the F-page note that re-owned it. The design page is at its 400-line
budget, so the proof is its own page and §4 of the design links here.

Commits are integration commits, found by matching the lane commit's subject on `p2-integration`. Task reports and
the controller's ledger gave the lane commits and rulings. Anything the sources do not show is listed under
[What stays open](#what-stays-open).

## The §3.3 rows

| §3.3 row | Task and integration commits | Outcome |
|---|---|---|
| F7 per-resource method-name scope | 491: `99ed30cb` (the [mini-design](m5c-method-scope-design-v1.md)). 492: `1b628d15`, `3cca64d9`, `d9e682c9`, `1fd1a258`, `8de41b17`, `37db05d4`, `37b9720c`, `0885fae0`, `3415fcb0` | Built. D38 amended by ON-24: inferred method type names are scoped to the resource family, and a numbered fallback applies only inside one. Deltas in [492 measured](#492-measured) |
| F7 `paginated-response-naming` | 493: `9fffd4f6`, `d6a3bc48` | Built. The page alias is the pluralised item name plus the page class; an inline item is `<Method>Response`. 39 rows closed |
| F7 sub-resource class-name clash; the union-merge Note | 494: `8cda629a` | Built. Resource class names are claimed per family, a clashing declared model is renamed with the existing `Name/Collision`, and the merge Note fires only when no direct use carries the overrides. No parity row moved |
| F21 `runtime-typed-forms`, `page-runtime-departures`, `runtime-own-members`, `per-endpoint-base-url` | 495: `72c40612`, `77c4b275` | Built. The 34 rows plus the dead `request-options-own-keys` rule closed. ON-33: the two lint rules the published signatures need are off for the emitted runtime template tree only |
| F18 `.asResponse()` and `_thenUnwrap` | 496: `0efa7853` (tests and F18 ticks). Built by 495 | Built, no source change in 496. Task 495 had already written both members, matching the pinned reference, so 496 added five runtime tests |
| F15 NDJSON request bodies; `paginatedMultipartBody` | 497: `f5a8ee2a`, `cd3574d6` | NDJSON built (a required `body` file parameter with `application/x-ndjson`). `paginatedMultipartBody`: the runtime already took a promise of options and tests now pin it, but the writer still refuses the method (UNCONFIRMED that Stainless emits one). JSON Lines and an optional NDJSON body stay refused (ruling) |
| F8 `x-stainless-param` string form; `Unsupported/ConstantNotEmitted` | 498: `fbc723f8` | Built. The R2 string form already worked, and a spec pins it. `ConstantNotEmitted` is raised through the optional `ITargetInspection.unemittedConstants` |
| F21 Node 20 matrix and the Deno driver | 499: `89773154`, `4776238e` | Built. The Deno failure was permissions, not module resolution; Deno runs with scoped read, write, net and env permissions. [Matrix](#the-runtime-matrix-task-499) below |
| F35 `testValue` | 500: `37779392`, `356f0cc6` | Built. Two Cloudflare refusals are now derived. Four derived shapes are stainless-own and labelled UNCONFIRMED on the F35 page |
| F42 `lint --watch --format jsonl` | 501: `94c10852` | Built. The watch loop already existed; only the format was added. Stainless's own output format there is UNCONFIRMED |
| F42 `--fix` | 502: `78f72b24`, `87ea1d34`, `5e5013c1` | Built. Config files only, written atomically. F42 flipped to `built` |
| F42 acceptance 1 amended to keep D36 | 503: `60c7ad64`, `cbd5080a` | Built (a wiki amendment). `cbd5080a` records that F42 stayed non-built until 502 landed |
| Hygiene: two test files over the cap | 504: `47814fe3` | No split needed. The cap counts non-blank, non-comment lines, and the two files count 640 and 787 |
| Hygiene: composition-root duplicates | 505: no commit | Already done in M17, `00dbc21f`; identity specs exist. Nothing to change |
| Hygiene: D51 UNC hardening | 506: `09be32b5`, `c2d79901` | Built. Links are walked one hop at a time and judged lexically before being followed; `contains` no longer calls `realpath` |
| Evidence triage, then the pool | 490: `03bbf132`. Pool: 507 `de5b70ff`, `ed1640f1`, `4db83763`; 508 `77e8cafb`, `2e0ca665`, `4d1f5342`; 509 `38e6d848`, `340e4bb6`, `7458c7f1`, `3336df36`, `14a22320` | See [the triage](#the-evidence-triage-task-490) |

The commit lists name the commits the ledger records as cherry-picked for each task. Where a task's ledger line gives
a range, the middle commits are not listed here.

## 492 measured

The design allowed the Cloudflare benchmark and the TypeScript parity gate to move only by task 492's delta.

**Parity (Anthropic 0.85.0).** The committed list is `surface-differences.json`.

| Point | Rows | Fix rows |
|---|---|---|
| Before 493 | 1706 | 0 |
| After 493 (39 `paginated-response-naming` rows closed, four more by collateral) | 1666 | 0 |
| After 495 and rebasing | 1631 | 0 |
| After 492, final | 1593 = 1366 config input + 227 phase 2 | 0 |

- 492's first run was blocked: 350 rows landed as fix, which the design had not predicted. The controller ruled
  (ON-28, ON-30, ON-32): the OM-11 rules extend to the Beta paths by a cause predicate, and one multi-cause rule
  matches per component.
- On the final rebase the 384 rows of the four removed method-name-scope rules went as follows: 57 vanished, 311 to
  `undeclared-component-nested-types`, 6 to `undeclared-component-types`, 8 to `multi-cause-difference`, and 2 to
  `response-model-name-uses`. 19 newly aligned twin rows went to `undeclared-component-holders` (14),
  `param-form-of-both-sided-model` (4) and `multi-cause-difference` (1). No row outside those changed rule or class.
- The generated output changed only in the Anthropic parity derivation's Beta files (the unnumbered Beta names).
  The determinism manifest, which covers the fixtures but not that derivation, is identical.
- Gates after the final round: parity 94 passed and 1 skipped; sdk-model and TypeScript target unit 2504 of 2504;
  TypeScript conformance e2e 129 of 129 (the `m2a-conformance` and `m1b` specs); typecheck and harness clean.

**Benchmark (Cloudflare, derived config).** Before is `p2-integration` `d6a3bc48`, after is the lane at `a11e147c`:

| Command | Methods | Before | After |
|---|---|---|---|
| `lint`, full config | 3,645 | 186.8 s, 2,464,112 KB | 122.1 s, 2,464,200 KB |
| `build`, pruned config | 3,624 | 766.0 s, 3,946,464 KB | 611.7 s, 4,018,928 KB |

Every diagnostic count is equal in both runs, `Name/Collision` (6,256) included, and `buildFailedTargets` is empty.
The wall times are not comparable, because other lanes were building on the same machine, and the benchmark page
says so. The derived config has no sub-resources, so the design predicted no change, and the regression guard held.

Two later tasks moved the benchmark's counts on purpose, outside the 492 delta: 497 moved lint
`Unsupported/NotYetWritten` from 23 to 19 and the build's methods from 3,622 to 3,626; 500 moved
`Unsupported/NotYetWritten` from 23 to 21. Each is the builds the task added, not drift.

## The runtime matrix (task 499)

`m2-typescript-target` `f21-acceptance-1`, 120 scenarios per runtime:

| Runtime | Pass | Fail | Cause |
|---|---|---|---|
| Node 24.22.2 | 120 | 0 | |
| Node 22.23.4 | 120 | 0 | |
| Node 20.19.5 | 118 | 2 | `f14-websocket-browser-exchange` and `-reconnect`: no global `WebSocket` |
| Deno 2.9.8 | 119 | 1 | `f14-websocket-browser-reconnect`: one of two requests, deterministic over three runs; cause not investigated (UNCONFIRMED) |
| Bun | not run | | not installed locally; the task 499 report cites CI run 4 at 120 of 120 |
| Node 18 | not run | | a documented gap (8 scenarios) |

## The evidence triage (task 490)

Task 490's commit `03bbf132` holds the verdicts, the pinned references and the [pool page](m5-typescript-pool-v1.md).

- **Built from the pool.**
  - 507 `enable_treeshaking`: the same file in five bannered SDKs.
  - 508 `duplicateAuthHeader` under per-endpoint security: four bannered SDKs (Finch, keycard, chunkify, grid).
  - 509 the cookie API key: one bannered SDK, so only its shape is reproduced.
- **Lapsed.** Pool numbers 510 to 516, for lack of admitted evidence.
- **Re-owned to phase 3, re-check on new evidence.** `ApiKeySetter`; `missingCredentialOption`; the F10 option
  kinds; the F13 spec-schema overlay and T43-a; F19 path, header and cookie parameters and `+json`; F6 row 25; F7
  `namingOverride` and `paramVariantTypeNameClash`; the F21 refusal kinds; the OD-71 gaps. Each has a dated note on its
  F-page (F6, F7, F10, F11, F13, F19, F21, all in `03bbf132`), and its row in `pending-work.md` was edited in place.
- 507 did not write `pureClassAssignment`, because stainlex builds with `tsc` and no `tsc-multi`; the departure is
  recorded with owner phase 3.

## What stays open

**Names awaiting confirmation (suggest-and-confirm).** The user has not confirmed any of these:

| Name | From | Where |
|---|---|---|
| `claimedTypeNamesByFamily`, `resolveTypeNameFamilies` | 491, built in 492 and used by 494 | alternatives are on the [method-scope page](m5c-method-scope-design-v1.md) |
| `fillResourceTemplate`, `IEndpointTestFileLayout`, `renderEndpointTestFile` | 507 (proposed by its fix round) | ledger entry for 507 |

The M5 design's §6 decision 12 lists `m5c-method-scope-design-v1.md` for the same confirmation.

**Rulings and questions.**
- Within-family numbering has no pinned SDK that shows it (UNCONFIRMED, D38). The rule is stainlex's smallest scope
  that compiles.
- The user's question from 492: should path-reading-only differences be `phase2` rather than `configInput`? ON-30
  placed them in `multi-cause-difference`.
- ON-33 turns two lint rules off for the emitted runtime tree, which departs from the plan's "no `any`" constraint.

**Unmeasured or unconfirmed results.**
- Prism's acceptance of the two Cloudflare tests that 500 newly writes is unmeasured; the lint count was measured but
  the pruned build was not run. The ledger carried this to this proof, and it is still open.
- Deno's `f14-websocket-browser-reconnect` failure has no investigated cause; Bun was not run locally; the Node 18 gap
  remains. The `pending-work.md` matrix row stays open for Bun and Node 18.
- 508's rule that the all-schemes default is admitted rests on four independent bannered SDKs. Whether the default line
  was authored by the bot or a human could not be checked (the caches have no `.git`, and there is no network), and is
  recorded UNCONFIRMED on F11.
- 509 rests on one SDK. The task 490 and 498 notes label the cookie shape and the `cf-r2-jurisdiction` `$ref` form
  UNCONFIRMED.
- The 7 spec-dependent items that task 490 re-owned stay phase 3 until the user approves archive reads, because the
  live spec URLs return 404 and the archive fetch was denied.

**Carried to other tasks.**
- `ITargetInspection.unemittedConstants` becomes required at the M5 close (task 520), once the Python and Go writers
  return it.
- The Python and Go writers must adopt `pagination.itemName` and `findDeclaredResponseType` in their pagination
  tasks (M5a, M5b), and Go's method type names must use the full resource path (task 442).
- `paginatedMultipartBody` stays refused in the writer; F15 holds the note.

**Not run for this proof.** This is a wiki-only task. It did not rerun `pnpm check`, the benchmark or the parity
suite. Every result above is the task's own record, and the M5 close (task 520) runs the full gate.
