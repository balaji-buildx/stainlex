---
title: M2b capabilities plan tasks, part 2 (v1) — tasks 67–74
version: 1
status: draft — approved by controller under the user's overnight delegation (2026-11-06)
milestone: M2b
---

# M2b capabilities plan tasks (v1): tasks 67–74

These continue [part 1](m2b-capabilities-plan-tasks-v1.md) of the
[M2b capabilities plan](m2b-capabilities-plan-v1.md), with the same conventions and steps. Lane U is F15
(67–70); lane S is F14 SSE and JSONL (72, 71, 73, 74, in that order). The hotspot order on the plan page
binds: 72 before 68 (`internal/parse.ts`), 67 before 71 (`i-method-model.ts`), 69 before 73
(`listBodyShapes`, `resource-method.service.ts`).

---

## Lane U: F15 file uploads, multipart and binary

### Task 67: F15 model (Gate M2-Q21, Q22, Q44; MB-2, MB-3, MB-4, MB-5)

**Files:** sdk-model `enums/primitive-kind.enum.ts` (`file`), new `enums/request-encoding.enum.ts` and
`enums/response-kind.enum.ts`, `interfaces/i-method-model.ts`, new `interfaces/i-multipart-settings-model.ts`,
`interfaces/i-sdk-model.ts`, `services/endpoint-shape.service.ts` (media choice, non-JSON schemas),
`services/method-binding.service.ts`, `services/type-reference.service.ts` (the file primitive),
`services/body-parameter.service.ts`, a new `services/media-type-choice.service.ts` (the MB-5 choice and the
five F15 diagnostics), `sdk-model.module.ts`; config `honoured-keys.constant.ts`
(`multipart_settings`, `multipart_settings.array_format`), then `tools/generate-key-ownership.mjs`.

**Interfaces.**
```
PrimitiveKind += file
RequestEncoding { json, multipart, formUrlEncoded, binary, text, ndjson }
ResponseKind    { json, binary, text, sse, jsonl, none }
IMethodModel += requestEncoding: RequestEncoding | null; responseKind: ResponseKind
IMultipartSettingsModel { arrayFormat: ArrayFormat }          // ArrayFormat from protocol task 47
ISdkModel    += multipartSettings: IMultipartSettingsModel
```

