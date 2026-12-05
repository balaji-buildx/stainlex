import { ParityCheckStatus } from '@stainlex/migrate';

import type { IParityExpectation } from './interfaces/i-parity-expectation.js';
import { phase3Owner } from './parity-run-support.js';

/** The owner of the Go writer's open rows: the Go target feature and the rounds that fix its rows. */
const goWriterOwner = 'F23 (M5), parity fix rounds';

/** Why `goWriterOwner` owns them (task 639 controller ruling, 2026-12-05). */
const goWriterReason =
  'Shapes the Go writer does not yet write as the pin does (refusals, or written rows that differ); each row is a Go writer fix for the parity fix rounds (task 639 controller ruling, 2026-12-05).';

/**
 * Why `goWriterOwner` owns hypeman's rows, naming its two rows that are no writer shape: check 1's one
 * row is the laid custom code (`lib/`) failing to resolve the modules its imports need under the new
 * SDK's `go.mod`, which awaits a controller ruling on carrying the custom code's `go.mod`
 * requirements; and check 2's `packages.param.EscapeSJSONKey` is a runtime difference.
 */
const hypemanReason = `${goWriterReason} Two rows are no writer shape: check 1's "the baseline check" (the laid lib/ cannot resolve its modules under the new go.mod; awaits a controller ruling on carrying the custom code's go.mod requirements) and check 2's packages.param.EscapeSJSONKey (a runtime difference).`;

/**
 * Why OneBusAway's seven check-2 rows are phase 3's: a measured runtime-generation difference, not a
 * writer row. Every pinned v1 runtime spells the empty interface `interface{}` in the client's request
 * methods and `option.WithJSONSet` (O client.go:153, option/requestoption.go:171@f279718, `go 1.22`;
 * L client.go:171, option/requestoption.go:171@008aeaf, `go 1.22`; K client.go:111,
 * option/requestoption.go:170@4b86a0d, `go 1.21`), and every pinned v2 runtime spells it `any`
 * (H client.go:113, option/requestoption.go:171@8dd4897, `go 1.24.0`; A client.go:101,
 * option/requestoption.go:171@80df704, `go 1.23.0`). stainlex's common runtime keeps `any` on both
 * surfaces, one type (`goSurfaceTemplateSlots`). The split follows the runtime generation, not the
 * release date: O (2026-08-23) is later than H (2026-07-28).
 */
const runtimeSpellingReason =
  "A measured runtime-generation difference: the pinned v1 runtimes (O, L, K) spell the empty interface `interface{}`, the newer v2 runtimes (H, A) spell it `any`, and stainlex's common runtime keeps `any`, the same type; owned by phase 3 (task 639 controller ruling, 2026-12-05).";

