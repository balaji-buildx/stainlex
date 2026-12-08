---
title: Go output observed in public Stainless SDKs (v1, part 14)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704
  - https://github.com/lithic-com/lithic-go/tree/008aeaf
  - https://github.com/OneBusAway/go-sdk/tree/f279718
retrieved: 2026-12-05
---

# Go output observed (v1, part 14): per-method response structs and camelCase wire names

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[13](go-output-observed-v1-13.md). The keys H (hypeman-go), A (anthropic-sdk-go), L (lithic-go), O (OneBusAway
go-sdk), the citation form and the provenance rule of part 1 apply. Everything is paraphrased, and nothing from the
repositories was executed. The sources were read in stainlex's pinned reference cache (`test/reference/.cache`).

Task 636 B3 (M7 fix round 1) writes, on v2, a method's response that no config model declares as the method's own
struct, and splits camelCase wire names before the Go initialisms apply, on both surfaces. The rules live in
`findMethodResponseObject` (`go-method-result.constant.ts`), `ResponseTypeService.toMethodResponse`,
`GoNamingService.toMethodResponseTypeName` and `GoNamingService`'s camel-hump split.

## What the pins show

### Per-method response structs

| Shape | Citation |
|---|---|
| A response that is a `$ref` to a schema no config model declares (`Health`, hypeman-ebac6953-openapi.yml:2078) is the method's own struct, `HealthCheckResponse`, which the method returns (`res *HealthCheckResponse`) | H health.go:36, 43@8dd4897 |
| Its fields, `JSON` metadata, `RawJSON` and `UnmarshalJSON` are a model struct's; its inline enum is `<Struct><Field>`, `HealthCheckResponseStatus`, with its `const` block | H health.go:43-64@8dd4897 |
| The name follows the Go method name, as the params type does: `create` gives `BetaSkillNewResponse`, `retrieve` gives `BetaSkillGetResponse` | A betaskill.go:48, 60, 117, 166@80df704 |
| The method structs follow the methods in method order, before the params types | A betaskillversion.go:131-305@80df704 |
| On v1 the same name form: `AgencyGetResponse`, `CardProvisionResponse` | O agency.go:38, 49@f279718; L card.go:944@008aeaf |
| On v1, in a file with declared models, the method structs follow the models and precede the params types | L card.go:375-943 (models), 944-1180 (method structs `CardProvisionResponse`, `CardWebProvisionResponse`), 1181 (params, `CardNewParams`)@008aeaf |

### camelCase wire names

| Shape | Citation |
|---|---|
| A camelCase path parameter's local name splits at its hump, so the initialism applies: `volumeId` is `volumeID` | H instancevolume.go:38@8dd4897 |
| The same for exported field names: `agencyId` is `AgencyID`, `fareUrl` is `FareURL`, `privateService` is `PrivateService` | O agencieswithcoverage.go:92, agency.go:101, 104@f279718 |
| The error for an empty path argument keeps the wire name: `missing required volumeId parameter` | H instancevolume.go:45@8dd4897 |

## What is written, and its basis
- **v2 method response structs**, as the rows above show, for a JSON response decoded from the whole body (no
  envelope) of a method that is not paged, when the object is plain (not a map, not nullable, nothing composed) and
  every field is one v2 writes. The struct is the inline-object rule of [part 12](go-output-observed-v1-12.md) under
  the name `<Prefix><Method>Response`.
- **camelCase wire names**: `GoNamingService` splits a name where a lower-case letter or digit meets a capital before
  the shared namer cases it, each word keeping its own casing, so the Go initialisms apply and a capital run stays one
  word (`ETag`, `URLPath`). Enum constant names keep their own rule. TypeScript and Python names do not move: the
  shared namer is unchanged.
- **UNCONFIRMED** (*dated 2026-12-05*):
  - On v2, where the method structs sit in a file that also declares models: after the models, as L shows on v1; no
    v2 file shows both.
  - A method struct carries no doc comment: neither H's `Health` schema nor A's skill schemas have a description, so
    no pin shows one with a description.
  - The seven responses A names after a model (`DeletedFile`, `FileMetadata`, `MessageTokensCount`,
    `DeletedMessageBatch` and their beta forms, A betafile.go:74, 106, 122@80df704) are written as method structs
    (`BetaFileDeleteResponse` and so on). Their spec schemas are `$ref`s no model of the derived compile config
    declares, exactly as the skill schemas are; A's own config declares models for them. Nothing in the spec tells the
    two apart, so the one rule applies, and the derived config's missing models show as a naming difference.
  - A camelCase config key (`apiKey`) now gives `WithAPIKey`, as the split runs on every exported name, client
    options included. A has `WithAPIKey` (A option/requestoption.go:272@80df704), but its setting is the snake_case
    `api_key`, so the camelCase case is unpinned (task 636 B3 review).
  - A method answering with an inline `object` schema (no `$ref`) is written as the method struct by the same rule.
    Every pin above is a `$ref` to a schema no model declares; the inline case is a composition (task 636 B3 review).

## What stays refused (F23 (M5))
- On v2, a method response whose object is nullable, composed (`allOf`), or has a field v2 does not write.
- On v1, every method response no model declares (*dated 2026-12-05: written since task 636 B3-v1, plain or
  embedding one `allOf` model, [part 15](go-output-observed-v1-15.md)*). OneBusAway's 28 are `allOf` compositions of the `$shared`
  `ResponseWrapper` with an inline `data` object holding `$shared` `References` (onebusaway-c42d3d0a-openapi.yml:47-55).
  O writes them as `<Service><Method>Response` embedding `shared.ResponseWrapper` last, outside the `JSON` metadata
  struct, with nested inline structs (`AgencyGetResponseData`, `AgencyGetResponseDataEntry`, O agency.go:49-131@f279718).
  That needs the v1 `shared` package (refused, [part 4](go-output-observed-v1-4.md); *dated 2026-12-05: written since task
  636 B3-v1, [part 15](go-output-observed-v1-15.md)*), v1 inline objects (refused,
  [part 12](go-output-observed-v1-12.md)) and `allOf` embedding, none written yet. L's plain v1 method struct
  (`CardProvisionResponse`) is pinned but not written alone, as no Go fixture needs it without the rest.
