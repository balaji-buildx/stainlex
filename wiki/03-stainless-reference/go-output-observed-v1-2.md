---
title: Go output observed in public Stainless SDKs (v1, continued)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897f39b16acbdbbfe1d72bfcd15a467719c8
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704eaf3b37a240e52bd22a46096637c6e2d7
retrieved: 2026-11-12
---

# Go output observed (v1, continued)

This page continues [Go output observed (v1)](go-output-observed-v1.md). That page holds the sources (keys A, H, K and
O), the citation form, the provenance rule and the main UNCONFIRMED list, and the same conventions apply here. This
page records which reference files the Go walking skeleton ships (M4 task 326), and on what evidence. M5b's evidence
tasks clear or replace each UNCONFIRMED entry ([ON-25](../06-decisions/overnight-decisions-2026-11-10.md)).

## Update, 2026-11-12: the skeleton's runtime and its evidence

**Method.**
- Each file under `packages/targets/go/runtime/` is H's file at `8dd4897` with two placeholders put in: H's module
  path and the root package name.
- For each file, the module path and package name were normalised, then H was diffed against A at `80df704`. The
  counts below are changed lines.
- A file is admitted in one of two ways:
  - **by banner**, when it opens with the generated-file line;
  - **by identity**, when it is a fixed runtime file identical in H and A.
- The rest are admitted by neither, and stay **UNCONFIRMED**. A bannered file proves its own generated shape, but a
  line H has and A lacks has no recorded bot-codegen commit (no `git log -S` was run; the caches hold no `.git`). Each
  such line is UNCONFIRMED too.

**Admitted by identity (0 lines differ between H and A).**
- `field.go`
- `internal/apiform/{form,richparam,tag}.go`
- `internal/apijson/{enum,field,port,subfield,tag,union}.go`
- `internal/apiquery/{query,richparam,tag}.go`
- `internal/encoding/json/{decode,fold,scanner,tables,tags}.go`, `sentinel/null.go`, `shims/shims.go`
- `packages/param/{null,option,param}.go`
- `packages/respjson/respjson.go`

**Admitted by neither: UNCONFIRMED (11 files).** All are H's newer vintage. Each Go Authors header is kept.

| File | H vs A | What differs |
|---|---|---|
| `internal/apiform/encoder.go` | 4 | the `typ` field rename |
| `internal/apijson/encoder.go` | 4 | the `typ` field rename |
| `internal/apijson/decoder.go` | 21 | the `typ` rename; A also has a custom-decoder registry |
| `internal/apijson/registry.go` | 8 | A's `RegisterCustomDecoder` |
| `internal/apiquery/encoder.go` | 4 | the `typ` field rename |
| `internal/encoding/json/encode.go` | 21 | H's `EDIT(begin)` skip-compaction option |
| `internal/encoding/json/indent.go` | 17 | the same option |
| `internal/encoding/json/stream.go` | 53 | H comments out `RawMessage` |
| `internal/encoding/json/time.go` | 2 | the same option |
| `internal/encoding/json/opt.go` | H only | H's `EDIT` addition |
| `packages/param/encoder.go` | 4 | the skip-compaction calls |

**Bannered, with H-only lines that are UNCONFIRMED.**
- `option/middleware.go` (46): H redacts sensitive headers in the debug log, and A does not
  (H:option/middleware.go:11-79@8dd4897).
- `option/requestoption.go` (16): A's lines are A's own auth and timeout options. The skeleton takes H's generic
  functions and writes the environment and option functions itself.
- `internal/requestconfig/requestconfig.go` (6): A adds `anthropic-version`, `AuthToken` and `RequestID`. The skeleton
  takes H's template and fills its option fields.
- `internal/apierror/apierror.go` (9): A adds `RequestID`, an A hand edit (part 1, "Hand edits").

**Bannered, wholly admitted.**
- `client.go`
- `internal/version.go`
- `aliases.go`
- `default_http_client.go` (H:default_http_client.go:1@8dd4897).

The last carries the generated banner in H, and in O at v1.16.0. That corrects the earlier reading of it as
bannerless ([F23](../02-spec/f23-go.md), item 4). `WithHTTPClient(defaultHTTPClient())` is H's first client default
(H:client.go:35@8dd4897). A's older `client.go` lacks it, which is a vintage difference.

**The vendored licence.** `internal/encoding/json/LICENSE` is Go's own licence text, copied unchanged from the Go
1.27.3 install, because the fork's files point at a `LICENSE` that H does not ship. This settles part 1's
UNCONFIRMED item 12 for the skeleton only. Whether Stainless ships the text is still unobserved.

**Count correction.** ON-25 says the skeleton ships ten UNCONFIRMED runtime files. By this table there are eleven.
The decision's wording is unchanged.
