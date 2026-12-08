---
title: Go output observed in public Stainless SDKs (v1, part 18)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897
  - https://github.com/kernel/hypeman-ts/tree/22f83f9
  - https://github.com/kernel/hypeman/tree/ebac695
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704
  - https://github.com/lithic-com/lithic-go/tree/008aeaf
  - https://github.com/OneBusAway/go-sdk/tree/f279718
  - https://github.com/knocklabs/knock-go/tree/4b86a0d
retrieved: 2026-12-05
---

# Go output observed (v1, part 18): whole bodies, `CPUs` and `MB`, streams with no block, the custom code, the runtime's `any`

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[17](go-output-observed-v1-17.md). The keys H (hypeman-go), A (anthropic-sdk-go), L (lithic-go), O (OneBusAway go-sdk)
and K (knock-go), the citation form and the provenance rule of part 1 apply. Everything is paraphrased, and nothing
from the repositories was executed. The sources were read in stainlex's pinned reference cache
(`test/reference/.cache`). Task 639's Go part 4b (M7 parity round 4) writes the shapes below, on the v2 surface.

## 1. A JSON body that is a declared model, held whole

| Shape | Citation |
|---|---|
| The body of `instances.standby` is a `$ref` to `StandbyInstanceRequest`, which the config declares as a model | hypeman openapi.yaml `/instances/{id}/standby`; stainless.yaml:85@ebac695 |
| The params struct holds one field, named for the model, typed as its params form, with no tag and no comment | H instance.go:1781-1784@8dd4897 (`StandbyInstanceRequest StandbyInstanceRequestParam`) |
| `MarshalJSON` marshals that field as the body itself; `UnmarshalJSON` is the usual one | H instance.go:1786-1791@8dd4897 (`shimjson.Marshal(r.StandbyInstanceRequest)`) |
| `internal/encoding/json` is imported as `shimjson` | H instance.go:17@8dd4897 |
| The model is written in its params form only: no response struct `StandbyInstanceRequest` | H instance.go:1281-1298@8dd4897 |
| The same for `SetSnapshotScheduleRequest` and `MemoryReclaimRequest` | H instancesnapshotschedule.go:83-93; resource.go:380-390@8dd4897; stainless.yaml:88, 185@ebac695 |
| A body that is a `$ref` to a schema the config does not declare is flattened into fields | H `InstanceNewParams` for `CreateInstanceRequest`, and the other ten such bodies |

Exactly H's three bodies that are a `$ref` to a declared model are held whole, and none of its others. A declares no
body's schema as a model, so it has no counter-example. Written (task 639) on v2 for a JSON body. The SDK model records
the model as `IMethodModel.bodyModelName` and still flattens the body for every writer, so no other target changes.
The Go writer counts the model as request-used. **UNCONFIRMED:** a whole body beside query or header fields (no pin),
v1 (no pin), and a model that a response also uses (it would get both forms).

## 2. `CPUs` and `MB`

| Shape | Citation |
|---|---|
| `cpus` is `CPUs` | H build.go:253@8dd4897 |
| `memory_mb` is `MemoryMB`; `framebuffer_mb` is `FramebufferMB` | H build.go:267; resource.go:89@8dd4897 |
| `vcpus` stays one word, `Vcpus`; `allocated_vcpus` is `AllocatedVcpus` | H instance.go:715, 903@8dd4897 |

A, L and O name no `cpus` or `mb` word. `mb` joins the closed initialism list. `cpus` is a word override, as `pdfs` and
`webp` are for enum values (part 1, "Naming"). It is not a plural-initialism rule: a bare `ids` still has no pin.
Both are written on v1 too, UNCONFIRMED there, as the other v2-only words of the list are.

## 3. A `text/event-stream` response with no `streaming` block

| Shape | Citation |
|---|---|
| `instances.logs` and `builds.events` have no `streaming` block, and their spec responses are `text/event-stream` | stainless.yaml:106, 204@ebac695; hypeman openapi.yaml `/instances/{id}/logs`, `/builds/{id}/events` |
| Go writes each as a method that always streams, `LogsStreaming` (`Stream[string]`) and `EventsStreaming` (`Stream[BuildEvent]`), with no plain twin | H instance.go:129-143; build.go:83-97@8dd4897 |
| The TypeScript SDK streams both too | hypeman-ts src/resources/instances/instances.ts:128-136; builds.ts:50-58@22f83f9 |

This contradicts MB-2, which reads such a response as binary. MB-2 is unchanged here. The SDK model now also records the
stream beside the binary response (`IMethodModel.unconfiguredEventStream`), only when its event is a declared model or
a plain `string`, and only the Go writer reads it. A plain `string` event is written as `Stream[string]`. Whether the
other targets should follow hypeman-ts is a question for MB-2, not answered here.

*2026-12-06 (H5).* The TypeScript writer now reads it too and follows hypeman-ts: the method always streams, and a
plain `string` event is declared under the inferred response name, `InstanceLogsResponse = string`, which `api.md`
lists (hypeman-ts `src/resources/instances/instances.ts:128-139,790`, `api.md:48,58@22f83f9d`). The SDK model claims
that name in `IMethodStreamingModel.eventTypeName`; Go does not read it, so Go's `Stream[string]` is unchanged. Python
still writes the binary response.

## 4. The custom code in `lib/`

H's `lib/` is hand-written (part 1, "Generator-immune directories"). The Go parity route now lays the baseline's
`lib/` over the new SDK before the checks, as the TypeScript route lays its custom code (P5; `customCodeDirectories`).
Its tests and its surface then match. The laid `lib/` imports modules that the new SDK's `go.mod` does not require
(go-containerregistry, gorilla/websocket; H go.mod@8dd4897 requires them and `replace`s docker/cli). Go resolves them,
and the modules they need in turn, at the versions their own `go.mod` files ask for. Two of those transitive versions
are not in the seeded module cache: docker/cli v29.0.3 (H `replace`s it with v29.2.0, go.mod:59) and otel v1.36.0 (H
pins v1.38.0). So check 1 reports one row, "the baseline check". How a Go adoption carries the custom code's `go.mod`
requirements is answered in [part 20](go-output-observed-v1-20.md), section 1.

## 5. The runtime's empty interface

| Runtime | Spelling | Citation |
|---|---|---|
| v1: O, L, K | `interface{}` in the client's request methods and `option.WithJSONSet` | O client.go:153, option/requestoption.go:171@f279718 (`go 1.22`); L client.go:171, option/requestoption.go:171@008aeaf (`go 1.22`); K client.go:111, option/requestoption.go:170@4b86a0d (`go 1.21`) |
| v2: H, A | `any` | H client.go:113, option/requestoption.go:171@8dd4897 (`go 1.24.0`); A client.go:101, option/requestoption.go:171@80df704 (`go 1.23.0`) |

The split follows the runtime generation, not the release date: O (2026-08-23) is later than H (2026-07-28).
stainlex's common runtime keeps `any` on both surfaces, the same type. So OneBusAway's seven check-2 rows are a measured
runtime difference, owned by phase 3.
