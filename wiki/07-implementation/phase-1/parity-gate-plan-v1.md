---
title: Real-SDK parity gate plan (v1) — staged from M0 to M3
version: 1
status: approved 2026-10-31 (D26–D28)
milestone: M0–M3
---

# Real-SDK parity gate plan

This plan adds a **real-SDK parity check** to **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. The check runs a real Stainless-generated
SDK and the SDK stainlex generates from the same spec side by side, and compares what they do. The
[phase 1 plan](../phase-1-plan-v1.md) put the first parity check at M3. The user asked on 2026-10-31 for it to
start at M0 and **grow with each milestone**: M0 builds the check and its first goals, and M1, M2 and M3 each
add cases and remove workarounds. The method is [output parity](../../04-migration/output-parity.md) checks 1–3.

It is based on a manual run against the Anthropic TypeScript SDK on 2026-10-31. That run's results are the
starting numbers below.

## 1. The reference SDK

| Item | Value |
|---|---|
| SDK | `@anthropic-ai/sdk` **0.85.0** (MIT), git tag `sdk-v0.85.0`, 33 methods |
| Spec | The exact spec that release was built from, recovered from an archive.org copy of the Stainless spec bucket. Its SHA-256 equals the hash in its original URL, `04225437…c83cc9`, which proves the pairing |
| Config | **Derived**: Stainless SDK repos do not ship `stainless.yml`. It is built mechanically from the SDK's `api.md`, `package.json` and the spec's `servers`, and every choice is logged |
| Why not lithic-node | The phase 1 plan's reference ([D19](../../06-decisions/decision-log-phase-1.md)) cannot be paired with its spec: the bucket copies are gone, and no commit of `lithic-openapi` matches any release's spec hash |

## 2. How the check is built

**Location.** A new vitest project, `parity`, beside `unit` and `e2e`:

| Path | Holds |
|---|---|
| `test/parity/anthropic-0.85.0/stainless.yml` | The derived config, committed, with `derivation-log.md` beside it |
| `test/parity/anthropic-0.85.0/cases.ts` | The case manifest (§3) |
| `test/parity/anthropic-0.85.0/adaptations.ts` | The named spec adaptations (§4) |
| `test/parity/*.ts` | The runner: the fetch step, the recording proxy, the comparisons. TypeScript under the repo's lint, placement checker and no-`eslint-disable` rule |
| `test/parity/parity.spec.ts` | One vitest test per case |
| `test/parity/.cache/` | Git-ignored: the fetched spec |

**Inputs.**
- **The real SDK** is a pinned devDependency, `@anthropic-ai/sdk@0.85.0`, of the root workspace. If
  `pnpm install` needs a trust-policy or build exemption, the user decides, as with `semver@6.3.1`.
- **The spec is not committed**, because its licence is unclear. `pnpm parity:fetch` downloads it once from
  archive.org, refuses it unless its SHA-256 matches, and stores it in the cache. After that the check runs
  offline.
- `api.md` and the SDK's tests are not in the npm package. They are fetched the same way at the pinned
  tag's commit, but only when M2's compile check needs them.

**One run.**
1. Apply the adaptations due at the current milestone to a copy of the spec.
2. Run `stainlex build` on the adapted copy with the derived config, through the real CLI. **No test-step
   stub**: the generated tests run against Prism as they do for a user.
3. Start one Prism on the **unadapted** spec and one recording proxy, both on free ports (G36).
4. Run each wire case through the real SDK, then through the generated SDK, and compare what the proxy
   recorded.

**What is compared, and how.**

| Aspect | Rule |
|---|---|
| Method, path, query (sorted), JSON body | Exact |
| Retry count, error class, status | Exact |
| Parsed result | Deep-equal JSON |
| Headers | Exact, by named group: `X-Stainless-*`, `user-agent`, auth, API headers. Values that vary by machine (os, arch, runtime version) are compared by presence, not value |
| Timing | Never compared. Backoff is jittered |

## 3. The case manifest

Every case has:

