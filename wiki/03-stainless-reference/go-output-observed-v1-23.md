---
title: Go output observed in public Stainless SDKs (v1, part 23)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897
  - https://github.com/kernel/hypeman-ts/tree/22f83f9
  - https://github.com/kernel/hypeman/tree/ebac695
  - https://github.com/knocklabs/knock-go/tree/4b86a0d
  - https://github.com/knocklabs/docs/tree/7f0146c
  - https://github.com/OneBusAway/go-sdk/tree/f279718
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704
  - https://github.com/openai/openai-go/tree/e75e3aa
  - https://github.com/lithic-com/lithic-go/tree/008aeaf
retrieved: 2026-12-06
---

# Go output observed (v1, part 23): Go keeps a declared model's name beside a resource class; Go leaves out a declared model no method reaches

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[22](go-output-observed-v1-22.md). The keys H (hypeman-go), A (anthropic-sdk-go), P (openai-go), L (lithic-go),
O (OneBusAway go-sdk) and K (knock-go), the citation form and the provenance rule of part 1 apply. Everything is
paraphrased, and nothing from the repositories was executed. The sources were read in stainlex's pinned reference cache
(`test/reference/.cache`) and the committed real configs (`test/fixtures/config/real`). Task 639's Go part 4d (M7
parity round 4) acts on section 1, and its fix round 1 on section 2 (D113).

## 1. Go never takes the class-clash rename of a declared model

**What stainlex did.** The SDK model renames a declared model whose name is also a resource's class name
(`ModelDeclarationService.renameClassClashes`, M5c task 494; stainlex-own, UNCONFIRMED, D38). TypeScript needs that
rename, because a parent namespace would export the name twice. TypeScript round 4b (task 639) exempts only a model
named like its own top-level resource's class, so part 20 section 3 left three hypeman-go rows: `SnapshotSchedule2`
and the two `InstanceSnapshotScheduleService` signatures that return it.

**What the Go pins show.** A Go service is always `<Name>Service`, so a model never shares a resource's Go name. The
pins keep the model's name in both shapes the rename covers:
- A model declared on a resource and named like that resource's sub-resource class. H declares
  `instances.models.snapshot_schedule` beside the sub-resource `instances.subresources.snapshot_schedule`
  (hypeman stainless.yml:86, 125@ebac695). H writes `type SnapshotSchedule struct` (instance.go:1184@8dd4897) beside
  `type InstanceSnapshotScheduleService struct` (instancesnapshotschedule.go:24@8dd4897).
- A model declared on a sub-resource and named like that sub-resource's own class. knock's config declares
  `recipients.subresources.channel_data.models.channel_data` (knocklabs/docs data/specs/api/stainless.yml@7f0146c, and
  @a8ce496 alike). K writes `type ChannelData struct` (recipientchanneldata.go:34@4b86a0d) beside
  `type RecipientChannelDataService struct` (recipientchanneldata.go:20@4b86a0d). This is supporting evidence only:
  K's config hash is not matched to either committed config.
- No Go pin (A, H, K, L, O, P) writes a type `<X>2` beside a service `…<X>Service`.

O's and H's other declared models clash with no resource class. A, L and P have no committed config, so only their
output was searched.

**Controller ruling (2026-12-06).** Go keeps the original name where the Go pins show it; TypeScript keeps its rename.

**What stainlex does now (task 639 Go 4d).**
- The SDK model records the name a model had before the rename, `IModelDefinition.nameBeforeClassRename` (`null` when
  it was not renamed). Its `name` and TypeScript's and Python's output are unchanged.
