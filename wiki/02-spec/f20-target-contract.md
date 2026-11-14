---
id: F20
title: Target contract and conformance suite
status: in-progress
area: target
phase: 1
depends_on: [F3, F4, F10, F11, F12, F13, F14, F15, F16, F17, F18, F19]
stainless_keys: [targets, "targets.*.skip"]
open_in_later_phase:
  - criterion: Acceptance 4, a Go SDK pinned to go.2026-04-15 keeps having no default timeout
    owner: F23
    reason: it needs the Go writer, which is phase 2; re-owned by D86 (task 230)
---

# F20 — Target contract and conformance suite

**Area: target · Phase 1 · Stainless parity: full, with a declared divergence policy**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature defines the **target contract**: the runtime behaviours that every SDK target writer
must implement identically, whatever the language ([P7](../01-principles/principles.md)). It also
defines the **conformance suite**, a set of shared, language-neutral scenarios that every SDK target
runs to prove it meets the contract. No SDK target ships until it passes the suite. The suite also
records, per target, the places where Stainless's own SDKs behaved differently, so that a migrated SDK
keeps the behaviour its users already rely on ([P2](../01-principles/principles.md)).

**Must do**
- **`targets` map.** Each key under `targets` enables one target: `typescript`, `python`, `go`, `java`,
  `kotlin`, `ruby`, `php`, `csharp`, `terraform`, `cli`, `openapi` or `sql`.
  - `node` is read as `typescript` and raises `Migration/DeprecatedTarget` (Warning). Setting both is Fatal.
    Owned by [F21](f21-typescript.md).
  - An unknown target name raises `Config/UndocumentedKey` as an **Error** ([D18](../06-decisions/decision-log.md)) naming the key, and no output is
    produced for it ([P1](../01-principles/principles.md), [F2](f02-config-file.md)).
  - Enabling a target whose writer has not shipped yet raises `Config/NotYetHonoured` as a
    **Warning** naming the owning feature and phase. That target is skipped and every other target
    still builds. It never silently produces no output
    ([key mapping — targets](../04-migration/key-mapping-targets.md)).
  - `targets.<name>.skip: true` keeps the target's config valid but emits nothing for it.
  - A generated target's writer lists every shape of the SDK model it cannot write yet. Each one is
    `Unsupported/NotYetWritten` (**Error**), raised right after the SDK model is built, so `lint` and
    `build` report the same findings. Each names the target and the feature and milestone that write
    the shape, and is located at its spec node. That target is not written and is reported as failed;
    every other target still builds. A model field is either written or listed, never silently
    dropped ([P1](../01-principles/principles.md), M1 design §3C).
  - Target dependencies are checked up front: `terraform` and `cli` need `go`, and `sql` needs `python`.
    A missing dependency is an Error.
- **The contract is behaviour, not shape.** Two layers are kept apart.
  - **Behaviour** is what can be observed on the wire or by the caller's control flow: which requests are
    sent, with which headers and bodies; when they are retried and after what delay; when a call times
    out; how pages are followed; how streams end; which status maps to which error *kind*; and how
    webhooks are verified. This is identical in every SDK target.
  - **Shape** is the idiomatic surface: names, casing, sync or async, builders or keyword arguments,
    iterators or channels. This follows each language ([P4](../01-principles/principles.md)) and is
    specified on each target page.
- **Contract clauses.** Each clause is specified in detail by its runtime feature. The contract binds
  every target writer to that specification:

