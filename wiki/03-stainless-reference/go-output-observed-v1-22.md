---
title: Go output observed in public Stainless SDKs (v1, part 22)
sources:
  - https://github.com/knocklabs/knock-go/tree/4b86a0d68f0ac65c1b1ccca2cca5b4893ee572ac
  - https://github.com/OneBusAway/go-sdk/tree/f279718bf2808d8b49ca2d25869fc4aa97094c5a
retrieved: 2026-12-06
---

# Go output observed (v1, part 22): a correction to UNCONFIRMED item 13

**Stainlex** is the open-source SDK generator with the full functionality of Stainless. This is a dated note that
corrects item 13 of [Go output observed](go-output-observed-v1.md), kept on its own page because that page is at its
400-line budget. The original item is left as written.

## Note, 2026-12-06 (M5b task 471)

Item 13 recorded, from a raw diff of 2026-11-10, that K's and O's root `field.go` differ and so "only `internal/param`
is shown identical". That diff was taken before normalising the module path and the root package name, which differ
between SDKs. [Part 3](go-output-observed-v1-3.md), "The fixed-runtime re-diff" (2026-11-13), normalises both and
re-diffs:
- **K and O `field.go` are identical once normalised:** 0 lines, and L against O is 0 lines too. So are
  `internal/param/field.go`, `internal/apijson/{field,port,registry}.go`, `internal/apiform/form.go` and
  `internal/apiquery/query.go`.
- **The other codecs still differ between K and O** (`apiform/{encoder,tag}.go` 4 and 28 lines, `apijson/{encoder,tag}.go`
  20 and 28, `apijson/decoder.go` 6, `apiquery/{encoder,tag}.go` 21 and 6, `testutil` 4). Part 3 opens each: three
  refactors and two behaviour changes, a vintage change that A and H share.
- **L, an independent SDK of O's vintage, equals O in every v1 runtime file but `internal/apijson/decoder.go`** (8
  lines, the strict-mode guard). So O's v1 runtime is admitted by identity under clause (a) of the
  [M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.2, and the question item 13 left open is answered.
  The M5 design's index entry records the same: K and O `field.go` identical once normalised.
- **Task 453 wrote the v1 runtime to O on that basis** (part 3, "The v1 runtime's evidence"; [F23](../02-spec/f23-go.md)).
