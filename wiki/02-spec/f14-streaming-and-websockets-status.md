---
id: F14
title: Streaming (SSE / JSONL) and WebSockets status notes
status: notes
area: runtime
phase: 1
depends_on: [F14]
stainless_keys: []
---

# Streaming (SSE / JSONL) and WebSockets status notes

Dated status notes, rulings and fix rounds moved out of [Streaming (SSE / JSONL) and WebSockets](f14-streaming-and-websockets.md) on 2026-11-10 (M3 task 200) to keep that page under the 400-line budget. Words such as "above" in these notes refer to the main page. Front matter and `stainless_keys` stay on the main page.

**M2b amendment** (2026-11-07, task 60; D63, M2-Q24, M2-Q41, MB-1, MB-6, MB-8). Changed in place above: the two
discriminator Warnings (both are in the [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md)
and were missing from this page), the reconnect and queue lines, and `require_websocket_dependencies`.
- **Acceptance 5 is M2b scope for TypeScript** (D63). Task 78 builds it.
- **Reconnect defaults** (contract 3): see the line above. `WS-M2b 4` to `6` replace three parts of MB-8: the
  overflow rule, the handler's overrides, and the single oversized message (accepted into an empty queue).
  Tasks 75 to 78 follow the note on [TypeScript output observed](../03-stainless-reference/typescript-output-observed.md#m2b-reads-2026-11-07).
- **SSE fields** (contract 1): the Anthropic SDK reads only `event` and `data` and drops `id` and `retry`
  (`AN-M2b 5`). Stainlex parses all four per the WHATWG format; the yielded events carry neither.
- **JSONL without a `streaming` block** (contract 6; MB-1): the Anthropic SDK's results method sets
  `stream: true` **and** `__binaryResponse: true` and sends `Accept: application/binary` (`AN-M2b 9`), then
  builds the decoder from the response. MB-1 names only the binary flag; tasks 71 and 73 follow the observed
  form. Its `JSONLDecoder` does not skip blank lines and does not abort on early exit, unlike its other
  line-stream reader (`AN-M2b 6`); whether stainlex's JSONL reader skips blank lines is a task 72 decision.
- **No handler matches** (contract 4): the Anthropic SDK's own handler list drops unlisted events (`AN-M2b 5`).
  That is one observed instance, not Stainless's generic rule, so the contract's UNCONFIRMED label stands.
- **Not observed:** a generated browser WebSocket class, and any guard against using handlers and iteration
  together (contract 2). Both stay as written, from S7.


**M2b SDK-model rulings** (2026-11-07, task 71; M2-Q41, MB-1, MB-7, OD-30).

Sourced from the [config reference](../03-stainless-reference/config-reference-resources.md) rows
`…streaming.param_discriminator` and, in the [client and runtime reference](../03-stainless-reference/config-reference-client-and-runtime.md),
`on_event[].handle`, `event_type` ("yes (event kind)") and `data_starts_with` ("yes (data kind)"): the config schema
requires each, so a block without one fails validation. A `streaming` block on an `alias` method is
`Config/NotYetHonoured`, and on a `websocket` or `webhook_unwrap` method `Config/KeyNotApplicable` (D49).

Overlapping handlers follow the [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md) (OD-30):
the handlers involved are ignored. Every fallthrough handler is dropped when there are two or more, and every `event`
handler matching an event type another one matches is dropped **whole**, not only for that type (the granularity is
stainlex's reading of the catalogue's "all are ignored", UNCONFIRMED). `Streaming/NoYieldHandler` is checked on the list
left. A handler keeps only the key it matches on.

Stainlex's readings where the sources are silent, each UNCONFIRMED against Stainless:
- `Streaming/CannotInferParamsName` follows this page's text, not the catalogue's "no params type name can be inferred":
  it is raised for every dual-mode method (`param_discriminator` set) without `params_type_name`, even though a name is
  inferred, and never for an always-streaming method, which has no split params types. Without `params_type_name` the
  base name is the method's params type name; `params_type_name` is kept as written, not re-cased.
- `Streaming/UnsupportedParamsStructure` applies to any method with a `streaming` block whose request body is a bare
  `oneOf`/`anyOf`; the method is left out and its endpoint is not reported as not configured.
- Without `stream_event_model`, the event type is the schema of the success response's first streamed media type in
  spec order (`text/event-stream` or a JSON Lines type), not the media type chosen for the non-streaming response;
  failing that, the chosen one's. `type` is inferred from that same media type.
- A handler with neither `kind`, `event_type` nor `data_starts_with` is a fallthrough handler.
- `stream_event_model` must name a model of the method's own resource, as the config reference says (enforced since
  task 73); a link to any other resource, a parent's or child's included, is `Model/NotFound` (UNCONFIRMED for parent
  and child resources: the catalogue has no code of its own).