/**
 * The Go parity proof's verdicts (task 635, 2026-12-04), one per checked Go row of the fixture matrix,
 * in its order. Every Go build refuses, so no check runs on any of them. A refusing code is a fix row
 * for the M7 fix rounds (tasks 636–639): each `Unsupported/NotYetWritten` names F23 (M5), a phase 2
 * owner, so none is re-owned under D107. A round that changes a verdict updates its entry here. The
 * per-code messages are in `test/parity/results/go/<fixture>/build-refusal.json`, and held exactly by
 * `go-parity-refusals.ts`.
 *
 * Fix round 1, Go part A (task 636, 2026-12-04): formats and maps write, so anthropic falls from 162 to
 * 144, hypeman from 104 to 9 and OneBusAway from 60 to 36 `Unsupported/NotYetWritten`; no new refusal
 * surfaced. Every Go build still refuses, so no check runs.
 *
 * Fix round 1, Go part B (task 636, 2026-12-05): v2 inline objects write, so anthropic falls to 142 and
 * hypeman to 6; OneBusAway stays at 36. No new refusal surfaced; every Go build still refuses.
 *
 * Fix round 1, Go B2 (task 636, 2026-12-05): sub-resources write on both surfaces, with v2 path fields.
 * Hypeman falls to 5 (its `instances` sub-resources). Anthropic's 70 models declared in sub-resources
 * and its two sub-resource refusals go (72), but the sub-resources' methods are now inspected and add 93
 * refusals of shapes already refused elsewhere (headers, bodies, responses, pagination items), so
 * anthropic rises from 142 to 163. OneBusAway stays at 36, its two `$shared` models now described as
 * declared outside a written resource. Every Go build still refuses.
 *
 * Fix round 1, Go B3 (task 636, 2026-12-05): a v2 method's response that no model declares is written
 * as its own struct, `<Service><Method>Response` (H's `HealthCheckResponse`, A's
 * `BetaSkillNewResponse`). Anthropic's 13 `its response` refusals go (163 to 150) and hypeman's one
 * (5 to 4); OneBusAway stays at 36 (v1). No new refusal surfaced; every Go build still refuses.
 *
 * Fix round 1, Go B3-v1 (task 636, 2026-12-05): v1 writes `shared/shared.go`, so OneBusAway's two
 * `$shared` models are placed (36 to 34); v1 inline objects write, so `References`' six
 * properties go (34 to 28); a v1 method's own response struct embedding its composed model
 * writes, so the 28 `allOf` responses go (28 to 0). No new refusal surfaced. GO1's README
 * pagination slot is a Warning since task 636's Python part, so OneBusAway builds and reaches checks.
 *
 * Fix round 3, Go (task 638, 2026-12-05): a baseline test that fails its own compile step is no
 * regression, so OneBusAway's `internal/apijson/json_test.go` (`go vet`: "struct field JSON repeats
 * json tag") is listed as `failingOnBaseline` and check 1 loses it; a plural `ids` word is written
 * whole (`RouteIDs`, `RouteIDsForAgency`), which removes check 1's other two rows (the
 * `routeidsforagency` and `stopidsforagency` tests); a resource's methods are written in the Go SDKs'
 * order. Together they take check 2 from 101 to 7 rows. Check 1 passes (0).
 *
 * Fix round 4, Go B5 (task 639, 2026-12-05): an optional enum inside a body object is a validated
 * `string`, a map or list of inline objects is `map[string]` / `[]` of its singular struct, and a raw
 * body beside query params is H's `NewFromArchive` form, so hypeman's four refusals go (4 to 0) and
 * hypeman-go builds for the first time. Check 1 fails with 20 rows (casing `CPUs`/`MemoryMB`, the
 * `<Method>Streaming` of `instances.logs`, a named whole body as a params field such as
 * `StandbyInstanceRequest`, and `lib/cp_test.go`'s hand-written helpers); check 2 fails with 104
 * rows; check 3 does not run (check 1's compile step failed). These are new fix rows, recorded, not
 * fixed in this round. Anthropic stays at 150.
 *
 * Fix round 4, Go B4 headers (task 639, 2026-12-05): a header the client sends itself (a default
 * header, or the API key's header) is no params field, as in A, so anthropic's 33 `anthropic-version`
 * and 22 `x-api-key` refusals go, and with them the 4 `anthropic-beta` "second header" refusals
 * (150 to 91). No new refusal surfaced; anthropic still refuses, so no check runs on it.
 *
 * Fix round 4, Go 4b custom code (task 639, 2026-12-05): the Go route lays the baseline's `lib/` over
 * the new SDK as the TypeScript route lays its custom code (P5), so hypeman's 10 `lib/cp_test.go`
 * check-1 rows and its 45 `lib` surface rows go (check 2: 104 to 59). The laid `lib/` imports modules
 * the new SDK's `go.mod` does not require (go-containerregistry, gorilla/websocket); `-mod=mod` resolves
 * them at their own minimum versions, not at H's `go.mod` pins and `replace`, and two of those versions
 * are not in the seeded module cache, so check 1 gains one row, "the baseline check" (20 to 11).
 *
 * Fix round 4, Go 4b casing (task 639, 2026-12-05): `mb` is a Go initialism and `cpus` is `CPUs`
 * (H:build.go:253, 267, resource.go:89@8dd4897), so check 1 loses `CPUs`, `MemoryMB` and
 * `resource_test.go`'s "too many errors" (11 to 8) and check 2 `BuildNewParams`' four casing rows and
 * `GPUProfile`'s `FramebufferMB` rename and JSON change (59 to 53).
 *
 * Fix round 4, Go 4b whole bodies (task 639, 2026-12-05): a JSON body that is a `$ref` to a model the
 * config declares is held whole, as H's `InstanceStandbyParams.StandbyInstanceRequest`
 * (`findWholeBodyModelName`), and its model is written in its params form only. Hypeman's three
 * such bodies (`StandbyInstanceRequest`, `SetSnapshotScheduleRequest`, `MemoryReclaimRequest`) take
 * check 1 from 8 to 2 rows (`LogsStreaming` and "the baseline check" are left) and check 2 from 53
 * to 18.
 *
 * Fix round 4, Go 4b unconfigured streams (task 639, 2026-12-05): a `text/event-stream` response
 * with no `streaming` block streams on v2 (`IMethodModel.unconfiguredEventStream`), as H's
 * `LogsStreaming` (a `string` event) and `EventsStreaming` do, so check 1 loses `LogsStreaming`
 * (2 to 1) and check 2 the four `Logs` / `Events` rows (18 to 14). Check 1's one row left is the
 * custom code's modules ("the baseline check"), so check 3 still does not run.
 *
 * Fix round 4b, TypeScript (task 639, 2026-12-05): the shared model keeps the name of a model named like
 * its own resource's class (F7, H-M7 7), as hypeman-go `resource.go:349` does, so hypeman-go loses its
 * two `Resources2` rows (check 2, 14 to 12 once merged after Go 4b, 2026-12-06). Re-recorded with the
 * TypeScript round that moved it.
 */
export const goParityExpectations: readonly IParityExpectation[] = [
  {
    fixtureId: 'anthropic-sdk-go-1.31.0',
    refusingCodes: [{ code: 'Unsupported/NotYetWritten', count: 91 }],
    checkStatuses: [],
    differenceCounts: [],
    owner: goWriterOwner,
    ownerReason: goWriterReason,
  },
  {
    fixtureId: 'hypeman-go-0.21.0',
    refusingCodes: [],
    // Builds since task 639 (2026-12-05). Check 3 does not run: check 1's compile step failed.
    checkStatuses: [ParityCheckStatus.failed, ParityCheckStatus.failed, ParityCheckStatus.notRun],
    differenceCounts: [1, 12, 0],
    owner: goWriterOwner,
    ownerReason: hypemanReason,
  },
  {
    fixtureId: 'onebusaway-go-1.16.0',
    refusingCodes: [],
    // Builds (2026-12-05). Check 1 passes (round 3). Check 2: 7 rows, all the runtime's `interface{}`
    // spelled `any` in the new SDK (`Client#Get`, `Post`, `Put`, `Patch`, `Delete`, `Execute`,
    // `option.WithJSONSet`). Tier C: no check 3.
    checkStatuses: [ParityCheckStatus.passed, ParityCheckStatus.failed, ParityCheckStatus.notRun],
    differenceCounts: [0, 7, 0],
    owner: phase3Owner,
    ownerReason: runtimeSpellingReason,
  },
];
