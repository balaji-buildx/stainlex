---
title: M5 Go plan (v1) — tasks 440–456, evidence, renderer, surfaces, runtimes and writers
version: 1
status: written 2026-11-10 from the accepted M5 design (ON-16)
milestone: M5
---

# M5 Go plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section below or on
> the [tasks 2 page](m5-go-plan-tasks-2-v1.md). Read the **global constraints and review focus on the
> [M5 Python plan](m5-python-plan-v1.md#global-constraints-all-of-m5)**, which apply here unchanged, then your task.

**Goal.** Grow the Go v2 walking skeleton of **stainlex** into the full F23 target on both surfaces: the v2 surface of
the hypeman-go v0.21.0 vintage, then the v1 surface of the OneBusAway go-sdk v1.16.0 vintage (D99, ON-16), with
gofmt-canonical output, a generated conformance driver, and the F23 gates. Stainlex is the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration.

**Spec.** [M5 design](m5-design-v1.md) §3.0 and §3.2, [appendix](m5-design-appendix-v1.md) §A (440–472), §B and
§C.2; accepted as ON-16. Branch: `p2-integration`.

**Uses from the Python lane.** Task 401 (exceptions, divergence selection, the runner extraction) and task 402 (driver
port v2, build variants, the fixture overlay) land first; 403 marks the browser scenarios `notApplicable` for `go`.

**Package.** `packages/targets/go`, created by M4 task 326 (v2 only): `src/services/`, `runtime/common/`,
`runtime/v1/`, `runtime/v2/` (each a module `stainlex.invalid/runtime` that builds and vets alone; placeholders
`stainlexsdk` and the module path renamed per SDK), `runtime/templates/` (`requestconfig.go`, `requestoption.go`,
`ssestream.go`), `conformance/`. A brief that names "the file task 326 created" means the file as it landed.

**Go-specific constraints.**
- Every spec that writes Go asserts `gofmtCheck(dir)` returns `[]` (review focus 4).
- Go runs use the seeded file `GOPROXY`, `GOSUMDB=off`, `GOFLAGS=-mod=mod`, `GOTOOLCHAIN=local` (or
  `go1.22.12` for the matrix leg, from task 465's seed). No `go.sum` is emitted.
- The reproduced vintages are O (`f279718`, v1) and H (`8dd4897`, v2); K and A are older vintages and their deltas are
  divergences, not targets (design §3.0.2).

## Corrections to the design found while planning (resolved here)

1. **Dependency cycle.** The appendix has 447 (vendored `encoding/json`) depend on 465, and 465 include the
   `check:matrix` run, which needs 463 and 464, which need 447. Resolved: **465 is the seeds only** (depends on M4
   324); the matrix run moves into **468** (test `f23-acceptance-1 (matrix)`).
2. **446 before 447 cannot build.** H's v2 `internal/apijson/encoder.go` and `packages/param/{encoder,null,option,
   param}.go` import `internal/encoding/json` (checked in the pinned cache, 2026-11-10). Resolved: **447 runs before
   446**; 446 depends on 447.
3. **Go v1 floor — needs the controller.** `streaming-handlers` is SSE (`get /events`, `on_event`), so refusing v1
   SSE drops its 5 scenarios too. With every evidence task negative the Go v1 floor is **87**, not the 92 ON-16
   accepted (4 notApplicable, 29 notWritten: 11 webhooks, 4 WebSocket, 9 streaming, 5 streaming-handlers). If 440
   admits v1 SSE, it is 101. A plan cannot lower an accepted gate: **87 holds only once the controller confirms it**;
   until then task 464 passes only if 440 admits v1 SSE (floor 101).
4. **Exceptions per surface.** `ITargetException` has no surface, so a v1-only refusal cannot be listed. Resolved: task
   401's `ITargetException` carries an optional `buildVariant` (absent = every build variant); v1 SSE entries use
   `buildVariant: v1`.
5. **Digit-leading enum values.** `Go/NameNotAllowed` is a Note only (catalogue), so it cannot stop a build. Resolved:
   the Note is raised and the shape is refused as `Unsupported/NotYetWritten` (owner phase 3), so no `TTLTTL5m`-style
   name is guessed.
6. **`log_level` in the captureLogs scenarios.** Go has no logger and no log option. Resolved in 461: the driver's
   built-in option table maps `log_level` to "no Go equivalent" (cited to the F20 row of 462) and drops it; any other
   option without a mapping is a driver error. The three Go divergences keep `logs.absent` and drop `logs.present`.

---

## Task index (M5b)

| Task | Size | What | Depends on |
|---|---|---|---|
| 440 | M | Evidence: lithic-go, openai-go, the fixed-runtime re-diff, Go's licence; `go-output-observed-v1-2.md` | M4 close |
| 441 | M | `GoSourceRenderer`, golden zero-diff against gofmt | M4 322, 326 |
| 442 | M | `GoNamingService` | 326 |
| 443 | M | `ModulePathService`, `go.mod`, `Go/ModulePathConflict` (`f23-acceptance-5`) | 442 |
| 444 | S | Surface selection, `Go/ConflictingSurfaceOptions`, edition rules | 443 |
| 445 | L | The common runtime; the Go provenance manifest | 441 |
| 447 | L | Vendored `encoding/json` (Go 1.24.0) with fresh shims | 445, 465 |
| 446 | L | The v2 runtime | 447 |
| 448 | L | v2 response structs, unions, enums, `shared/constant` | 442, 446 |
| 449 | L | v2 params | 448 |
| 450 | L | v2 services | 449 |
| 451 | M | v2 `client.go`, `With<Env>`/`With<Auth>`, `shared/shared.go` | 450 |
| 452 | M | `packages/pagination` and the auto-pager | 450 |
| 453 | M | The v1 runtime | 445 |
| 454 | L | v1 types and params | 453, 442 |
| 455 | L | v1 services and client | 454 |
| 456 | M | Streaming on both surfaces, `packages/jsonl` | 450, 455, 440 |
| 457–472 | | On [tasks 2](m5-go-plan-tasks-2-v1.md) | |

**Order.** 440–444 and 465 in parallel, then 445, 447, 446, then v2 (448–452), then v1 (453–455), then 456 and tasks 2.

---

## Evidence and foundations

### Task 440: Go evidence (M)
*Depends on:* M4 close.
- Pin, surface only, with the M4 task 302 fetcher: lithic-go (v1, bannered, about 2026-08) and openai-go (v2, the last
  commit before 2026-08-12), as `test/reference/<name>-<version>/reference.json`. Record the SHAs.
- Read for environments (`WithEnvironment<Name>`), webhooks, WebSockets, OAuth and v1 streaming; apply the provenance
  rule per file.
- Re-diff the fixed runtime set against O and H with package names normalised; confirm the design §3.0.2 table
  (K = O for `field.go` and `internal/param`, 0 changed lines).
- `git log -S` on A's `packages/ssestream/ssestream.go` event switch (`80df704`): codegen or hand-written.
- Go 1.24.0's licence text, for 447.
- Output: `wiki/03-stainless-reference/go-output-observed-v1-2.md` (folder index updated) with a verdict per row of
  design §5's Go list. No code. Commit: `docs(wiki): Go observed output part 2 (M5 evidence)`.

### Task 441: the gofmt-canonical renderer (M)
*Depends on:* M4 322, 326.
`packages/targets/go/src/services/go-source-renderer.service.ts` (`GoSourceRenderer`): tabs; import groups (stdlib,
then others, each sorted, one blank line between); struct field, tag and comment column alignment per gofmt's
tabwriter rules (cells reset at a blank line or a multi-line field); `const`/`var` block alignment; one trailing
newline. Tests (`go-source-renderer.service.spec.ts`): a golden set of 12 inputs covering each rule, each with
`gofmtCheck` = `[]` and byte-equal to `gofmt -s` output (run through `IToolchain`, kind `go`, tests only). Commit:
`feat(target-go): the gofmt-canonical source renderer`.

### Task 442: Go naming (M)
*Depends on:* 326.
`go-naming.service.ts` (`GoNamingService`): exported PascalCase; the **closed** initialism list `ID`, `URL`, `API`,
`HTTP`, `JSON`, `IP`, `GPU`, `CPU`, `SMS`, `PDF`, `HTML`, `GB`, `MCP` (go-observed "Naming"; `Tcp`, `Io`, `Ms`, `Uuid`,
`Json` in a word stay as written); enum constants `<EnumTypeName><PascalValue>` with `-_.:/ @` dropped and digits
kept (`ModelClaudeOpus4_6`); a digit-leading value raises `Go/NameNotAllowed` (Note) and is refused (correction 5);
file names (lower-case, no separators); Go keywords; `<Resource>Service`/`New<Resource>Service`. The profile's naming
members delegate to it. Tests: `size_gb` → `SizeGB`; `icon_url` → `IconURL`; `disk_io_bps` → `DiskIoBps`;
`"image/jpeg"` → `…ImageJPEG`; `"5m"` refused. Commit: `feat(target-go): the Go naming service`.

### Task 443: module path and `go.mod` (M)
*Depends on:* 442.
- F4 first: `Go/ModulePathConflict`, Error, stainlex-only, owner F23.
- `module-path.service.ts` (`ModulePathService`): `module_path`, else `go_module_path_override`, else
  `github.com/<org>/<repo>` (all four observed; no `/vN`, the `/vN` rule stays UNCONFIRMED); both set and different
  raises `Go/ModulePathConflict` naming both keys.
- `go.mod`: the `go` directive is `go_language_version`, else **1.22** on both surfaces (O; design decision 7).
- Tests: test **`f23-acceptance-5`** (the message contains `module_path` and `go_module_path_override`); equal values
  pass; the default directive is `go 1.22`. Commit: `feat(target-go): module path, go.mod and Go/ModulePathConflict`.

### Task 444: surface selection and editions (S)
*Depends on:* 443.
- F4 first: `Go/ConflictingSurfaceOptions`, Error, stainlex-only, owner F23.
- `surface-selection.service.ts` (`SurfaceSelectionService`): `enable_v2: true` selects v2, default v1 (hypeman sets
  it and is v2; knock and OneBusAway set neither and are v1). `code_style: v1`/`v2` agree or conflict with
  `enable_v2` only where the config reference states the effect (cite it; otherwise `Config/NotYetHonoured`);
  `code_style: v2_migration` is `Unsupported/NotYetWritten`.
- Editions (`edition-registry.constant.ts`, all four accepted verbatim): `go.2026-2-3` and `go.2026-03-10` raise
  `Config/UnverifiedEdition` (Warning) and behave as `go.2025-10-08`; `go.2026-04-15` turns `nullable_map_items` on by
  default; no edition sets a default timeout.
- Tests: `enable_v2: true` + `code_style: v1` raises the conflict; no option gives v1; each edition's warning or
  default. Commit: `feat(target-go): surface selection and the Go edition rules`.

---

## Runtimes

### Task 445: the common runtime (L)
*Depends on:* 441.
`runtime/common/`, written fresh to H and O (identical, same vintage):
- `option/requestoption.go` (template: `With<Env>`/`With<Auth>` slots) and `option/middleware.go`;
- `internal/requestconfig` (template): `MaxRetries` 2; delay `Retry-After-Ms`, then `Retry-After` (seconds or HTTP
  date) as `max(0, retryAfterDelay)` with **no upper bound** (`H requestconfig.go:300-325,365-366@8dd4897`), else
  `0.5 s * 2^n` capped at 8 s minus up to a quarter jitter; retry on transport error, `x-should-retry: true`, 408, 409,
  429, 5xx; no replay of a non-rewindable body; **no default timeout**, `X-Stainless-Timeout` deleted when unset; the
  OS switch compares against `"window"` as observed (A, H, O; reproduced, recorded on F23);
- `internal/apierror` (`*Error`, `DumpRequest`, `DumpResponse`), `internal/version.go`, `default_http_client.go`
  (10-minute `ResponseHeaderTimeout`), `internal/testutil`, `internal/apiform/form.go`, `aliases.go`.
- `packages/targets/go/src/constants/go-runtime-provenance.constant.ts` (review focus 5) and its
  `runtime-provenance.spec.ts`.
- Tests: Go unit tests in the runtime tree (`requestconfig_test.go`, internal package: `retryDelay` gives 61 s for
  `retry-after: 61` and 0 for `-5`; 3 attempts on 2 retries against an `httptest` server) run by `go-runtime.process.spec.ts`; `go vet` and `go build` clean;
  `gofmtCheck` = `[]`.

Commit: `feat(target-go): the common runtime`.

### Task 447: vendored `encoding/json` (L)
*Depends on:* 445, 465.
- `tools/vendor-go-json.mjs` copies `src/encoding/json` from the seeded `golang.org/toolchain@v0.0.1-go1.24.0.<os>-
  <arch>` module (task 465) into `runtime/v2/internal/encoding/json/`, renames the import paths, and records each
  file's SHA-256 in `vendor-manifest.json`. This is Go's BSD source, vendored with Go's `LICENSE` beside it (design
  decision 11); the Stainless-runtime "never copied" rule does not apply to it.
- Fresh shims at the observed `SHIM()`/`EDIT` points (go-observed UNCONFIRMED 12): `omitzero` below Go 1.24, the
  sentinel null (`sentinel/null.go`), skip-compaction (`WithSkipCompaction`, H's newer vintage, clause (b)).
- Tests: the manifest hashes match; `go vet`/`go build` at `GOTOOLCHAIN=go1.22.12`; a shim test each (an `omitzero`
  zero struct omitted, a sentinel null encoded as `null`, skip-compaction keeps raw spacing). Commit:
  `feat(target-go): vendored encoding/json with fresh shims`.

### Task 446: the v2 runtime (L)
*Depends on:* 447.
`runtime/v2/`: `field.go`, `packages/param` (`option`, `null`, `param`, `encoder` with skip-compaction),
`packages/respjson`, `packages/ssestream` (template, the event switch per 440), `internal/paramutil`, the v2
`apijson`, `apiquery`, `apiform` (A and H identical, clause (a); H's deltas clause (b)). Tests: Go unit tests for a
`param.Opt` round trip and `respjson` raw/valid fields; vet and build; `gofmtCheck`. Commit: `feat(target-go): the v2
runtime`.

### Task 453: the v1 runtime (M)
*Depends on:* 445.
`runtime/v1/`, in O's vintage: `field.go` (`F`, `Null`, `Raw`; K = O), `internal/param`, the v1 `apijson`
(`field`, `port`, `registry`), `apiquery`, `apiform` with O's codec deltas (the `typ` rename, explicit returns, the
`api` struct tag via `parseApiStructTag`; clause (b)). Tests: a `param.Field` null/raw/value round trip; vet and build
at 1.22. Commit: `feat(target-go): the v1 runtime`.

---

## v2 writers

### Task 448: v2 responses (L)
- **Dated 2026-11-13 (controller, from the task 454 review).** v2 field order at `go-resource-file.service.ts:333-340` writes required-then-optional in wire order, but hypeman and anthropic-sdk-go lead with `id`. Write `id`/`token` first and label the rest UNCONFIRMED, as 454 does for v1.
*Depends on:* 442, 446.
`response-struct.service.ts`, `union.service.ts`: `api:` tags, the `JSON` metadata struct, `ToParam`, flattened
response unions ending `Union`, enums as typed string constants, `shared/constant`. Snapshot on `client-core` and
`serialisation`. Commit: `feat(target-go): v2 response structs, unions and enums`.

### Task 449: v2 params (L)
*Depends on:* 448.
`param-struct.service.ts`: `param.Opt[T]`, `omitzero`, embedded `paramObj`, the shadow `MarshalJSON`/`UnmarshalJSON`,
`URLQuery()` returning an error, header fields, `Of*` request unions with getters and constructors, multipart fields.
Top-level param structs end `Param` or `Params`. Snapshot; a Go test marshals an unset `Opt` as omitted and
`param.Null` as `null`. Commit: `feat(target-go): v2 params`.

### Task 450: v2 services (L)
- **Dated 2026-11-16 (controller, from the 449 review).** 450 also writes header params, which 449 refused: the `header:"x,omitzero" json:"-"` field tag, lists of declared enums (A's `[]AnthropicBeta`, `AllowedCallers []string`), and the `params` method argument (A `WithHeaderAdd` loop on the method side). Request `Of*` unions stay refused (no exact rule over A's 50; H has none).
- **Dated 2026-11-14 (controller, from the 448 re-review).** 450 registers `Client` and each `<X>Service` with 448's `NameCollisionService`: a resource named `get`, `options` or `execute` clashes with `Client`'s `Get`/`Options`/`Execute`, and a method named `options` clashes with a service's `Options` field. Each clash is a refused shape with a test.
*Depends on:* 449.
`service-file.service.ts`: value services `<Resource>Service`/`New<Resource>Service(opts...)` with the doc paragraph;
methods `(ctx, params, opts...)`; a missing path parameter returns an error; `NewStreaming`; `ListAutoPaging`;
`delete` with no body returns `error`; raw bodies (`io.Reader`); `slices.Concat` for options. Snapshot on
`client-core`. Commit: `feat(target-go): v2 services`.

### Task 451: v2 client (M)
*Depends on:* 450.
`client-file.service.ts` (task 326's): `NewClient`, `DefaultClientOptions` reading `<PREFIX>_API_KEY`,
`<PREFIX>_BASE_URL`, `<PREFIX>_CUSTOM_HEADERS` in H's order; `option.WithEnvironment<Name>` per configured environment;
`option.With<Auth>` per scheme; `shared/shared.go`. Test: the f10 snapshot; env read order. Commit:
`feat(target-go): the v2 client`.

### Task 452: pagination (M)
*Depends on:* 450.
`pagination-file.service.ts`: `packages/pagination` with one page type per configured scheme (named by the scheme),
`GetNextPage`, and the auto-pager (`Next`, `Current`, `Err`) for both surfaces. Snapshot on `pagination`. Commit:
`feat(target-go): pagination`.

## v1 writers

### Task 454: v1 types and params (L)
*Depends on:* 453, 442.
`v1-struct.service.ts`: `param.Field[T]`, `xxxJSON` metadata structs, interface unions with `apijson.RegisterUnion`,
`IsKnown()` on enums, `shared.Union*`, request unions ending `UnionParam`. Snapshot on `client-core` under
`{enable_v2: false}`. Commit: `feat(target-go): v1 types and params`.

### Task 455: v1 services and client (L)
- **Dated 2026-11-14 (task 455 fix round 1).** The idiom below, `opts = append(r.Options[:], opts...)` with a bare `return`, is K's older vintage and is **superseded**: O and L, the v1 vintage reproduced, write `opts = slices.Concat(r.Options, opts)` and `return res, err` (O agency.go:38-47@f279718, L card.go:64-73@008aeaf), as v2 does. The service and methods are written by one renderer shared with v2, `GoServiceRenderer` (`go-service-renderer.service.ts`), not a `v1-service-file.service.ts`. Config `retrieve` is written `Get` on both surfaces.
- **Dated 2026-11-13 (controller, from task 454).** Also raise `Go/NameNotAllowed` (Note) as an `ITargetWarning` through `inspect` from `V1TypeService` for a value with no observed name, as Python does; filter excluded and read-only/write-only properties on both surfaces; fix the stale comment in `go-runtime.process.spec.ts`.
*Depends on:* 454.
`v1-service-file.service.ts`: pointer services `*<Resource>Service`, `*Client`, `opts = append(r.Options[:],
opts...)`; the v1 `client.go`. Test: `client/f10-acceptance-1-a` on v1. Commit: `feat(target-go): v1 services and
client`.

### Task 456: streaming (M)
- **Dated 2026-11-15 (controller, from the 446 review).** 446 ships `ssestream.go` as a static file following H (every event decoded). 456 converts it to a template and adds A's event switch in the slot 440 named.
*Dated 2026-11-13 (controller, after the Task 402 review): also depends on 461. The loader refuses a `buildVariant` no driver builds, so the `buildVariant: v1` entries must not land before the Go driver declares v1 and v2.*
*Depends on:* 450, 455, 440.
`packages/ssestream` on v2 (and v1 if 440 admits it), `packages/jsonl` (clause (c): called from
`A betamessagebatch.go:176@80df704`; body written fresh to F14), the `on_event` rules rendered into the
`ssestream.go` template to the F14 contract. If 440 finds no v1 SSE: `Unsupported/NotYetWritten` for v1 and
`notWritten` entries with `buildVariant: v1` on the 9 `streaming`/`streaming-default` scenarios and the 5
`streaming-handlers` scenarios. Tests: the handler kinds on v2; the v1 refusal. Commit: `feat(target-go): streaming`.

---

## Self-review (this page)

| Design line | Task |
|---|---|
| §3.0.2 Go rows (K = O, A = H, H's (b) deltas, `jsonl` (c), single-source switch) | 440, 445, 446, 447, 453, 456 |
| §3.0.3 surface selection, uncapped Retry-After, no logger, `go` directive | 444, 445, 443 |
| §3.2 common, v2, v1 runtime; `"window"` defect; vendored `encoding/json` and `LICENSE` | 445, 446, 447, 453 |
| §3.2 editions and options (honoured list) | 443, 444; 460 for `NotYetHonoured` |
| §3.4 `Go/ModulePathConflict`, `Go/ConflictingSurfaceOptions` | 443, 444 |
| F23-5 | 443 (`f23-acceptance-5`) |
| Decision 7 (`go 1.22` default) | 443; 468 for the fallback |
| Decision 11 (`encoding/json` fork) | 447 |