**TypeScript writer status** (2026-11-07, M2b task 73; AN-M2b 9–10, MB-1, M2-Q41).

- **Dual mode:** `<Base>Base` (every field, the discriminator `boolean`), `<Base>NonStreaming` (`?: false`),
  `<Base>Streaming` (`: true`) and the union `<Base>`; three overloads returning `APIPromise<R>`,
  `APIPromise<Stream<E>>` and `APIPromise<Stream<E> | R>`; the call passes `stream: body.stream ?? false`. The params
  argument is always required, because the streaming params require the discriminator (UNCONFIRMED for params with
  no required field). The nested types stay in the params type name's namespace.
- **Always streaming:** `APIPromise<Stream<E>>` with `stream: true`. **JSON Lines without a block** (MB-1):
  `APIPromise<JSONLDecoder<E>>` through `_thenUnwrap`, with `stream: true` and `__binaryResponse: true`.
  **JSON Lines with a block:** `APIPromise<Stream<E>>` through `Stream.fromReadableStream(props.response.body, …)`, so
  the line handlers apply (stainlex's route, UNCONFIRMED; the runtime's `fromReadableStream` takes a `null` body and
  aborts and throws, as `JSONLDecoder.fromResponse` does).
- **Handlers:** each `on_event` handler is an `if` in declared order; an `event_type` list is an `||` chain and `null`
  is `sse.event === null`; a fallthrough handler is written bare, and nothing after it. The JSON Lines loop takes only
  `data_starts_with` and fallthrough handlers.
- **Names** (UNCONFIRMED, suggest-and-confirm): an inline event schema is `<Resource><Method>StreamEvent`; the split
  base and its three names are claimed together, a clash moving all four to `<base><n>`.
- **`skip: [node]`** writes the event stream or JSON Lines response as an unread binary `Response`, as MB-2 does for
  an unconfigured event stream (UNCONFIRMED).
- **`stream_event_model`** must name a model of the method's own resource, as the config reference says; any other
  link, a parent's or child's included, is `Model/NotFound` (the catalogue has no code of its own; UNCONFIRMED).
- **Refused** (`streamingMethodShape`, owner `F14 (M3)`, UNCONFIRMED): a dual-mode JSON Lines stream, a dual-mode
  method whose non-streaming response is not JSON or is unwrapped from an envelope, a `param_discriminator` that is
  no params field, and a paginated stream. The temporary `streamingMethod` refusal and `nonJsonResponse` are retired.
- **Generated tests:** an operation whose success response is read as a stream (event stream or JSON Lines) gets
  its endpoint tests written as skipped, with the reason, because the mock (Prism) has no serializer for those media
  types and answers 500 (UNCONFIRMED: whether Stainless skips them).
- **Fix round 1 (2026-11-07, task 73 review):** the discriminator is optional in `<Base>Base` even when the spec
  requires it, as the reference types it (UNCONFIRMED for a spec-required one); a skipped stream test keeps its call,
  so the SDK's compile still checks it; a dual-mode test sends the discriminator `false`, the non-streaming overload
  (UNCONFIRMED); `streamingMethodShape` also refuses a configured JSON Lines stream whose line loop reaches no `yield`
  and a `param_discriminator` that is not a boolean (UNCONFIRMED).

**Conformance status** (2026-11-07, M2b task 74; Gate M2-Q41, MB-1, OD-22, OD-30, OD-39).

Three fixtures in `packages/conformance/fixtures/`, hosts `api.conformance.invalid`: `streaming` (acceptance 1's
handler list, a dual-mode `messages.create`, and a JSON Lines `batches.results` with a block), `streaming-handlers`
(`done`, `error`, `break`, `continue` and `yield` on distinct triggers, no fallthrough) and `streaming-default` (no
`on_event`, an always-streaming `events.tail`, and a JSON Lines `batches.export` with no block). Fourteen scenarios in
the `streaming` row pass against the TypeScript target:
- **Acceptance 1 to 4.** An `event: error` matched by the `error` handler raises a status-less API error (see below). Three events then `[DONE]` give exactly three items. A `break` closes the connection at
  once (`closedByClient`, one item) and a `done` reads to the end (`finished`, one item), each with events still to come
  100 ms apart. A dual-mode call with `stream: false` returns the whole object, and with `stream: true` its events.