| Field | Meaning |
|---|---|
| `id` | A stable name, for example `wire.models.retrieve.retry-429` |
| `kind` | `wire` (both SDKs through the proxy), `refuse` (stainlex must refuse with a named diagnostic), `compile` (the real tests against the generated SDK, M2) or `surface` (type names, M1) |
| `dueAt` | The milestone at which it must pass: `M0`, `M1`, `M2` or `M3` |
| `needsRealConfig` | `true` when only the real Stainless config could make the case pass (for example the `x-api-key` header, or `authToken`). These never count against any milestone |

The current milestone is declared **once**, in one constant. A case due at or before it must pass, or the
check fails. A case due later runs as an **expected failure**. If it passes unexpectedly the check fails too,
saying "promote this case", so the manifest never lags the code. That is vitest's `test.fails` behaviour.

## 4. Adaptations: workarounds that milestones remove

The real spec cannot reach `build` in M0. Each workaround is named and tagged with the feature that removes
it. **Removing an adaptation is a milestone goal**, and that is what makes the check incremental rather than
permanently patched.

| Adaptation | Why | Removed by |
|---|---|---|
| `addInfoVersion` | The spec has no `info.version`; stainlex raised `OAS/NotValid` as an Error; Stainless accepted it | M0: [D28](../../06-decisions/decision-log-phase-1.md) makes it a Warning, so this adaptation is never needed |
| `flattenSubresources` | Nested resources (`messages.batches`, `beta.*`) are not honoured in M0 | M1, F6 |
| `stripHeaderParameters` | Every endpoint has header parameters (`anthropic-version`, `x-api-key`, `anthropic-beta`) | M2, F10 / F11, with F8 for `x-stainless-override-schema` |

## 5. Goals per milestone

| Milestone | Cases that must pass | Adaptations left |
|---|---|---|
| **M0** | **Wire**, for `models.retrieve` and `models.list`: method, path, query, body; error class for 400, 404, 422, 500 and 529; retries with `Retry-After`, `x-should-retry` and `maxRetries` (client and per request); timeout; connection error; abort; per-request headers; `ANTHROPIC_API_KEY` and `ANTHROPIC_BASE_URL`. **Refuse**: a multipart request body, a binary response, a JSONL response and `stream: true` are each refused with a diagnostic, never written as code that cannot work. **Build**: the adapted build passes its own generated tests | `flattenSubresources`, `stripHeaderParameters` |
| **M1** | Wire cases for `messages.create` and `countTokens`, including the invalid-body error class, once enums and unions reach the SDK model and generated test values (F7). Nested resources (F6). Surface: every `api.md` type name exists, with Stainless's casing (`Base64PDFSource`, not `Base64PdfSource`) | `stripHeaderParameters` |
| **M2** | `X-Stainless-*` headers and `user-agent` (F18); auth and client headers (F10, F11); pagination objects (F13); multipart and binary (F15, so the refuse cases become wire cases); streaming and JSONL (F14); `withResponse` / `asResponse` (F18). **Compile**: the real SDK's `tests/api-resources` compile against the generated SDK with zero errors | none |
| **M3** | All 33 methods as wire cases; check 2 as a surface diff; the parity run in CI on Linux and Windows | none |

**M0 starts red.** The four `refuse` cases fail today: stainlex silently writes a multipart method with no
body parameter, types binary and JSONL responses `void`, and passes `stream: true` through as a body field.
The fix is part of this plan's M0 scope, test first: refuse a non-JSON request body or response, and the
`stream` parameter, the same way two path parameters are already refused.

## 6. How it runs

- `pnpm parity:fetch` needs the network, once per machine.
- `pnpm test:parity` runs offline and prints the per-milestone tally: passing, expected failure, promote.
- It is not part of `pnpm check` or the pre-push hook. Until M3's CI it runs on demand (D26).

## 7. Decisions (settled 2026-10-31)

1. **Gate placement**: a separate `pnpm test:parity`, not part of `pnpm check` until CI at M3 ([D26](../../06-decisions/decision-log-phase-1.md)).
2. **Reference**: Anthropic 0.85.0 replaces lithic-node ([D27](../../06-decisions/decision-log-phase-1.md)).
3. **A spec without `info.version`**: a Warning ([D28](../../06-decisions/decision-log-phase-1.md)), implemented in M0.

