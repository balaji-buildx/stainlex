---
title: M2b capabilities plan tasks (v1) — tasks 60–66
version: 1
status: draft — approved by controller under the user's overnight delegation (2026-11-06)
milestone: M2b
---

# M2b capabilities plan tasks (v1): tasks 60–66

These are the step 0 and harness task bodies of the [M2b capabilities plan](m2b-capabilities-plan-v1.md).
The plan page holds the Global Constraints, the decisions (M2-Q*n*, MB-*n*), the cross-plan assumptions
(cited "assumption *n*"), the execution order and the format-extension and fixture tables.

**Conventions.** "TS" is `packages/targets/typescript/src/`, "runtime" is
`packages/targets/typescript/runtime/src/`, "driver" is `packages/targets/typescript/conformance/src/`
(harness tasks 14–15) and "conformance" is `packages/conformance/`. Every task has five steps: failing
tests; FAIL; implement; PASS with the plan page's per-task gates; one commit with no attribution trailer.

---

## Step 0

### Task 60: Evidence, research and spec amendments (wiki only; Gate M2-Q19, Q20, Q24, Q25)

**Files** (all wiki; dated appends on versioned pages, dated status notes on spec pages):
- [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md): a section
  "M2b reads (2026-11-xx)" with rows **AN-M2b 1–10**, paraphrased, each citing the AN 0.85.0 `src/` path:
  1. `internal/uploads.ts`: `Uploadable`, `checkFileSupport`, `getName`, `makeFile`, the fallback name
     `unknown_file`; `multipartFormRequestOptions` and `maybeMultipartFormRequestOptions`; `createForm`.
  2. `addFormValue`: scalars as text parts, objects as `key[name]`, arrays as `key[]`, a `TypeError` on
     `null`, `Response` and async iterables buffered into a `File`, the TODO on configurable formats.
  3. `internal/to-file.ts`: `toFile(value, name?, options?)`, `ToFileInput`, the blob-like checks.
  4. `internal/shims.ts`: `ReadableStreamFrom`, `ReadableStreamToAsyncIterable`, `CancelReadableStream`.
  5. `core/streaming.ts`: `Stream(iterator, controller)`, `fromSSEResponse`, `fromReadableStream`, `tee`,
     `toReadableStream`, `_iterSSEMessages`, the SSE decoder; the consumed-stream error; `break` aborts the
     controller in `finally`; the event names it hard-codes are the rendered `on_event` (not copied).
  6. `internal/decoders/line.ts` and `jsonl.ts`: `LineDecoder`, `findDoubleNewlineIndex`,
     `JSONLDecoder.fromResponse(response, controller)`.
  7. `internal/parse.ts`: the `stream` branch (`__streamClass`), `204` gives `null`, `__binaryResponse`
     returns the `Response`, JSON by media type, otherwise text.
  8. `internal/request-options.ts`: `stream`, `__binaryResponse`, `__streamClass`.
  9. `resources/beta/files.ts:94,137`: the download's `Accept` header and `__binaryResponse`; the upload's
     `multipartFormRequestOptions`; `resources/messages/batches.ts:164-166`: JSONL through `_thenUnwrap`.
  10. `resources/messages/messages.ts`: the three `create` overloads, `stream: body.stream ?? false`, and
      the `MessageCreateParamsBase`, `…NonStreaming`, `…Streaming` types.
- The same page, rows **LI-M2b 1–3**: lithic-node v0.143.0 `src/resources/webhooks.ts` (method names,
  parameter order, sync or async, the key option and its env var, the error raised), its `package.json`
  `standardwebhooks` version, and the `standardwebhooks` library at that version (S29: `whsec_` strip,
  base64 key, `{ format: 'raw' }`, the 5-minute tolerance, any-`v1,` match, `WebhookVerificationError`).
  Fetched at the tag; read only.
- The same page, rows **WS-M2b 1–n** (M2-Q24, D38 archive research): the Stainless WebSockets guide (S7,
  already in raw 05) and any Stainless-generated TypeScript SDK that ships a `websocket` method, read at a
  tag. Record what is found for: the class names and entry points, the reconnect handler's signature, the
  reconnect defaults, the close codes, the queue limit. Where nothing is found, record "not observed".
  Pin the `ws` and `@types/ws` versions such an SDK uses, else the current 8.x release.