- **Contracts 1 and 3 to 8.** `continue` skips, an unmatched event is skipped, no `on_event` yields every event, a
  truthy `error_property` raises an API error, multi-line `data`, comments, `id` and `retry` parse per WHATWG, the
  caller's own `break` releases the connection, a 400 is a status error with no item, a 503 before the stream is
  retried, and JSON Lines with and without a block yield one item per line (with a block, a line split across chunks
  is joined and a blank line is skipped, OD-22).
- **Config form** (OD-39). The configuration reference types `on_event[].event_type` as a string, a list of strings
  or `null`, so a list holding `null` fails validation. `streaming-handlers` therefore writes `event_type: [message,
  null]` as two adjacent `yield` handlers, `message` and `null`, which match the same events in the same order.
- **Acceptance 2 met** (2026-11-07, after the M2a merge, OD-38 and OD-39(a)). The scenario is committed as pinned: an
  `event: error` with `{message: overloaded}` gives error kind `client`, `errorClass api` and the message `overloaded`.
  The TypeScript driver now gives a `client` error its neutral class key too, so a status-less `APIError` is `api`;
  a `connection`, `timeout` or `abort` error still has none.

**WebSockets conformance status** (2026-11-07, M2b task 78; D63, M2-Q24, MB-8, OD-12).

- **Fixture `websocket`:** resource `realtime`, method `connect` (`type: websocket`, `path: /realtime`), client
  events `{type: m1}` and server events `{type: hello}` / `{type: ack}`, discriminated by `type`. The SDK gets
  `RealtimeWS` in `realtime/ws.ts`, which the harness drives through the `ws` guard.
- **Auth deviation (superseded 2026-11-07, see "Query key" below):** the plan pins an API key in the query, but a query API key is still refused for TypeScript
  on this branch (protocol tasks 42–43 are not merged into M2b yet). The fixture uses a header API key
  (`X-Api-Key`) instead, so the upgrade's credentials are asserted, and no browser `RealtimeWebSocket` is
  written for it. The browser class is left unproved end to end until the query key lands.
- **Scenarios** (`scenarios/streaming/`), all passing:
  - `f14-acceptance-5`: acceptance 5. Without a handler, a `terminate` (1006) ends the call with one handshake
    and no reconnect. With `reconnect: continue`, the client reconnects once, and an `m1` sent during the
    reconnect delay reaches the second connection only (`webSocketMessages` `[]` then `[{type: m1}]`).
  - `f14-websocket-exchange`: a client event goes out as JSON on a handshake carrying the credentials (`X-Api-Key`
    then; the query key since the switch below), and a server event comes back.
  - `f14-websocket-no-reconnect-1000`: a server close 1000 never reconnects, even with a handler.
- **Not covered:** a server `type: 'error'` event is still routed only to `event` and the iterator (task 76,
  finding 5). The fixture's server union has no `error` member, so the OD-12 routing is not added here.
- **Fix round 1 (2026-11-07, task 78 review):**
  - **Synchronised send:** `f14-acceptance-5` no longer waits a fixed 50 ms before sending `m1`, a wait that
    could lose the race with close detection under load. It uses a new client session step,
    `waitForReconnecting: true`. The step waits for a `reconnecting` item that has not been waited for yet,
    and it is a fault after 10 s.
  - **Tracker, done 2026-11-07 (see "Query key" below):** switch the `websocket`
    fixture from the header key to `in: query`. When it switches, three things change:
    - each upgrade's `rawQuery` will carry the key;
    - the `x-api-key` header assertions go;
    - `RealtimeWebSocket` (browser) gets written. Add a scenario or compile check for it then.
  - **Tracker, open (harness):** an error raised after the session's iterator has ended kills the driver
    (an unheard `WebSocketError`). It must be fixed before any scenario expects a WebSocket error outcome.