- The Go target renames each such model back everywhere the model is named
  (`GoNamingService.toModelWithDeclaredClassNames`, through writer-kit's `ModelRenameService`). That covers references,
  aliases, `param_model` links, compositions, union variants and nested-name roots. The writer, the shape finder, the
  language profile (`applyNamingOverrides`, so `api.md` agrees) and the conformance driver all read the renamed model.
- The SDK model's `Name/Collision` warning for the rename is still raised on a Go-only build. It is right for
  TypeScript, and the SDK model is shared.
- Only declared models are restored. An inferred method type name or a normalizer V2 shared name numbered against a
  resource class (F7, M5c task 494) keeps its number in Go too. No pin shows either case, so it is unmeasured.

## 2. Declared models no method reaches: one pin, adopted for Go (D113)

**What H shows.** hypeman's config declares `builds.models.build_policy` and `instances.models.port_mapping`
(stainless.yml:196, 90@ebac695), so they are not spec-only schemas. No `$ref` from any configured method reaches
either schema (hypeman openapi.yml@ebac695). H writes neither model nor its enum. stainlex writes both, which makes 8
check-2 rows.

**The search for a second source (2026-12-06).** For each pin with a committed config and a pinned spec, the configured
methods' `$ref` closure was compared with the declared models:

| Pin | Declared models | Unreached | Unreached written? |
|---|---|---|---|
| H (Go), config and spec `ebac695` | 48 | `BuildPolicy`, `PortMapping` | no |
| hypeman-ts (TypeScript), config and spec `9f6b1712` | 40 | the same two | **yes** (src/resources/builds.ts:157; src/client.ts:102@22f83f9) |
| O (Go) and onebusaway-python | 2 | none | — |
| isaacus TypeScript and Python | 19 | none | — |
| grid-js-sdk (TypeScript) | 58 | none | — |
| honcho-python | 12 | none | — |
| lumaai-python | 1 | none | — |

- K is tier D: its spec is not pinned, so reachability cannot be read.
- A's compile config is derived from its TypeScript `api.md` (its header says so), so it is no evidence.
- L and P have no committed config.
- No `force_generation` is set on either hypeman model.

The config reference describes `resources.*.models.*.force_generation` as generating a model even when no endpoint uses
it ([config reference, resources](config-reference-resources.md)), which implies that some target leaves such a model
out by default. hypeman-ts writes both models anyway, so the default is not the same in every target.

**Status.** "Go leaves out a declared model no method reaches" rests on two models of one pin, so it is UNCONFIRMED.

**Ruled and built (2026-12-06, [D113](../06-decisions/decision-log-phase-2.md), task 639 Go 4d fix round 1).** The user
adopted the rule for Go, with a phase 3 re-check against more Go pins.
- **The fact.** The SDK model records `IModelDefinition.isReachedByMethod` beside `wireUse`
  (`ModelWireUseService.recordWireUse`). A model is reached when any of these holds:
  - a request or response type of some method names it, at any depth;
  - a request names it before its `param_model` swap;
  - it is a method's body model, flattened or not, which keeps H's `StandbyInstanceRequestParam`;
  - it is the event of a `text/event-stream` response no `streaming` block configures, which keeps H's `BuildEvent`
    (build.go:83, 165@8dd4897);
  - for an alias, its target is reached (UNCONFIRMED: no pin shows an unreached alias);
  - a bound operation names it anywhere in the spec (its path item's parameters, an error response, an envelope
    `unwrap_response_fields` removes, or a schema the model's `deduplicate` lists as its copy, fix round 3) (fix round 2 ruling, conservative: no pin shows either case, so Go writes such a model as before D113;
    UNCONFIRMED, for the phase 3 re-check).
- **Unlisted webhook operations.** A webhook operation that `event_types` does not list is not bound, so the models
  only it names are unreached and Go leaves them out. UNCONFIRMED; owner phase 3, re-checked with D113.
- **Forced closure (fix round 2).** `isReachedByForcedModel` is the same closure from each `force_generation: true` model, so
  a model only a forced model names is written with it, as before D113; a forced alias seeds the walk with its target.
- **Go.** The writer drops a declared model that neither a method nor a forced model reaches (`isWrittenModel`)
  before anything is written, so its struct, enum type and constants go. The profile's `listWrittenModels` applies the
  same rule, so `api.md` agrees.
- **`force_generation`.** It was already read (`IModelDefinition.isForced`, an honoured key) and changed no output.
  Go now honours it: a forced model is written though unreached.
- **Other targets.** TypeScript and Python read neither fact and write every model, as hypeman-ts does.
- **Result.** hypeman-go's check 2 goes from 8 to 0.
- **A side effect on anthropic-sdk-go, which stays refused.** stainlex's derived anthropic config links no
  `stream_event_model`, so `MessageStreamEvent`, its six member events, and the deltas only they reach are unreached
  and left out. Their 10 refusals go (91 to 81). A writes those types (for example `type MessageStreamEventUnion`).
  Its real config is not published, so whether it links them is unknown. If the derived config is ever built for
  parity, it would need a `stream_event_model` taken from evidence, or those types would be missing. **Owner:** phase 3,
  re-checked with D113 against the real config if it is ever published (anthropic-go is phase 3's under D112).
