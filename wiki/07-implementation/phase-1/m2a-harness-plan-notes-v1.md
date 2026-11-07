---
title: M2a harness plan notes (v1) — dated appends to the harness plan
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a harness plan notes (v1)

These dated appends were moved here, unchanged, from the [M2a harness plan v1](m2a-harness-plan-v1.md) on
2026-11-07, because that page passed its 400-line budget. Versioned pages are never overwritten, so the
plan keeps a dated pointer to this page. "The two tables above" and "the task 63 block above" in the text
below mean the plan's [format extensions](m2a-harness-plan-v1.md#format-extensions-made-by-later-tasks)
and [M2a fixtures](m2a-harness-plan-v1.md#m2a-fixtures) tables, and the blocks on this page. Later tasks
add their extension rows to this page.

## M2b format extensions and fixtures (tasks 63–65)


**Appended 2026-11-07 (M2b task 63): the M2b format extensions and fixtures.** These rows join the two
tables above from the [M2b capabilities plan](m2b-capabilities-plan-v1.md#m2b-format-extensions-and-fixtures).
Tasks 64–66 add their extension rows to this block.

| Extension | Owning task | Extends harness tasks |
|---|---|---|
| `ScriptedAction.chunks` (needs `status` and `chunks`; no `body`, `rawBody` or `delayMs`); `IScriptedResponse.chunks?: string[]`, `chunkDelayMs?` (default 0; both only on `chunks`); recorded `responseEnd: ResponseEnd \| null` (`finished`, `closedByClient`; `null` for every other action) and `chunksWritten`; `IExpectedRequest.responseEnd?` | M2b 63 | 10, 11, 13 |
| `CallMode.consumeStream`; `IScenarioCall.breakAfter?: number` (1 or more, only on `consumeStream`; a harness choice, not Stainless behaviour) | M2b 63 | 10, 15 |

| Fixture | Owning task | Purpose |
|---|---|---|
| `uploads` | M2b 70 | Multipart upload with a file, `tags` and a nested object; binary download; binary and text request bodies; a text response; a form-urlencoded body |
| `uploads-repeat` | M2b 70 | `multipart_settings.array_format: repeat` (F15 acceptance 2) |
| `streaming` | M2b 74 | F14 acceptance 1's exact handler list; dual-mode SSE `messages.create`; JSONL with a `streaming` block |
| `streaming-handlers` | M2b 74 | `done`, `error`, `break`, `continue` and `yield` on distinct triggers, no fallthrough (unmatched skip) |
| `streaming-default` | M2b 74 | No `on_event` (M2-Q41 default); an always-streaming method; JSONL without `streaming` (MB-1) |
| `websocket` | M2b 78 | One `websocket` method with client and server event unions |
| `webhooks` | M2b 81 | Synthetic OpenAPI 3.1 `webhooks`; `unwrap` (base64 key), `unwrap_raw` (`utf-8`), `unsafe_unwrap` (`null`) |

**Appended 2026-11-07 (M2b task 64): request bytes, multipart parts, `binary`, file arguments and
`downloadToFile`.** These rows extend the task 63 block above (MB-10, MB-11, MB-17).

| Extension | Owning task | Extends harness tasks |
|---|---|---|
| The byte cycle: byte `i` is `i mod 251`, declared once in `byte-cycle.constant.ts` (`createByteCycle`, `hashByteCycle`) | M2b 64 | 10, 11, 13, 17 |
| Recorded `bodySize`, `bodySha256` (the SHA-256 of no bytes until the body is read) and `parts: IRecordedPart[] \| null`. Parts come from `Request.formData()`, for `multipart/form-data` only, in wire order. `null` is recorded for another content type and for a multipart body that does not parse. A text part has `filename` and `contentType` `null` and its `text`; a file part has `text: null`. Bodies are read by `RequestBodyService` | M2b 64 | 11 |
| `IExpectedBody.multipart?: IExpectedPart[]` and `bytes?: IExpectedBytes` (`byteCycleSize`). `multipart` checks the count, then each part in order. A part's `filename` and `contentType` matchers allow no `sameAs`, and their patterns are compiled at load. `bytes` compares the size, then the hash. Bodies are compared by `RequestBodyComparisonService` | M2b 64 | 10, 13 |
| `ScriptedAction.binary` with `IScriptedBinary { size, chunkSize, hangAfterBytes? }`. It needs `status` and `binary`, takes no `body`, `rawBody` or `delayMs`, and no other action takes `binary`. It writes the byte cycle in `chunkSize` pieces and honours `drain`. With `hangAfterBytes` it stops there and never ends, and `settle` does not wait for it. `ScriptedResponseWriterService` writes the `respond` and `binary` answers | M2b 64 | 10, 11, 12 |
| `$file` arguments (`IFileArgument { name, type?, size, source: FileSource }`, `FileSource { path, bytes, stream }`), checked on top-level `args` values. `name` is one path segment, never `.` or `..`. `ScenarioRunService` writes the byte cycle to `runs/<key>/files/<name>` and passes the driver `{ $file: { path, name, type, source } }`. `runsDirectoryName` and `filesDirectoryName` are now conformance constants, which core reads | M2b 64 | 10, 17, 18 |
| `CallMode.downloadToFile`; `IScenarioCall.readBytes?` (1 or more, only on `downloadToFile`; a harness choice). The driver pipes the `Response` body to `runs/<key>/download.bin`. With `readBytes` it stops there and aborts the call's signal. It reports `{ bytesWritten, sha256 }` of the file. File arguments are opened per invocation; `toFile` is read from the SDK's module object, and a `bytes` or `stream` argument with no `toFile` is a fault | M2b 64 | 14, 15 |

**Appended 2026-11-07 (M2b task 64, fix round 1).** These are corrections to the task 64 rows above.
- **File arguments.**
  - A `$file` is valid only as a top-level `args` value. One deeper in a value is refused at load, at its `$file` node.
  - The driver opens only argument-level values: positional values and the params object's own members.
  - File names are unique without regard to case.
  - The harness types the driver's value as `IDriverFileArgument` and `IDriverFileArgumentValue`, and the template's drift check mirrors both.
- **`binary`.**
  - `hangAfterBytes` must be below `size`.
  - No `content-length` is added. Node frames the body with chunked encoding.
  - When `stop` drops a hanging socket mid-body, undici's `fetch` reports a clean end of a `connection: close` message. With a scripted `content-length` it rejects with `terminated` instead. So a scenario that needs the truncation detected scripts that header.
- **Timing.** `abortAfterMs` now starts once the file arguments are open.
- **Names.** `RequestBodyService` is now `RequestBodyReaderService`, and the template's `ICallEnvironment` is now `ICallContext`. Both names are still unconfirmed.

**Appended 2026-11-07 (M2b task 65): the scripted WebSocket server, the `ws` guard and `webSocketSession` (MB-9).**

| Extension | Owning task | Extends harness tasks |
|---|---|---|
| `IWebSocketStep { send?, receive?, waitMs?, close?, terminate? }`, exactly one key. Server steps take `send`, `receive`, `close` and `terminate`; client steps take `send`, `receive`, `waitMs` and `close`; the other side's key is refused at load. `close` must be a code `ws` can send (1000–1003, 1007–1014, 3000–4999), a harness choice `ScriptedAction.webSocket` with `IScriptedResponse.webSocket`; it takes no status, header or body key, and no other action takes `webSocket`. A `GET` with `Upgrade: websocket` takes the route's next response: `webSocket` is accepted through a `WebSocketServer({ noServer: true })` per server start (`ScriptedWebSocketService`); anything else, or no route, is answered 599 and recorded unmatched. A plain request that draws `webSocket` is answered 599 and recorded unmatched. `receive: n` counts on from the messages already received. `settle` waits for accepted sockets to close (`pendingChunkResponses` is now `pendingResponseEnds`); `stop` terminates them `IRecordedRequest.webSocketMessages: JsonValue[] \| null` (each message parsed as JSON, else kept as text) and `closeCode: number \| null` (1006 for no close frame); `IExpectedRequest.webSocketMessages?`, compared exactly | M2b 65 | 10, 11, 12, 13 |
| `CallMode.webSocketSession`; `IScenarioCall.session?`, required exactly on that mode. The driver reads `webSocketEntry` from the method's name-map entry through a guard (task 66 types it), imports `build/sdk/src/<modulePath>` dynamically (a missing entry, module or class is a fault), builds the class with the client and the mapped request options, takes its iterator at once, runs the steps, then reads on to the `close` item. `receive` counts `message` items, `reconnects` counts `reconnected` items. Result `{ received, closeCode, reconnects }`. `reconnect: continue` passes `{ onReconnecting: () => undefined }`, because task 76's runtime has no `true` result; any other value is a fault. The TS name map gains the request option `reconnect` The `ws` guard (`ws-guard.ts`): before the SDK is imported, `ws` is resolved from `build/sdk` and its module-cache exports become a subclass of `WebSocket` that rewrites a `*.conformance.invalid` host to the server (`ws:` for `http:`) and throws on any other origin, recording it in `refusedOrigins`. `ws`'s own members are copied onto the subclass, whose `WebSocket` names itself, because `import * as WS` copies only own members. Nothing is installed when `ws` does not resolve | M2b 65 | 14, 15, 16 |

## Amendment, 2026-11-07 (M2a client task 27)

This amends "The scenario format"; the text above stays as written. Client task 27 extends harness tasks
13 and 14:
- `IExpectedError` gains `message?: IValueMatcher`, which checks the error's message as the one value of a
  value list (`equals`, `present`, `absent` or `pattern`). The schema refuses `sameAs` there, because it
  names a recorded request, which has no message.
- The loader compiles a message `pattern` as it compiles every other one, so a bad regular expression is
  refused at load, at its node.
- `OutcomeComparisonService` reports a mismatch as `call <n> error message: expected …, got '<message>'`.
- The first user is the `client` row: `f10-acceptance-2` (`{kind: client, message: {pattern:
  ACME_API_KEY}}`) and `f10-acceptance-4` (`{pattern: Ambiguous URL}`), against the new fixture
  `client-core`.