- **Query key** (2026-11-07, after the M2a merge brought protocol tasks 42–43):
  - **Fixture `websocket` now pins the plan's query key**: `ApiKeyAuth` is `apiKey` `in: query`, named `api_key`. Every
    handshake's `rawQuery` is `api_key=test-key`, including the reconnect handshake in `f14-acceptance-5` call 2.
    `f14-acceptance-5`, `f14-websocket-exchange` and `f14-websocket-no-reconnect-1000` run on it.
  - **The browser class is written and proved end to end.** The name map's WebSocket entry gains
    `browserWebSocketEntry` (`resources/realtime/websocket`, `RealtimeWebSocket`), filled by the same
    `isBrowserWebSocketWritten` rule the writer uses, and `null` when no browser class is written. A
    `webSocketSession` call with `browser: true` opens it. A target with no browser class is a fault, never the
    Node class. Two scenarios pass on Node's global `WebSocket`, behind the harness guard:
    `f14-websocket-browser-exchange` and `f14-websocket-browser-reconnect` (1006, one reconnect, the key on both
    handshakes, `m1` on the second connection only).
  - **Header-key coverage kept**: fixture `websocket-header-key` (`X-Api-Key`) with `f14-websocket-header-key`
    proves that header credentials reach the Node socket's handshake.
**WebSocket handshake credentials** (2026-11-07, M2a × M2b integration fix-ups; review finding 8). After the M2a merge
the handshake is built by the client's `buildRequest`, so it carries the auth query, the default query and the
default headers. It sent no `__security`, so under per-endpoint security ([F11](f11-authentication.md), edition
`2026-01-30`) it sent every credential the client had. It now selects credentials as an HTTP request does:
- A websocket method has no OpenAPI operation, so its security alternatives are the root `security` list (the
  config's, else the spec's), held as `IWebSocketMethodModel.securityAlternatives`; empty when none is set.
- Under per-endpoint security the TypeScript classes pass them as the internal `__security` connection option,
  `super(client, '/realtime', 'type', { ...options, __security: { bearerAuth: true } })`, written after the spread
  so a caller cannot replace it. The runtime hands it to `buildRequest`, so `#selectHelpers` picks the first
  alternative whose options are all set, and a handshake with none set is refused before any socket opens.
- Without per-endpoint security nothing is passed, and every credential is sent, as for an HTTP method.
- Under per-endpoint security with no root `security` list, the alternatives are empty and the classes pass
  `__security: {}`, as an HTTP operation with no effective security does, so the handshake sends no credential.
  Unlike an operation, a websocket method cannot declare security of its own, so a spec that lists security only
  per operation gets an unauthenticated socket. This is open for the user to decide: keep it, pass no `__security`
  when the root list is empty, or refuse that shape.

Stainless's own handshake credentials are UNCONFIRMED; this is stainlex's reading. The refusal fallback (refusing a
websocket method on a per-endpoint-security client with several schemes) was not needed.

**Status note, 2026-11-07 (M2b close, part 1 of task 86).** Built and merged on the M2b branch at `ecb537d`: the
SSE and JSON Lines model, runtime and TypeScript writer (tasks 71 to 73), the WebSocket model, reconnecting runtime and
writer (tasks 75 to 77), and the conformance scenarios for both (task 74, fourteen; task 78, six including the browser class).
Acceptance 1 to 5 each have a passing scenario; acceptance 2 was met after the M2a merge (OD-38, OD-39). Still owed:
- `streamingMethodShape` refusals (a dual-mode JSON Lines stream, a non-boolean discriminator, a paginated stream, and
  the others listed above): owner F14 (M3).
- `stream_event_model`: the parity events are typed `Message`, not `RawMessageStreamEvent`; deferred to M3.
- An error raised after a WebSocket session's iterator has ended kills the conformance driver (an unheard
  `WebSocketError`). Owner task 85, before the first scenario that expects a WebSocket error outcome.
