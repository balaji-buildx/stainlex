---
id: F22
title: Python target, headers, idempotency and logging notes
status: notes
area: target
phase: 2
depends_on: [F22]
stainless_keys: []
---

# Python target: headers, idempotency and logging (M5 task 415)

Dated notes of task 415 (headers, idempotency, logging, JSON Lines `on_event`), kept out of [Python](f22-python.md) to hold that page under the
400-line budget. Webhooks and WebSockets are on [their own page](f22-python-webhooks.md). The page is named for the companion convention, but holds only the task 415 notes: a later task with notes of its own takes its own page. Front matter and `stainless_keys` stay on the main page.

**Update 2026-11-14 (task 415).** Idempotency, timeouts, logging and the platform headers. Evidence letters: I =
isaacus-python `@12b6674`, A = anthropic-sdk-python `@40155da`, O = OneBusAway python-sdk `@b90fe1f`, L =
lithic-python `@a345491`, P = openai-python v2.53.0 `@5e36cd3`.
- **Already in the runtime, now tested.** A non-GET call makes one `stainless-python-retry-<uuid>` key before its first
  attempt and every retry reuses it (`O _base_client.py:979-982`). Every attempt sends the six platform headers, the
  retry count and the read timeout (the call's own, else the client's `60`) (`O _base_client.py:450-457,2058-2067`), the
  `User-Agent` and a JSON `Content-Type` on a call with a body. The two omitted-behaviour warnings for them are gone.