- **Spec amendments** (design appendix §D, M2b rows), each a dated note:
  - [F15](../../02-spec/f15-file-uploads.md) contract 1: nested values as `key[name]` and `key[]` parts
    (M2-Q19); contract 2: fallback `unknown_file` (M2-Q19); contract 3: TS honours `array_format` when set
    (M2-Q21); contract 5 and acceptance 4: uploads are buffered, so bytes and stream uploads are both
    retried (M2-Q20); contract 4 and 6 additions: `null` in a form throws, "not buffered unless asked"
    holds for responses only, NDJSON request bodies are refused until M3 (M2-Q22).
  - [F14](../../02-spec/f14-streaming-and-websockets.md): acceptance 5 is M2b scope for TS (D63); add
    `WebSocket/EventDiscriminatorNotAnEnum` and `…EventMissingDiscriminator` (both Warning in the
    catalogue); `require_websocket_dependencies` cites the config reference (MB-6); contract 3's
    reconnect defaults stay UNCONFIRMED with MB-8's values.
  - [F17](../../02-spec/f17-webhooks.md): only if LI-M2b 1 differs from MB-12, its TS surface line.
  - [Architecture v2](../architecture-v2.md) and [code conventions](../conventions/code-conventions-v1.md)
    §0: dated append naming the templated runtime files after M2b: `client-base.ts`,
    `internal/utils/query.ts` (M2a), `internal/uploads.ts` and `core/streaming.ts` (M2b).
  - [Design appendix](m2-design-appendix-v1.md) §G: dated note that the runtime-matrix runner is built in
    M2b (task 84) and consumed by M2c (assumption 4).

**Pinned.** No row is copied text. A behaviour the reads do not show stays UNCONFIRMED. If WS-M2b changes
any part of MB-8, the note says which and tasks 75–78 follow the note.

- [ ] **Step 1:** Write the rows and amendments. **Step 2:** `python tools/verify-wiki.py` PASS.
- [ ] **Step 3:** Commit `docs(wiki): record the M2b reference reads and amend F14, F15 and the runtime rules`.

### Task 61: Splits before the lanes grow them (R33)

**Files** (behaviour unchanged):
- sdk-model `services/type-reference.service.ts` (299 counted): move the reference-walking half
  (`resolveSchema`, `findSchema`, `followReferences`, `followUndeclared`, `expandUndeclared`,
  `enterReference`, `enterChild`, `startWalk`) into `services/schema-reference-walk.service.ts`; the
  building half (`buildTypeReference`, `buildObject`, `buildType`, `buildFromSchema`, …) stays. If the
  measured seam falls elsewhere, the builder names the split in the commit. Tasks 67 (file primitive) and
  79 (event unions) grow this file.
- sdk-model `services/resource-mapping.service.ts` (263): move the alias half (resolution, `to`, the
  alias `Config/NotYetHonoured` keys, `Method/AliasTargetInvalid`) into
  `services/alias-method-mapping.service.ts`. The `websocket`/`webhook_unwrap` refusal stays here for now;
  tasks 75 and 79 replace each half with one dispatch line into their own services.
- `sdk-model.module.ts` builds both. Re-measure every touched file and function.

**Tests:** the existing specs stay green unchanged; `the alias specs pass against AliasMethodMappingService`
(moved, not rewritten).

- [ ] **Step 1:** Measure both files. **Step 2:** Run `packages/sdk-model`; PASS before.
- [ ] **Step 3:** Split. **Step 4:** PASS after; `pnpm test:parity` unchanged; the M1 e2e unchanged.
- [ ] **Step 5:** Commit `refactor(sdk-model): split type-reference and resource-mapping before M2b grows them`.

### Task 62: The conformance devDependencies (D78; Gate M2-Q24, Q25)

**Files:** conformance `package.json` gains `devDependencies` `ws`, `@types/ws` and `standardwebhooks`, each
pinned exactly at task 60's versions; `pnpm-lock.yaml` through `pnpm install` (the one network step of
M2b, as M2a task 10's `ajv`). `tools/harness.spec.ts`: a case that no package but
`@stainlex/conformance` declares `ws` or `standardwebhooks`.

**Pinned.** Node resolves them for a fixture under `packages/conformance/.fixtures/<name>/` by walking up
(design §5.2). No generated SDK file changes.

- [ ] **Step 1:** Write the harness case. **Step 2:** FAIL. **Step 3:** Add and install.
- [ ] **Step 4:** PASS; `node -e "require.resolve('ws', {paths: ['packages/conformance/.fixtures/x']})"`
  resolves. **Step 5:** Commit `build(conformance): pin ws, @types/ws and standardwebhooks for fixtures`.

---

## Step 1: the harness (lane H)

