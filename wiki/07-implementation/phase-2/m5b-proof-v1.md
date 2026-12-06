---
title: M5b proof (v1) — the Go lane
version: 1
status: written 2026-12-06 by task 472; pending the user's review
milestone: M5
---

# M5b proof

This page closes M5b, the Go lane of [M5](m5-design-v1.md), as task 472 of the
[M5 Go plan, tasks 2](m5-go-plan-tasks-2-v1.md) asks. It maps each F23 acceptance line of design §4, and F20
acceptance 4, to its test and its result. The design page is at its 400-line budget, so the proof is its own page and §4
links here, as for the [M5a proof](m5a-proof-v1.md) and the [M5c proof](m5c-proof-v1.md).

**Result: F23 acceptance 1, 2, 4 and 5 and F20 acceptance 4 are met, and the floor is met only at the evidence ceiling
(D105).** F23 acceptance 3 (output parity) is not M5b's: it is M7's, and Go round 4d (D113, unreached declared models
omitted) is in flight on another branch toward it. anthropic-go is owned by phase 3 (D112) and knock-go is not built (no
pinned spec).

Sources: the M5b ledger and task reports (`.superpowers/sdd/m5-go-plan-tasks-2-v1/`), the
[F23 status page](../../02-spec/f23-go-status.md) as merged at `2061e0cf`, and the specs named below. Evidence letters:
H = hypeman-go `@8dd4897`, A = anthropic-sdk-go `@80df704`, K = knock-go `@4b86a0d`, O = OneBusAway go-sdk `@f279718`,
L = the v1 cursor pin of [part 10](../../03-stainless-reference/go-output-observed-v1-10.md).

## The acceptance lines

Reruns are 2026-12-06 on `p2-472` at `2061e0cf`, Windows, Go 1.27.3 for the unit specs, with
`PATH` including `C:/Program Files/Go/bin` and `GOPROXY=off`, as `npx vitest run <file> --maxWorkers=2`.

| Line | Test (file, name) | Result |
|---|---|---|
| F23-1: 0 fail on v1 and v2, at Go 1.22 and 1.27.3 | `test/e2e/m5-go-conformance.e2e.spec.ts`: `f23-acceptance-1 (v2, 1.27.3)`, `f23-acceptance-1 (v1, 1.27.3)`, and each leg's `the run passes, with every contract row covered or excepted`. Go 1.22.12: `test/e2e/m5-go-checks.e2e.spec.ts`, `f23-acceptance-1 (matrix)`, which reruns the conformance spec with `STAINLEX_MATRIX_GO=1.22.12` | Met: 0 fail on all four legs, see [the matrix](#the-matrix) and the rerun lines below |
| F23-2: checklist against hypeman-go, anthropic-go, OneBusAway, knock | `packages/targets/go/src/services/go-surface.acceptance.spec.ts`, describe `F23 acceptance 2: the structural checklists against the pinned Go SDKs` (H and O written and checked; A and K as below) | Met on H (v2) and O (v1): 28 tests pass (rerun). Five of six items are checked on the built pins; `ListAutoPaging` is checked as absent on H and O and against A `model.go:89` and K `user.go:81` through synthetic pinned-shape SDKs, because neither pin has a paged method. anthropic-go is owned by phase 3 (D112): the build refuses 39 shapes at `ffb2ba51`. knock is not built: no spec revision reproduces its `openapi_spec_hash`, owner phase 3 |
| F23-4: `go vet`, `go build`, `gofmt -l` clean, both surfaces | `test/e2e/m5-go-checks.e2e.spec.ts`: `f23-acceptance-4: <fixture> <surface>, when written, vets, builds and is gofmt-canonical`, and `f23-acceptance-4: the fixtures checked are exactly the ones the writer writes` | Met: 18 SDKs written and checked, all passed first run, with no generated Go changed (task 468). The list is pinned, so a new refusal or a new written fixture shows in the test |
| F23-5: `Go/ModulePathConflict` names both keys | `module-path.service.spec.ts`: `f23-acceptance-5: module_path and go_module_path_override that differ raise Go/ModulePathConflict naming both keys` | Met: 9 tests pass in the file (rerun). Task 443 |
| F20-4: no default timeout under all four Go editions; `f12-acceptance-6` runs for Go | `go-edition.acceptance.spec.ts`: `f20-acceptance-4 (go editions)`, `writes no default timeout under <edition> <surface>` (4 editions × 2 surfaces). `m5-go-conformance.e2e.spec.ts`: `f12-acceptance-6` is asserted `pass` inside the v2 and v1 gates | Met: 8 tests pass (rerun); `f12-acceptance-6` passes on both surfaces. The "only a stainlex edition adds 60 s" half is re-owned to F3 (design decision 5) |
| F23-3: output parity | none here | **Not M5b's.** M7's, as design §4 says. Go round 4d (D113) is in flight; nothing here claims it |

