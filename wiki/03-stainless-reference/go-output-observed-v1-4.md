---
title: Go output observed in public Stainless SDKs (v1, part 4)
sources:
  - https://github.com/lithic-com/lithic-go/tree/008aeaffde57687516f76aece7369a5bac66a220
  - https://github.com/OneBusAway/go-sdk/tree/f279718bf2808d8b49ca2d25869fc4aa97094c5a
  - https://github.com/knocklabs/knock-go/tree/4b86a0d68f0ac65c1b1ccca2cca5b4893ee572ac
retrieved: 2026-11-13
---

# Go output observed (v1, part 4): the v1 types and params

This page continues [Go output observed (v1)](go-output-observed-v1.md), [part 2](go-output-observed-v1-2.md) and
[part 3](go-output-observed-v1-3.md). Part 1 holds the keys K and O, part 3 the key L, and part 1 the citation form
and the provenance rule; they apply unchanged. Every file cited here carries the Stainless banner. Everything is
paraphrased. Nothing from these repositories was executed.

## The v1 types and params (task 454)

M5 task 454 writes the v1 types and params. Each shape and its pin, read at the pinned SHA:

| Shape | Evidence |
|---|---|
| Response struct: `json:"x"` with `api:"required"`, `api:"nullable"` or `api:"required,nullable"`; required fields first, then optional, each in wire-name order; `JSON xxxJSON` tagged `json:"-"` | `O agency.go:94-106@f279718`; `L account.go:131@008aeaf` |
| `xxxJSON`: one `apijson.Field` per field, then `raw`, then `ExtraFields`; the doc comment "… contains the JSON metadata for the struct [X]"; `UnmarshalJSON` (pointer receiver, named `err`) then `RawJSON` on the metadata | `O agency.go:108-131@f279718` |
| The metadata name lower-cases a leading initialism but for the capital that starts the next word | `L accountholder.go:878`, `authrulev2.go:255`, `lithic.go:15`, `card.go:641@008aeaf` |
| Params: every field `param.Field[T]`, `json:"x"` and `api:"required"`, same order; `MarshalJSON` is `apijson.MarshalRoot(r)`; no params field is tagged nullable in L | `L card.go:1181-1329@008aeaf` |
| String enum: doc, `type T string`, constants in member order, `IsKnown()` with one `case` | `O reportproblemwithstop.go:73-90@f279718`; declared: `L authrulev2.go:4566-4585@008aeaf` |
| Inline enum and union names: `<Owner><Property>`, a union ending `Union` | `O reportproblemwithstop.go:74@f279718`; `L card.go:971@008aeaf` |
| Response union: description, blank line, "Union satisfied by [A], [B] or [C]."; exported marker `Implements<Union>()`; `init()` with `apijson.RegisterUnion(..., "", ...)`, one `UnionVariant` per variant | `L card.go:967-988@008aeaf`; `L authrulev2.go:4515-4545@008aeaf` |
| A model variant's marker after its own methods | `L card.go:913@008aeaf` |
| `shared.UnionString`/`UnionInt`/`UnionFloat` (`gjson.String`, `gjson.Number`) and `UnionBool` (`gjson.True` and `gjson.False`) | `L shared/union.go:14-28@008aeaf`; `K shared/union.go:14@4b86a0d`, `K recipientpreference.go:140-147@4b86a0d` |
| Params form of a declared union: "Satisfied by [A], [B]." and `…UnionParam`, no registration; used as `param.Field[XUnionParam]` | `L authrulev2.go:4554-4560, 1186@008aeaf` |
| Params form of a declared object model, `<Model>Param`: the params struct's shape, under the model's description; after the model's response declarations when it has them, else alone with its inline enums (named for the model) after it; used as `param.Field[XParam]` | `L authrulev2.go:238, 444-457@008aeaf`; `L accountholder.go:679-698, 701-840, 2950@008aeaf` |
| `format:"uuid"` keeps a `string`; `format:"date-time"` is a `time.Time`; the tag follows `json` and `api` | `L account.go:129-131@008aeaf`; `L card.go:1203@008aeaf`; `L authrulev2backtest.go:206@008aeaf` |

*Fix, 2026-11-13 (task 454 review, I1).* Row 1's order, "required fields first, then optional, each in wire-name
order", is contradicted by L `account.go:129-137` (and its metadata at `:196-200`), where `token` leads the required
fields although `created` sorts first, and by O `route.go:95-97`, where `id` leads `agencyId`. The order written is:
required fields, then optional; in each group `id` and `token` first, then the rest in wire-name order. With those two
set aside, every response struct's groups in L and O are in wire-name order; params groups lead with `token` too
(L `hold.go:305-307`). Whether this is a rule of the two names or the specs' own order is **UNCONFIRMED**, as is which
leads when a struct has both.

