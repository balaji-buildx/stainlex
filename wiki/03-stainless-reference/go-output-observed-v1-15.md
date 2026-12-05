---
title: Go output observed in public Stainless SDKs (v1, part 15)
sources:
  - https://github.com/OneBusAway/go-sdk/tree/f279718
  - https://github.com/lithic-com/lithic-go/tree/008aeaf
  - https://github.com/knocklabs/knock-go/tree/4b86a0d
retrieved: 2026-12-05
---

# Go output observed (v1, part 15): OneBusAway's v1 responses

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[14](go-output-observed-v1-14.md). The keys O (OneBusAway go-sdk), L (lithic-go), K (knock-go), the citation form and
the provenance rule of part 1 apply. Everything is paraphrased, and nothing from the repositories was executed. The
sources were read in stainlex's pinned reference cache (`test/reference/.cache`).

Task 636 B3-v1 (M7 fix round 1) writes, on the v1 surface, what OneBusAway's 28 responses need, in three steps: the
v1 `shared` package, v1 inline objects, and a method response that composes a declared model by `allOf`.

## 1. The v1 `shared` package

### What the pins show

| Shape | Citation |
|---|---|
| The config's `$shared` models (`references`, `response_wrapper`) are written in `shared/shared.go`, package `shared`, whose only import is `internal/apijson` | O shared/shared.go:3-7@f279718 |
| Each is a v1 response struct: fields, the `xxxJSON` metadata struct, `UnmarshalJSON` and `RawJSON`, as in a resource file; the models follow in name order (`References`, then `ResponseWrapper`) | O shared/shared.go:9-36, 513-537@f279718 |
| No param embed aliases (`paramObj`, `paramUnion`): those are v2's | O shared/shared.go@f279718 |
| `aliases.go` declares `type Error = apierror.Error`, then one alias per exported type of the file, in file order, each under "This is an alias to an internal type." | O aliases.go:10-61@f279718 |
| A root file names a shared model `shared.<Name>`, and imports the package: `res *shared.ResponseWrapper` | O reportproblemwithstop.go:17, 40@f279718 |
| L's shared package also holds string enums, whose constants are aliased under "This is an alias to an internal value.", and params forms (`AddressParam`) | L shared/shared.go:13, 69@008aeaf; L aliases.go:12-27@008aeaf |

### What is written, and its basis
- On v1, a `$shared` model that is an object used only in responses is written in `shared/shared.go` by the v1
  resource file writer, in name order (the v2 rule, [part 7](go-output-observed-v1-7.md)), with `apijson` the only
  import, and aliased in `aliases.go` by the v2 alias rule. A root file's reference is `shared.<Name>`, and the file
  imports `shared` when it holds one (the v2 rule, now shared by both surfaces).
- **Refused on v1** (*dated 2026-12-05*): any other `$shared` model (an enum, a union, a model with a params form):
  L shows them, but their alias forms and the params forms' qualification are not written yet; and, as on v2, a
  shared model that uses a model of a resource.

## Related
- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [14](go-output-observed-v1-14.md).
