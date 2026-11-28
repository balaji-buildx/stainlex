---
id: F23
title: Go target status notes
status: notes
area: target
phase: 2
depends_on: [F23]
stainless_keys: []
---

# Go target status notes

Dated status notes kept out of [Go target](f23-go.md) to hold that page under the 400-line budget. Front matter and
`stainless_keys` stay on the main page.

## Update, 2026-11-22: the unwritable-shape finder, the Go codes and option honouring (M5 task 460)

`GoUnwritableShapeFinder` replaces the walking skeleton's scope check of M4 task 326. It is the one source of Go
refusals and findings, and `GoWriter.inspect` is its `inspect`. Every Go refusal is now an `Unsupported/NotYetWritten`
shape of kind `notYetWritten`, as Python's have been since task 417, and the skeleton kind `outsideSkeleton` is gone.
The declared-model half sits in `GoModelShapeFinder`.

- **`Go/NameNotAllowed` reaches the collector as a Note**, on both surfaces. This corrects the task 455 line on the main page,
  which said it did not: writer-kit's `ITargetWarning` has carried a severity since the Python task 455 follow-up, and
  core raises a Note beside the shapes. v2 now raises it too, for the TTL values 450-N refuses. The value's one
  refusal, by the property, model or parameter its type is, is owned by phase 3 as plan correction 5 says.
- **`Go/AddedParamsSuffix` and `Go/SchemaVariantTypeNotSupported` stay unraised.** In one build, a params type gains
  `Param` only when `remove_params_suffix` is set and a model shared by params and responses keeps the suffix
  ([Go target](../03-stainless-reference/targets/go.md)). That key is still refused, and the writer names every
  params form `<Model>Param`, so the Warning comes with honouring `remove_params_suffix`. The catalogue names no
  variant type that Stainless's Go refuses. Raising either code now would invent its trigger.
- **The six `Config/NotYetHonoured` options of M5 design §3.2.** The four config keys are reported by the config's
  unhonoured-key report:
  - `union_property_getters` and `path_param_encoding` only once set off their documented default, `true`;
  - `subtle_union_naming` and `remove_params_suffix` have no documented default, so they report whenever set.

  The two spec extensions are carried in the SDK model (D31). The Go writer raises each use of one set to `true` as
  an Error beside one refusal owned by phase 3. `x-stainless-nominal`, on a model, a property or a parameter, is
  refused by the type it is. `x-stainless-go-rename-response-model`, on a model, gets a shape of its own, because
  nothing else refuses it. A refusal is owned by phase 3 only when it names its subject alone
  and that subject's type holds a nominal type or an unnamed value. Naming the subject alone means exactly
  `property <name>`, the model's own type, or exactly `<location> parameter <name>`. A refusal that names an M5
  cause stays F23 (M5): the params form, a query parameter beside a body, or a list of enums.
- **Known fragility.** The owner is found by matching the refusal's description against those forms, because the
  type services return descriptions, not structured problems. A changed description silently moves its refusal
  back to F23 (M5). The exact-list specs catch that for the forms they cover.
- **`client_name` is honoured.** It names the client struct, its `New<Name>` constructor and `client.go`'s receivers.
  The conformance driver reaches the client through a `sdkClient` alias. A name that is not an exported Go identifier
  is refused. The doc wording of a renamed client is UNCONFIRMED, as no pin shows one.
- **Still reported.** Design §3.2 lists other options as honoured, but nothing writes them yet, so they stay
  `Config/NotYetHonoured`:
  - `code_style`: its meaning is UNCONFIRMED;
  - `option_package_name`: the rename reaches every runtime import;
  - `back_compat_options_field_name`: the private field's spelling is not stated;
  - `nullable_map_items`: nullable items are refused on both surfaces;
  - `escape_html_in_json`: task 457 owns it.