| Clause | Contract (defaults as numbers) | Specified in |
|---|---|---|
| Client and environments | Options from constructor, then environment variable, then default. First environment is the default. `*_BASE_URL` overrides. | [F10](f10-client-and-environments.md) |
| Authentication | Each security scheme becomes client options. Credentials are applied per request, or per endpoint under per-endpoint security. OAuth2 client credentials fetch, cache and refresh a token. | [F11](f11-authentication.md) |
| Retries | 2 retries (3 attempts). Retry connection errors, timeouts, 408, 409, 429 and ≥500. `x-should-retry` overrides. Honour `retry-after-ms`, then `retry-after`, when 0–60 s. Otherwise exponential from 0.5 s, capped at 8 s, with up to 25 % downward jitter. | [F12](f12-retries-timeouts-idempotency.md) |
| Timeouts | 60 s per attempt by default, configurable on the client and per call. A timeout is retried. | [F12](f12-retries-timeouts-idempotency.md) |
| Idempotency | When configured, one key per logical call, stable across its retries, sent on non-GET requests. | [F12](f12-retries-timeouts-idempotency.md) |
| Pagination | Auto-iteration across pages plus manual next-page access, for every scheme type. | [F13](f13-pagination.md) |
| Streaming | SSE and JSONL decoding. `streaming.on_event` handlers in order, first match wins. Closing a stream releases the connection. | [F14](f14-streaming-and-websockets.md) |
| Uploads and binary | Multipart encoding including arrays; binary responses delivered unparsed. | [F15](f15-file-uploads.md) |
| Errors | Connection error, timeout error and status error kinds. Status maps to 400, 401, 403, 404, 409, 422, 429, ≥500, other. A request id is exposed. | [F16](f16-errors.md) |
| Webhooks | Standard Webhooks HMAC-SHA256 verification, timestamp tolerance, `whsec_` prefix, typed unwrap. | [F17](f17-webhooks.md) |
| Escape hatches | Raw response, undocumented endpoint and parameter, extra headers/query/body, custom HTTP client, logging via `<PREFIX>_LOG`, platform headers unless omitted. | [F18](f18-escape-hatches.md) |
| Serialisation | Query `nested_format`/`array_format`, multipart `array_format`, explicit null vs omitted, unknown fields preserved, open enums. | [F19](f19-serialisation-and-presence.md) |

- **The conformance suite.**
  - **Scenarios are data, not code.** Each scenario is one file holding a small fixture spec and
    config, a scripted sequence of server responses, the calls to make, and the expected outcome: the
    request log (method, path, query, headers, body) plus the result or error kind.
  - **One scripted server.** A deterministic HTTP server replays the scripted responses and records
    every request. It is separate from the spec-driven mock server of
    [F35](f35-tests-and-mock-server.md), because conformance needs exact failure injection (connection
    reset, delay, malformed SSE) that a spec mock cannot express.
  - **One thin driver per target.** Each SDK target generates the fixture SDK and a small adapter that
    maps a scenario's calls onto that SDK's idiomatic API. Only the adapter is language-specific; the
    scenarios and their expectations are shared.
  - **Time is measured, not slept.** Backoff is checked from the server's request timestamps, within the
    jitter band. A scenario never depends on wall-clock sleeps for correctness.
  - **Coverage.** Every row of the contract table has at least one scenario. Every documented error
    status, pagination type, streaming handler action and serialisation format has its own scenario.
  - **Running it.** `stainlex conformance --target <name>` ([F42](f42-stainlex-cli.md)) runs the suite
    locally and in CI with no network access beyond localhost ([P8](../01-principles/principles.md)).
- **Divergence policy (proposal).** Stainless's own SDKs did not all behave identically. A migrated SDK
  must keep what its users rely on ([P2](../01-principles/principles.md)), changes to defaults go
  behind editions ([P9](../01-principles/principles.md)), and the contract says identical
  ([P7](../01-principles/principles.md)). These pull against each other, so the rule is:
  1. **Every known Stainless divergence is listed** in the table below, with its source.
  2. **Under every Stainless-defined edition of a target** (for example `go.2025-10-08` through
     `go.2026-04-15`; a migrated config with no edition gets the oldest, [F3](f03-editions.md)), the
     target writer reproduces the Stainless behaviour. The conformance suite accepts it as a declared
     exception for that target under those editions only.
  3. **A stainlex-defined target edition**, dated after every Stainless edition of that target, switches
     the target to the contract behaviour. Its edition notes list each change ([F3](f03-editions.md)).
  4. **Bugs are not divergences.** Behaviour that contradicts the SDK's own README or is plainly wrong
     (an inverted date calculation, for example) is fixed in every edition. It is recorded as a `fix`
     in the changelog ([F38](f38-versioning-and-release.md)).
  5. **Shape differences are not divergences.** An idiomatic difference, such as Go returning one error
     type with a status code rather than a class per status, satisfies the contract if the error *kind*
     and status are reachable.

  Parity is judged at public-surface level ([D15](../06-decisions/decision-log.md)), and this divergence policy is decided as
  [D17](../06-decisions/decision-log.md); C# retries timeouts.