- **Idempotency header (UNCONFIRMED shape).** `client_settings.idempotency.header` is lifted from the refusals. The
  client sets `self._idempotency_header = "<header>"` after the base constructor, and a method that is not a GET takes
  `idempotency_key: str | None = None` after the keyword tail and passes it to `make_request_options`. The attribute is
  `None` in I, O, L and A and no pinned SDK sets it or shows the keyword (`O _base_client.py:1950-1978` is the
  runtime's end of it), so both follow F12 contract 7. A caller's key or explicit header is never replaced.
- **`<PREFIX>_CUSTOM_HEADERS`.** Both constructors read it, one `Name: value` per line, the `default_headers` argument
  winning (`O _client.py:158-166,520-528`, `L _client.py:211-218,647-654`).
- **`<PREFIX>_LOG`.** The package root calls `_setup_logging()` (`O __init__.py:40,89`): `debug` and `info` turn the
  package and httpx loggers on; any other value leaves them alone.
- **Redaction (UNCONFIRMED, F18 contract 8).** `Authorization`, `Proxy-Authorization` and the cookie headers, and the
  header and query names the client's schemes send a key in, are logged as `***`: in the request options line, in
  both URLs the client and httpx log, and in the response headers. A filter in `_utils/_logs.py` does it; the generated
  client registers its names. P's `SensitiveHeadersFilter` (`P _utils/_logs.py:11-41@5e36cd3`) redacts three header names as `<redacted>`. The `<redacted>` text is not followed, because the F18 TypeScript status note, the TypeScript target and the shared scenarios write `***`.
- **`omit_stainless_headers` (UNCONFIRMED).** No Python SDK shows it. The client sets `_omit_stainless_headers = True`,
  which the base client reads to send no `X-Stainless-*` header and gives `{}` for the platform headers, and the client
  leaves out its own `X-Stainless-Async`. A header the caller names is still sent. The `User-Agent` stays.
- **Known gap (UNCONFIRMED).** `with_raw_response` and `with_streaming_response` still send the internal
  `X-Stainless-Raw-Response` header under `omit_stainless_headers` (`runtime/templates/_response.py`), because the base
  client reads it back from the request. F18 contract 10 says every `X-Stainless-*` header, so this is open; no Python
  source shows whether Stainless strips it. A later task owns it. No scenario tests it.
- **JSON Lines `on_event` (F14 contract 6, ruling ON-62).** `_decoders/jsonl.py` is a template. Each line is a
  `ServerSentEvent` with no event name, so only the `data_starts_with` and fallthrough handlers apply, with the same
  actions as `_streaming.py`; `error` raises the status-less `APIError`. The connection is closed however the loop ends.
  A JSON Lines method is still refused (task 407), so no SDK ships the decoder yet (lifted by task 437, below). The
  Python conformance driver maps
  a status-less `APIError` to `errorClass: api`.
- **Not yet.** A method's `default_request_options` (`timeout`, `max_retries`) and a client's `default_headers` stay
  refused, and no stainlex `log_level` client option exists (F18 acceptance 4 and `f18-log-query-api-key` name one, so
  they need a Python divergence). `f12-acceptance-5` expects `stainless-node-retry-`, which Python never sends.
  Specs: `python-client-options.process.spec.ts`, `client-headers.service.spec.ts`, `test_logs.py`, `test_streaming.py`.

**Task 434 notes (2026-11-14): paginated methods.** The resource writer reads `method.pagination`. The method-level
`pagination` refusal is gone, and `ResourcePagePartsService` reads the page (shapes and citations on
[F13](f13-pagination.md), update 2026-11-14).
- `basic` and `pagination-single` are no longer refused for Python.
- `pagination` keeps five scheme refusals: `link_page` (`cursor_url`), `offset_page` (`offset`), `numbered_page` (a
  `page_number` scheme without a current page field), `single_page` (a top-level-array body) and `continuing_page`
  (`continue_on_empty_items`). No pinned Python SDK shows any of them, so each is re-owned on F22 (ON-65).
- The whole `pagination` fixture stays `notWritten` for Python, which covers its 13 scenarios. Seven of those exercise
  schemes that are written.
- Specs: `resource-file.service.spec.ts`, `pagination-file.service.spec.ts`, `python-paginated-methods.process.spec.ts`,
  `test_paginated_methods.py`, `test_paginated_single.py`.

**Task 437 notes (2026-11-14): JSON Lines methods; switch-less streams stay refused.** Evidence letters as above;
A = anthropic-sdk-python v0.90.0 `@40155da`.
- **JSON Lines, written.** A method that streams JSON Lines is a plain method returning `JSONLDecoder[Event]`
  (`AsyncJSONLDecoder[Event]` in the async twin), cast to the same type, with `stream=True`, importing both decoders from
  `_decoders.jsonl` (`A resources/messages/batches.py:19,278-327,581-630@40155da`, a bannered file;
  `A resources/beta/messages/batches.py:363,413@40155da`). Every real build with such a method now ships
  `_decoders/jsonl.py` and `_response.py`'s JSON Lines branch. A response with no `streaming` block (MB-1) is written the
  same way. Keyword arguments are written as for any method; A's beta twin takes `betas`
  (`A resources/beta/messages/batches.py:356@40155da`), a header parameter, which stays refused with every header
  parameter until task 436. The wrappers list the method as A's beta file does (`:826,850,874,898`); the non-beta file
  leaves it out of them (`A resources/messages/batches.py:633-714@40155da`).
- **Not written, A's own.** A's method first retrieves the batch for its `results_url` and sends
  `Accept: application/binary`. Both belong to A's API, and whether either is generator output is UNCONFIRMED, so
  neither is written.
- **JSON Lines, refused.** A param switch, which no pinned Python SDK shows. And, stainlex's own reading of MB-1
  (UNCONFIRMED): a response with no `streaming` block in an SDK whose `on_event` rules change how a line is read
  (including rules that reach no line, which would drop every line). The decoder applies the SDK-wide rules to every
  line, while such a response is read plain.
- **Switch-less server-sent event stream, re-owned on F22 (ON-65).** No pinned Python SDK shows a generated method that
  always streams: A's hard-coded `stream=True` calls are its `messages.stream()` helper and its JSON Lines methods, P
  v2.53.0 `@5e36cd3` is pinned for two files only, and openai-python 2.54.0's are Castiron leads (ON-66). The
  refusal now reads "a stream no param switches on, which no pinned Python SDK shows". `streaming-default`
  (`events.tail`) and `streaming-handlers` (`events.stream`) stay `notWritten` for Python, which gate 425 lists.
- `streaming` is no longer refused for Python, so its 7 scenarios leave `notWritten`. All 7 call with `consumeStream`,
  which the Python conformance driver does not run yet (it runs `await` only). That is task 424's work (the driver,
  which must also iterate the JSON Lines decoders); gate 425 only gates on it.
  `streaming-default` and `streaming-handlers` stay `notWritten` (7 scenarios). Among them `f14-jsonl-unconfigured`
  exercises a written method and is held back only by `events.tail`, so 425 may split it out (ba9659da).
- Specs: `resource-stream-parts.service.spec.ts`, `python-json-lines.process.spec.ts`, `test_json_lines.py`,
  `test_json_lines_unconfigured.py`, and `refusalsByFixture` in the finder spec.
