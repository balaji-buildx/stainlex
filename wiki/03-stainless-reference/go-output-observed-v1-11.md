---
title: Go output observed in public Stainless SDKs (v1, part 11)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704
  - https://github.com/lithic-com/lithic-go/tree/008aeaf
  - https://github.com/OneBusAway/go-sdk/tree/f279718
retrieved: 2026-12-04
---

# Go output observed (v1, part 11): formats and maps

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[10](go-output-observed-v1-10.md). The keys H (hypeman-go), A (anthropic-sdk-go), L (lithic-go), K (knock-go) and
O (OneBusAway go), the citation form and the provenance rule of part 1 apply. Everything is paraphrased, and nothing
from these repositories was executed. Each spec line cited is in the pinned spec the SDK was generated from
(`hypeman-ebac6953`, `anthropic-04225437`, `onebusaway-c42d3d0a`).

Task 636 (M7 fix round 1, Go part A) writes the formats and maps the three Go parity fixtures use, read from the
lines below. The rule is `goFormats` (`packages/targets/go/src/constants/go-formats.constant.ts`) and
`GoTypeService.toMapType`.

## Formats

| Shape | Citation |
|---|---|
| `integer`/`int64` is `int64` with no `format` tag: a required and a nullable response field, and a required JSON body field (v2) | H resource.go:149, build.go:125, resource.go:199@8dd4897 (spec hypeman-ebac6953-openapi.yml:1966-1968, 2022-2024) |
| `int64` in the query is `param.Field[int64]` with no tag (v1) | O tripsforlocation.go:364@f279718 (spec onebusaway-c42d3d0a-openapi.yml:701-706) |
| `integer`/`int32` is `int64` with no tag (v1) | O scheduleforstop.go:208@f279718 (spec :2466-2468) |
| `number`/`double` is `float64` with no tag: a response field (v2), a required query field (v1) | H resource.go:324@8dd4897 (spec :1864-1866); O arrivalsanddeparturesforlocation.go:438@f279718 (spec :480-486) |
| `number`/`float` is `float64` with no tag (v1) | O tripsforlocation.go:360@f279718 (spec :657-663) |
| `string`/`date-time` is `time.Time` tagged `format:"date-time"` after `json` and `api`: required, nullable (not a pointer) and optional response fields (v2) | H build.go:115, 123, 214@8dd4897 |
| `string`/`date` is `time.Time` tagged `format:"date"`: a response field, a JSON body field and a query field (v1) | L authrulev2.go:9786, externalbankaccount.go:1324@008aeaf; O scheduleforroute.go:215@f279718 |
| `string`/`byte` stays `string` tagged `format:"byte"`: a response field and a required params field (v2) | A message.go:135, 109@80df704 |
| No field of the five pins carries a `format` tag for an integer or a number | the `format:"…"` tags of H, A, L, K and O's non-test files: `binary`, `byte`, `date`, `date-time`, `uri`, `uuid` only |

**Written, and its basis.**
- One table for both surfaces: each format's Go type, whether it keeps its tag, and the surfaces a pin shows it on.
  `uuid` (v1, part 4) and `date-time` (v1, part 4) were already written on v1; `binary` keeps its tag on the multipart
  file field (part 6).
- A v2 params field takes an untagged format in any form (an optional `int64` is `param.Opt[int64]`, as an unformatted
  integer is, H build.go:253@8dd4897), and a tagged format only as a required, non-nullable `string` in a JSON body (A's
  `byte`).
- The runtime already reads the tags: `apijson`, `apiquery` and `apiform` of both vendored runtimes encode a
  `time.Time` by its `date-time` or `date` tag.

**Still refused (no pin).**
- On v2: a `time.Time` params field (H and A write `date-time` only in responses), an optional or query field with a
  format tag, and `int32`, `float` and `date` (no v2 pin writes one from a spec).
- On v1: `byte` and `uri` (L shows both, not written yet), and any format on a list's items (L's `[]string` of `uuid`
  items).
- Every other format.

## Maps

| Shape | Citation |
|---|---|
| A schema with only `additionalProperties` is `map[string]T` at each use, with no declaration: H's spec declares `Tags` (`maxProperties: 50`, string values) and H has no `type Tags` | H build.go:138@8dd4897; spec hypeman-ebac6953-openapi.yml:102-112 |
| A response field: `Tags map[string]string \`json:"tags"\``; a map of `int64` values | H build.go:138, instance.go:695@8dd4897 (spec :1120-1128) |
| A JSON body field: `json:"tags,omitzero"`, with `omitzero` as for any non-bare type | H device.go:195@8dd4897 |
| A query field: `query:"tags,omitzero" json:"-"`, sent by the struct's nested format | H build.go:299-309@8dd4897 |
| v1: a response map, required or nullable; a JSON body field `param.Field[map[string]string]` | L transaction.go:449, authrulev2.go:4657, 6281, transactionmonitoringcase.go:717@008aeaf |

**Written, UNCONFIRMED** (each a composition of pinned rules; *dated 2026-12-05, task 636 fix round 1*):
- map values of `bool` and `float64` (a plain or `double` number), and on v1 of `int32` and `float`: the surface's
  pinned scalar rule (formats above) inside the pinned map rule; only `string` and `int64` values are pinned;
- a required or nullable map on v2: v2's pinned field tags (H build.go:115, 123@8dd4897) on L's required and nullable
  v1 maps (L transaction.go:449, authrulev2.go:6281@008aeaf); every H map field is optional;
- object constraints change no Go type: H pins `maxProperties` only (`Tags`); `minProperties` is unpinned.

**Still refused (no pin).** Nullable values (`nullable_map_items`); values with a tagged format, objects or declared
models (H's `credentials`, a map of inline objects, is refused with inline objects); properties beside
`additionalProperties`; a list of maps (`[]map[string]T`: no L, O or K field, and v2 lists take no object items); a v1
map in the query string; a map in a multipart body or a header.

## Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [10](go-output-observed-v1-10.md).
- [F23](../02-spec/f23-go.md); [output parity](../04-migration/output-parity.md).
