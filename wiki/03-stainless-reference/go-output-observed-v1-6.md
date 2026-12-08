---
title: Go output observed in public Stainless SDKs (v1, part 6)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897f39b16acbdbbfe1d72bfcd15a467719c8
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704eaf3b37a240e52bd22a46096637c6e2d7
retrieved: 2026-11-16
---

# Go output observed (v1, part 6): the v2 params

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
[3](go-output-observed-v1-3.md), [4](go-output-observed-v1-4.md) and [5](go-output-observed-v1-5.md). Part 1 holds
the keys H and A, the citation form and the provenance rule, and they apply unchanged. Every file cited here carries
the Stainless banner. Everything is paraphrased, and nothing from these repositories was executed.

H (hypeman-go `8dd4897`) is the reproduced v2 vintage. A (anthropic-sdk-go `80df704`) is an older vintage with hand
edits; it is cited only where H shows nothing. P (openai-go) stays inadmissible (D103).

## The v2 params (task 449)

M5 task 449 writes the v2 params structs. Each shape and its pin, read at the pinned SHA:

| Shape | Citation |
|---|---|
| Required primitive bare, optional `param.Opt[T]` with `,omitzero` | H volume.go:151-161 |
| A nullable primitive is `param.Opt[T]`, which `param.Null[T]()` sets to null; no `api:"nullable"` tag | A's spec, `Metadata.user_id` is `anyOf [string, null]` (anthropic-04225437-openapi.yml:11763-11766); A message.go:4021 |
| A required nullable primitive is `param.Opt[T]` with `,omitzero` and `api:"required"` | A's spec, `RequestCharLocationCitation.document_title` is required and `anyOf [string, null]` (anthropic-04225437-openapi.yml:12053-12075); A betamessage.go:606 |
| `,omitzero` on every field but a bare primitive and a constant, required or not | H census below; H instancesnapshot.go:70, build.go:247, ingress.go:291 |
| A declared enum is its type; an inline enum of a method's params is `<Params><Field>`, declared after the struct's methods in field order | H instancesnapshot.go:70, 90-136; instance.go:1460, 1571 |
| A params form of a model responses use too reuses the response's inline enum, `<Model><Field>` | H instance.go:438, 466 |
| An enum field's doc ends `Any of "a", "b".` | H instance.go:463-466 |
| A constant: `constant.<Name>`, `json:"x" default:"<value>"`, no `api` tag, documented "This field can be elided, and will marshal its zero value as …" | A message.go:6613-6614 |
| A described constant: its description, a bare `//`, then the elidable line | A message.go:6504-6509 (`ToolBash20250124Param.Name`) |
| A list of primitives or params forms: `[]T` with `,omitzero` | H instance.go:1439, 1472; ingress.go:291 |
| Query fields: `query:"x[,omitzero]"`, then `api:"required"`, then `json:"-"` | H volume.go:187-191; instance.go:1811, 1830 |
| `URLQuery()` returns `(url.Values, error)` through `apiquery.MarshalWithSettings` with the SDK's query settings | H volume.go:177-182 |
| A query-only struct has no `MarshalJSON` | H volume.go:171-183 |
| An optional nullable query or multipart primitive is `param.Opt[T]` with `,omitzero` | A betaskill.go:293 (multipart), 333, 340; betaskillversion.go:348 (query) |
| A required nullable query or multipart primitive is `param.Opt[T]` too: UNCONFIRMED, A has none | none |
| A multipart file: `io.Reader`, `json:"x,omitzero" api:"required" format:"binary"` | H build.go:247 |
| `MarshalMultipart()` through `apiform.MarshalRoot` and `apiform.WriteExtras`; no `MarshalJSON` | H build.go:245-295 |
| A method's params argument is `query` with only query fields, else `body` | H volume.go:46, 54 |

