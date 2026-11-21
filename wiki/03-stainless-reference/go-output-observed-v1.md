---
title: Go output observed in public Stainless SDKs (v1)
sources:
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704eaf3b37a240e52bd22a46096637c6e2d7
  - https://github.com/kernel/hypeman-go/tree/8dd4897f39b16acbdbbfe1d72bfcd15a467719c8
  - https://github.com/knocklabs/knock-go/tree/4b86a0d68f0ac65c1b1ccca2cca5b4893ee572ac
  - https://github.com/OneBusAway/go-sdk/tree/f279718bf2808d8b49ca2d25869fc4aa97094c5a
retrieved: 2026-11-10
---

# Go output observed in public Stainless SDKs (v1)

Stainlex is an open-source SDK generator with the full functionality of Stainless that reads an unchanged
`stainless.yml`. This page records the Go shapes seen in four public Stainless-generated SDKs, so the Go target
([F23](../02-spec/f23-go.md)) can match them. It covers **both generated surfaces**: the older `param.Field[T]`
one (called "v1" here) and the newer `param.Opt[T]` one ("v2"). Everything is paraphrased: it describes the
generated code and does not copy it. The page is versioned (`-v1`); a later recon adds a `-v2`, never an overwrite.

Source recon: `.superpowers/sdd/m4-recon/r7-go-observed.md`. Nothing from these repositories was executed.

## Sources

Citations are `path:line@sha7`. A line number is the line in the clone at that SHA. Anything not read directly is
UNCONFIRMED.

| Tag | SDK, ref | Version | Surface | Licence |
|---|---|---|---|---|
| A | `anthropics/anthropic-sdk-go` at `80df704` | v1.31.0 | v2 | MIT |
| H | `kernel/hypeman-go` at `8dd4897` | v0.21.0 | v2 | Apache-2.0 |
| K | `knocklabs/knock-go` at `4b86a0d` | v1.5.0 | v1 | Apache-2.0 |
| O | `OneBusAway/go-sdk` at `f279718` | v1.16.0 | v1 | Apache-2.0 |

