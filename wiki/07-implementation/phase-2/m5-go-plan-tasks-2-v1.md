---
title: M5 Go plan, tasks 2 (v1) — tasks 457–472, features, driver, seeds and the F23 gates
version: 1
status: written 2026-11-10 from the accepted M5 design (ON-16)
milestone: M5
---

# M5 Go plan, tasks 2

This page continues the [M5 Go plan](m5-go-plan-v1.md) for **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. The global constraints and review focus on the
[M5 Python plan](m5-python-plan-v1.md) and the Go-specific constraints and corrections on the main Go page apply to
every task here.

## Task index

| Task | Size | What | Depends on |
|---|---|---|---|
| 457 | M | Uploads, query and path; `escape_html_in_json`; binary and text responses | 450, 455 |
| 458 | M | Auth; OAuth and idempotency to the contract | 451 |
| 459 | M | Webhooks, WebSockets and environments, built or refused by 440 | 440, 451 |
| 460 | M | `GoUnwritableShapeFinder`; the `Go/*` codes; `Config/NotYetHonoured` for six options | 450, 455 |
| 461 | M | The generated Go conformance driver | 402, 451 |
| 462 | S | Go exception and divergence data | 401 |
| 463 | M | Gate: conformance green on v2 at 1.27.3 (`f23-acceptance-1`, v2) | 446–452, 456–462 |
| 464 | M | Gate: conformance green on v1 at 1.27.3 (`f23-acceptance-1`, v1) | 453–461 |
| 465 | M | Seeds: the `golang.org/toolchain` modules (1.22.12, 1.24.0) per platform | M4 324 |
| 466 | M | Generated tests and scripts; `ci.yml`; e2e `go test` against Prism | 463 |
| 467 | M | README and `api.md` through the profile | 423, 463 |
| 468 | M | Gates: `f23-acceptance-4` and `f23-acceptance-1 (matrix)` at 1.22 | 463, 464, 465 |
| 469 | M | Gate: the structural checklists (`f23-acceptance-2`) | 463, 464 |
| 470 | S | Gate: F20-4, the edition overlay | 463 |
| 471 | S | Wiki: F23, F20, F4, go-observed note | 463–470 |
| 472 | S | The M5b lane proof | 471 |

---

## Features

### Task 457: uploads, query and path (M)
- **Dated 2026-11-28 (controller, from the 457 review).** The evidence rule overrides the brief's "both surfaces" here. JSON-encoded multipart parts are refused on v1 and v2, because neither A's nor H's `apiform` has a JSON-part path. Uploads (multipart), binary and text responses, and raw bodies are refused on v1, because no K, O or L params struct declares `MarshalMultipart`, returns `*http.Response` or takes a raw body. A v1 query list of enums (pinned at L event.go:776) stays refused and moves to follow-up 457-E, together with the same list in a JSON body.
- **Dated 2026-11-15 (controller, from the 446 review).** H's v2 runtime panics when the `indices` query format's encoder is built. 457 raises a diagnostic (refused shape) for a config or spec that selects `indices` on v2, so no generated SDK ships a runtime that panics.
*Depends on:* 450, 455.
Both surfaces: `File`/`FileParam` and JSON parts in `apiform`; query settings per params struct, comma and brackets
when no `query_settings` is set (`H build.go:306-307@8dd4897`; design §3.0.3), the configured format otherwise;
`fmt.Sprintf` paths with the path-parameter error; `escape_html_in_json` through `SetEscapeHTML` (O); binary and text
responses as `*http.Response`. NDJSON request bodies and path-parameter escaping stay refused (design §5). Tests on
`uploads`, `uploads-repeat`, `serialisation`, `serialisation-repeat-dots`. Commit: `feat(target-go): uploads, query
and path`.

### Task 458: auth (M)
*Depends on:* 451.
Bearer, header, query and basic schemes as `option.With<Auth>` plus their env vars; OAuth client credentials and
idempotency written to the F11 and F12 contract (design decision 1: no Go fixture sets `client_settings.idempotency`,
so the absence is unobserved). Tests on `auth`, `auth-legacy`, `auth-oauth`, `client-core`. Commit:
`feat(target-go): authentication, OAuth and idempotency`.

### Task 459: webhooks, WebSockets and environments (M)
*Depends on:* 440, 451.
By 440's verdicts. Environments are built from the observed `WithEnvironment<Name>` rule (451). Webhooks and
WebSockets, if refused: `Unsupported/NotYetWritten` (owner "phase 3, re-check on new evidence") and `notWritten` for
`go` on the 11 `webhooks/*` scenarios and on `streaming/f14-acceptance-5`, `f14-websocket-exchange`,
`f14-websocket-no-reconnect-1000` and `f14-websocket-header-key`. Tests: the refusal names the feature; the isolation
audit passes for `go`. Commit: `feat(target-go): webhooks, WebSockets and environments (or their refusal)`.

