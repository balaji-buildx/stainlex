---
title: Go output observed in public Stainless SDKs (v1, part 5)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897f39b16acbdbbfe1d72bfcd15a467719c8
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704eaf3b37a240e52bd22a46096637c6e2d7
retrieved: 2026-11-14
---

# Go output observed (v1, part 5): the v2 responses

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
[3](go-output-observed-v1-3.md) and [4](go-output-observed-v1-4.md). Part 1 holds the keys H and A, the citation
form and the provenance rule, and they apply unchanged. Every file cited here carries the Stainless banner.
Everything is paraphrased, and nothing from these repositories was executed.

H is the reproduced v2 vintage. A is an older vintage with hand edits, and it is the only admitted v2 pin with
unions and constants. P (openai-go) stays inadmissible, as [part 3](go-output-observed-v1-3.md#p-is-not-admissible-evidence)
records. Its Castiron-bannered `shared/constant/constants.go` was not used, not even as corroboration.

## The v2 responses (task 448)

M5 task 448 writes the v2 response structs, unions, enums and `shared/constant`. Each shape and its pin, read at the
pinned SHA:

| Shape | Citation |
|---|---|
| Field order: required, then optional; `id` leads its group, the rest in wire-name order | H build.go:112-138; ingress.go:84-104 |
| A constant field ordered among the required ones, by wire name | A message.go:3341-3433 (`Role` between `Model` and `StopDetails`) |
| `api:"required"`, else `api:"nullable"`, else no `api` tag | H image.go:82-112 |
| A required field the spec makes nullable keeps `api:"required"` | A's pinned spec (`anthropic-04225437`, the spec A's `.stats.yml` names) lists `stop_reason`, `stop_sequence`, `stop_details` and `container` in `Message`'s `required`, each `anyOf [..., null]` (anthropic-04225437-openapi.yml:11452-11491); A message.go:3341-3407 tags all four `api:"required"` (corrected 2026-11-14, task 448 review M1) |
| A constant field: `constant.<Name>`, `default:"<value>"`, no `api` tag | A message.go:5342, 3387, 3417 |
| An enum field's doc ends `Any of "a", "b".` after a blank comment line | H build.go:114-118; health.go:44 |
| An enum: its type, its description, a `const` block, no `IsKnown` | H image.go:137-146; build.go:233-243 |
| An inline enum follows its model's methods and `ToParam` | H instance.go:428-445 |
| `ToParam` and its doc, through `param.Override` | H ingress.go:139-146 |
| A params form: description, blank line, "The property X is required." | H ingress.go:148, 206; A betamessage.go:1289, 1681-1682 (`BetaCompactionBlockParam`) |
| A params struct's optional group: `param.Opt` fields first, then the rest, each in wire order | H instance.go:449-462 (`HealthCheckParam`), and the same in all 11 H params structs that mix optional `param.Opt` fields with other optional fields (task 448 review, I1) |
| A params struct's required group mixing primitives and models keeps wire order (UNCONFIRMED: H's one such struct, `SetSnapshotScheduleRequestParam`, is in both wire and kind order) | H instance.go:1116-1121 |
| A model field of a params struct: `json:"x,omitzero"`, plus `api:"required"` when required | H ingress.go:216-217; instance.go:459-461 |
| The flattened response union's doc, struct, marker, `AsAny`, `As<V>`, `RawJSON`, `UnmarshalJSON` | A message.go:5377-5497 |
| A response-only union's marker has `impl…Union()` only | A betamessage.go:3953-3959 |
| `As<V>` is named by the discriminator value | A message.go:5466, 5489 (`AsWebSearchResultLocation` for `CitationsWebSearchResultLocation`) |
| An inline union follows its model's methods, in field order | A message.go:8811-8946 |
| `shared/constant/constants.go` ships with no constant | H shared/constant/constants.go:1-32 |
| Each constant: a type with `// Always "<value>"`, a `Default`, a `MarshalJSON` | A shared/constant/constants.go:34-480 |

**Censuses.** Each one reads the pinned cache's root `*.go` files, leaving out `*_test.go`, at the pinned SHA.
- A **flattened response union** is a struct whose doc reads "contains all possible properties and values from"
  and whose variants, the bracketed names in that sentence, are all structs. Its name does not end `ParamUnion`.
- A field is **declared by one variant** when its wire name (the `json` tag) appears in exactly one variant
  struct.
- The **expected order** is each variant struct's fields in declaration order, a wire name kept where it first
  appears.

The results:
- **Union field merge.** 37 of A's 38 flattened response unions declare their fields in first-appearance order over
  the variants' own struct order. The 38th, `ContentBlockUnion`, carries a hand edit ("necessary custom code
  modification", A message.go:1458).
- **"This field is from variant [V]."** In 36 of the 38, the comment marks exactly the fields that one variant
  alone declares. The other two are `ContentBlockUnion` and `BetaIterationsUsageItemUnion` (A betamessage.go:3936).
  Why the second differs is UNCONFIRMED.
- **`api:"required,nullable"`.** It appears 0 times in H and 0 times in A. It is v1's form only.
- **Constant order.** All 135 of A's constants are sorted by value with `_` before every other character. A plain
  value sort fails (`text_editor_code_execution_view_result` comes before `text/plain`), and so does a sort by name.
  Whether the rule is exactly that is UNCONFIRMED.