**Baselines.** H is the cleanest v2 sample: its generated files carry almost no hand edits, and its
`internal/requestconfig` is the generic v2 template. K and O are the v1 samples, but they are different generator
vintages (see [Vintages](#vintages-knock-go-against-onebusaway)). A carries many hand edits and is not pure
generator output.

## Provenance of a file

This page applies the Go rule of the [M4 design](../07-implementation/phase-2/m4-design-v1.md) (§3.4): a Go file
counts as Stainless evidence when it carries the generated-file banner, or when it belongs to the fixed runtime
set below and is identical across two independent SDKs of the same vintage.

- **Banner.** The first line is a "File generated from our OpenAPI spec by Stainless" comment, naming
  `CONTRIBUTING.md`. It is on every root resource file, every `*_test.go`, `client.go`, `option/*.go`,
  `internal/requestconfig/requestconfig.go`, `internal/version.go`, `internal/apierror`, `packages/pagination` and
  `shared/*`.
- **Commit author is not evidence.** HEAD of A and K is `stainless-app[bot]` "release: X"; HEAD of H and O is a
  human merge of a release PR.
- **Generator-immune directories.** K's `CONTRIBUTING.md` says the generator never modifies `lib/` or `examples/`
  (K:CONTRIBUTING.md@4b86a0d). `lib/` holds only `.keep` in A and K. H's `lib/` is hand-written by humans after an
  initial bot commit (H:lib/cp.go@8dd4897), so it is not evidence.

### The fixed runtime set

These directories and files have **no banner** but are static copies of a Stainless template. They are the bulk of
the behavioural surface, and a stainlex Go target must emit them verbatim or reimplement them.

| Files | Surface | Notes |
|---|---|---|
| `field.go` | both | v1 `F/Null/Raw` helpers; v2 `String/Int/Bool/Float/Time` returning `param.Opt`. H's `field.go` differs from A's only in package name and import path (diffed 2026-11-10) |
| `internal/apijson/*`, `internal/apiquery/*`, `internal/apiform/*` | both | JSON, query and multipart codecs |
| `internal/testutil/*` | both | `CheckTestServer` and friends |
| `internal/param/field.go` | v1 | holds `Field[T]` |
| `internal/encoding/json/*` (with `sentinel`, `shims`) | v2 | vendored fork of Go 1.24 `encoding/json` |
| `internal/paramutil/*` | v2 | |
| `packages/param`, `respjson`, `ssestream` | v2 | `jsonl` is in A only |
| `internal/requestconfig/requestconfig_test.go` | both | ships as template |

#### Licence of the vendored `encoding/json` fork

- **What it is.** About 4.4k lines in H (4435 in the top-level files, 4685 with `sentinel/` and `shims/`; `decode.go`, `encode.go`, `fold.go`, `indent.go`, `opt.go`, `scanner.go`,
  `stream.go`, `tables.go`, `tags.go`, `time.go`, plus `sentinel/` and `shims/`). Its files open with a comment
  saying it is vendored from a Go 1.24.0 pre-release, and that alterations are found in the `shims` package and in
  comments marked `SHIM()` (H:internal/encoding/json/decode.go:1-3@8dd4897). Edits to the Go files themselves are
  fenced with `// EDIT(begin)` (H:internal/encoding/json/opt.go@8dd4897, which adds a skip-compaction option).
- **Licence.** Each Go source file keeps the original header "Copyright <year> The Go Authors. All rights
  reserved", under a BSD-style licence that points at a `LICENSE` file (years seen: 2010, 2011, 2013, 2016;
  H:internal/encoding/json/decode.go:4-6@8dd4897).
- **No licence file travels with the fork.** The directory holds no `LICENSE`. The repository root `LICENSE` is
  Apache-2.0 (H, K, O) or MIT (A), and is about the SDK, not the fork. The fork's licence is therefore carried only
  by the per-file headers.
- **Consequence for F23.** If stainlex ships the fork in generated SDKs, it must keep the per-file Go Authors
  headers, and should also ship Go's licence text beside it. Go's own `LICENSE` text is not in the clones, so it is
  not quoted here, and the licence name beyond "BSD-style" is UNCONFIRMED from these sources.

### Hand edits inside generated-looking files (A)

A must not be copied as generator output. Observed hand edits: a `// necessary custom code modification` on
`ContentBlockUnion.Input json.RawMessage` (A:message.go:1457@80df704); `NewTextBlock`-style constructors
(A:message.go:1756-1910@80df704); `init()` decoders that accept a bare string for `[]ContentBlockParamUnion`
(A:message.go:2706-2732@80df704); `CalculateNonStreamingTimeout` (A:client.go:132-141@80df704); a `RequestID` on
`apierror.Error` (the only difference from H); the `anthropic-version` header (A:requestconfig.go:168@80df704); a
custom README; and the packages `bedrock/`, `vertex/`, `aws/`, `toolrunner/` and files `messageutil.go` and
`schemautil.go`. The `jsonl` package is A-only and not confirmed as generated.

## What decides v1 against v2

- **No version key.** No `.stats.yml` or README carries an `edition` or `go_edition` key, and the `X-Stainless-*`
  headers are identical across editions. The only signal is the shape of the output.
- **The module path has no `/vN`.** None of the four has one, including A at v1.31.0 (A:go.mod:1@80df704). A is the
  v2 surface at module version v1.31.0. Its changelog calls the move "migrate to v2" and puts it at 0.2.0-beta.1
  (A:CHANGELOG.md:727@80df704).

| Aspect | v1 (K, O) | v2 (A, H) |
|---|---|---|
| Optional field | `param.Field[T]` from the private `internal/param` | `param.Opt[T]` from the public `packages/param` |
| Required field | `param.Field[T]` too | bare `T`, tag `api:"required"` |
| Omission | `Field.Present` | `json:",omitzero"`, using Go 1.24 semantics through the vendored `encoding/json` |
| Response metadata | `apijson.Field` (`IsNull`, `IsMissing`, `IsInvalid`, `Raw`) in a lower-case `xxxJSON` struct | `respjson.Field` (`Valid`, `Raw`) in an anonymous `JSON struct{...}` |
| Response unions | Go interface, `AsUnion()`, unexported `implementsX()` | one flattened struct, `AsAny()`, `AsVariant()` |
| Request unions | interface `XUnionParam` with an `ImplementsXUnionParam()` marker | struct of `Of*` pointer fields with `Get*()` getters |
| Services in `Client` | `*XService` pointers; `NewClient` returns `*Client` | `XService` values; `NewClient` returns `Client` |
| Constants | plain string constants | typed constants in `shared/constant` (`constant.Text`) |
| `IsKnown()` on enums | present | absent |
| `URLQuery()` | returns `(url.Values)` | returns `(url.Values, error)` |
| Mock server | Prism (K), Steady (O) | Steady (A, H) |
| Idiom | `opts = append(r.Options[:], opts...)` then bare `return` (K only: O and L write v2's form; *fix, 2026-11-13*, [part 4](go-output-observed-v1-4.md#the-v1-services-and-client-task-455)) | `opts = slices.Concat(r.Options, opts)` then `return res, err` |

## Vintages: knock-go against OneBusAway

v1 is not one frozen shape. K (v1.5.0) and O (v1.16.0) differ, and the differences below come from diffing
`internal/requestconfig/requestconfig.go` and the root files. Whether each is generator vintage or per-SDK config is
UNCONFIRMED (item 8). A parity fixture must pin the vintage it was derived from.

| Aspect | K (older) | O (newer) |
|---|---|---|
| HTTP client | `http.DefaultClient` | `default_http_client.go` (also in H) |
| `option/middleware.go` | none | present (also in A, H) |
| `<PREFIX>_CUSTOM_HEADERS` env | none | present (also in H) |
| Body encoding | `json.Marshal` | `json.NewEncoder(...).SetEscapeHTML(true)` (O:internal/requestconfig/requestconfig.go:144@f279718) |
| Query attach | `u + "?" + params` | merges into an existing `RawQuery` |
| `Retry-After` | honoured only in [0, 1 minute) (K:requestconfig.go:363@4b86a0d), `time.Sleep` | any value, floored at 0 (O:requestconfig.go:369-370@f279718), context-aware sleep, body closed before the retry |
| `.stats.yml` | endpoints, spec URL, spec hash, config hash | `configured_endpoints` only (O:.stats.yml@f279718) |
| `release-please` schema | `stainless-api/release-please` | `googleapis/release-please` |
| `go` directive | 1.21 | 1.22 |
| Mock server | Prism | Steady |
| Package base-URL var | `KNOCK_BASE_URL` | `ONEBUSAWAY_SDK_BASE_URL` (the SDK name, not the package name; O:client.go:56@f279718) |

## Repository layout

- **Root, all four.** `client.go`, `field.go`, `aliases.go`, `api.md`, one `<resource>.go` and `<resource>_test.go`
  per resource, `usage_test.go`, `client_test.go`, `go.mod`, `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`,
  `SECURITY.md`, `LICENSE`, `Brewfile`, `.stats.yml`, `.release-please-manifest.json`, `release-please-config.json`,
  `.devcontainer/`, `.github/`, `.gitignore`.
- **Resource file names** are the lowercase concatenation of the resource path (`betamessagebatch.go`,
  `instancesnapshotschedule.go`, `tenantbulk.go`). A sub-resource has its own file and its own `XService`.
- **`aliases.go`.** v2 declares private aliases `paramUnion = param.APIUnion` and `paramObj = param.APIObject`, for
  embedding, then `type Error = apierror.Error` and aliases to `shared` types (A:aliases.go:1-30@80df704). v1 holds
  only `type Error = apierror.Error`.
- **`shared`.** K has a root `shared.go` and `shared/union.go`. A and H have `shared/shared.go` and
  `shared/constant/constants.go` (H's constants file exists and differs from A's by content, as the API types
  differ).
- **`option/`.** `requestoption.go` everywhere; `middleware.go` in A, H and O. Where K's middleware type lives is
  UNCONFIRMED.
- **`internal/`.** v2 (A, H): `apierror apiform apijson apiquery encoding/json paramutil requestconfig testutil`
  and `version.go`. v1 (K, O): `apierror apiform apijson apiquery param requestconfig testutil` and `version.go`.
- **`packages/`.** v2: `param`, `respjson`, `ssestream`, and `pagination` when the spec paginates (A; H has none).
  v1: `pagination` only (K); O has no `packages/` directory.
- **`scripts/`.** `bootstrap`, `format`, `lint`, `test`, `mock` (A, K, O) and `utils/upload-artifact.sh` (A, H, O).
  `lint` is `go build ./...`; `format` is `gofmt -s -w .`; no golangci-lint appears in any script or Brewfile. K's
  `CONTRIBUTING.md` mentions a `./scripts/build` that does not exist.
- **Module and dependencies.** Module `github.com/<org>/<repo>` with no `/vN`. All four depend on `tidwall/gjson`
  and `sjson` (gjson 1.14.4 in K and O, 1.18.0 in A and H; sjson 1.2.5). The `go` directive is 1.21 (K), 1.22 (O),
  1.23.0 with a toolchain line (A) and 1.24.0 (H).
- **Release config.** `release-please-config.json` is identical in all four apart from `$schema`: `v` in the tag, no
  component in the tag, prerelease versioning, `bump-minor-pre-major` true, PR title `release: ${version}`. The tail
  of `changelog-sections` is UNCONFIRMED. The manifest is `{".": "<version>"}`.
- **CI.** `ci.yml` has `build` (only on `stainless-sdks/*` repos, which uploads a tarball), `lint` and `test`. It uses
  `actions/setup-go` with `go-version-file: ./go.mod` and no matrix. The newer template pins actions by SHA. The
  extra workflows in A, H and O are probably customer-added (stlc-* in O are the exception, a sync with a Stainless
  staging branch); this is UNCONFIRMED. The `build` job's hosted upload is a hosted piece stainlex does not emit (P8).

## Client

- **Constructor.** `NewClient(opts ...option.RequestOption)` returns `*Client` (v1; K:client.go:51@4b86a0d) or
  `Client` (v2; A:client.go:50@80df704). `Client` holds `Options` then one field per resource. `NewClient` prepends
  `DefaultClientOptions()` to the caller's options and passes the merged list to every `NewXService`.
- **`DefaultClientOptions()`.** Order: `WithEnvironmentProduction()`, `<PREFIX>_BASE_URL`, then the auth env vars,
  all through `os.LookupEnv` (K:client.go:36-47@4b86a0d). The newer template (H, O) also puts
  `WithHTTPClient(defaultHTTPClient())` first and reads `<PREFIX>_CUSTOM_HEADERS`, newline-separated `Name: value`
  pairs (H:client.go:34-52@8dd4897).
- **Environment.** `WithEnvironmentProduction()` sets a default base URL used only when `BaseURL` is unset
  (K:option/requestoption.go:261-265@4b86a0d). H's "production" is `http://localhost:8080/`, the spec's server.
- **Auth.** Bearer is `WithHeader("authorization", "Bearer "+v)` (K, H). A uses an `X-Api-Key` header and a separate
  bearer option. O sends the key as the `key` query parameter and rejects an empty string.
- **Generic options, identical in all four.** `WithBaseURL` (adds a trailing slash to a non-empty path),
  `WithHTTPClient` (an interface with `Do`), `WithMiddleware`, `WithMaxRetries` (panics below zero),
  `WithHeader/HeaderAdd/HeaderDel`, `WithQuery/QueryAdd/QueryDel`, `WithJSONSet/JSONDel` (through `sjson`),
  `WithResponseBodyInto`, `WithResponseInto`, `WithRequestBody(contentType, body)`, `WithRequestTimeout`.
  `Client` has `Execute/Get/Post/Put/Patch/Delete(ctx, path, params, res, opts...)`.
- **Default headers.** `User-Agent: <SdkName>/Go <version>` (K "Knock/Go", H "Hypeman/Go", A "Anthropic/Go", O
  "OnebusawaySDK/Go"); `Accept: application/json`; `X-Stainless-Retry-Count: 0`, rewritten per attempt unless the
  caller set it; `X-Stainless-Timeout`, deleted when no timeout is set. The platform headers are `Lang: go`,
  `Package-Version`, `OS`, `Arch`, `Runtime: go` and `Runtime-Version`.
- **OS header defect.** The OS switch compares against `"window"`, not `"windows"`, so Windows reports
  `Other:windows` (A:internal/requestconfig/requestconfig.go:35-50@80df704). A parity fixture should record it
  as observed behaviour, and F23 decides whether to copy it.
- **Timeout.** No default request timeout; the README says requests do not time out and tells callers to use a
  context (K:README.md:226-228@4b86a0d). `WithRequestTimeout` applies per attempt, and only if earlier than the context
  deadline. The newer template (H, O) installs a client that clones `http.DefaultTransport` and sets a 10-minute
  `ResponseHeaderTimeout`, but only when the default transport is a stdlib `*http.Transport`; a wrapped transport is
  kept unchanged (H:default_http_client.go:7-30@8dd4897).
- **Retries.** Default `MaxRetries` is 2 (K:requestconfig.go:162@4b86a0d). A request is not retried when its body
  cannot be replayed. It is retried on a transport error, on an `x-should-retry` of true, and on 408, 409, 429 and
  5xx; `x-should-retry` false stops it (A:requestconfig.go:247-270@80df704). Delay: `Retry-After-Ms`, then
  `Retry-After` (seconds or an HTTP date), else `0.5s * 2^n` capped at 8s, minus a random jitter of up to a quarter
  (A:requestconfig.go:364-376@80df704). The honouring cap differs by vintage (see the table above).

## Request parameters

### v1 (K)

- Every field is `param.Field[T]`, required or not. Tags are `json:"name"` or `json:"name,required"`, and
  `query:"name"`. `MarshalJSON` is `apijson.MarshalRoot(r)` (K:tenant.go:213-215@4b86a0d). The `required` tag only
  documents; null is sent with `Null[T]()`.
- `Field[T]` holds `Value`, `Null`, `Present` and `Raw` (K:internal/param/field.go@4b86a0d). `F(v)` sets `Present`;
  `Null[T]()` sets `Null` and `Present`; `Raw[T]`, given any value, overrides the value (K:field.go:13-35@4b86a0d). An
  interface-typed field needs explicit type arguments.
- `ExtraFields map[string]interface{}` with tag `json:"-,extras"`.
- Request unions are interfaces with a marker method; primitive variants come through `shared.UnionString`,
  `UnionBool`, `UnionInt` and `UnionFloat`.
- Naming: a shared model's param gets a `Param` suffix (`TenantRequestParam`); an endpoint body is
  `<Resource><Method>Params`; an inline child is `<Parent>Params<Prop>`; a nested shared model is
  `TenantRequestSettingsParam`.
- Path parameters are positional. An empty one returns `errors.New("missing required id parameter")` before the
  request (K:tenant.go:66-69@4b86a0d). A method with an unspecified 200 returns `(res *string, err error)`.

### v2 (A, H)

- Required primitive: bare `T` with `json:"x" api:"required"`. Optional primitive: `param.Opt[T]` with
  `json:"x,omitzero"`. Optional struct, map, slice or string enum: `json:"x,omitzero"`. The embedded `paramObj`
  comes last (H:volume.go:151-161@8dd4897). A required struct-valued field adds a doc line "The property X is
  required." or "The properties A, B are required." (H:instance.go:1485-1527@8dd4897).
- `MarshalJSON` goes through `param.MarshalObject(r, (*shadow)(&r))` with `type shadow T`; `UnmarshalJSON` goes
  through `apijson.UnmarshalRoot` (H:volume.go:163-169@8dd4897).
- Query-only fields are `query:"x,omitzero" json:"-"`; header fields are `header:"x,omitzero" json:"-"`, with the
  method adding `option.WithHeaderAdd` per element (A:model.go:307-309@80df704). `URLQuery()` returns an error too.
  A mixed query plus raw-body call sends an `io.Reader` through `option.WithRequestBody` (H:volume.go:60-110@8dd4897).
- `param.Opt[T comparable]` is a value plus a status (omitted, null, included). It has `NewOpt`, `Null[T]()`,
  `Valid()`, `Or(v)`, `String()`; the package also has `NullStruct[T]()`, `Override[T]` (taking any value), `SetJSON`,
  `IsOmitted`, `IsNull`, `SetExtraFields` and a `param.Omit` sentinel (A:packages/param/option.go:1-80@80df704).
  Nullable: a primitive uses `Opt[T]` plus `param.Null[T]()`; a struct uses `NullStruct[T]()`; map and slice nulls
  are named in a doc comment only.
- Request unions are a struct of `Of<Variant> *T` fields tagged `json:",omitzero,inline"`, with `paramUnion`
  embedded. `MarshalJSON` goes through `param.MarshalUnion`. `Get<Prop>() *T` getters read through the variants
  (A:message.go:1950-2090@80df704). Constructors `<Union>ParamOf<Variant>(args...)` use generics for union-typed
  required arguments (A:message.go:2797-2803@80df704).
- Constants: `Type constant.Text` with tags `json:"type" default:"text"`, and a comment saying the field can be
  elided and marshals its zero value as `"text"` (A:message.go:5360-5368@80df704). Each type has `Default()` and a
  `MarshalJSON` that fills the default when empty, and there is `ValueOf[T]()`
  (A:shared/constant/constants.go:20-40@80df704).
- Multipart: `MarshalMultipart()` builds a `multipart.Writer` and calls `apiform.MarshalRoot`. A delete with no body
  returns only `error` and sets `Accept: */*` (H:volume.go:62-72@8dd4897).
- Method names: `New`, `Get`, `List`, `Update`, `Delete`, then custom ones (config `retrieve` gives `Get`: O
  agency.go:37-38@f279718, H device.go:50@8dd4897; *added 2026-11-14*, task 455); a streaming method is
  `<Method>Streaming`; a paged one has `ListAutoPaging`. Whether the `remove_params_suffix` setting is supported by
  the Go target is UNCONFIRMED: no instance appears.

## Responses

### v1 (K)

- A value-typed struct with tags `json:"id,required"`, `json:"name,nullable"`, and untagged optional fields, an
  optional `ExtraFields`, and `JSON <lcType>JSON` with `json:"-"`. The companion `tenantJSON` holds one
  `apijson.Field` per property, a `raw` string and `ExtraFields`; `UnmarshalJSON` is `apijson.UnmarshalRoot`
  (K:tenant.go:121-148@4b86a0d). `IsNull()` is true for null **or** missing; `IsMissing()` and `IsInvalid()` tell
  them apart (K:internal/apijson/field.go:7-24@4b86a0d).
- Unions: a struct embeds a private `union XUnion` and exposes `AsUnion()`, with the doc "Possible runtime types of
  the union are ...". Variants implement an unexported `implementsX()`. An `init()` registers
  `apijson.RegisterUnion(reflect.TypeOf((*XUnion)(nil)).Elem(), "<discriminator or empty>", apijson.UnionVariant{...})`
  (K:message.go:562-575, 835-880@4b86a0d).
- Enums: `type MessageStatus string`, a const block, and an `IsKnown()` switch (K:message.go:459-477@4b86a0d).

### v2 (A, H)

- Fields tagged `json:"x" api:"required"` or `api:"nullable"`, then a trailing anonymous `JSON struct{...}` of
  `respjson.Field` per property, `ExtraFields` and `raw`, with the comment "JSON contains metadata for fields,
  check presence with [respjson.Field.Valid]." `RawJSON()` has a value receiver (H:volume.go:93-126@8dd4897).
  `respjson.Field.Valid()` is true above the invalid status; `Raw()` is empty when omitted.
- `ToParam()` on a response object turns it into a request param, with a warning that param-only fields are absent
  (H:ingress.go:139-150@8dd4897).
- Unions: one flattened `XUnion` struct holding every variant property ("This field is from variant [V]."), a
  `Type string` discriminator documented `Any of "text", ...`, `AsAny()` switching on the discriminator, `AsText()`
  re-unmarshalling the raw JSON, `RawJSON()` and `UnmarshalJSON`. A shared nested object becomes an implicit
  sub-union. Primitive variants are `OfString string` with tag `json:",inline"`. The registration is
  `apijson.RegisterUnion` with the discriminator key `"type"` and one `apijson.Discriminator[V]` per variant (A:message.go:1436-1640, 2735-2746@80df704).
  *Correction, 2026-11-14:* that is a params union; no response union is registered ([part 5](go-output-observed-v1-5.md#corrections-to-part-1)).
- Enums: the type and a const block, with **no** `IsKnown` (none of the H instance file's enums has one). The
  property doc ends `Any of "a", "b".` Enum types seen: `InstanceNewParamsHypervisor` with constants such as
  `InstanceNewParamsHypervisorCloudHypervisor` (H:instance.go:1570-1578@8dd4897).
- Timestamps are `time.Time` with a `format:"date-time"` tag (H:volume.go:100@8dd4897).
- A non-JSON content type decodes only into `*string`, `**string` or `*[]byte`, and is otherwise an error
  (A:requestconfig.go:530-552@80df704).

## Naming

- **Casing.** Exported PascalCase from snake_case: `created_at` gives `CreatedAt`, `size_gb` gives `SizeGB`,
  `icon_url` gives `IconURL`, `phone_number` gives `PhoneNumber`.
- **Initialisms observed upper-cased:** `ID`, `URL`, `API`, `HTTP`, `JSON`, `IP`, `GPU`, `CPU`, `SMS`, `PDF`,
  `HTML`, `GB`, `MCP`.
- **Observed NOT upper-cased:** `Tcp` (`HealthCheckTcp`), `Io` (`DiskIoBps`), `Ms` (`DurationMs`, `MsTeams`),
  `Uuid` (`MdevUuid`), `Json` (`JsonContent`). So the rule is a closed list and not "any acronym". The full list
  is UNCONFIRMED: it comes from a grep over the four repositories only.
- **Enum constants** are `<EnumTypeName><PascalValue>`. The separators `-_.:/ @` are dropped and the next letter is
  capitalised: `"message.delivery_attempted"` gives `MessageEventTypeMessageDeliveryAttempted`; `"image/jpeg"`
  gives `Base64ImageSourceMediaTypeImageJPEG`; digits stay, as in `ModelClaudeOpus4_6` for `"claude-opus-4-6"`
  (A:message.go:4040, 4051, 128-130@80df704). The value `"5m"` on `CacheControlEphemeralTTL` becomes
  `CacheControlEphemeralTTLTTL5m`, with the property name inserted; whether that is general is UNCONFIRMED
  (A:message.go:509-513@80df704).
- **Services.** `<Resource>Service` and `New<Resource>Service(opts...)`. `Options` comes first, then sub-services
  as exported fields named by sub-resource. Every service carries a doc paragraph saying it does not read the
  environment and must not be instantiated directly (K:tenant.go:27-40@4b86a0d; H:instance.go:32-51@8dd4897).
- **Nested and inline names.** A response child is `<Parent><Prop>`; an inline param is `<Parent>Params<Prop>`;
  a response union ends `Union`; a v1 request union ends `UnionParam`; a v2 request union ends `Union` or
  `UnionParam` and both are seen (`ContentBlockParamUnion`, `ToolChoiceUnionParam`). A method-specific response is
  `<Resource><Method>Response`.
- **Top-level structs** that embed `paramObj` always end in `Param` or `Params`.

## Query, multipart and path

- **Query settings.** `apiquery.QuerySettings{ArrayFormat, NestedFormat}` is set per params struct and is
  spec-driven, not one default: K brackets/brackets (33 uses), O repeat/brackets (17), A comma/brackets (7),
  H comma/brackets (12). Array formats: comma, repeat, indices, brackets; nested formats: brackets, dots
  (K:internal/apiquery/encoder.go:204-310@4b86a0d).
- **Path parameters.** Built with `fmt.Sprintf("v1/tenants/%s", id)`. No `url.PathEscape` appears in any root file
  (zero matches in all four). Whether escaping happens in the URL join is UNCONFIRMED.
- **Multipart.** Files are `io.Reader`. The default part filename is `anonymous_file` and the content type is
  `application/octet-stream`; a `Name()` or `ContentType()` method overrides them, and `File(...)` (v2) or
  `FileParam(...)` (v1) builds one (H:internal/apiform/encoder.go:378-379@8dd4897). Multipart JSON parts are sent as
  JSON.
- **Body selection** in `NewRequestConfig`: a `json.Marshaler`, then an `apiform.Marshaler`, then an
  `apiquery.Queryer`, then `[]byte`, then `io.Reader`, then a default JSON encode (K:requestconfig.go:95-145@4b86a0d).

## Pagination and streaming

- **Pages** live in `packages/pagination` and are named for the spec's pagination scheme (K `EntriesCursor[T]`,
  `ItemsCursor[T]`; A `Page[T]`, `TokenPage[T]`, `PageCursor[T]`). A page holds the data array, the page-info
  fields, `JSON`, and private `cfg` and `res`. `GetNextPage()` returns `nil, nil` at the end; `SetPageConfig(cfg,
  res)` is called by the list method (K:pagination.go:34-90@4b86a0d; A:pagination.go:21-93@80df704). The naming rule
  is spec-config driven and its rule is UNCONFIRMED.
- **Auto-pager.** `XAutoPager[T]` with `Next()`, `Current()`, `Err()`, `Index()`. A service's `ListAutoPaging` wraps
  `List`. An unpaginated list returns `*[]T` (H:volume.go:54@8dd4897).
- **SSE.** `ssestream.Stream[T]` with `Next`, `Current`, `Err`, `Close`; a `Decoder` interface; `RegisterDecoder` by
  content type; a default `text/event-stream` decoder (A:packages/ssestream/ssestream.go:15-195@80df704). A
  streaming method is `<Method>Streaming` and sets `option.WithJSONSet("stream", true)` in A. H streams `string`
  events. The v1 SDKs have no streaming, so the v1 shape is UNCONFIRMED.

## Errors

- **One type.** `apierror.Error` re-exported as `<pkg>.Error`, with `StatusCode`, `Request`, `Response` and a raw
  JSON holder, and methods `Error()`, `DumpRequest(bool)`, `DumpResponse(bool)`, `UnmarshalJSON`, `RawJSON`.
  `Error()` formats as method, URL, status and raw body.
- **Built** when the status is 400 or above; the body is read and re-attached, then decoded. A transport error is
  returned unwrapped (A:requestconfig.go:496-512@80df704).
- **No 409 type and no per-status error types** in any of the four. A's `shared.*Error` types are API body models,
  not exception types. 409 appears only in the retry list. Callers use `errors.As(err, &apierr)`.

## Tests, README and `api.md`

- **Tests.** One `Test<Resource><Method>[WithOptionalParams]` per endpoint, in package `<pkg>_test`, against a mock
  server at `http://localhost:4010` (override `TEST_API_BASE_URL`), guarded by `testutil.CheckTestServer` (skips on
  `SKIP_MOCK_TESTS`). On error they log `DumpRequest(true)` then fail. `client_test.go` has the retry-header, retry
  delay and context tests, using a closure transport (H:client_test.go:15-60@8dd4897). Param style: v1 `F(...)`, v2
  `String("x")` and struct literals.
- **Mock.** Prism (K: `@stainless-api/prism-cli@5.8.5`, run by `scripts/mock`; the `@stoplight/prism-cli@~5.3.2` in K's `scripts/test:46` is only a help-text hint naming a different package) or Steady (`@stdy/cli`, 0.20.2 in A, 0.22.1 in O, both from `scripts/mock`), reading the spec URL from
  `.stats.yml`. Steady is a hosted-vendor tool name; stainlex does not emit it (P8) and F23 decides the mock story.
- **README** (H, K, O template): sections Installation, Requirements, Usage, Request fields, (v2) Request unions,
  Response objects, (v2) Response Unions, RequestOptions, Pagination, Errors, Timeouts, File uploads, Retries, raw
  response data, custom requests, Middleware, Semantic versioning, Contributing. A's README is customised.
- **`api.md`** lists, per resource, Params Types, Response Types and Methods, each with a hyperlinked signature
  (H:api.md:1-50@8dd4897).

## UNCONFIRMED

Each item follows the D38 rule: stainlex does not guess it, and F23 either settles it from a new sample or labels it.

1. The full initialism list (only observed instances above).
2. Whether `remove_params_suffix` affects the Go target.
3. The v1 SSE streaming shape (K and O have none).
4. Path-parameter escaping beyond `fmt.Sprintf` (the URL join was not traced).
5. Whether the digit-leading enum rule (`...TTLTTL5m`) is general.
6. H's `shared/constant` contents against A's. (H's `field.go` is now confirmed as A's modulo package.)
7. The tail of `changelog-sections` in the release-please config.
8. Which K-against-O differences are generator vintage and which are per-SDK config.
9. Which of A's edits are Stainless "custom code" patches and which are hand edits (treated as hand edits).
10. The pagination type naming rule.
11. Where K's middleware type lives.
12. The licence name of the vendored `encoding/json` fork beyond "BSD-style", and the text to ship beside it.
13. Whether the v1 runtime files are admissible under the M4 design's §3.4 rule. The rule needs identity across two independent SDKs of the same vintage, and K and O are different vintages. Diffed K against O (2026-11-10): `internal/param` is identical; root `field.go`, `internal/apijson`, `apiquery`, `apiform` and `testutil` differ (70, 29, 40 and 4 changed lines in the last four). So only `internal/param` is shown identical, and the rest of the v1 runtime is not yet admissible.

## Related

- [Go output observed, continued](go-output-observed-v1-2.md): the skeleton's runtime files and their evidence (2026-11-12).
- [Go output observed, part 3](go-output-observed-v1-3.md): the M5b evidence and the design §5 verdicts (2026-11-13).
- [Go output observed, part 5](go-output-observed-v1-5.md) and [part 6](go-output-observed-v1-6.md): the v2 responses (2026-11-14) and params (2026-11-16). It corrects this page's v2 union registration and settles UNCONFIRMED item 6.
- [Go target](targets/go.md) and [F23](../02-spec/f23-go.md): the target's keys and the feature that builds this.
- [TypeScript output observed](typescript-output-observed.md): the style model for this page.
- [M4 design](../07-implementation/phase-2/m4-design-v1.md): the provenance rule and the fixed runtime set.