### Task 460: the unwritable-shape finder (M)
- **Dated 2026-11-28 (controller, from the 460 review).** Follow-up **460-K**: the design §3.2 keys that nothing writes yet stay `Config/NotYetHonoured` until each is written: `code_style`, `option_package_name`, `back_compat_options_field_name`, `nullable_map_items`, and `escape_html_in_json` until 457 writes it. 460 honours `client_name`.
- **Dated 2026-12-06 (follow-up 460-K closed as re-owned).** Each of the four keys needs output no pinned source shows (`code_style` is UNCONFIRMED; no Go pin uses `option_package_name` or `back_compat_options_field_name`; no pin shows a nullable item). They stay `Config/NotYetHonoured`, owner phase 3 (re-check on new evidence); the per-key reasons are on `wiki/02-spec/f23-go-status.md`.
*Depends on:* 450, 455.
`go-unwritable-shape-finder.service.ts` (`GoUnwritableShapeFinder`) replaces the skeleton's scope check (as task 326
landed it). Raise, where the catalogue documents a trigger: `Go/AddedParamsSuffix` (Warning: a model's param type
gained `Param`), `Go/SchemaVariantTypeNotSupported` (Warning), `Go/NameNotAllowed` (Note; with the refusal of
correction 5). `Config/NotYetHonoured` (Error once set off its default) for `union_property_getters`,
`subtle_union_naming`, `remove_params_suffix`, `path_param_encoding`, `x-stainless-nominal`,
`x-stainless-go-rename-response-model`. Flip `Config/NotYetHonoured` off for the honoured keys of design §3.2 and
regenerate `node tools/generate-key-ownership.mjs`. Tests: each of the six reports when set; each honoured key changes
output. Commit: `feat(target-go): the unwritable-shape finder, Go codes and option honouring`.

---

## Driver, data and gates

### Task 461: the generated conformance driver (M)
- **Dated 2026-11-14 (controller, from the 448 review).** The driver's model params field is wrong today: it emits `optionalArg[LimitsParam]`, which returns `param.Opt[LimitsParam]` into a bare `LimitsParam` field, and the type lacks the `sdk.` prefix. 461 fixes it and adds a fixture that reaches the path.
- **Dated 2026-11-14 (controller, from the task 455 review).** The driver calls `Get` for `retrieve` (O/H/L evidence; task 455 adds the override). For v1 it must not import `packages/param`, must pass the client value (not `&client`), and must wrap arguments as `param.F(...)` into `param.Field[T]`; add the v1 build variant so the fixture can run without `enable_v2: true`.
*Depends on:* 402, 451.
`packages/targets/go/src/services/go.conformance-driver.ts` and `go-driver-file.service.ts`: generate `main.go` and
`calls.go` from the SDK model per fixture and surface, with typed parameter construction and no reflection.
- `buildVariants`: `v1` with `{}` and `v2` with `{enable_v2: true}`; `runVariants: ['default']`.
- `prepareCommands`: `go build -o driver[.exe]` with the seeded `GOPROXY`, `GOSUMDB=off`, `GOFLAGS=-mod=mod`,
  `GOTOOLCHAIN=local`, through task 402's `env` with absolute paths; the run command uses
  `ToolchainKind.builtBinary` (ON-11).
- Modes: `await`, `pages` (`GetNextPage`), `iterateAll` (`ListAutoPaging`, `Next`/`Current`), `consumeStream`
  (`Next`, `Close` on break), `withResponse` (`option.WithResponseInto`), `concurrent` (goroutines), `abortAfterMs`
  (context cancel), `downloadToFile`.
- Errors via `errors.As` on `*Error`; a transport error is the connection kind, a deadline the timeout kind.
- Built-in client options map to `option.With*`; `log_level` has no Go equivalent and is dropped (correction 6);
  any other unmapped option is a driver error naming it.
- Tests: the driver for `client-core` passes `gofmtCheck`; `client/f10-acceptance-1-a` passes on both surfaces; an
  unknown option fails the scenario with its name. Commit: `feat(target-go): the generated conformance driver`.