**Known Stainless divergences** (sources in [raw 06 §1](../99-method/raw/06-spec-targets-workflow-research.md))

| Target | Divergence from the contract | Class | Behaviour under Stainless-defined editions |
|---|---|---|---|
| Ruby | 409 is not retried | divergence | not retried |
| Ruby | First backoff is 0 s (quadratic formula `0.5·n²`) | divergence | reproduced |
| Go | No default timeout; the caller's `context` deadline governs | divergence | reproduced |
| Go | `Retry-After` has no upper bound in the reproduced vintage (H and O honour any value, floored at 0; K caps it below one minute, the contract's 60 s) | divergence | reproduced; the Go scenario waits the 61 s it is sent (evidence: [F23](f23-go.md) retry values, `H requestconfig.go:273-326, :363-366@8dd4897`, `O :369-370@f279718`, `K :363@4b86a0d`) |
| Go | No logger and no log level: the observed Go output has no `logLevel`/`logger` option (observed absence; the debug-log middleware in `option/middleware.go` is not a logger option, and what it prints is UNCONFIRMED) | divergence | reproduced; the F18 logging scenarios expect no log line (evidence: [F18](f18-escape-hatches.md) options table, `<PREFIX>_LOG` UNCONFIRMED for Go; [Go output observed, part 2](../03-stainless-reference/go-output-observed-v1-2.md) `option/middleware.go`) |
| Python | A method's `default_request_options.timeout` applies only while the client's own timeout is the default, so a constructor or `copy` timeout beats it (contract 2 has the method win) | divergence | reproduced (evidence: `A resources/completions.py:387-388@40155da`; [F22 client-core notes](f22-python-client-core.md)) |
| PHP | Timeout is declared but enforced only by the PSR-18 transport | divergence | reproduced, documented |
| PHP (older output) | Connection errors not retried; `retry-after` HTTP-date sign inverted | **bug** | fixed |
| C# | Whether a timeout is retried varied by generator vintage | divergence, **UNCONFIRMED** which is canonical | contract (retried) — an exception to rule 2, **pending decision**, because no single Stainless behaviour exists to reproduce |
| Kotlin | The async client exposes no streaming methods | divergence | reproduced; the stainlex-defined edition adds them |
| Go, Java, Kotlin, C# | No dedicated 409 error class | shape | allowed (status reachable) |

**Stainless behaviour honoured**
- The contract defaults (2 retries, 0.5 s initial delay, 8 s cap, 60 s timeout, retryable statuses,
  `x-should-retry`, `Retry-After` bounds) come from
  [client settings](https://www.stainless.com/docs/sdks/configure/client/) and the SDK READMEs inventoried in
  [raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md). Reference:
  [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).
- `targets` and `targets.*.skip` come from the
  [config reference](https://www.stainless.com/docs/reference/config/). Reference:
  [config reference](../03-stainless-reference/config-reference.md).
- Stainless had no published conformance suite. Its cross-language consistency is inferred from its
  identical documented defaults ([P7](../01-principles/principles.md)).

**Beyond Stainless**
- A public, runnable conformance suite. A third-party target writer can prove itself against it.

**Out of scope**
- The detailed behaviour of each clause, which is owned by [F10](f10-client-and-environments.md)–[F19](f19-serialisation-and-presence.md).
- Generated per-endpoint tests against a spec mock, which is [F35](f35-tests-and-mock-server.md).
- Non-SDK targets (Terraform, CLI, MCP, OpenAPI, SQL). They inherit the contract through the SDK they
  wrap and are not run against the suite directly.

**Evidence**
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/configure/client/, retrieved 2026-10-28.
- Divergence sources, each retrieved 2026-10-28: https://github.com/Increase/increase-ruby (Ruby retry and
  backoff), https://github.com/dodopayments/dodopayments-php and
  https://github.com/anthropics/anthropic-sdk-php (PHP timeout and retry), https://github.com/lithic-com/lithic-go
  (Go timeout), https://github.com/trycourier/courier-csharp (C# timeout), https://github.com/lithic-com/lithic-kotlin,
  https://github.com/dedalus-labs/dedalus-kotlin (Kotlin async streaming). Notes in
  [raw 06](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. Every contract row has at least one scenario, and `stainlex conformance --target typescript` passes
   with no network access beyond localhost.
2. A scenario scripting `503, 503, 200` produces exactly three requests, carrying the same idempotency
   key and `x-stainless-retry-count` of 0, 1 and 2, with gaps inside the 0.5 s and 1 s jitter bands.
3. A scenario scripting `409` then `200` passes for every target under the contract, and passes for Ruby
   under its Stainless-defined editions (today only `ruby.2025-10-08`) only because the divergence
   table declares it.
4. A Go SDK pinned to `go.2026-04-15` keeps having no default timeout; only the stainlex-defined Go
   edition introduces the 60 s default.
5. Adding a scenario changes no target's driver code except its adapter, when a new call shape is needed.
6. A config with `targets: {typescript: {...}, kotlin: {...}}` before F25 ships builds the TypeScript
   SDK and reports `Config/NotYetHonoured` (Warning) naming F25 and phase 4. No Kotlin output is written.

**Status note, 2026-11-07 (M2b close, part 1 of task 86).** Built and merged on the M2b branch at `ecb537d`: `targets.*.skip` honoured
on every target with `Config/TargetDependencyMissing` (task 82, acceptance 6 met by `f20-acceptance-6`), the
`stainlex conformance` command with the row audit (task 83, MB-14) and the `--runtime` matrix runner (task 84). The
scan of 2026-11-07 finds scenarios under ten of the twelve rows; `authentication` and `pagination` arrive with M2a
protocol tasks 46 and 55 at the second M2a merge, so acceptance 1 is not yet met. Still owed:
- Acceptance 2 (`503, 503, 200` retry scenario) and acceptance 5 (the audit assertions, with `IConformanceDirectories`):
  task 85.
- An undocumented key inside a skipped target with no writer (`targets.python.optoins`) raises nothing, which breaks
  P1: owner task 85, with a red-first test (OD-40).
- `f20-acceptance-6` should also assert the Kotlin warning's key path `targets.kotlin` and no Error: task 85.
- The runtime matrix above covered 2 of 12 rows; rerun it on Node 22.23.4 and Bun 1.2.19, and record the Node 18 and
  Deno gaps: task 87.
- The index status stays `specified` until task 87's proof run; part 2 of task 86 flips it.

---

**Depends on:** [F3](f03-editions.md), [F4](f04-diagnostics.md), [F10](f10-client-and-environments.md),
[F11](f11-authentication.md), [F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md),
[F14](f14-streaming-and-websockets.md), [F15](f15-file-uploads.md), [F16](f16-errors.md),
[F17](f17-webhooks.md), [F18](f18-escape-hatches.md), [F19](f19-serialisation-and-presence.md)
**Applies:** [P2, P4, P7, P8, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**Status note, 2026-11-07 (M2a harness task 19).** The minimal conformance harness is built: the scenario
format and loader, the scripted localhost server, the TypeScript driver, core's `runConformance`, the `basic`
fixture and the smoke scenario `harness/harness-smoke-1`, run by `test/e2e/m2a-conformance.e2e.spec.ts`
([M2a harness plan](../07-implementation/phase-1/m2a-harness-plan-v1.md)). The acceptance criteria above are
not yet met; they are checked in M2b, when the feature plans' scenarios cover every contract row.

**Status note, 2026-11-07 (M2b task 84, MB-15, D72).** `stainlex conformance --target typescript --runtime
<executable>` runs the conformance driver on another JS runtime; the report names it as `<name> <--version
output>` (the form is UNCONFIRMED). The runner never gates: it records, and a runtime failure is a note here.
Matrix, all 15 scenarios that exist today, run unfiltered:

| Runtime | Passed | Failed | Cause of each failure |
|---|---|---|---|
| Node 22.23.4 | 15/15 | 0 | none |
| Bun 1.2.19 | 15/15 | 0 | none |
| Node 18 | not run | not run | gap until M3 (D72): not installed |
| Deno | not run | not run | gap until M3 (D72): not installed |

Both runs exit `1` and print `UNCOVERED` for ten rows (`client`, `authentication`, `retries`, `timeouts`,
`idempotency`, `pagination`, `streaming`, `uploads`, `errors`, `webhooks`): their scenarios are authored by the
M2b feature tasks, so the row audit is expected red until then. That is not a runtime failure. The driver
compile still uses stainlex's own Node; only the driver run moves to the given executable.

**Status note, 2026-11-07 (M2b task 85).** Acceptance 2, 5 and 6 pass; acceptance 1 is asserted.
- **Acceptance 2** is the scenario `retries/f20-acceptance-2` (`client-core`). It is a `POST`, because the fixture
  sends no idempotency key on a `GET`. It checks three requests, one idempotency key, retry counts `0`, `1`, `2`,
  and backoff gaps of 0.5 s and 1 s.
- **Acceptance 5** is `conformance-runner.acceptance.spec.ts`. `createStainlexCore` takes an optional
  `conformanceDirectories` (`IConformanceDirectories`), defaulting to the package's own folders. The spec runs
  one new scenario, on `basic` in `await` mode, from a temporary scenarios directory with the driver unchanged.
- **Acceptance 6** also asserts that no Error or Fatal is raised beside the Kotlin warning.
- **Acceptance 1.** The e2e entry runs unfiltered and asserts that every contract row has a passing scenario.
  It also checks that every documented item has its own (ten statuses, five handler actions, four query
  formats, two multipart formats, eight pagination kinds). Both stay red until the second M2a merge brings the
  `authentication` and `pagination` rows (protocol tasks 46 and 55).
- The skipped-target undocumented key (OD-40 item 1) was already fixed by `8638c2f`. Its test was re-proved to
  bite.

**Status note, 2026-11-07 (M2b task 87, the proof run).** Run on branch `m2b-lane-c-87`, from `095fd58` and both
M2a merges (`283983c`, `40831a7`), on Node 24.16.0. The final figures are at `e66d194`, which adds the Bun fix below.
- `pnpm harness && pnpm lint && pnpm typecheck && pnpm build`: exit 0. These, the unit run and e2e are the parts of
  `pnpm check`, run one at a time.
- Unit and unit-process (`--maxWorkers=2`): 234 files, 3,106 tests passed (3,105 at `095fd58`, plus the Bun test).
- e2e: 4 files, 144 tests passed. `m2a-conformance` has 122 of them, Task 85's coverage assertions included.
- Parity, unfiltered, so `build.adapted` is included: **39 passed, 3 skipped**. That is M2a's 43/3 less the four
  refusals retired by tasks 69 and 73, and the second M2a merge did not change it. Passed: 19 M0 (with
  `build.adapted`), 6 M1, 3 M2a, 4 M2b, four expected failures (2 M2, 2 M3, `wire.models.list.page-result` among
  them), 2 workspace and 1 adaptations. Skipped: `request-id`, `auth-headers` and `api-headers`, which need the real
  config.
- `python tools/verify-wiki.py`: PASS.
- **Acceptance 1 is met.** `stainlex conformance --target typescript` exits 0 with 117 passed, 0 failed and rows
  covered 12/12. `retries/f20-acceptance-2` and `streaming/f14-acceptance-5` pass.
- The runtime matrix replaces the 15-scenario table above. It never gates.

| Runtime | Passed | Failed | Cause of each failure |
|---|---|---|---|
| Node 24.16.0 (default) | 117/117 | 0 | none |
| Node 22.23.4 | 117/117 | 0 | none, before and after the fix |
| Bun 1.2.19, first run | 112/117 | 5 | see the two causes below |
| Bun 1.2.19, at `e66d194` | 116/117 | 1 | `uploads/f15-acceptance-5`, as below |
| Node 18, Deno | not run | not run | gap until M3 (D72): not installed |

- Four websocket scenarios failed on Bun: `f14-acceptance-5`, `f14-websocket-exchange`, `f14-websocket-header-key`
  and `f14-websocket-no-reconnect-1000`. Bun's built-in `ws` passes the close reason as a string, which a probe
  confirmed, and `decoder.decode` threw. Fixed in the runtime's `internal/ws/node-socket.ts` by `e66d194`, red
  test first. All 20 streaming scenarios then pass on Bun and on Node 24.
- `uploads/f15-acceptance-5`, the 32 MiB download, times out after 60 s on Bun, and also when run alone. Only the
  first 64 KiB chunk reaches `download.bin`. A bare Bun `fetch` with `pipeline` against a server that holds back
  after 1 MiB writes the whole 1 MiB, with or without `content-length`, so the stall is somewhere in the SDK and
  driver path. Its cause is not found, and the fix is not small. Owner: the M3 runtime-matrix work (D72).
- The `internal/oauth.ts` exclusion is on the `tokenUrl` condition (`isClientCredentialsScheme`), as amendment 6
  asks.

**Status note, 2026-11-07 (M2b close, part 2 of task 86).** The index status moves from `specified` to
`in-progress`. Acceptance 1, 2, 5 and 6 pass in the task 87 proof run; the task 87 report records no evidence for
acceptance 3 and 4, so they are not claimed here. Still owed: an enabled target with no writer whose inner
undocumented keys go unreported (owner M3, F20; the skipped-target case of OD-40 is fixed), and the Bun
`uploads/f15-acceptance-5` stall above (owner M3, D72). **Benchmark:** M2b's benchmark (Task 88) is deferred to the
combined M2c run (OD-48), so the "at most 100 refused methods" bound is checked once, on the M2c-era tip. Owners are
in [M2b close: pending work](../05-roadmap/pending-work-m2b-close.md).

**Status note, 2026-11-10 (M3 task 230, [D86](../06-decisions/decision-log-phase-1-m2.md)).** Two changes.
- **No-writer typo (P1).** An enabled target with no writer still raises its one `Config/NotYetHonoured` Warning, and
  its block is now walked: an unknown key inside it, such as `targets.python.optoins`, raises `Config/UndocumentedKey`
  with `Did you mean targets.python.options?`. A documented key inside it raises nothing more, so a valid config such as
  `kotlin-target.yml` gains no Warning. Asserted in `unhonoured-key-report.service.spec.ts`.
- **Acceptance 3 reworded** to "TypeScript in phase 1, each target as its writer lands". It is met for TypeScript by
  the scenario `retries/f20-acceptance-3` (`client-core`, `409` then `200`: two requests, one idempotency key,
  retry counts `0` and `1`, one backoff gap of 0.5 s). The Ruby divergence clause is exercised once the Ruby writer
  lands (F23 and the later target features), so it is not claimed here.
- **Acceptance 4 is re-owned to F23 (phase 2).** The Go timeout default needs the Go writer, which is phase 2; it is
  not claimed in phase 1.

**Status note, 2026-11-10 (M3 task 240, CI run 4; D72, D86): settled, `in-progress` with one open criterion.** CI run 4 (`42812253607`, commit `bd40f833`, ubuntu, all jobs green) printed the runtime matrix (`gates-lane-h/ci4-runtime-matrix.log`, 120 scenarios per runtime): Node 24.22.2 120/120, Node 22.23.4 120/120, Bun 1.4.4 120/120, Node 18.20.8 112/120, Deno 2.9.8 0/120. None is skipped.
- **Acceptance 1, 2, 3 (TypeScript), 5 and 6 are met.** `stainlex conformance --target typescript` passes and the matrix's Node 24 run is 120/120 (CI run 4); the scenarios `retries/f20-acceptance-2` and `-3`, `conformance-runner.acceptance.spec.ts` (5) and the Kotlin warning case (6) are cited in the notes above.
- **Acceptance 4 stays open, owner F23 (phase 2)** ([D86](../06-decisions/decision-log-phase-1-m2.md), task 230). It is the page's `open_in_later_phase` entry.
- **The Bun stall is closed.** `uploads/f15-acceptance-5` passes on Bun 1.4.4; the 60 s stall of the task 87 proof run did not recur (cause never found).
- **The matrix gaps belong to the TypeScript target, [F21](f21-typescript-status.md) acceptance 1 (phase 2),** not to the contract: Node 18 (no global `File` or `WebSocket`, 8 scenarios) and Deno (driver module resolution, all 120). Every contract row passes on Node 24, Node 22 and Bun.
- The "enabled writerless target whose inner typos go unreported" item (owner M3) was built by task 230.

## Update, 2026-11-11: behaviours a writer does not write yet (M4 task 325, ON-25)

A writer may also raise `Unsupported/BehaviourNotWritten` (**Warning**) for a behaviour it leaves out. Two cases exist:
- an artefact its language profile does not provide, which core skips and reports;
- a client behaviour a preview writer always omits, which the writer lists among its inspection warnings.

Each one names the target, the behaviour and the feature and milestone that write it. The target is still written. A
preview writer moves to shipped only with none of these on its acceptance fixtures.


## Update, 2026-11-13: per-target exceptions, five outcomes and divergence selection (M5 task 401)

Stainlex-only conformance growth from the [M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.4 item 3
and decision 6. The Python and Go drivers need it.
- **`targetExceptions`.** A scenario may list `{target, kind, owner, reason}` entries beside `divergences`, with an
  optional `buildVariant` and `runVariant`, each holding for every variant when absent. A `notWritten` entry may not
  name a `runVariant`: the build is shared by every run variant, so a refused build fails them all. Go's v1-only
  refusals use `buildVariant` ([Go plan](../07-implementation/phase-2/m5-go-plan-v1.md), correction 4). `kind` is `notApplicable` or `notWritten`.
  - A `notApplicable` scenario is not run. Its fixture is not built for that target when every selected scenario on
    it is `notApplicable`.
  - A `notWritten` scenario's fixture is built. A build the writer refuses with `Unsupported/NotYetWritten` reports
    `notWritten`.
  - If the build succeeds and the scenario passes, the scenario fails with `Conformance/ExceptionNowPasses`
    ([F4](f04-diagnostics.md)), so a stale exception cannot linger.
- **Five outcomes.** Each result carries `outcome`: `pass`, `fail`, `divergence`, `notApplicable` or `notWritten`.
  This replaces `isPassed`.
  - The gate is zero `fail`.
  - A contract row whose every scenario is excepted is listed in the report's `exceptedRows`, not in
    `uncoveredRows`, and does not fail the run.
- **Divergence selection.** A divergence applies when its `target` is the run's target and its `editions` list the
  edition the fixture writes at `targets.<target>.edition`.
  - The edition registry has no per-target default. So when the fixture writes no edition for the target (none of
    the 20 does), the divergence applies only if `editions` lists every registered edition of that target.
  - An applied divergence's `routes` and `timeoutMs` (optional) replace the scenario's routes and the 60 000 ms
    limit, and its `expect` is compared.
  - A pass under a divergence reports `divergence`. This replaces the M2a refusal of any divergence naming the run's
    target.
- **Isolation audit.** At load time, for a fixture with a `notWritten` entry for a target and build variant, every
  scenario on that fixture must carry an entry (of either kind) that holds there. Otherwise loading fails with
  `scenarioInvalid`, naming the fixture, the target and the first scenario without one.

**Note, 2026-11-13 (M5 task 401 fix round, ruling ON-53).** The divergence-selection bullet above is corrected on
two points.
- **Which edition is used.** The update above says the edition registry has no per-target default. That is wrong.
  [F3](f03-editions.md) resolves a target with no edition to that target's oldest registered edition. So a
  divergence is selected when its `editions` list the edition the fixture builds under for the run's target:
  - the fixture's `targets.<target>.edition`, when it writes one;
  - otherwise the target's oldest registered edition.

  The "every registered edition" rule is withdrawn. The top-level `edition:` still never cascades. A target with no
  registered edition and none written selects no divergence.
- **Entries that can never be selected are refused at load (P1).** The loader refuses three cases with
  `scenarioInvalid`:
  - two divergences for one target that share an edition;
  - two target exceptions for one target that hold for one build variant (the same variant, or either one with
    none);
  - a divergence for a target that a variant-less `notApplicable` exception never runs.

  A `notWritten` exception, or one for a single build variant, may sit beside a divergence, because the divergence
  applies once the fixture builds.

## Update, 2026-11-13: driver port v2, the fixture overlay and the variants (M5 task 402)

Stainlex-only conformance growth from the [M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.4 items 1
and 2.
- **The driver port** (`IConformanceDriver`, writer-kit) has four changes:
  - `prepareCommands` replaces the one optional compile command. It is a list, run in order once per fixture build;
    the first that fails ends the build.
  - `runVariants`: each scenario is replayed once per run variant, each on a fresh scripted-server session.
  - `buildVariants`: each `{name, targetOptions}`, and each fixture is built once per variant.
  - `runCommand(directory, runVariant)`.

  TypeScript, Go and Python each have one run variant and one build variant, both `default`. Go's `v1`/`v2` and
  Python's `sync`/`async` come with the tasks that write them. A run command may name a program a prepare command
  built (`ToolchainKind.builtBinary`, ON-11).
- **Command environment.** A command (`IToolCommand`) may carry `env`, a list of `{name, value}`. The check runner,
  the README check, the prepare commands and the driver run each set it over the environment they give the child,
  and under their own per-run variables (a scenario's `client.env` wins).
- **The fixture overlay.** Before a build, the fixture is copied to
  `.fixtures/<target>-<buildVariant>/<fixture>/source/`. The copy's config gains:
  - `targets.<target>.package_name: acme` when it names none;
  - the build variant's options at `targets.<target>.options.<key>`.

  Keys are edited in place. A config the overlay does not change keeps its bytes, so the TypeScript SDKs (down to
  `.stats.yml`) are unchanged. The copy's workspace file names only the target, written to
  `.fixtures/<target>-<buildVariant>/<fixture>/<sdk>/`, where `<sdk>` is the driver's `sdkDirectoryName` (`sdk`, or
  Go's `sdk-go`). The fixtures under `fixtures/` are never written, so the determinism manifest is unchanged. An
  `--isolated` run stages the same way inside its own `run-<suffix>/`.
  - The `output_path`s in the committed `fixtures/*/.stainless/workspace.json` are not read by the conformance run.
    Only a plain `stainlex build` in a fixture, and `tools/hash-build-output.mjs`, follow them. Leave them as they
    are.
- **Result ids.** When a driver has more than one build or run variant, each result id gains
  `@<buildVariant>/<runVariant>`. A single-variant driver's ids are unchanged.
- **Exceptions by build variant.** A `targetExceptions` entry holds for the build variant its fixture is built under.
  The loader refuses a `buildVariant` the target's driver does not build, or a `runVariant` it does not run
  (`scenarioInvalid`); reachability and the divergence-runnable rule run over build x run pairs.

**Note, 2026-11-13 (M5 task 402).** This corrects two of the unselectable-entry refusals in the task 401 note above.
Both now read the build variants each target's driver builds.
- **Target exceptions.** An exception is refused when, under every build variant it holds for, an earlier exception
  for the same target already answers. A variant-less exception holds for every variant the driver builds.
  - So `[go v1, go variant-less]` loads, because the variant-less entry holds for `v2`.
  - `[typescript default, typescript variant-less]` is refused, and so is `[go v1, go v2, go variant-less]` once Go
    builds `v1` and `v2`.
- **Divergences.** A divergence is refused only when a `notApplicable` exception answers for its target under every
  build variant. A `notApplicable` exception for `v1` alone leaves the divergence applying under `v2`.