**Pinned.**
- **File fields.** In a `multipart/form-data` body, a `string` property with `format: binary`, or (3.1)
  with `contentMediaType`, is `PrimitiveKind.file` (F15; the 3.1 rule is stainlex's). A file inside an
  array is a list of files.
- **Encodings.** `multipart/form-data` and `application/x-www-form-urlencoded` bodies are read like JSON
  object bodies (their schema gives the params); `application/octet-stream` and any other non-text,
  non-JSON type is `binary`, one positional body parameter of `PrimitiveKind.file` (MB-3); `text/*` is
  `text`, one `string` body parameter; `application/x-ndjson`, `application/jsonl` and
  `application/x-jsonl` are `ndjson` (refused by the writer, M2-Q22).
- **Response kinds.** JSON media types → `json`; `text/event-stream` → `sse` with a `streaming` block,
  else `binary` (MB-2); JSONL types → `jsonl` (with or without a block, MB-1, task 71); `text/*` →
  `text`; no body → `none`; anything else → `binary`.
- **Diagnostics** (catalogue severities): `Method/InvalidBinaryUpload` (Error) for a multipart body whose
  schema is not an object, or a `format: binary` property that is not a string, and the method is left
  out; `Method/OptionalBinaryRequestBody` (Note) and the body made required; `Response/SchemaTypeNotValidForText`
  (Note) and `Response/UnsupportedContentType` (Note) per MB-4; `Method/FormUrlEncodedBody` (Note) on every
  form-urlencoded body (F15 out-of-scope note).
- **Media choice (MB-5).** `EndpointShapeService.chooseMediaType` takes the generated targets
  (`IExtensionScanTargets.generatedTargets`) and skips a media type whose `x-stainless-only` excludes any
  of them. When none serves all, today's choice stands and the writer's `excludedMediaType` refusal
  applies.
- **Multipart settings (M2-Q44).** `multipartSettings.arrayFormat` is the config value, else `brackets`
  (TS's documented default, F15 contract 4).

**Tests:** `a format: binary property in multipart is PrimitiveKind.file`; `a 3.1 contentMediaType string
is a file`; `octet-stream gives requestEncoding binary and one required file body parameter`; `an optional
binary body raises Method/OptionalBinaryRequestBody and is required`; `a multipart array schema raises
Method/InvalidBinaryUpload and drops the method`; `text/csv with an object schema raises
Response/SchemaTypeNotValidForText and is text`; `event-stream without streaming is binary`; `x-stainless-only
[python] on json picks multipart for a typescript build`; `multipart_settings.array_format repeat is read,
unset is brackets, and neither raises Config/NotYetHonoured`.

- [ ] Steps 1–5 (run `packages/sdk-model packages/config` and `packages/core apps/cli`). Commit
  `feat(sdk-model,config): model file fields, request encodings and response kinds`.

### Task 68: F15 runtime (Gate M2-Q19, Q20, Q21)

**Files** (runtime; each with a spec): create `internal/uploads.ts` (templated, slot set
`UploadsSlot.multipartArrayFormat`, a value slot with stand-in `'brackets'`), `internal/to-file.ts`,
`internal/shims.ts`, `core/uploads.ts` (re-exports `toFile` and `type Uploadable`); modify
`client-base.ts` (`buildBody` takes a `FormData`, `Blob`, `ArrayBuffer`, typed array, `ReadableStream` or
string body as is), `internal/parse.ts` (`__binaryResponse` returns the `Response`; a non-JSON body is
`text()`), `internal/request-options.ts` (`__binaryResponse`). TS: `enums/uploads-slot.enum.ts`,
`runtime-files.service.ts` (fills the uploads template through `ClientBaseTemplateService.fillTemplate`,
as protocol task 48 fills `query.ts`), and the slot writer for it.

**Pinned** (AN-M2b rows 1–4, 7–8).
- `addFormValue`: scalars as text parts; an object as `key[name]`, an array per the format: `brackets`
  `key[]`, `repeat` `key`, `indices` `key[0]`, `comma` one part `key=a,b` (scalars only; a list of files
  under `comma` throws `<Client>Error`); `null` throws `TypeError`; `undefined` is skipped.
- Every `Uploadable` and async iterable is buffered into a `File` before sending, so a retry resends the
  same `FormData` (M2-Q20). The fallback filename is `unknown_file` and the fallback type
  `application/octet-stream` (M2-Q19).
- `multipartFormRequestOptions` returns options with a `FormData` body and no `Content-Type` (fetch sets
  the boundary). `checkFileSupport` throws `<Client>Error` when `File` is missing (Node 18).
- A binary request body is turned into a `File` with `toFile` and sent as its bytes, with the method's
  `Content-Type` (MB-3); it is replayable.
- `__binaryResponse` never reads the body: the caller gets the unread `Response` (contract 6 for
  responses).

**Tests:** `{tags: ['a','b']} brackets gives tags[] twice; repeat gives tags twice; indices tags[0],
tags[1]; comma one part a,b`; `{meta: {k: 'v'}} gives meta[k]`; `null throws TypeError`; `a Response
upload keeps its name`; `a nameless Blob gets unknown_file`; `an async-iterable upload retried after 503
sends equal bytes twice` (stub fetch); `__binaryResponse returns the Response with bodyUsed false`; `a
text/plain body parses to a string`; `the uploads template type-checks with its stand-in`.

- [ ] Steps 1–5. Commit `feat(target-typescript): add the uploads runtime, toFile and binary responses`.

### Task 69: F15 writer (Gate M2-Q22; MB-3)

**Files:** TS `services/type-shape.service.ts` (or the service that renders primitives; re-measure) —
`PrimitiveKind.file` → `Uploadable`; `resource-method.service.ts` and `request-entry.service.ts` (the
call forms below); `method-shape.service.ts` `listBodyShapes` (reads `requestEncoding` and `responseKind`);
writer-kit `UnwritableShapeKind` docs and TS `constants/unwritable-shape-owners.constant.ts`;
`resource-file.service.ts` (imports `multipartFormRequestOptions`, `type Uploadable`); the root
`index.ts` writer (exports `toFile`, `type Uploadable`, AN `src/index.ts`); the endpoint-test writer
(an `Uploadable` test value is `await toFile(Buffer.from('# my file contents'), 'README.md')`, AN tests'
form, recorded in task 60's rows if absent). Parity: `test/parity/anthropic-0.85.0/cases.ts`,
`stainless.yml` (adds `beta.files.upload` and `download`), `derivation-log.md`,
`test/parity/enums/milestone.enum.ts` and `parity-milestone.ts` (`Milestone.m2b`, assumption 6),
`wire-comparison.ts` (multipart bodies compared as parsed parts, never by boundary).

**Pinned** (AN-M2b rows 1, 9).
- **Multipart:** `this._client.post(path, multipartFormRequestOptions({ body, ...options }, this._client))`.
- **Form-urlencoded:** the body is sent as a `URLSearchParams` built with `stringifyQuery` (M2a X3
  passthrough), with `Content-Type: application/x-www-form-urlencoded`.
- **Binary body (MB-3):** `body: Uploadable` positional; **text body:** `body: string`; both set
  `Content-Type` through `buildHeaders([{ 'Content-Type': '<media>' }, options?.headers])`.
- **Binary response:** `APIPromise<Response>`, options `{ ...options, headers: buildHeaders([{ Accept:
  '<media>' }, options?.headers]), __binaryResponse: true }`. **Text response:** `APIPromise<string>` with
  the `Accept` header.
- **Refusals left:** `nonJsonRequestBody` only for `ndjson` (owner `F15 (M3)`); `nonJsonResponse` only for
  `sse` and `jsonl` (owner `F14 (M2b)`, lifted by task 73); `excludedMediaType` and
  `excludedResponseMediaType` only for MB-5's conflict (owner `F15 (phase 2)`).
- **Parity.** `refuse.multipart-request-body` and `refuse.binary-response` are removed; the planned
  `wire.beta.files.upload.multipart` and `wire.beta.files.download.binary` become wire cases due at `m2b`
  (tally −2 from M2a's 43 / 3, assumption 6).

**Tests:** `an upload method writes multipartFormRequestOptions and file: Uploadable`; `a download method
returns APIPromise<Response> with __binaryResponse and Accept application/pdf`; `an octet-stream body is
body: Uploadable with its Content-Type`; `a text/plain response is APIPromise<string>`; `an ndjson body is
still refused, owner F15 (M3)`; `the root index exports toFile`; `the acme upload fixture compiles under
the SDK flags`; the two parity wire cases.

- [ ] Steps 1–5 (with `pnpm test:parity`: 41 passed, 3 skipped). Commit
  `feat(target-typescript,parity): write uploads, binary and text bodies and responses`.

### Task 70: F15 fixtures, scenarios and status (Gate M2-Q19, Q20)

**Files:** `conformance/fixtures/uploads/` and `uploads-repeat/` (`openapi.yml`, `stainless.yml`,
`.stainless/workspace.json`; hosts `api.conformance.invalid`); `conformance/scenarios/uploads/*.yml`;
[F15](../../02-spec/f15-file-uploads.md) status note.

**The `uploads` fixture:** `files.upload` (`POST /files`, multipart: `file` binary, `purpose` string, `tags`
string array, `meta` object), `files.download` (`GET /files/{file_id}/content`, `application/pdf`),
`files.put_raw` (`PUT /files/{file_id}/raw`, `application/octet-stream` body), `files.put_note` (`text/plain`
body), `files.summary` (`GET`, `text/plain` response), `forms.submit` (form-urlencoded).

**Scenarios** (`uploads` row; `id`: scripted → expected):
- `f15-acceptance-1`: 200 → one request whose `file` part has `filename equals report.pdf`, `contentType
  equals application/pdf`, `bytes {byteCycleSize: 1048576}`, from `{ $file: { name: report.pdf, type:
  application/pdf, size: 1048576, source: path } }`.
- `f15-acceptance-2` (`uploads-repeat`): `tags: [a, b]` → two parts named `tags`, texts `a`, `b`.
- `f15-acceptance-3`: unset → two parts named `tags[]` (the Ruby half is not M2).
- `f15-acceptance-4` (as amended, M2-Q20): two calls, `source: bytes` then `source: stream`, routes 503,
  200, 503, 200 → four requests, each pair with equal parts; both results succeed.
- `f15-acceptance-5` (MB-17): `binary {size: 33554432, chunkSize: 65536, hangAfterBytes: 1048576}` →
  `downloadToFile readBytes 1048576` returns `{bytesWritten: 1048576, sha256: <cycle>}` before the
  scenario timeout; a buffering client would hang.
- `f15-nested-object` (`meta[k]`), `f15-null-in-form` (kind `client`), `f15-binary-body` (`bytes`),
  `f15-text-body`, `f15-text-response`, `f15-form-urlencoded` (`text` body `purpose=a&tags[]=x`, per the
  default query format), `f15-download-complete` (whole body, hash equal).

- [ ] **Step 1:** Write the fixtures and scenarios. **Step 2:** Run `-t f15-`; FAIL only on a real defect.
- [ ] **Steps 3–4:** Fix in the owning task's files; PASS. **Step 5:** Commit
  `test(conformance): prove F15 uploads, binary bodies and responses as scenarios`.

---

## Lane S: F14 streaming (SSE and JSONL)

### Task 72: F14 runtime (Gate M2-Q23, Q41)

Runs first in lane S; it needs only M2a's runtime.

**Files** (runtime, each with a spec): create `core/streaming.ts` (templated, slot set `StreamingSlot`:
blocks `sseEventHandlers` and `jsonlLineHandlers`, stand-ins for one fallthrough `yield`),
`internal/decoders/line.ts`, `internal/decoders/jsonl.ts`; modify `internal/parse.ts` (the `stream` branch
and `__streamClass`), `internal/request-options.ts` (`stream`, `__streamClass`). TS:
`enums/streaming-slot.enum.ts`, `runtime-files.service.ts` and a default slot writer: from this commit the
template goes through `ClientBaseTemplateService.fillTemplate`, as task 68 does for `uploads.ts`, with one
fallthrough `yield` per block (M2-Q41's default), so no SDK file ever carries a `@stainlex-slot` marker
(client task 22's spec). Task 73 replaces these fills with the rendered handlers.

**Pinned** (AN-M2b rows 5–8; F14 contract).
- **SSE** (contract 1): `event`, `data`, `id`, `retry` fields; multi-line `data` joined with `\n`; comment
  lines ignored; a blank line dispatches; CR, LF and CRLF line ends.
- **Actions** (contract 3): `yield` parses JSON; with `error_property` present and truthy it throws
  `APIError` carrying that property instead; `done` stops yielding and **keeps reading to EOF** (F14
  contract 3; AN renders no `done`); `error` throws `APIError` with the parsed data (or text) as its
  body and no status; `break` stops and aborts the controller (no drain); `continue` skips.
- **Unmatched** events are skipped; the stand-in fill is one fallthrough `yield` (M2-Q41).
- **JSONL** lines go through `jsonlLineHandlers`, which only ever holds `data_starts_with` and fallthrough
  handlers (M2-Q41).
- **Closing** (contract 8): leaving the loop early, or `controller.abort()`, aborts the request; an abort
  ends iteration without an error, as AN.
- Retries happen before the `Stream` exists; nothing is retried after the first byte (contract 7).

**Tests:** `three data events and a blank line yield three items`; `multi-line data joins with \n`; `a
comment line is ignored`; `retry and id are read`; `CRLF splits like LF`; `done drains: the stub's body is
read to the end`; `break aborts: the stub sees the abort before its last chunk`; `error throws APIError
with the data as body`; `error_property true throws`; `a consumed stream throws on second iteration`;
`JSONLDecoder yields each non-empty line`; `the streaming template type-checks with its stand-ins`.

- [ ] Steps 1–5. Commit `feat(target-typescript): add Stream, the SSE parser and the JSONL decoder`.

### Task 71: F14 model (Gate M2-Q41; MB-1, MB-7)

**Files:** sdk-model new `enums/stream-format.enum.ts`, `enums/streaming-action.enum.ts`,
`enums/streaming-match.enum.ts`; `interfaces/i-method-streaming-model.ts`,
`interfaces/i-streaming-handler-model.ts`; `i-method-model.ts`, `i-sdk-model.ts`; a new
`services/streaming-model.service.ts` (method blocks, the handler list, the checks);
`method-binding.service.ts`; `sdk-model.module.ts`; config `honoured-keys.constant.ts`.

**Interfaces.**
```
IMethodModel += streaming: IMethodStreamingModel | null
IMethodStreamingModel { format: StreamFormat; paramDiscriminator: string | null; paramsBaseName: string | null;
                        eventType: TypeReference; excludedTargets: readonly string[] }
ISdkModel    += streamingHandlers: readonly IStreamingHandlerModel[]
IStreamingHandlerModel { match: StreamingMatch; eventTypes: ReadonlyArray<string | null>;
                         dataStartsWith: string | null; action: StreamingAction; errorProperty: string | null }
StreamFormat { sse, jsonl }   StreamingMatch { event, data, fallthrough }   StreamingAction { yield, done, error, break, continue }
```

**Pinned.**
- `type` is the block's, else inferred from the response kind (`jsonl`), else `sse`. `param_discriminator`
  is required by the schema. `params_type_name` is the base name; without it the method's params name is
  used and `Streaming/CannotInferParamsName` (Note) is raised (F14 as written). Union-typed params raise
  `Streaming/UnsupportedParamsStructure` (Error) and the method is left out.
- `stream_event_model` resolves as `resources.*.models` references do (an unknown one is `Model/NotFound`,
  Error); without it the event type is the streamed media type's schema. `skip` lists the targets left
  out. `synthesize_event_and_data_properties` stays `Config/NotYetHonoured` (Warning, D22).
- **MB-1:** a `jsonl` response kind without a block gets `{ format: jsonl, paramDiscriminator: null, … }`
  from the response schema.
- **Handlers:** `kind` inferred (`event_type` → `event`, `data_starts_with` → `data`). Checks:
  `Streaming/DuplicateFallthroughEvents` (Warning), `Streaming/ConflictingEventTypeHandling` (Warning) for
  one event type in two handlers, `Streaming/NoYieldHandler` (Warning) with no `yield`. An empty or absent
  list is one fallthrough `yield` (M2-Q41).
- **Honoured:** every F14 streaming key except `synthesize_event_and_data_properties` and `method_name`
  (MB-7).

**Tests:** `{param_discriminator: stream} gives format sse and discriminator stream`; `a jsonl response
without streaming is format jsonl (MB-1)`; `no params_type_name raises CannotInferParamsName`; `union params
raise UnsupportedParamsStructure`; `two fallthroughs warn`; `event_type error twice warns`; `no yield
warns`; `no on_event gives one fallthrough yield`; `stream_event_model messages.event resolves`.

- [ ] Steps 1–5 (also `packages/core apps/cli`). Commit `feat(sdk-model,config): model streaming methods and on_event handlers`.

### Task 73: F14 writer (Gate M2-Q23; MB-1)

**Files:** TS a new `services/streaming-method.service.ts` (overloads and calls),
`services/streaming-handler-fill.service.ts` (the `StreamingSlot` fills), `resource-method.service.ts`
(delegates streaming methods), `type-declaration.service.ts` (the split params types; re-measure),
`method-shape.service.ts` (lifts `nonJsonResponse`), the owners constant, `runtime-files.service.ts`.
Parity: `cases.ts`, `stainless.yml` (`messages.create` gains `streaming: { param_discriminator: stream }`;
`messages_batches.results` as derived), `derivation-log.md`.

**Pinned** (AN-M2b rows 9–10).
- **Dual mode:** `<Base>Base` holds every field with the discriminator as `boolean`; `<Base>NonStreaming
  extends <Base>Base { stream?: false }`; `<Base>Streaming extends <Base>Base { stream: true }`; `<Base>` is
  their union. Three overloads: NonStreaming → `APIPromise<R>`, Streaming → `APIPromise<Stream<E>>`, Base →
  `APIPromise<Stream<E> | R>`; the body is `this._client.post(path, { body, ...options, stream:
  body.stream ?? false }) as …`.
- **Always streaming** (`param_discriminator: null`): one signature returning `APIPromise<Stream<E>>`,
  with `stream: true`.
- **JSONL:** `APIPromise<JSONLDecoder<E>>` through `_thenUnwrap((_, props) =>
  JSONLDecoder.fromResponse(props.response, props.controller))` with `__binaryResponse: true` (MB-1).
- **Fills:** each handler renders as an `if` in declared order, first match wins (contract 2); `event_type`
  lists become `||` chains, `null` is `sse.event === null`.
- **Refusal lifted:** `nonJsonResponse` is gone from TS; the owners constant drops it.
- **Parity:** `refuse.jsonl-response` and `refuse.streaming-config` are removed; the planned
  `wire.messages.batches.results.jsonl` and `wire.messages.create.streaming` become wire cases due at
  `m2b` (tally −2; the request is compared, and an injected SSE body is used if Prism cannot serve one).

**Tests:** `create has three overloads and stream: body.stream ?? false`; `an always-streaming method
returns APIPromise<Stream<E>>`; `results writes JSONLDecoder through _thenUnwrap`; `the handler fill for
acceptance 1's list is a done if, then a yield`; `a dual-mode fixture compiles under strict`; the two
parity wire cases.

- [ ] Steps 1–5 (`pnpm test:parity`: 39 passed, 3 skipped). Commit
  `feat(target-typescript,parity): write streaming overloads, JSONL decoders and rendered handlers`.

### Task 74: F14 SSE/JSONL fixtures, scenarios and status (Gate M2-Q41)

**Files:** `conformance/fixtures/streaming/`, `streaming-handlers/`, `streaming-default/`;
`conformance/scenarios/streaming/*.yml`; [F14](../../02-spec/f14-streaming-and-websockets.md) status note.

**Fixtures.** `streaming`: `on_event` exactly `[{data_starts_with: "[DONE]", handle: done}, {kind:
fallthrough, handle: yield}]`; `messages.create` dual mode; `batches.results` with `streaming: {type:
jsonl, param_discriminator: null}`. `streaming-handlers`: `[DONE]` → `done`, `event_type: error` →
`error`, `event_type: stop` → `break`, `event_type: ping` → `continue`, `event_type: [message, null]` →
`yield` with `error_property: error`. `streaming-default`: no `on_event`; `events.tail`
(`param_discriminator: null`); `batches.export` (JSONL response, no block, MB-1).

**Scenarios** (`streaming` row):
- `f14-acceptance-1`: chunks of three JSON events then `data: [DONE]` → `consumeStream` result of 3 items.
- `f14-acceptance-2` (`streaming-handlers`): `event: error` with `{message: overloaded}` → error kind
  `client`, `errorClass api`, message `equals overloaded` (an `APIError` with no status).
- `f14-acceptance-3` (`streaming-handlers`): two calls. Call 1: an event, `event: stop`, then eight
  events 100 ms apart → 1 item, `responseEnd closedByClient`. Call 2: an event, `[DONE]`, then three events
  100 ms apart → 1 item, `responseEnd finished`.
- `f14-acceptance-4` (`streaming`): `stream: false` (`await`, JSON 200) → the full object; `stream: true`
  (`consumeStream`) → items; bodies `stream: false` and `stream: true`.
- `f14-handler-continue`, `f14-unmatched-skipped` (`event: unknown`), `f14-default-fallthrough`
  (`streaming-default`), `f14-error-property`, `f14-sse-fields` (multi-line data, comments, `id`, `retry`),
  `f14-user-break` (`breakAfter: 1` → `closedByClient`), `f14-error-before-stream` (400 → status 400, no
  item), `f14-retry-before-stream` (503 then chunks → 2 requests, items), `f14-jsonl`, `f14-jsonl-unconfigured`.

- [ ] Steps 1–5 as task 70. Commit `test(conformance): prove F14 SSE and JSONL handling as scenarios`.

Tasks 75–88 and the names to confirm continue on [part 3](m2b-capabilities-plan-tasks-3-v1.md).