- **One-line `Default` and `MarshalJSON`.** A writes a function on one line up to 100 characters (`Default`) or 102
  (`MarshalJSON`) unaligned, and splits it from 105 or 106. The cut lies between 102 and 104. Stainlex writes one
  line up to 102. The exact value is UNCONFIRMED.
- **Response-union registration.** Every `apijson.RegisterUnion` in A registers a params union. No response union is
  registered.

## Corrections to part 1

*Correction, 2026-11-14 (task 448).* Part 1's v2 "Responses" bullet on unions cites `A:message.go:2735-2746` for a
`RegisterUnion` with `apijson.Discriminator`. That block registers `ContentBlockParamUnion`, a params union.
Flattened response unions are not registered: they decode as plain structs through `apijson.UnmarshalRoot`.

*Settled, 2026-11-14 (task 448).* Part 1's UNCONFIRMED item 6, H's `shared/constant` against A's: H's file is the
infrastructure alone (`Constant`, `ValueOf`, the private `constant` interface and `marshalString`), with no constant
type. It is byte-identical to A's apart from the module path, A's constants and A's hand-edited
`ModelNonStreamingTokens`.

## What stays refused

Each of these is refused with `Unsupported/NotYetWritten`, owner F23 (M5):
- **An undiscriminated union.** A has 10, with no `AsAny`. The rule that picks its form is not settled.
- **A union with a primitive variant.** A shows primitives only beside model variants, and only P shows unions of
  primitives alone.
- **A union whose variants disagree on a property's type.** The merge rule for it is not shown.
- **A union used in requests.** Its `toParamUnion()` and its params form are task 449's. *Update, 2026-11-16:*
  449 refuses it too ([part 6](go-output-observed-v1-6.md#what-stays-refused)).
- **A union's own description.** It is not written, because no A union doc carries one.
- **A params form with anything but primitives and other params forms.** Its enums, unions and constants are
  task 449's.
  *Update, 2026-11-16 (task 449):* enums, constants, lists and nullable primitives in params are written now;
  request unions stay refused ([part 6](go-output-observed-v1-6.md#what-stays-refused)).
- **A name declared twice in one scope** (task 448 review, I2): one check over every emitted identifier in the
  root package, the constant package and each type's fields and methods. It covers a discriminator value naming
  `AsAny`, a constant named `Constant` or `ValueOf`, a params form named like a declared model, two inline names
  that coincide, and a declared union named like a declared object. How Stainless names a clash apart is
  UNCONFIRMED, so each is refused, never renamed.
- **A non-string, nullable or nominal constant, and one whose value has no Go name** (digit-leading, ON-50).
- **Arrays of enums, and arrays of inline unions.** The doc form and the singular name are not shown.
  *Update, 2026-12-06 (457-E):* v1 shows both for a list of inline string enums, and v1 writes it now. The type is
  `[]<Owner><Singular>`, the item named after the field's singular, in a query (`EventTypes
  param.Field[[]EventListParamsEventType]` tagged `query:"event_types"`, L event.go:776@008aeaf) and in a JSON body
  (`[]EventSubscriptionNewParamsEventType`, L eventsubscription.go:236@008aeaf). A census of the v1 pins finds 22
  such params fields (L 11, K 11, O none), all named this way; `status` keeps its form (`MessageListParamsStatus`, K message.go:1389,
  1454@4b86a0d), and a params form names it under the model (`ScheduleRepeatRuleDay`, K schedule.go:247@4b86a0d).
  The response side names it the same way (`StatusReasons []AccountHolderStatusReason`, L accountholder.go:287@008aeaf)
  but stays refused. The field keeps its own description. The enum takes the items' description (L event.go:775,
  794-922@008aeaf) or has none (K message.go:1388, 1454@4b86a0d). The SDK model carries no items' description, so
  stainlex writes the enum undocumented, which differs from L's documented items. A query list is sent in the query
  settings' array format (L event.go:786-792@008aeaf). Still refused: a list of nullable enums (no pin), and a field
  whose list item takes the name of another inline enum of its struct (`kind` beside `kinds`). On v2, such a list
  stays `[]string` (part 6).
  *Fix round 1, 2026-12-06 (457-E):* a model used on both sides with a request-only (`writeOnly`) inline enum, or list
  of them, is refused (`property <name>: an inline enum only its params form declares`, owner F23). Its `<Model>Param`
  named an enum only the response struct declares, and the response struct leaves the property out, so `go vet`
  failed (`undefined`). No v1 pin shows a request-only property on a model of both sides: every `<Model>Param` of L,
  K and O was compared with its response struct, and none has a field the response lacks.
  *Open item (owner F7, sdk-model):* the shared singular rule gives `statuses` → `statuse`, while L writes
  `RuleFeaturePaymentVelocityFeatureFiltersIncludeStatus` (L authrulev2.go:6888@008aeaf). The rule is shared with
  TypeScript and Python, so it is not changed here.
- **An enum or union as a whole method response.**

## Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
  [3](go-output-observed-v1-3.md) and [4](go-output-observed-v1-4.md).
- [F23](../02-spec/f23-go.md) and the [M5 Go plan](../07-implementation/phase-2/m5-go-plan-v1.md) (task 448).