Each task extends the harness's schema, server, comparison or driver test-first, cites the harness tasks
it extends, and adds its row to the harness plan's format-extensions table (task 63 adds the M2b block and
the M2b fixture rows in one dated append; 64–66 fill their rows).

### Task 63: Chunked responses, the stream end and `consumeStream` (extends harness 10, 11, 13, 15)

**Files:** conformance `enums/scripted-action.enum.ts`, `enums/call-mode.enum.ts`, a new
`enums/response-end.enum.ts`, `interfaces/i-scripted-response.ts`, `i-scenario-call.ts`,
`i-recorded-request.ts`, `i-expected-request.ts`, `schemas/scenario.schema.ts`,
`services/node.scripted-server.ts`, `services/request-log-comparison.service.ts` and their specs; driver
`call-runner.ts` and its spec.

**Interfaces.**
```
ScriptedAction += chunks          ResponseEnd { finished, closedByClient }      CallMode += consumeStream
IScriptedResponse += chunks?: string[]; chunkDelayMs?: number
IRecordedRequest  += responseEnd: ResponseEnd | null; chunksWritten: number
IExpectedRequest  += responseEnd?: ResponseEnd
IScenarioCall     += breakAfter?: number     // consumeStream only
```

**Pinned.**
- `chunks` needs `status` and `chunks`; the server writes the head (with the scripted `content-type`),
  then each chunk as written, `chunkDelayMs` apart (default 0), then ends.
- `responseEnd` is `closedByClient` when the socket closes before `response.writableFinished`, else
  `finished`; `null` for every other action. `chunksWritten` counts chunks fully written before that.
- `consumeStream`: `await` the call, then `for await` the result, collecting each item as JSON. With
  `breakAfter: n` the driver leaves the loop after `n` items (F14 contract 8). An error thrown mid-stream is
  the call's error outcome; items read before it are lost (the outcome is the error).

**Tests:** `chunks [a, b] with 50 ms answers both and records finished, 2`; `a client abort after chunk 1
of 5 records closedByClient and chunksWritten < 5`; `responseEnd closedByClient against expected finished
fails naming request 0`; `consumeStream collects [1, 2, 3]`; `breakAfter 1 returns [1] and calls return()
on the iterator`; `chunks without chunks is refused at load`.

- [ ] Steps 1–5. Commit `feat(conformance,target-typescript): script chunked responses and consume streams`.

### Task 64: Request bytes, multipart parts, `binary`, file arguments and `downloadToFile` (MB-10, MB-11, MB-17)

**Files:** conformance `interfaces/i-recorded-part.ts`, `i-expected-part.ts`, `i-expected-bytes.ts`,
`i-scripted-binary.ts`, `i-file-argument.ts`; `constants/byte-cycle.constant.ts`; the schema, server,
comparison and loader; `scenario-run.service.ts` (harness 17) to materialise file arguments; driver
`call-runner.ts`.

**Interfaces.**
```
IRecordedRequest += bodySize: number; bodySha256: string; parts: IRecordedPart[] | null
IRecordedPart    { name: string; filename: string | null; contentType: string | null; size: number; sha256: string; text: string | null }
IExpectedBody    += multipart?: IExpectedPart[]; bytes?: IExpectedBytes
IExpectedPart    { name: string; filename?: IValueMatcher; contentType?: IValueMatcher; text?: string; bytes?: IExpectedBytes }
IExpectedBytes   { byteCycleSize: number }            // content is the byte cycle of that length
IScriptedBinary  { size: number; chunkSize: number; hangAfterBytes?: number }
IFileArgument    { name: string; type?: string; size: number; source: FileSource }   // FileSource { path, bytes, stream }
CallMode += downloadToFile     IScenarioCall += readBytes?: number
```

**Pinned.**
- The **byte cycle** of length `n` is byte `i = i mod 251`, defined once in `byte-cycle.constant.ts`; the
  server's `binary` bodies and the runner's file arguments both use it, and the comparison hashes it.
- **Parts** are parsed by `new Request(url, { method, headers, body }).formData()` for
  `multipart/form-data` only, in wire order; a file part's `size` and `sha256` are of its bytes, a text
  part's `text` is its value. Neither boundary nor part order beyond `multipart` list order is asserted.