## 8. Out of scope

- Anything the derived config cannot express (`needsRealConfig` cases).
- Byte parity ([D15](../../06-decisions/decision-log.md)).
- Other reference SDKs. Each one would be one more folder under `test/parity/` with the same runner.

## 9. Verification

- `pnpm test:parity` at M0: every M0 case passes, and every later case is an expected failure.
- `pnpm check` stays green, and `python tools/verify-wiki.py` passes.
- No commit or push without the user's say-so.

## 10. Amendments during the M0 build (2026-10-31)

The v1 text above is kept. These changes came out of building M0:

- **A fifth case kind, `build`**: the adapted build passes its own generated tests. Checks that cannot be
  written yet (the `api.md` surface, the compile check, multipart / binary / JSONL / SSE wire cases, raw
  responses, all 33 methods) are registered as **planned** cases that always fail, so the tally shows the
  roadmap.
- **A third adaptation, `dropBoundsExcludingZero`**, removed at M2 with [F35](../../02-spec/f35-tests-and-mock-server.md):
  generated test values ignore numeric bounds, so `models.list({ limit: 0 })` breaks `minimum: 1`. It drops
  lower bounds that exclude 0 from the spec bundled for the build's own tests (6 parameters). The generated
  `src/` is unchanged, and the wire comparison's Prism still serves the unadapted spec.
- **Streaming is refused by its config, not guessed.** Stainless configures streaming with the `streaming`
  key; without it, Stainless also sends `stream` as a plain body field. So the M0 refuse case is "a method
  with a `streaming` block raises `Config/NotYetHonoured` (F14)". The manual run's `stream: true` finding
  came from the derived config.
- **Media types**: `application/json; charset=utf-8` and `+json` types are refused for now, loudly, until F6
  reads them as JSON in M1.
- **More shapes are refused, not dropped**: a request body, success response or parameter written as a `$ref`,
  and a JSON request body with no named fields (array, union, free-form, no schema), each fail the build with
  a reason instead of producing a method that cannot work.
- **Silent drops left for M1** (none occurs in the reference spec; each needs F7 schema modelling or F1 spec
  validation): `allOf` beside `properties`; `properties` with `additionalProperties`; a parameter with no or an
  invalid `in`; a `requestBody` with no or empty `content`; a `default`-only response; a JSON success response
  with no schema, typed `void`. M1 must refuse or model each one.
- **Results at the M0 build**: 23 M0 cases pass (18 wire, 4 refuse, 1 build); 17 later cases fail as expected;
  2 are skipped as `needsRealConfig`.
- **No adaptation for spec extensions (model plan task 14)**: the real spec carries `x-stainless-skip`,
  `-naming`, `-deprecation-message`, `-renameMap`, `-nominal` and `-pagination-property`, unhonoured until
  M1b. None is on a node the M0 config's methods or models reach, so each is a `Config/NotYetHonoured`
  Note (F2's tiers judge by reach), and the M0 build needs no adaptation. When a later config reaches one,
  add a named adaptation here, removed by its honouring feature (F6, F7, F13).

## 11. Amendments during M1b (2026-11-04)

- **`dropBoundsExcludingZero` is removed** by M1b Task 44 (F35, D41). Generated test values now respect a
  parameter's bounds, lengths, formats and pattern, so `models.list({ limit: 1 })` satisfies `minimum: 1` and the
  build's own test step passes against the unadapted spec. The build case passes without it (40 passed,
  2 skipped). The §10 bullet above records why it existed and is kept as history.
- **M1 cases green; the current milestone is M1** (M1b Task 45). `currentMilestone` is `M1`. The derived
  config gains its M1 row: `messages` (`create`, `count_tokens`, 46 models) and its nested `batches`
  (`retrieve`, 2 models). Every rule, with the counts, is in `anthropic-0.85.0/derivation-log.md`. A model
  is kept only when the spec has a component of that name. The 125 `api.md` names with no component are
  counted in the surface cases' output and never fail them.