**Still refused, UNCONFIRMED beyond the lines above.** A model of the `shared` package (`shared.CarrierParam`,
L `card.go:1215`), since no `shared/shared.go` is written yet (*dated 2026-11-22, task 451: v2 now writes `shared/shared.go`, [part 7](go-output-observed-v1-7.md); v1 still refuses it; dated 2026-12-05, task 636 B3-v1: v1 writes `shared/shared.go` for a shared response object, [part 15](go-output-observed-v1-15.md), but still refuses a shared params form such as `shared.CarrierParam`*); the formats `date`, `uri` and `byte`; and lists of
formatted items (`[]string` with `format:"uuid"`). *Dated 2026-12-04, task 636:* v1 now writes `date` (and the
numeric formats `int64`, `int32`, `double`, `float`), and maps; `uri`, `byte` and formatted list items stay refused
([part 11](go-output-observed-v1-11.md)).

**Refused, UNCONFIRMED rule.**
- **Unions of objects only.** L writes them as a flattened struct holding a private `union` field, with `AsUnion()`
  and an unexported marker (`L card.go:990-1043@008aeaf`). The rule choosing between that and the plain interface is
  not shown, so only the interface form with a primitive variant is written. That form needs an exported marker,
  because `shared.Union*` lives in another package.
- **Inline unions in a method's params.** L names them `…ParamsBodyUnion` or `…ParamsParametersUnion`, with an
  unexported marker on a flattened params struct (`L authrulev2.go:10597-10611@008aeaf`).

**Unconfirmed orders.**
- The `shared` type order (`UnionString`, `UnionBool`, `UnionInt`, `UnionFloat`) keeps K's order and L's. No pin has
  both a bool and a number.
- The markers follow the SDK model's order, with a union model's params form first, as K and L list it
  (`K shared/union.go:7-8`, `L shared/union.go:16-17`).

## The v1 services and client (task 455)

M5 task 455 writes the v1 services and the v1 client, in O's vintage (the v1 vintage reproduced), which L shares:

| Shape | Evidence |
|---|---|
| Service: the doc paragraph, `type XService struct { Options []option.RequestOption }`, and `NewXService(opts...)` returning `(r *XService)` through `r = &XService{}` and `r.Options = opts` | `O agency.go:18-35@f279718`; `L card.go:28-48@008aeaf` (less its sub-services) |
| Method: `opts = slices.Concat(r.Options, opts)`; an empty path argument refused with "missing required <wire name> parameter"; the path relative to the base URL through `fmt.Sprintf`; `requestconfig.ExecuteNewRequest`; `return res, err` | `O agency.go:38-47@f279718`; `L card.go:64-73@008aeaf` |
| A method with body fields takes `body <Prefix><Method>Params` | `L card.go:80@008aeaf` |
| A method with no response prepends an `Accept` header of any type and returns only `err` | `L authrulev2.go:106-116@008aeaf` |
| Result types: a response object model (`*Card`), a list of them (`*[]Message`), a string (`*string`) | `L card.go:64@008aeaf`; `K messagebatch.go:41@4b86a0d`; `K audience.go:38@4b86a0d` |
| `Client` holds `*XService` fields; `NewClient` returns `(r *Client)` through `r = &Client{Options: opts}`; the rest of `client.go` is v2's text | `O client.go:19-108, 115-182@f279718`; `K client.go:17-64@4b86a0d` |
| A bound bearer option sets `authorization` to `Bearer <key>` | `K option/requestoption.go:269-274@4b86a0d` |

*Fix, 2026-11-13 (task 455).* Part 1's "Idiom" row gave `opts = append(r.Options[:], opts...)` with a bare `return`
as the v1 form. That is K's alone (`K audience.go:38-47@4b86a0d`). O and L, the vintage reproduced, merge with
`slices.Concat` and return `res, err` (`O agency.go:39-46`, `L card.go:65-72`), as v2 does. K's form is a vintage
difference and is not written.

**Not written, by evidence.** O documents each method with its operation's description (`O agency.go:37@f279718`);
the SDK model carries no operation description, so no method doc is written. No pin shows another primitive, an enum
or a union as a whole response, so v1 refuses those responses.

**Each side drops what it never carries** (UNCONFIRMED: no pinned spec shows either marker). A response struct leaves
out write-only properties and a params form read-only ones, as F19 marks them; a property or body field Go skips
(`x-stainless-skip`) is left out on both surfaces.

## Related

- [Go output observed (v1)](go-output-observed-v1.md), [part 2](go-output-observed-v1-2.md),
  [part 3](go-output-observed-v1-3.md) and [part 5](go-output-observed-v1-5.md) (the v2 responses).
- [F23](../02-spec/f23-go.md) and the [M5 Go plan](../07-implementation/phase-2/m5-go-plan-v1.md) (task 454).