- `multipart` matches one for one, in order; `bytes` compares size and hash.
- **File arguments.** An `args` value `{ $file: … }` is written by the runner to
  `runs/<key>/files/<name>` before the driver starts, and passed to the driver as
  `{ $file: { path, name, type, source } }`. The driver turns it into the native input: `path` →
  `fs.createReadStream(path)`; `bytes` → `await toFile(readFileSync(path), name, { type })`; `stream` →
  `await toFile(asyncIterableOf(path), name, { type })`. The driver template never imports an SDK symbol
  statically (it type-checks with no SDK beside it, and M2a fixtures have no `toFile`): it reads `toFile`
  from the module object of its existing `await import(<root>/build/sdk/src/index)`, and a missing
  `toFile` is a fault.
- `binary` writes the byte cycle in `chunkSize` pieces; with `hangAfterBytes` it stops writing after that
  many bytes and keeps the socket open.
- `downloadToFile` awaits the call (a `Response`), pipes `response.body` to `runs/<key>/download.bin`
  with `stream.pipeline`, stops after `readBytes` bytes when set (aborting through the call's signal), and
  returns `{ bytesWritten, sha256 }` of the file.

**Tests:** `a 3-part multipart is recorded as name, filename, content-type, size, sha256`; `a 1 MiB file
part matches bytes {byteCycleSize: 1048576}`; `a binary body hashes to the byte cycle and bodySize 4096`;
`binary hangAfterBytes 65536 writes 65536 then hangs, and stop() resolves`; `the runner writes
runs/k/files/report.pdf of 1048576 bytes`; `downloadToFile readBytes 65536 returns 65536 and the cycle's
hash`; `a $file without size is refused at load`.

- [ ] Steps 1–5. Commit `feat(conformance,target-typescript): record request bytes and multipart parts, script binary bodies`.

### Task 65: The scripted WebSocket server, the `ws` guard and `webSocketSession` (MB-9; extends 10, 11, 13–16)

**Files:** conformance `interfaces/i-web-socket-step.ts`; `ScriptedAction.webSocket`; the server attaches a
`ws` `WebSocketServer({ noServer: true })` to the HTTP server's `upgrade` event; the schema and comparison;
driver `ws-guard.ts` (new), `call-runner.ts`, `driver.ts`; TS `constants/conformance-option-names.constant.ts`
(request option `reconnect`).

**Interfaces.**
```
IWebSocketStep { send?: JsonValue; receive?: number; waitMs?: number; close?: number; terminate?: true }  // exactly one key
IScriptedResponse += webSocket?: IWebSocketStep[]
IRecordedRequest  += webSocketMessages: JsonValue[] | null; closeCode: number | null
IExpectedRequest  += webSocketMessages?: JsonValue[]
CallMode += webSocketSession     IScenarioCall += session?: IWebSocketStep[]
```

**Pinned.**
- A GET with `Upgrade: websocket` takes the route's next response, which must be `webSocket`; it is
  recorded as a request (headers, query) whose `webSocketMessages` are the client's messages, parsed as
  JSON, and whose `closeCode` is the code the server saw.
- Server steps run in order: `send` writes JSON; `receive: n` waits for `n` client messages; `close: c`
  sends a close frame with `c`; `terminate` destroys the TCP socket with no close frame, which the client
  sees as 1006 (Review Focus 5).
- **The guard (MB-9).** Before importing the SDK, the driver resolves `ws` from `<root>/build/sdk` and
  replaces its module-cache exports with a subclass of `WebSocket` whose constructor rewrites a
  `*.conformance.invalid` host to the server (`ws:` for `http:`) and refuses any other origin into
  `refusedOrigins` (the constructor throws). The `fetch` guard is unchanged.
- `webSocketSession` resolves the WebSocket entry (task 66) by a dynamic `import()` of
  `<root>/build/sdk/src/<webSocketEntry.modulePath>` (never a static import; a missing module or class is
  a fault) and constructs it with the client and the mapped options; `reconnect: continue` installs a handler returning `true`. Client steps: `send`;
  `receive: n` awaits `n` server events through async iteration; `waitMs`; `close: c`. The result is
  `{ received: JsonValue[], closeCode: number | null, reconnects: number }`.

**Tests:** `a session sends {type: ping} and receives {type: pong}, both recorded`; `terminate makes the
client see 1006`; `close 1000 is recorded as closeCode 1000`; `the ws guard rewrites
wss://rt.conformance.invalid/x to the server and refuses ws://example.com`; `a WebSocket step with two keys
is refused`.

- [ ] Steps 1–5. Commit `feat(conformance,target-typescript): script WebSocket sessions behind a localhost guard`.

### Task 66: Call shapes, webhook signing directives and `missing` (MB-16; extends 10, 13, 14, 16)

**Files:** writer-kit `enums/conformance-call-shape.enum.ts`, `interfaces/i-conformance-web-socket-entry.ts`,
`interfaces/i-conformance-method-name.ts`; conformance `interfaces/i-webhook-signing.ts`,
`enums/webhook-signature-kind.enum.ts`, `i-scenario-call.ts`, `i-scenario-outcome.ts`, the schema and
comparison; driver `webhook-signer.ts` (new), `call-runner.ts`; TS `typescript.conformance-driver.ts`.

**Interfaces.**
```
ConformanceCallShape { request, webhookUnwrap, webSocket }
IConformanceMethodName += callShape: ConformanceCallShape; hasRequestOptionsArgument: boolean;
                          webSocketEntry: IConformanceWebSocketEntry | null
IConformanceWebSocketEntry { modulePath: string; className: string }     // relative to build/sdk/src
IWebhookSigning { secret: string; payload: string; timestampOffsetSeconds: number;
                  signatures: WebhookSignatureKind[]; alterBodyAfterSigning?: true; omitHeaders?: string[] }
WebhookSignatureKind { valid, stale, wrongKey }
IScenarioOutcome += missing?: true        IDriverCallOutcome += missing?: true
```

**Pinned.**
- Every existing name-map entry is `request` with `hasRequestOptionsArgument: true` (bytes of
  `name-map.json` change; no SDK file does).
- **Signing (MB-16).** For a call with `webhook`, the driver sets `args.body` to `payload` (one byte
  flipped when `alterBodyAfterSigning`), and `args.headers` to `webhook-id` `msg_conformance`,
  `webhook-timestamp` now plus the offset, and `webhook-signature` one `v1,<sig>` per entry: `valid` signs
  with `secret`; `stale` signs the same content one second earlier; `wrongKey` with another key. The key
  bytes follow F17 contract 3 (`whsec_` stripped and base64-decoded; or raw). `omitHeaders` drops headers.
- **`missing`.** An unknown target is now the outcome `{ missing: true }` (harness 14 made it a fault); the
  comparison fails it unless the expectation says `missing: true`. An unknown option stays a fault.
- **Error class.** The driver's `error-kind.ts` maps `WebhookVerificationError` to the neutral key
  `webhook_verification` (kind `client`), beside client task 31's keys.
- **Dispatch.** `webhookUnwrap` calls pass `body`, then `{ headers, key }` when the entry has params, and
  never a request-options argument; `webSocket` entries are only valid in `webSocketSession` (a fault
  otherwise).

**Tests:** `the signer reproduces the Standard Webhooks vector from task 60 at its own timestamp`; `two
signatures valid and stale give "v1,a v1,b"`; `alterBodyAfterSigning changes one byte`; `an unknown target
is missing, and fails against an expected result`; `expected missing passes`; `name-map entries carry
callShape request`.

- [ ] Steps 1–5. Commit `feat(writer-kit,conformance,target-typescript): add call shapes, webhook signing and missing targets`.

Tasks 67–74 continue on [part 2](m2b-capabilities-plan-tasks-2-v1.md).

---

**Appended 2026-11-07 (M2b task 66): corrections to the task 65 and task 66 text, as built.**

- **Task 65, `reconnect: continue`.** The handler returns nothing, not `true`. Task 76's
  `WebSocketConnection` reads a handler's result as void or overrides, and `true` would throw inside its
  reconnect loop. Returning nothing reconnects with the same query and headers, which is what "returning
  `true`" meant.
- **Task 66, webhook dispatch.** A verified `webhookUnwrap` entry is called `(body, { headers, secret })`,
  with `headers` required, and an unverified one `(body)` (OD-12 names the per-call key `secret`, not
  `key`; OD-33, OD-34). The name map says so through `positionalArguments: ['body']` and
  `hasParamsArgument` (true exactly when the method has a key), so `secret` is an ordinary call argument.
  A missing signature header raises standardwebhooks' `WebhookVerificationError`, which the driver
  reports as kind `client`.
- **Task 66, the neutral key.** `webhook_verification` needs client task 31's `IExpectedError.errorClass`
  and its key table, which are not built yet. Task 66 adds no `errorClass` field; the key is added beside
  task 31's when that lands (task 81 already waits on task 31).
- **Task 66, sessions.** A `webSocketSession` passes only `query` and `reconnect` to the class; any other
  mapped request option is a fault (task 65 concern 6).
- **Task 66, the signing key.** `IWebhookSigning` carries no encoding, so a `whsec_` secret is stripped and
  base64-decoded and any other secret is used as its UTF-8 bytes (a harness rule, UNCONFIRMED against a
  Stainless source).