- **`flattenSubresources` is deleted** (F6). Nested resources are honoured, so `messages.batches` builds
  nested, and `wire.messages.batches.retrieve.nested-resource` passes through `client.messages.batches`.
  This retires the §4 row; `stripHeaderParameters` stays until M2.
- **One casing is declared (D53).** `custom_casings: { pdf: { initialism: true } }`, because `pdf` is not
  in Stainless's default initialism set (Q26) and `api.md` writes `Base64PDFSource` and `URLPDFSource`.
  `URL` is a default and needs nothing. Without the entry, stainlex writes `Base64PdfSource` and
  `URLPdfSource`, and `surface.acronym-casing` fails on those spellings.
- **The two planned surface cases of §10 become real cases.** `surface.api-md-type-names` checks that
  every `api.md` type name under `Messages`, `Messages > Batches` and `Models` that the spec has as a
  component is exported, with that spelling, as a top-level type or interface of a generated
  `src/resources/**/*.ts` file. The files are parsed with the TypeScript compiler API, with no type check.
  `surface.acronym-casing` checks that the names with a run of capitals are exported exactly, and that no
  spelling differing only in case is exported.
- **`api.md` is fetched, not committed.** It is MIT, from Anthropic's `anthropic-sdk-typescript` at tag
  `sdk-v0.85.0` (commit `43686025cc44`). `reference.json` pins it by SHA-256 (`apiMdUrl`, `apiMdSha256`,
  `apiMdCacheFile`), and `pnpm parity:fetch` stores it in `.cache/` beside the spec. A missing or changed
  copy fails the whole run's set-up and names the command. This replaces §2's "only when M2's compile
  check needs them" for `api.md`; the SDK's tests are still fetched only at M2.
- **Results at M1** (2026-11-04): all 23 M0 and 6 M1 cases pass (18 wire, 4 refuse, 1 build at M0; 4 wire
  and 2 surface at M1). The 9 M2 and 2 M3 cases fail as expected, so no case is promoted, and 2 are skipped
  as `needsRealConfig`. Vitest counts 40 passed and 2 skipped. No owning-package fix was needed: the four
  M1 wire cases and the build passed at the first run of the widened config, and the only failures were
  the two surface cases, which failed on the casing until `pdf` was declared.
- **Task 45 fix round 1 (2026-11-04).**
  - D53 covers every run of capitals in an in-scope `api.md` name. So `json` is declared as well
    (`custom_casings: { pdf: …, json: { initialism: true } }`): the default set has `jsonl` but not `json`,
    and `InputJSONDelta` and `JSONOutputFormat` show the run.
  - The derivation keeps a name whose component differs from it only in the case of letters inside its
    runs of capitals. That adds `json_output_format: JsonOutputFormat`, which the real SDK exports as
    `JSONOutputFormat`.
  - The surface cases now check 56 names and exclude 124, and they assert both counts. They also assert
    the four checked names with a run of capitals: `Base64PDFSource`, `JSONOutputFormat`,
    `URLImageSource` and `URLPDFSource`.
  - A unit spec beside the runner, `parity-workspace.spec.ts`, pins both `api.md` refusals and the
    `pnpm parity:fetch` text. `pnpm test:parity` now counts 42 passed and 2 skipped. The parity cases are
    unchanged: 23 M0 and 6 M1 pass.
- **The R17 erratum expectations** (proof plan errata, Task 45) are re-derived only as far as `api.md`
  reaches. The surface cases check top-level names only, so they do not exercise three rules:
  - nested array items named for the singular of their property;
  - array-response items named `<Response>Item`;
  - inline union variants declared as namespace members.

  No in-scope `api.md` name is one of these. The generated M1 surface does write union variants as
  namespace members (`export namespace ContentBlock`). The acme `exported-type-names.json` that pins all
  three rules stays Task 33's (R17).

## 12. Amendment, 2026-11-06 (M2a step 0)

This amends §5 and §10. `dropBoundsExcludingZero`, listed in §10 as a third adaptation removed at M2, is already
gone: M1b Task 44 removed it (§11), and `test/parity/anthropic-0.85.0/adaptations.ts` holds no such name. §5's
M2 goal therefore has no adaptation left to remove for bounds.