### Task 462: Go exception and divergence data (S)
*Depends on:* 401.
- F20 table rows (`wiki/02-spec/f20-target-contract.md`, the divergence table): Go Retry-After is uncapped in the
  reproduced vintage (divergence, reproduced; K caps at one minute); Go has no logger (observed absence; divergence,
  reproduced).
- `retries/f12-acceptance-3`: a `go` divergence, `editions` all four Go editions, `routes` as the scenario's with the
  second 429 carrying `retry-after: '61'` (not 120), `expect.gaps` `{from: 0, to: 1, kind: directed, baseMs: 1500}`
  and `{from: 2, to: 3, kind: directed, baseMs: 61000}` (band −25/+250 ms), `timeoutMs: 90000` (the runner kills at
  `scenarioTimeoutMs` 60 000).
- `escapeHatches/f18-acceptance-4`, `f18-log-query-api-key`, `f18-log-oauth-token-request`: a `go` divergence,
  all four editions, same requests and outcomes, `logs` with `absent` only.
- Tests: the loader accepts all four; the f12 divergence's gap band is 60 975–61 250 ms. Commit:
  `test(conformance): the Go divergences (Retry-After, no logger)`.

### Task 463: gate, v2 green (M)
- **Dated 2026-11-28 ([D105](../../06-decisions/decision-log-phase-2.md), the user's decision).** The numbers below are
  amended:
  - The floor is the evidence ceiling, not 101: `pass + divergence` = 58 (44 pass, 14 divergence).
  - `divergence` = 14, each pinned in its scenario file.
  - `notWritten` = 59: 11 webhook, 4 WebSocket, `f11-shared-header` (458-P), the 40 pagination, serialisation and
    uploads scenarios re-owned to phase 3 on v2, and the 3 client behaviours no pin shows.
  - `notApplicable` = 4, unchanged. 0 fail.
  - The run uses `--build-variant v2`.
  - The original text is kept below.
*Depends on:* 446–452, 456–462.
`test/e2e/m5-go-conformance.e2e.spec.ts`, test **`f23-acceptance-1 (v2, 1.27.3)`**: `stainlex conformance --target go`,
build variant `v2`, offline. **0 fail**; `pass + divergence` ≥ **101**; `divergence` = 4 (`f12-acceptance-3` and the
three captureLogs scenarios); `notApplicable` = 4; `notWritten` ≤ 15, each listed. Never add an exception to pass.
Commit: `test(e2e): Go v2 conformance green`.

### Task 464: gate, v1 green (M)
- **Dated 2026-11-28 ([D105](../../06-decisions/decision-log-phase-2.md), its task 464 amendment).** The numbers below are
  amended. The original text is kept below.
  - The floor is the v1 evidence ceiling, not 87, 92 or 101: `pass + divergence` = 41 (30 pass, 11 divergence).
  - `divergence` = 11: v2's 14, less the two streaming ones and `f18-acceptance-4`.
  - `notWritten` = 76: v2's 59, the 14 streaming scenarios (456's v1 refusal stands, since no L, K or O stream), and
    the 3 `basic` casualties of `accounts.list`. Each of the 43 v1-specific entries quotes the v1 survey.
  - `f13-acceptance-5` is a writer gap (L's `cursor_id` page is pinned), owned by follow-up 464-P (M5, F23). It
    leaves `notWritten` when 464-P lands.
- **Dated 2026-11-28 (follow-up 464-P, landed).** v1 writes L's `cursor_id` page and K's two next-cursor pages, with
  their auto-pagers, the paged methods and driver support. The v1 gate is now 31 pass, 11 divergence,
  4 notApplicable, 75 notWritten, 0 fail (D105's 464-P amendment). Commit: `feat(target-go): v1 pagination (464-P)`.
  - `notApplicable` = 4, 0 fail. The run uses `--build-variant v1`.
  - The v1 `client_name` and member clashes below are refused (`listV1Collisions`).
- **Dated 2026-11-28 (controller, from the 460 review).** A v1 `client_name` that equals a written model's name (or whose `New<Name>` does) writes Go that does not compile, because `NameCollisionService` runs on v2 only. 464 refuses it with the v1 `Client`/service clashes it already carries (450's note).
*Depends on:* 453–461.
Same file, test **`f23-acceptance-1 (v1, 1.27.3)`**, build variant `v1`: **0 fail**; `pass + divergence` ≥ **87**
only once the controller has confirmed that floor (Go plan correction 3; ON-16 says 92). Unconfirmed, the floor is
101 and needs 440 to have admitted v1 SSE; `divergence` = 4; `notApplicable` = 4; `notWritten` ≤ 29, each listed.
Commit: `test(e2e): Go v1 conformance green`.

### Task 465: Go toolchain seeds (M)
*Depends on:* M4 324.
Extend `tools/seed-go-modules.mjs`: `golang.org/toolchain@v0.0.1-go1.22.12.<os>-<arch>` (declared-version runs) and
`@v0.0.1-go1.24.0.<os>-<arch>` (source of the vendored `encoding/json`) into the file `GOPROXY`, so
`GOTOOLCHAIN=go1.22.12` runs offline. The cache key gains OS and architecture. Add the `check:matrix` Go legs (1.22.12
and 1.27.3 × v1 and v2) to task 327's script; their green run is task 468. Tests
(`tools/seed-offline-caches.spec.ts`): both modules in the plan; the key differs by platform; an offline miss names
`pnpm seed:go`. Commit: `feat(tools): seed the Go toolchain modules`.

### Task 466: generated tests and scripts (M)
*Depends on:* 463.
`go-test-file.service.ts`: `<resource>_test.go`, `usage_test.go`, a fresh `client_test.go` (go-observed "Tests");
`go-scripts.service.ts`: `scripts/{bootstrap,format,lint,mock,test}` (`format` is `gofmt -s -w`, `lint` is
`go build ./...`, `mock` is Steady `@stdy/cli@0.22.1` as O); `.github/workflows/ci.yml` with no hosted job;
`go-package-files.service.ts` writes `go.mod` (443) and no `go.sum`. e2e `test/e2e/m5-go-generated-tests.e2e.spec.ts`:
`go test ./...` of `client-core` on both surfaces against Prism through `TEST_API_BASE_URL`, 0 failures. Hosted guard
passes on the output. Commit: `feat(target-go): generated tests, scripts and CI file`.

*Status, 2026-12-06:* done. The writer writes `go.mod` and the package files through `GoPackageFilesService` (no
`go.sum`); the scripts follow O's (`lint` also compiles the tests, `O scripts/lint:10-11@f279718`), `mock` is Steady
`@stdy/cli@0.22.1` with the shell writer-kit now shares with Python; `ci.yml` has H's and O's `lint` and `test` jobs
([part 21](../../03-stainless-reference/go-output-observed-v1-21.md)), its triggers stainlex's own (UNCONFIRMED). Endpoint tests fill only untagged scalar fields: any other value is left out or skips the
test (`Test/ValueOmitted`). `client_test.go` and `usage_test.go` call the `readme.example_requests.default` and
`headline` examples, as K, O and H do; without the slot no file is written, with the new Note `Test/NotWritten` (name to
confirm). The e2e `test/e2e/m5-go-generated-tests.e2e.spec.ts` (CI shard `python-go`) runs `go test ./...` on
`client-core-static`, the conformance reduction of `client-core` (the writer refuses `client-core` whole), with the two
README slots added, against Prism on both surfaces: 13 root-package tests pass by name, none skips or fails.

*Fix round 1, 2026-12-06:* `client_test.go` writes a path param an example gives as a number as its text, and leaves
the file out with a located `Test/NotWritten` when it has none; `ci.yml` is rebuilt from the pinned files (part 21);
the dropped streaming client tests raise `Test/NotWritten`; [F23](../../02-spec/f23-go-status.md) and
[F35](../../02-spec/f35-tests-and-mock-server-status.md) record the new files and divergences.

### Task 467: README and `api.md` (M)
*Depends on:* 423, 463.
The Go profile implements task 423's members: the H/K/O section list with the v2-only union sections; `api.md` in the
Params Types, Response Types and Methods form. Tests: section order per surface; an `api.md` method line on v1 and v2.
Commit: `feat(target-go): README and api.md through the profile`.

### Task 468: gates, vet/build/gofmt and the 1.22 matrix (M)
*Depends on:* 463, 464, 465.
`test/e2e/m5-go-checks.e2e.spec.ts`:
- **`f23-acceptance-4`**: on every fixture SDK that builds for Go, both surfaces: `go vet ./...` and
  `go build ./...` exit 0 with empty stderr, and `gofmtCheck` = `[]`.
- **`f23-acceptance-1 (matrix)`**: `check:matrix` at `GOTOOLCHAIN=go1.22.12` × v1 and v2: 0 fail and the same exception
  lists as 463/464.
- Design decision 7 fallback: if v2 does not build at 1.22, set the v2 default directive to the lowest version that
  passes, record it in a dated F23 note, and re-run.

Commit: `test(e2e): Go vet, build, gofmt and the 1.22 matrix`.

*Status, 2026-12-05:* done in `test/e2e/m5-go-checks.e2e.spec.ts`. Acceptance 4 checks the 18 SDKs the writer writes (the
fixtures it refuses whole are skipped, and the written list is pinned). The matrix test runs the 463/464 conformance spec
on `GOTOOLCHAIN=go1.22.12`, which carries the exact lists, so green means the same lists. v2 builds at 1.22.12: the
design decision 7 fallback was not needed. `tools/check-matrix.mjs` is unchanged (its Go cells still run the walking
skeleton); the 1.22.12 full-conformance gate is this e2e. CI shard `python-go`.

### Task 469: gate, structural checklists (M)
*Depends on:* 463, 464.
Test **`f23-acceptance-2`** (`go-surface.acceptance.spec.ts`), retargeted (design §4): v2 against hypeman-go and
anthropic-go, built from `test/fixtures/config/real/kernel-hypeman-ebac6953` and the Anthropic-spec SDK (spec `04225437…` with `test/parity/anthropic-0.85.0/stainless.yml`, the same
`config_hash` as anthropic-sdk-go v1.31.0 per `reference-sdks-v1.md`, plus `{enable_v2: true}`); v1 against
OneBusAway and knock, from `OneBusAway-sdk-config` and `knocklabs-docs-7f0146cf`. Assert: the package layout;
`NewClient` with functional options reading `<PREFIX>_API_KEY`; `*Error` with `DumpRequest`/`DumpResponse`;
`ListAutoPaging`; `option.WithResponseInto`; per-call `option.*` arguments. Commit: `test(target-go): the F23
structural checklists`.

### Task 470: gate, F20-4 (S)
*Depends on:* 463.
Unit test **`f20-acceptance-4 (go editions)`** (`go-edition.acceptance.spec.ts`): build `client-core` under each of
`go.2025-10-08`, `go.2026-2-3`, `go.2026-03-10`, `go.2026-04-15` and assert no default timeout is written. Assert, in
463's run, that `timeouts/f12-acceptance-6` passes for Go unchanged (the per-method timeout fires; `cards.retrieve`
survives and sends no `x-stainless-timeout`). The "only a stainlex edition adds it" half is re-owned to F3 (design
decision 5). Commit: `test(target-go): F20 acceptance 4 across the Go editions`.