- No scenario covers a server `type: 'error'` event (the fixture's union has no `error` member), the `skip: [node]`
  route, or a JSON Lines block with a `[DONE]` line. No scheduled owner; recorded in
  [pending work](../05-roadmap/pending-work-m2b-close.md).
- The runtime-matrix rerun over these scenarios is owed to task 87. The index status stays `specified` until task 87's
  proof run; part 2 of task 86 flips it.

**Status note, 2026-11-07 (M2b close, part 2 of task 86).** The index status moves from `specified` to `in-progress`: acceptance 1 to 5 pass in the task 87 proof run (conformance 117 passed, 0 failed, 12/12 rows), and the runtime-matrix rerun is done (see [F20](f20-target-contract.md)). The Bun websocket close-reason failure was fixed in `e66d194`. Still owed to F14 (M3): `streamingMethodShape` refusals and `stream_event_model`. A WebSocket upgrade rejected with 401 under OAuth2 does not replay the token (M3, F14 and F11).

**Status note, 2026-11-10 (M3 task 232): WebSocket refusals settled; the rest re-owned to phase 2 (D86).**
- **Event skip: already built, no new code.** The documented skip of an event without the discriminator
  (`WebSocket/EventMissingDiscriminator`, Warning) or whose discriminator is not an enum
  (`WebSocket/EventDiscriminatorNotAnEnum`, Warning) is done in the SDK model (`WebSocketEventService.checkVariant`).
  Both codes are in the [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md) and contract 1
  above; `web-socket-method.service.spec.ts` covers each, and a union left empty is
  `WebSocket/EventSchemaIsNotADiscriminatedUnion` (Error, UNCONFIRMED). A skipped event never reaches the writer, so
  `webSocketEventShape` is raised only for what the contract does not document.
- **`webSocketEventShape`, owner F14 (phase 2).** Left: a server event variant whose discriminator property TypeScript
  alone leaves out (`x-stainless-skip: [typescript]`), and a non-object `query_params_schema_uri`. Reason: the contract
  documents a skip only for a spec-level missing or non-enum discriminator, and no source says what Stainless writes
  for the target-level case or a non-object query. Skipping the variant silently would break P1, and a writer cannot
  raise the model's Warnings. Stays a refusal.
- **`webSocketTypeNameClash`, owner F14 (phase 2).** It follows the `…TypeNameClash` family: a refusal with the
  numbered fallback not applied, as `webhookEventTypeNameClash` (F17, phase 2) and `paramVariantTypeNameClash` (F7,
  phase 2, OD-58.2) are. Reason: the event and query type names are stainlex's own (UNCONFIRMED, above), and no
  source shows how Stainless numbers a clashing name (`Name/Collision` in the catalogue says only that a generated name
  may be undesirable). Reusing F7's numbered fallback would invent that rule for WebSocket names.
- **`webSocketPathParameter`, owner F14 (phase 2).** Reason: the only observed class, `ResponsesWS`, takes no path
  values (WS-M2b 2), and the Stainless WebSockets guide's path-parameter text is not in the wiki. It could move back
  into M3 only with a new approved read: that guide, or a generated SDK with a parameterised WebSocket path.
- The kind owners changed from `F14 (M3)` to `F14 (phase 2)` in `unwritable-shape-owners.constant.ts`. The index status
  is unchanged (task 240).

**Status note, 2026-11-10 (M3 task 240, rulings OM-6 and OM-7): two more items re-owned to phase 2.** No M3 task builds either, and no source shows the behaviour, so each stays refused or untested rather than guessed (P1).
- **`streamingMethodShape`, owner F14 (phase 2).** The refusals listed above (a dual-mode JSON Lines stream, a dual-mode method with a non-JSON or unwrapped non-streaming response, a non-boolean `param_discriminator`, a paginated stream) stay refusals. The owner text in `unwritable-shape-owners.constant.ts` changed from `F14 (M3)` to `F14 (phase 2)`.
- **A WebSocket upgrade rejected with 401 under OAuth2, owner F14 (phase 2).** The token is not invalidated or replayed on the upgrade; M2a's replay lives only in `makeRequest`. No source shows Stainless's WebSocket auth replay. Untested, as before.
- Still open for M3 and unchanged: `stream_event_model`, waiting on the parity classification (task 221). The index status is unchanged.

**Status note, 2026-11-10 (M3 task 240, round 3): `stream_event_model` settled, index status `built`.** The parity event type (`Stream<Message>` where the reference has `Stream<RawMessageStreamEvent>`) is a config input: the derived parity config sets no `stream_event_model`, so the documented default (the response schema) applies, and the reference's `RawMessageStreamEvent` is no component of the spec (task 223b; parity row `messages-create-overloads`). Owner: the real Stainless config (phase 2, `stainlex adopt`). No M3 task builds more here. Supersedes "Still open for M3" in the previous note. The three owed items are now all phase 2 (OM-1, OM-6); the page is `built` under ruling M74.

**Status note, 2026-11-28 (M5 task 456): Go streaming.** Go writes SSE and JSON Lines streams on v2, with the
`on_event` handlers written into its stream runtime to contracts 2 to 6. v1 is refused, owned by phase 3: task 440
found no v1 stream. The 14 streaming scenarios carry a `notWritten` exception for Go with `buildVariant: v1`.
`f14-acceptance-2` and `f14-acceptance-4` diverge for Go. Details are in the [Go status notes](f23-go-status.md).