## 13. Amendments during M2a (2026-11-07)

This amends §5, §10 and §11. It supersedes the "42 / 3" tally that the M2a plans quote as the end-of-M2a
count (OD-9, OD-44). M2b's amendments are §14.

- **`stripHeaderParameters` is removed** (M2a protocol task 49). Header parameters are written as optional
  params, so `adaptations.ts` names no adaptation, and `adaptations.spec.ts` asserts that list is empty. §11's
  "stays until M2" and §5's M2 goal for it are met.
- **`Milestone.m2a` exists and `currentMilestone` is `m2a`** (client task 23, rule X6). Four cases name it:

  | Case | How it came to `m2a` |
  |---|---|
  | `wire.models.retrieve.raw-response` | Client task 23, promoted from planned work (F18). Both SDKs call `.withResponse()` and the `result` aspect compares `{ status, data }`. |
  | `wire.models.retrieve.request-id` | Client task 23, new. `needsRealConfig`, so it is skipped: the real SDK reads `request-id` and the generated runtime reads `x-request-id` (M2-Q15, UNCONFIRMED). |
  | `wire.models.retrieve.stainless-headers` | Client task 32, promoted from M2. It passes after OD-42: `X-Stainless-Timeout` is sent only for a call or method timeout, as in the recorded real request. |
  | `wire.models.retrieve.user-agent` | Client task 32, promoted from M2. `<client class>/JS ` exactly, the version by presence (N4). |

  Task 55 promotes no case. `wire.models.list.page-result` stays at `m2` as an expected failure: the derived
  config has no `pagination` block (owner: the parity gate's M2 widening, in pending work).
- **Final M2a tally: 43 passed, 3 skipped (OD-9, OD-44).** This is the run on the `m2a-runtime` tip `51741e2`
  after `pnpm build`: `npx vitest run --project parity`, 3 files, 46 tests, 43 passed and 3 skipped. Case by
  case, from the 42 passed and 2 skipped at the M1b close (§11):
  - **+1 passed:** `adaptations.spec.ts` (task 49) is a new test beside `parity-workspace.spec.ts`, which
    already counted.
  - **+1 skipped:** `request-id`, as above. Of the 3 skips, two are the M2 `needsRealConfig` cases
    `auth-headers` and `api-headers`.
  - **No change from promotions.** An expected failure also counts as passed, so the four `m2a` cases did not
    move the count (CP6).
  - So the plan's "42 / 3" was stale: it omitted `adaptations.spec.ts`. The M2a plan pages carry a dated note
    that points here.
- **Not final for the branch.** The tally is whatever the branch shows after the M2a to M2b integration
  (OD-38) and the OD-42 fix. M2b's retired refusal cases take it to 39 / 3 (OD-44); §14 explains that change.

**Dated note, 2026-11-07 (M2a protocol task 57, the M2a close).** Rerun on branch `m2a-lane-b-57` (from the
`m2a-runtime` tip `cc5200bb`, which adds client task 34's logging over `51741e2`) after `pnpm build`:
`npx vitest run --project parity --maxWorkers=2`, 3 files, 46 tests, **43 passed and 3 skipped**. No change
from the tally above: task 34 adds no parity case and moves none. `stainless-headers`, `user-agent` and
`raw-response` pass; `request-id`, `auth-headers` and `api-headers` are the three skips; `page-result` is
still an expected failure at `m2`, and `adaptations` is empty. The brief's pin that `page-result` passes at
M2a is not met; its owner is in pending work. `stripHeaderParameters` no longer appears in `packages/` or
`test/`.

## 14. Amendments during M2b (2026-11-07)

This amends §5, §11 and §13. It explains the M2b tally that §13 left open (OD-44).

- **Final M2b tally: 39 passed, 3 skipped (OD-44).** This is the task 87 proof run at `e66d194`, parity unfiltered
  (so `build.adapted` is included), on the M2b branch with both M2a merges (`283983c`, `40831a7`). The second
  M2a merge did not change the figure. Before and after the Bun fix, the run is the same. Case by case, from
  §13's 43 passed and 3 skipped at the M2a close:
  - **-4 passed:** the refusals that tasks 69 and 73 retired. M2a still had four `refuse.*` cases, for multipart,
    binary, streaming and JSON Lines. M2b replaced them with four wire cases and removed the refusals: 43 to 41 at
    task 69, then to 39 at task 73. `m0RefuseCases` is now empty.
  - **+2 promotions, no change in count:** `wire.models.retrieve.stainless-headers` and
    `wire.models.retrieve.user-agent` moved from the M2 expected failures to the M2a must-pass group (client task
    32). They now run and pass. An expected failure already counted as passed, so the count did not move (CP6).
  - **Skipped (3), unchanged:** `wire.models.retrieve.request-id`, `auth-headers` and `api-headers`, which need the
    real config.
- **The 39 passed**, by group:

  | Group | Count | Cases |
  |---|---|---|
  | M0 | 19 | the 18 `wire.models.*` cases and `build.adapted-passes-own-tests` |
  | M1 | 6 | the messages and batches wire cases, `surface.api-md-type-names` and `surface.acronym-casing` |
  | M2a | 3 | `raw-response`, `stainless-headers` and `user-agent` (`request-id` is skipped) |
  | M2b | 4 | `wire.beta.files.upload.multipart`, `wire.beta.files.download.binary`, `wire.messages.create.streaming` and `wire.messages.batches.results.jsonl` |
  | M2 expected failures | 2 | `wire.models.list.page-result` and `compile.real-api-resources-tests` |
  | M3 expected failures | 2 | `wire.all-33-methods` and `surface.check-2-diff` |
  | Workspace and adaptations | 3 | `parity-workspace.spec.ts` (2) and `adaptations.spec.ts` (1) |

- **`wire.models.list.page-result` is still an expected failure at `m2`.** The derived config has no `pagination`
  block. Owner: the parity gate's M2 widening, held by M2a Task 55 in
  [M2b close: pending work](../../05-roadmap/pending-work-m2b-close.md) (section 5).
- **Derivation log.** The integration report found no entry for the merged 39 / 3. A dated entry now sits at the end
  of `test/parity/anthropic-0.85.0/derivation-log.md` (task 86 part 2).

## 15. Amendments during M2c (2026-11-07)

This amends §2, §5 and §11. It follows §14, the M2b amendments (OD-51.3).

- **The pinned fetch is widened (M2c task 101, OD-45).** `pnpm parity:fetch` now also fetches two pinned sources.
  It downloads only what is pinned, and keeps a cached file whose SHA-256 already matches.
  - **Anthropic's repository at tag `sdk-v0.85.0`:** 68 files under `tests/`, `scripts/`, the root `tsconfig*.json`,
    `tsc-multi.json` and `.github/workflows/ci.yml`. They are pinned in `anthropic-0.85.0/reference.json` `tests`.
  - **`cloudflare-typescript` at `6dbe1fc4`:** 89 files that tasks 111 to 114 read. They are pinned in
    `cloudflare-typescript/reference.json`.

  The pins were taken once, by the one sanctioned run. That run listed each commit's tree through `api.github.com` and
  read content from `raw.githubusercontent.com` at the full commit SHA. It checked each file against the listing's git
  blob hash before writing its SHA-256. From now on the fetch reads only the pinned files and refuses any mismatch.
  The observed rows are on [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md),
  "M2c evidence from the pinned fetch". This replaces §2's "the SDK's tests are fetched only at M2" with the pinned
  scope above.
- **The compile case is real (TS-1).** `compile.real-api-resources-tests` leaves the planned cases and becomes an
  `ICompileCase`, due at `M2`, still an expected failure. `CompileRunner` runs it in four steps.
  1. It builds `compile.stainless.yml` (the full derivation, every `api.md` heading; the derivation log's "Compile
     config") through the real CLI with `--skip-tests`.
  2. It copies the pinned `tests/api-resources` files and `tests/lib/mock-fetch.ts` into a fresh temporary directory.
  3. It compiles them with `tsc --noEmit` under the SDK's own tsconfig, plus `paths` for `@anthropic-ai/sdk` and
     `@anthropic-ai/sdk/*` into the SDK's `src` and the workspace's `@types/jest` and `@types/node`.
  4. It writes `compile-outcome.json` in the scratch directory.

  The listing gives 12 files under `tests/api-resources`. 9 are compiled, and 3 are excluded by name and named in the
  output: `MessageStream.test.ts` and `BetaMessageStream.test.ts` (hand-written `src/lib` helpers, F37), and
  `completions.test.ts` (OD-51.1: `client.completions` has no `api.md` heading, so the derivation has no such resource).
  - **Deviation from "beside the SDK", with the reason.** The temporary directory sits outside the repository. When a
    `paths` target is missing, `tsc` falls back to `node_modules`, and inside the repository it found the installed
    real SDK's `internal/builtin-types.d.ts`. The first in-repo run hid four errors that way. The runner now lists the
    compiled files and fails if any comes from an installed copy of the package.
  - **`--skip-tests`.** The full derivation's own generated tests fail on 3 of 66 tests against Prism: `422` on
    `beta.messages.create`, `beta.messages.count_tokens` and `beta.messages.batches.create` with all optional
    parameters. A failed check writes no SDK, so the compile case skips them. The SDK's type-check still runs. The
    build case owns generated tests.
  - **`<pkg>/internal/builtin-types` (amendment 6).** The real repository resolves it through its root
    `tsconfig.json` `paths` (`@anthropic-ai/sdk/*` maps to `./src/*`), not through `exports` (AN-M2c 4). The compile
    case does the same, so the import resolves exactly when the generated `src/internal/builtin-types.ts` exists.

**The measurement (2026-11-07, fix round 1: branch `m2c-lane-f-101` rebased on `0b9d21e4`, after OD-51.1).** The
build did not refuse: there are no Error or Fatal diagnostics and it exits 0. The compile reports **27 errors in 8
files**. Grouped by owner:

| Owner | Errors | TypeScript code and files | What is missing |
|---|---|---|---|
| **M2c task 135** | 22 | TS2353 in `models`, `messages/batches`, `beta/files`, `beta/models`, `beta/messages/batches`, `beta/skills/skills` and `beta/skills/versions` test files | The request option `path`: every `request options and params are passed correctly` test passes `{ path: '/_stainless_unknown_path' }`, and the generated `RequestOptions` has no `path` |
| **M2c task 135** | 4 | `tests/lib/mock-fetch.ts`: TS2307 (one), and TS7006 and TS1361 ×2, which follow from it (UNCONFIRMED that they clear with it) | `src/internal/builtin-types.ts` with `Fetch`, `RequestInfo`, `RequestInit` and `Response` |
| **new** (controller) | 1 | TS2353 in `messages/batches.test.ts`, test `cancel: request options instead of params are passed correctly` | The generated `batches.cancel` takes a `BatchCancelParams` argument holding the spec's `anthropic-version` header, where the real SDK takes request options only. This is M2a protocol task 49's header form meeting a spec header the real config presumably sets client-wide (UNCONFIRMED) |

No error is owned by an M2b step. M2c tasks 108 to 110 (`XParam`) show no error here, because the tests pass literal
values and never name a `Param` type (a grep of the compiled files finds no `Param`). Task 108 starts from this table.
The first measurement, before OD-51.1 and on `923d9e2f`, was 29 errors in 9 files: the same 27, plus 2 TS2339 in
`completions.test.ts`, which the exclusion removes.

**Parity tally: 49 passed, 3 skipped,** from `npx vitest run --project parity --maxWorkers=2` after `pnpm build`, on
the rebased branch, which holds M2b task 87. That is **+10 on task 87's 39 / 3** (§14), not the brief's +5. The
changes:
- **+3, the brief's tests in `compile-runner.spec.ts`:** `the compile case reads 12 test files, compiles 9 and
  excludes 3 by name` (OD-51.1 changed the counts), `an outcome with 0 errors passes`, and `an outcome with errors
  reports them by TypeScript code and file`.
- **+2, the brief's refusals in `parity-workspace.spec.ts`:** a missing test-file copy, and a test file whose hash
  differs. Both name `pnpm parity:fetch`.
- **+3, not in the brief: `pinned-source.spec.ts`,** the offline tests of the pin logic.
  - Include rules keep only the matching blobs.
  - The git blob hash check.
  - The two hosts and the commit-pinned URLs.
- **+2, fix round 1, also in `pinned-source.spec.ts`:** a pin writes nothing when any listed file fails its git blob
  hash, and nothing from a truncated listing (review finding 2).
- **0 from the compile case:** it was a planned expected failure and is still one.

**Dated note, 2026-11-08 (M2c task 110, the compile-case re-measure after Task 135).** Rerun on branch
`m2c-lane-i-110`, rebased on `m2c-typescript` `a05cd3b4` (which holds Task 135 and the compile-harness fix
`66c80926`), after `pnpm build`: the compile case reports **0 errors**, 9 files compiled and no refusal. It passes,
as a must-pass case at M2c. Task 110 (the `XParam` index re-exports, `XParam`'s own nested namespace and the alias
Param form, OD-64) moved none of the 27 errors measured above, as OD-45 item 4 expected, because the compiled tests
never name a `Param` type. Task 135 cleared them. The first re-measure, before the rebase, still read 27 errors in 8
files. Parity tally on the rebased run: 49 passed, 3 skipped.

**Dated note, 2026-11-08 (M2c task 137, the M2 proof; D64, TS-14, OD-75).** `currentMilestone` is now `M2`. On
`m2c-lane-a-137` (from `79ff1c5e`), after `pnpm build`, `npx vitest run --project parity --maxWorkers=2`: 52 tests, **49
passed, 0 failed, 3 skipped**; `adaptations` is empty and the three `needsRealConfig` cases are skipped. From task 87's
39 / 3 (§14):
- **+10 passed:** task 101's tests (3 `compile-runner`, 2 `parity-workspace`, 5 `pinned-source`), as above.
- **0:** `compile.real-api-resources-tests` was an expected failure (counted passed) and now passes, 9 files, 0 errors.
- **0: `wire.models.list.page-result`,** an `m2` expected failure (counted passed), is now must-pass and passes. It first
  failed (48 / 1 / 3): the derived `stainless.yml` had no `pagination` block (§13, §14). OD-75 derives one from the
  reference SDK's `Page` (`src/core/pagination.ts`): a `cursor` scheme `page` with `after_id` / `before_id` as the
  next / previous cursor params, `last_id` / `first_id` as the cursor fields, `data` as items and `has_more` as
  `has_next_page`; `models.list` is `paginated: page`. No other case moved. Detail in `derivation-log.md`; the full
  proof record is in the [M2 design appendix](m2-design-appendix-v1.md), "M2 proof".

**Dated note, 2026-11-08 (M2c close, task 139).** The cases promoted in M2c are two. `compile.real-api-resources-tests` went from an expected failure to must-pass at 0 errors (task 135, `08961cd2`), and `wire.models.list.page-result` passed once OD-75 derived the `pagination` block (`14287f47`). The tally stays task 137's 49 / 0 / 3, and CP4's planned 44 / 3 (+5) is superseded by the +10 above (OD-44). Task 138's benchmark records itself on the [M1b benchmark page](m1b-benchmark-v1.md), not here. **Dated note, 2026-11-10 (M3 task 223d).** `surface.check-2-diff` stays an M3 expected failure: the checklist holds, but 11 *fix* rows under four named rules await a ruling, so the M3 expected failures stay at 2. M2 gained `surface.check-2-classed-list` (task 221). The tally is 9 files, 96 passed, 1 skipped (`wire.models.retrieve.request-id`). parity.spec.ts runs 40 cases: 37 must pass (M0 19, M1 6, M2a 3, M2b 4, M2c 1, M2 4), 2 are expected failures and 1 is skipped. Record: [M3 parity report](m3-parity-report-v1.md).