**Censuses.** Each reads the pinned cache's root `*.go` files, leaving out `*_test.go`, over the fields of every struct
named `…Param` or `…Params`.
- **`,omitzero` on required fields.** All 30 of H's `api:"required"` params fields that are not path fields: the 22
  bare primitives have no `,omitzero`, and the 8 others (enums, params forms, lists and an `io.Reader`) have it.
- **A required `param.Opt` leads its run.** In all 10 of A's params structs whose required fields mix a `param.Opt`
  with other kinds, the `param.Opt` comes first (`DocumentTitle` before `CitedText`, A betamessage.go:606-610). H
  has no required `param.Opt`.
- **Constants come last.** In all 123 of A's params structs with a constant field, the constants follow every other
  field, in wire order (`PlainTextSourceParam`, A message.go:4120-4126). `ToolInputSchemaParam`'s trailing
  `ExtraFields` is its additional properties, not a field.
- **Elided-constant comments.** 160 of A's 195 "This field can be elided" comments stand alone; the other 35 follow
  the field's description and a bare `//` (A message.go:6504-6509). *Corrected 2026-11-16 (task 449 review, Q1):*
  the first version of this page said all 195 stand alone.
- **Argument names.** All 26 of H's methods with a params argument and no path field in it name it `query` when the
  struct has only query fields and `body` otherwise. A names it `params` for query plus header fields and
  `query` for header fields alone (A model.go:47, 65); headers stay refused, so stainlex writes only H's two names.
- **No query list.** No H or A query field is a list or a struct: H's are primitives, enums and maps, A's
  primitives.
- **No body beside a query.** No H or A params struct holds both `json:"x"` and `query:"x"` fields. H's one
  multipart-and-query struct, `VolumeNewFromArchiveParams`, is a raw body's (H volume.go:76, 185-221).
- **Headers.** Every header field in A is `Betas []AnthropicBeta`, the method adding `option.WithHeaderAdd` per
  element (A model.go:47-50, 298-307). H has none.

## The v2 services: headers and member clashes (task 450, dated 2026-11-21)

M5 task 450 writes header params, as a list of a declared open enum (task 450-E), refuses lists of declared closed enums, and checks the members of `Client` and each service for
clashes. Read at the pinned SHAs:

| Shape | Citation |
|---|---|
| Header field `[]<OpenEnum>` (A's `Betas`), tagged `header:"x,omitzero" json:"-"`, optional, last in its struct (26 of 26 A structs, one header each, none with a constant) | A betafile.go:205-219, 229-233 |
| `for _, v := range <arg>.<Field> { opts = append(opts, option.WithHeaderAdd("x", fmt.Sprintf("%v", v))) }` before `slices.Concat` | A betamessage.go:55-58 |
| Header beside body or query fields: argument `params`, sent | A betamessage.go:54, betafile.go:48, 122 |
| Header alone: argument `query` on GET, `body` on DELETE and POST, `nil` sent, no encoding method | A betafile.go:74-85, 90-101, betamessagebatch.go:153 |
| List of an inline enum: `[]string` with an `Any of` doc line (the items' schema is a component no config declares) | A message.go:1039-1040; spec 3356-3361, 3416-3420 |
| `Client` methods `Execute`, `Get`, `Post`, `Put`, `Patch`, `Delete` beside its `Options` and resource fields | runtime/common/client.go:49-83; H client.go:19-20 |
| A service's `Options` field beside its methods | H health.go:23 |

- **The element of A's header list is an open enum.** `type AnthropicBeta = string` (A beta.go:41) over
  `anyOf [string, enum]` (spec 15163-15166), which the SDK model types as a union. *Dated 2026-11-21 (task 450 fix
  round 1, reversing the 2026-11-16 ruling):* a list of a declared closed enum, `[]<Enum>`, is **refused**, in a header
  and in a JSON body: no pin in A@80df704 or H@8dd4897 shows one (the census found 0 of 116 closed enums as list
  elements), and A's one declared-enum list is this open-enum alias.
- **Open enums (task 450-E, dated 2026-11-22).** A declared `anyOf [string, enum]` or `anyOf [string, const...]` is
  written in A's form, an alias, then its constants: `type AnthropicBeta = string`, a blank line, and a `const (`
  block of `AnthropicBeta<Value> AnthropicBeta = "<value>"` rows (A beta.go:41-62, message.go:4036-4055). Read at A@80df704.
  The form is A's; the constant *names* come from the enum-constant rule (task 442), which task 450-N (dated 2026-11-22)
  checked against every enum constant of A and H in the cache: 380 of 384 are written as pinned, and the other 4 are
  the digit-leading `TTL5m` and `TTL1h` rows, refused on v2 (the form inserts the property name, UNCONFIRMED).
  Before 450-N two A names differed (`ModelClaude3Haiku20240307` for A's `ModelClaude_3_Haiku_20240307`,
  message.go:4058; `AnthropicBetaPdfs2024_09_25` for A's `AnthropicBetaPDFs2024_09_25`, beta.go:48).
  - **The v2 enum-value rule 450-N pins** (census `packages/targets/go/test/go-enum-constant-census.json`). Upper-case
    words in a value: `jpeg`, `png`, `gif`, `https`, `ttl`; fixed mixed case: `pdfs` is `PDFs`, `webp` is `WebP`; each
    seen on v2 only and UNCONFIRMED beyond these words (lithic-go, v1, writes `Ttl`). A digit-only segment standing alone
    between words is set off by `_` (`claude-3-haiku-20240307` gives `Claude_3_Haiku_20240307`) while a run of them is not
    (`opus-4-6` gives `Opus4_6`); a lone trailing one is set off only after an earlier set-off one
    (`tool_search_tool_regex_20251119` gives `Regex20251119`, A message.go:7070). The set-off rule rests on that one
    A constant and is UNCONFIRMED as a rule; v1 shows none of it (`GreaterThan30Days`, `Bulk2Day`).
  - **No `// Any of` line**, on the alias or on a constant. A has none.
  - **Doc comment.** The model's description heads the alias (`Model`, message.go:4033-4035; `AnthropicBeta` has none). A
    constant's description is not written (the spec describes each `Model` constant, 15498-15566; message.go:4038-4053 has no comment on any). A
    deprecated constant is preceded by `// Deprecated: <message>`, wrapped like any comment, and starts its own run of
    aligned rows (message.go:4054-4056).
  - **Refused** (no pin): a `oneOf`, a nominal, nullable, non-string or formatted variant, a union with two string
    variants or an enum and constants together, a deprecated member of an *enum* variant (A's only deprecation is on a
    `const`; UNCONFIRMED for an enum member), and a bare `deprecated: true` with no message.
    A `$shared` open enum is refused too (task 450-N fix round 1, dated 2026-11-22): both of A's open enums are root
    models, and neither A nor H has one in `shared/` or `aliases.go`.
  - **As a list element.** `[]<OpenEnum>` is written as a header (`Betas []AnthropicBeta`, A betafile.go:217): optional,
    last in its struct, and the plumbing in the table above applies. In a JSON body it is **refused**: all 26 `[]AnthropicBeta`
    in A's Go are headers, and the spec's 39 `AnthropicBeta` array uses sit under its 39 `anthropic-beta` header parameters.
  - **As a field** (dated 2026-11-22, task 450-E follow-up), written as A writes it: the alias as the type, the model's
    description as the doc, no `Any of` line, no `param.Opt`. A response field is `` Model Model `json:"model" api:"required"` ``
    (A message.go:3383, completion.go:94); a params field is `` Model Model `json:"model,omitzero" api:"required"` ``
    (A message.go:9171, 9427, messagebatch.go:616). All 10 field uses in A are required. An optional or nullable field,
    and one in the query string or a multipart body, has no pin and stays refused.
- **Query beside a header** appears only on A's paginated `List` methods; that pagination leaves the argument name
  `params` (A:betafile.go:48@80df704). *Dated 2026-11-22 (task 452):* confirmed; A's paged `List` with a header and query fields takes `params`.

## What stays refused

Each of these is refused with `Unsupported/NotYetWritten`, owner F23 (M5):
- **`Of*` request unions.** H has none; A has 50 (structs embedding `paramUnion`), 40 with getters. *Corrected
  2026-11-16 (task 449 review, Q3):* the first version of this page said `ToolChoiceUnionParam` has no
  constructor; it has `ToolChoiceParamOfTool` (A message.go:6523). The reviewer's census over the 50:
  - **Constructors** follow no rule a variant's shape gives: two variants of identical shape get one
    (`CodeExecutionToolResultBlockParamContentOfRequestCodeExecutionToolResultError`, A message.go:1220) and none
    (`BashCodeExecutionToolResultBlockParamContentUnion`, A message.go:348), and some names are set by config
    (`NewTextBlock`, `NewToolUseBlock`).
  - **Getter order.** Unique properties first, then shared ones by variant count, fits 13 of 40; by first
    appearance in spec order, 12 of 40. No rule was found.
  - **Unions without getters** name an array variant irregularly (`OfTextBlockArray`,
    `OfBetaMCPToolResultBlockContent`).

  So a union in a request stays refused.
- **Header parameters.** A's only header is a list of one declared open enum, so a scalar header has no pin; the
  method's `WithHeaderAdd` loop is task 450's. *Dated 2026-11-22 (task 450-E):* an optional list of a declared open
  enum is written (above); every other header is refused, and so is a list of a closed declared enum and a list of an
  open enum in a JSON body.
- **A query parameter beside a body**, a query list or struct, and a query constant the SDK fills in.
- **A nullable model, enum or list.** Only a doc comment names `param.NullStruct`.
- **A list of enums or of nullable items**, inline objects, maps, and formats other than a multipart file's
  `binary`. *Dated 2026-11-21 (task 450):* a JSON body list of an inline string enum is written
  (above); a list of a declared closed enum is refused (fix round 1, above), and a list of enums stays refused in the
  query string and a multipart body. *Dated 2026-12-04 (task 636):* v2 params now write maps (JSON body and query
  string) and the formats `int64`, `double` and a required JSON `byte` string; `time.Time` params, other tagged formats
  and inline objects stay refused ([part 11](go-output-observed-v1-11.md)).
  *Dated 2026-12-06 (457-E):* v1 writes a list of inline enums in the query string and a JSON body as
  `[]<Owner><Singular>` ([part 5](go-output-observed-v1-5.md#what-stays-refused)); v2 is unchanged.
- **An optional constant** (no pin shows one), and an optional single file (no pin; A's optional list of files,
  `Files []io.Reader`, A betaskill.go:298, is not written yet).
- **In a multipart body**, anything but primitives and a required file.
- **An inline enum of a request-only model's params form.** No v2 pin shows one.
- **A soft-required or `x-stainless-useDefault` parameter**, and a non-positional path parameter.
- **A name declared twice**, now including each params struct's `URLQuery` or `MarshalMultipart`, its inline enums,
  and the `ExtraFields`, `Overrides` and `SetExtraFields` that `paramObj` promotes; and, in each method's body, a
  path argument named like the params argument (`body`, `query`), the receiver, `ctx`, `opts`, `res`, `err`, `path`
  or a package the body calls (task 449 review, Q2). *Dated 2026-11-21 (task 450):* also a resource named like a
  member of `Client` (`get`, `options`, `execute`, `post`, `put`, `patch`, `delete`), and a method named `options`,
  which clashes with its service's `Options` field.

## Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
  [3](go-output-observed-v1-3.md), [4](go-output-observed-v1-4.md) and [5](go-output-observed-v1-5.md).
- [F23](../02-spec/f23-go.md) and the [M5 Go plan](../07-implementation/phase-2/m5-go-plan-v1.md) (tasks 449 and 450).