## The matrix

`test/e2e/m5-go-conformance.e2e.spec.ts` runs the F20 suite on each Go surface through `stainlex conformance
--build-variant <surface>`, offline. Counts come from the spec's constants and the rerun below. Go 1.22.12 is the
`go.mod` floor, read from the seeded toolchain module (task 468); 1.27.3 is the latest seeded toolchain.

| Leg | pass | divergence | notApplicable | notWritten | fail |
|---|---|---|---|---|---|
| v2 on Go 1.27.3 (latest) | 44 | 14 | 4 | 60 | 0 |
| v1 on Go 1.27.3 (latest) | 31 | 11 | 4 | 76 | 0 |
| v2 on Go 1.22.12 | 44 | 14 | 4 | 60 | 0 |
| v1 on Go 1.22.12 | 31 | 11 | 4 | 76 | 0 |

Each surface has 122 results. The 1.22 legs assert the same `notWritten`, `divergence`, `notApplicable` and
`exceptedRows` lists as the 1.27.3 legs (task 468), so design decision 7's fallback was not needed: the v2 default `go`
directive stays `1.22`.

### The floor

The design's literal floor (`pass + divergence` of at least 101 on v2 and 87 on v1) is not met, and is replaced at the
evidence ceiling by D105 and its task 464 amendment: v2 58 (44 + 14), v1 42 (31 + 11). Every other scenario is
`notWritten` with a reason and an owner in its scenario file, because no pinned Stainless Go SDK shows its shape. The
status page's older tables (121 scenarios, 59 `notWritten`) predate `f19-query-and-body`, which joined on its fixture's
refusal (2026-12-06); the spec's 122 and 60 are current.

**Rerun 2026-12-06** (`p2-472` at `2061e0cf`, each file alone, `--maxWorkers=2`, `GOPROXY=off`):

| Spec | Result |
|---|---|
| `test/e2e/m5-go-conformance.e2e.spec.ts` | 4 of 4 pass (245 s test time, 303 s wall): both surfaces' `f23-acceptance-1` and row-coverage tests, on Go 1.27.3 |
| `test/e2e/m5-go-checks.e2e.spec.ts` | 60 of 60 pass (457 s test time, 503 s wall): `f23-acceptance-4` on every fixture and surface, and `f23-acceptance-1 (matrix)` on Go 1.22.12 |
| `go-surface.acceptance.spec.ts`, `go-edition.acceptance.spec.ts`, `module-path.service.spec.ts` | 28, 8 and 9 tests pass (45 of 45, 25 s) |

## `exceptedRows`

Asserted in `the run passes, with every contract row covered or excepted` (`report.uncoveredRows` is empty, so no row is
silently uncovered):
- **v2:** `pagination`, `uploads`, `webhooks`, `serialisation`.
- **v1:** `streaming`, `uploads`, `webhooks`, `serialisation`. v1 writes three page forms (task 464-P), so `pagination`
  has covered rows; v1 has no streaming pin, so `streaming` is excepted instead.

## The exception lists

**`notApplicable` (4), both surfaces:** `f14-websocket-browser-exchange`, `f14-websocket-browser-reconnect`,
`f21-acceptance-6`, `f21-browser-dangerous-allow` (browser-only).

**`notWritten`, v2 (60):**
- 11 webhook (`f17-*`) and 4 WebSocket scenarios, owned by phase 3 (task 459);
- `f11-shared-header` (two schemes on one header, 458-P concern 3);
- the 3 client behaviours no pin shows: a client option's `default`, its `server_variable`, and
  `omit_stainless_headers` (`f10-acceptance-5`, `f10-server-variable`, `f18-acceptance-5-b`);
- 41 pagination, serialisation and uploads scenarios on the nine fixtures refused on v2, owned by phase 3 (D105, D107).
  The pins for those shapes are v1 only (L, K, O) or absent.

**`notWritten`, v1 (76):** v2's 60 less `f13-acceptance-5` (v1 writes L's `cursor_id` page, task 464-P), plus the 14
streaming scenarios (no pinned v1 Go SDK streams) and 3 `basic` casualties of `accounts.list` (`f18-acceptance-1`,
`f18-acceptance-4`, `harness-smoke-1`). The ids are the constants `phase3ScenarioIds`, `reownedScenarioIds`,
`v1StreamingScenarioIds` and `v1BasicScenarioIds`, which the gates compare with `toEqual`.