*Status, 2026-12-05:* done. The unit test builds `client-core` on both surfaces under the four editions and asserts the
only `option.WithRequestTimeout` written is `cards.export`'s 2000 ms, outside `client.go`. `timeouts/f12-acceptance-6`
is now asserted as `pass` for v2 and v1 in `m5-go-conformance.e2e.spec.ts`.

---

## Wiki and proof

### Task 471: wiki (S)
*Depends on:* 463–470.
Dated sections: F23 corrections (surface selection, the 1.22 default, uncapped Retry-After, no logger, the checklist
targets, the `"window"` defect, the corrected v1 floor, the unraised `Go/*` codes, the re-owned items of §5); the F20
divergence rows (462); F4 rows for the two new Go codes; a dated `go-output-observed-v1.md` note correcting UNCONFIRMED
13 (K and O `field.go` identical once normalised). Commit: `docs(wiki): F23, F20 and F4 after the M5b build`.

### Task 472: M5b lane proof (S)
*Depends on:* 471.
A dated "M5b proof" section on [M5 design](m5-design-v1.md): each F23 acceptance line with its test and result, the
exception and divergence lists per surface, `exceptedRows`, the matrix table, names to confirm. Commit:
`docs(wiki): the M5b proof`.

---

## Self-review (M5b)

| Design acceptance line | Task |
|---|---|
| F23-1 (0 fail on v1 and v2 at 1.22 and 1.27.3) | 463, 464, 468 (`matrix`) |
| F23-2 (checklists against hypeman-go, anthropic-go, OneBusAway, knock) | 469, 471 |
| F23-4 (`go vet`, `go build`, `gofmt -l` clean, both surfaces) | 468 |
| F23-5 (`Go/ModulePathConflict` names both keys) | 443 |
| F20-4 (edition overlay, `f12-acceptance-6` for Go; second half re-owned) | 470 |
| Floors (Go v2 ≥ 101; Go v1 ≥ 87 pending the controller, from ON-16's 92) | 463, 464 |
| Decision 4 (Retry-After divergence, `routes` and `timeoutMs`) | 401, 462 |
| Decision 9 (toolchain seeds) | 465 |
| Decision 10 (no lock files; no `go.sum`) | 466 |
| §3.2 options (six `NotYetHonoured`) and §5 Go re-owned | 460, 457, 459, 471 |
