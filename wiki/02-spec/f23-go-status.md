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

## Update, 2026-11-28: streaming (M5 task 456)

Go writes streaming on v2 and refuses it on v1.
- **What is written.** Three method shapes are written, each from a bannered pin:
  - **A stream a param switches on.** The method is written without the switch. A `<Method>Streaming` twin sets the
    switch with `option.WithJSONSet(<switch>, true)` and returns `*ssestream.Stream[<Event>]`. The params type has no
    switch field (A message.go:55-91, 9089@80df704).
  - **A server-sent event stream that always streams.** Only `<Method>Streaming` is written. It prepends
    `Accept: text/event-stream` (H build.go:83-97@8dd4897).
  - **A JSON Lines stream.** Only `<Method>Streaming` is written. It prepends `Accept: application/x-jsonl` and returns
    `*jsonl.Stream[<Event>]` (A messagebatch.go:158-171@80df704).
- **The runtime.**
  - **`packages/ssestream/ssestream.go` is now a template.** The `on_event` handlers are written into its event loop,
    fresh to F14, and A's single-source switch is not mirrored (go-output-observed-v1-3). The default handler, one
    fallthrough `yield`, writes H's loop body line for line. An event with no data is skipped (F14 contract 1); H's
    decoder would hand it on.
  - **`packages/jsonl/jsonl.go` ships only beside a JSON Lines method** (clause (c): A betamessagebatch.go:176@80df704).
    Its bodies are written fresh: each line that is not blank is one value (F14 contract 6), its line loop takes the
    `data_starts_with` and fallthrough handlers, and `Close` is safe on a stream made with an error.
- **Handler actions.**
  - `done` reads to the end.
  - `break` closes the body unread.
  - `error` returns A's plain error, `received error while streaming: <data>`. With `error_property`, the error carries
    the property instead of the data.
  - `yield` with a truthy `error_property` returns the same error.
  - Both errors and the truthiness rule are UNCONFIRMED.
- **The conformance driver** runs `consumeStream`: `Next` and `Current`, then `Close`, after `breakAfter` items when it
  is given. For a dual-mode method, the call's switch argument picks `New` or `NewStreaming`.
- **Refused on v2** (F23 (M5), UNCONFIRMED, as no pin shows them):
  - a stream skipped for Go;
  - a paged stream;
  - events that are not a declared object model;
  - a JSON Lines stream a param switches on;
  - a switch that is not a boolean body field;
  - a JSON Lines response with no `streaming` block, beside `on_event` rules that change how a line is read.
- **Refused on v1, owned by phase 3.** Task 440 found no v1 SSE or JSON Lines in K, O or L. The 14 scenarios of the
  `streaming`, `streaming-default`, `streaming-jsonl` and `streaming-handlers` fixtures carry a `notWritten` exception
  with `buildVariant: v1`. The Go plan's "9 `streaming`/`streaming-default`" are the 7 + 1 of those two fixtures plus
  `f14-jsonl-unconfigured` on `streaming-jsonl`. The Go v1 floor of 87 still needs the controller (Go plan, correction 3).
- **Two Go divergences, under all four editions:**
  - **`f14-acceptance-2`:** a client error with no class, whose message is A's text. Go's one exported error type is for
    a status.
  - **`f14-acceptance-4`:** `New` sends the body without `stream`.
