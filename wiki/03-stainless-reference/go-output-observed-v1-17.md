---
title: Go output observed in public Stainless SDKs (v1, part 17)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704
  - https://github.com/lithic-com/lithic-go/tree/008aeaf
retrieved: 2026-12-05
---

# Go output observed (v1, part 17): body objects, maps and lists of them, a raw body beside query params, leading method words

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[16](go-output-observed-v1-16.md). The keys H (hypeman-go), A (anthropic-sdk-go) and L (lithic-go), the citation form
and the provenance rule of part 1 apply. Everything is paraphrased, and nothing from the repositories was executed. The
sources were read in stainlex's pinned reference cache (`test/reference/.cache`).

Task 639 (M7 parity round 4, Go) writes the shapes below, all on the v2 surface unless a row says otherwise.

## 1. An enum inside a body object

| Shape | Citation |
|---|---|
| An optional string enum inside a params inline object is a plain `string`, `json:"x,omitzero"`, documented with its description, a blank line and "Any of …" | H instance.go:1627-1632@8dd4897 (`Mode`, three objects deep); A messagebatch.go:670-678@80df704 (`ServiceTier`, two deep) |
| Its values are registered in an `init()` right after the struct's two methods: one `apijson.RegisterFieldValidator` call, with the struct as its type argument, whose arguments are the wire name and the values on one line | H instance.go:1644-1648@8dd4897; A messagebatch.go:801-805@80df704 |
| Two such fields share one `init()`, one call each, in the spec's property order (not the struct's field order) | A betamessagebatch.go:844-851@80df704 (`service_tier` before `speed`; the struct declares `Speed` first) |
| An enum directly in the method's params struct keeps its own type, `<Params><Field>` | H instance.go:1460, 1571-1578@8dd4897 (`InstanceNewParamsHypervisor`) |

Written: an optional, non-nullable string enum in any params inline object (`ParamInlineObjectService`). Refused: a
required one (no pin shows one). Not changed: enums inside a declared model's params form, which follow the params-form
scope rule.

## 2. Lists and maps of inline objects in a JSON body

| Shape | Citation |
|---|---|
| A list of inline objects is `[]<Owner><Singular>`; the item's struct does not take the field's description, which stays on the field | A messagebatch.go:491-493, 505-506@80df704 (`Requests []MessageBatchNewParamsRequest`); H instance.go:1487@8dd4897 (`Inject`) |
| A map of inline objects is `map[string]<Owner><Singular>`, the same way | H instance.go:1440-1444, 1485-1486@8dd4897 (`Credentials map[string]InstanceNewParamsCredential`, H's one map of objects) |
| The item's or value's own inline types are named under the singular, unlike v1's response list items (part 15), which use the plural | A messagebatch.go:534@80df704 (`MessageBatchNewParamsRequestParams`); H instance.go:1504-1548@8dd4897 (`InstanceNewParamsCredentialInjectAs`, `…CredentialSource`) |
| A required inline object or list keeps `omitzero` beside `api:"required"` | H instance.go:1487-1488@8dd4897; A messagebatch.go:516@80df704 |

UNCONFIRMED: a list item or map value whose own schema has a description (neither pin's has one); stainlex leaves the
struct undocumented beyond its required-fields line. Refused: a list or map of nullable objects.

## 3. A raw body beside query params

| Shape | Citation |
|---|---|
| The method takes `body io.Reader` then `params <Method>Params`, and sends `params` to `requestconfig` after prepending `option.WithRequestBody(<media type>, body)` | H volume.go:76-82@8dd4897 |
| The params struct holds the query fields and declares `MarshalMultipart()` (the multipart body the option overrides), a blank line, then the documented `URLQuery()` | H volume.go:185-222@8dd4897 |

Written: a required binary or `text/*` body whose method's other parameters are path or query parameters. Refused, as
before: a raw body beside header or body fields.

## 4. Leading `create` and `retrieve` words

| Shape | Citation |
|---|---|
| `create_from_archive` is `NewFromArchive`, and its params `VolumeNewFromArchiveParams` | H volume.go:76, 185@8dd4897 |
| `retrieve_signals` is `GetSignals`; `retrieve_spend_limits` `GetSpendLimits` | L account.go:98@008aeaf (config names from lithic-python api.md:42-43) |
| `retrieve_metadata` is `GetMetadata`, its params `BetaFileGetMetadataParams` | A betafile.go:106, 241@80df704 |

No pin writes a `Create…` or `Retrieve…` method, so the whole-name renames of part 1 (`create` is `New`, `retrieve` is
`Get`) now apply to the leading word of any method name.

## 5. Headers the client sends itself

| Shape | Citation |
|---|---|
| A's spec declares `anthropic-version` and `x-api-key` as header parameters of its operations | anthropic-04225437-openapi.yml:2358, 2469 |
| No A params struct holds either; a method's params hold only its own header, `Betas` | A betafile.go:205-219@80df704 (`BetaFileListParams`) |
| A sends the version from its runtime and the key through the client option | A internal/requestconfig/requestconfig.go:168@80df704; A option/requestoption.go:272-276@80df704 |

Written (task 639): a header parameter the SDK model marks client-managed (a `client_settings.default_headers` key, a
client option's `send_in_header`, or the client's auth header) is no params field and no method parameter on v2, the
same rule the TypeScript and Python writers follow. The default header itself stays a client behaviour warning on Go,
as before. v1 keeps refusing header parameters.

## 6. Hypeman-go's check 1 when it first built (counts corrected)

When hypeman-go first built (task 639 B5), its check 1 had 20 rows: 10 for `lib/cp_test.go` (9 symbols plus one
"too many errors" line) and 10 writer rows (build 2, client 1, instance 2, schedule 2, resource 3). The B5 report
first gave 11 and 9; the totals were right. The writer rows and the `lib/` rows are taken up in
[part 18](go-output-observed-v1-18.md).