## The divergences, per surface

Each is a `go` entry under all four editions, pinned in its scenario file (`packages/conformance/src/services/scenario-go-divergences.spec.ts`), with its
evidence on [F20](../../02-spec/f20-target-contract.md) and the [F23 status page](../../02-spec/f23-go-status.md)
(section "corrections after the M5b build").

**v2: 14.**
1. `f12-acceptance-3`: uncapped `Retry-After` (H `requestconfig.go:273-326, :363-366`).
2. `f18-acceptance-4`: no logger.
3. `f18-log-query-api-key`: no logger (O `option/middleware.go:21`).
4. `f18-log-oauth-token-request`: no logger (O `option/middleware.go:21`).
5. `f18-acceptance-5-a`: `x-stainless-lang` is `go` (H `requestconfig.go:71`).
6. `f10-acceptance-2`: `NewClient` validates nothing (H `client.go:34-61`).
7. `f10-acceptance-4`: a base-URL variable becomes `WithBaseURL` (H `client.go:34-61`).
8. `f16-acceptance-1`: one `apierror.Error` type (H `apierror.go:17-37`).
9. `f16-acceptance-2`: the status error's message form (H `apierror.go:17-37`).
10. `f16-last-attempt`: the last attempt's one error type (H `apierror.go:17-37`).
11. `f16-message-forms`: the message with a JSON body (H `apierror.go:34-37`).
12. `f12-acceptance-5`: the retry key prefix `stainless-go-retry-` (H `requestconfig.go:71`; the prefix is UNCONFIRMED, F12).
13. `f14-acceptance-2`: a stream error is a plain client error (A `ssestream.go:172-174`).
14. `f14-acceptance-4`: `New` sends the body without `stream` (A `message.go:55-91`).

**v1: 11.** v2's 14 less the three whose scenarios are `notWritten` on v1: `f14-acceptance-2`, `f14-acceptance-4` and
`f18-acceptance-4`. Each scenario file cites O for v1 as well as H. Task 471's status page lists 13 by name and gave
the count of 14; this page names all 14 from the gate's own `divergenceScenarioIds`.

## The rest of the self-review table

| Design line | Tests | Result |
|---|---|---|
| Decision 4: Retry-After divergence with `routes` and `timeoutMs` (401, 462) | `packages/conformance/src/services/scenario-go-divergences.spec.ts`: the `f12-acceptance-3` entry has a directed gap of 61 000 ms and `timeoutMs` 90 000 | Built; counted in divergence 1 |
| Decision 7: v2 default `go` directive | `module-path.service.spec.ts`: `writes go 1.22 when go_language_version is not set, and the configured version otherwise`; the 1.22 matrix leg | Met: v2 builds and conforms on 1.22.12 |
| Decision 9: toolchain seeds (465) and decision 10: no lock files, no `go.sum` (466) | the tools specs of 465 and the Go writer specs of 466 | Built; recorded in the task reports, not rerun here |
| §3.2 options and §5 Go re-owned (457, 459, 460, 471) | `go-unwritable-shape-finder.service.spec.ts` and the status page's §5 table | Built. Eight catalogued `Go/*` codes are not raised (each owned by phase 3 or its feature); task 471 lists them |

## Names to confirm

The Go names awaiting the user are the M5 Go section of [names to confirm](names-to-confirm-v1.md). Those the M5b
reports left open: `STAINLEX_MATRIX_GO_SURFACE` (465, proposed over `STAINLEX_MATRIX_GO_STYLE`), `Test/NotWritten` (466),
`Unsupported/ReadmeBlockOmitted` (467), and the reuse of `Test/ValueOmitted` by Go (466).

## What stays open

- **F23 acceptance 3** is M7's. Go round 4d (D113) and the v1 enum lists (457-E) are in flight on other branches and are
  not claimed. D112 and D113 are cited from the phase 2 decision log, where the entries land on merge.
- **anthropic-go** is phase 3 (D112): 39 shapes refused at `ffb2ba51`. **knock-go** is not built (no pinned spec).
- **Not rerun here:** the generated Go tests against a mock server (task 466, `m5-go-generated-tests`) and the seeds
  (465, the user's to run online).
- **Carried from 468:** `tools/check-matrix.mjs` still runs the m4 skeleton for its Go cells and sets
  `STAINLEX_MATRIX_GO_SURFACE`, which no Go skeleton e2e reads yet (ledger, task 465). The Go matrix legs above come from the e2e specs, not from
  `pnpm check:matrix`.
- **The runtime packages' own `_test.go` files** (11 in H, 5 in O) are not written: phase 3.
