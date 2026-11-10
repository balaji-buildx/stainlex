---
title: Python output observed in public Stainless SDKs (v1, continued)
sources:
  - https://github.com/anthropics/anthropic-sdk-python/tree/40155dac9afd9a8ae5d2bb70e1269a2c2671026e
  - https://github.com/isaacus-dev/isaacus-python/tree/12b6674c5e050a83614c4f50fd0a6f848747aa94
  - https://github.com/OneBusAway/python-sdk/tree/b90fe1f15304f94c8af9ef80c489d118039b48c4
retrieved: 2026-11-10
---

# Python output observed (v1, continued)

This page continues [Python output observed (v1)](python-output-observed-v1.md), which holds the sources (keys A, I and
O), the citation form, the banner rule, the drift table and the UNCONFIRMED list. Topics here are 6 to 14. The same
conventions apply: behaviour is paraphrased, short identifiers are quoted, and a path that does not start with
`scripts/`, `tests/`, `.github/` or `bin/` is under `src/<pkg>/`. Files with no banner are tier 2 (fixed runtime) or tier 3
(customer code), as defined in part 1.

## 6. Resources

**Class names.** Each resource has a sync class and an async twin. Whether the class name carries a `Resource` suffix
is per SDK. The newer stock output (I, O) uses `EmbeddingsResource` and `AsyncEmbeddingsResource`
(`I resources/embeddings.py:27,120@12b6674`) and four wrapper classes with the suffix kept
(`EmbeddingsResourceWithRawResponse` and so on). A's older naming has `Completions`, `CompletionsWithRawResponse` and
`CompletionsWithStreamingResponse` (`A resources/completions.py:28,812-845@40155da`). The module's `__all__` lists the
sync and async class.

**Class body.**

- `with_raw_response` and `with_streaming_response` are cached properties with docstrings that point at README
  anchors (`I resources/embeddings.py:29@12b6674`). Sub-resources are cached properties that build the child from the client
  (`A resources/messages/messages.py:79-81@40155da`).
- A method takes positional path params first (typed `str`), then a bare `*`, then body and query params as keyword-only
  arguments. An optional param is `T | Omit = omit`, and a nullable optional is `Optional[T] | Omit = omit`. The fixed tail
  is `extra_headers`, `extra_query`, `extra_body` and `timeout` (default `not_given`), after a comment saying they are for
  extra parameters (`I resources/embeddings.py:57@12b6674`). The docstring has a summary, the spec description, an `Args:`
  entry per parameter (spec descriptions re-indented) and a fixed line for each tail argument (`:93`).
- Path params are guarded by a non-empty check that raises `ValueError` with a fixed message, then passed to
  `path_template("/v1/models/{model_id}", model_id=model_id)` (`A resources/models.py:82@40155da`,
  `O resources/agency.py:67-69@b90fe1f`). The Python argument is the snake case of the path name (`{agencyID}` becomes
  `agency_id`), and the generated test asserts the exact message (`O tests/api_resources/test_agency.py:52-56@b90fe1f`).
  I, from the earlier vintage, has no `path_template` (part 1, drift row 3).
- A call is `self._post(path, body=maybe_transform({...}, ParamsType), options=make_request_options(...), cast_to=Model)`.
  A GET with query params passes `query=maybe_transform(...)` inside `make_request_options`. The verbs are bound in the
  resource base class (`A _resource.py:17@40155da`), and the async base adds `_sleep` through `anyio`.
- A overrides methods with extra headers (`anthropic-beta`, `Accept`) and a longer non-streaming timeout when the client
  still has the default (`A resources/completions.py:387@40155da`). These are customer settings.

**Wrapper classes.** Each wrapper stores the resource and assigns every method through `to_raw_response_wrapper(...)` or
`to_streamed_response_wrapper(...)` (async: `async_to_*`). The evidence for stock output is I and O: their wrappers come from
`_response`, return `APIResponse` and set the raw header to `raw` (`I _response.py:735-743@12b6674`, `O _response.py:740-748@b90fe1f`). A
instead uses `_legacy_response.to_raw_response_wrapper` (`A _legacy_response.py:378-386@40155da`), which returns
`LegacyAPIResponse` and sets `true`. `_legacy_response` exists only in A, so it is A-only and custom, not output to copy. The streamed form sets the header
to `stream` (`I _response.py:653@12b6674`, `O _response.py:658@b90fe1f`, `A _response.py:698@40155da`) and the binary forms also set the cast-override header
(`I :699`, `O :704`, `A :744`). `APIResponse` (`I :270`, `O :275`, `A :301`) has `parse(to=...)`, `read`, `text`, `json`, `iter_bytes`,
`iter_text`, `iter_lines` and `request_id` (that method list was read in A only).
`StreamedBinaryAPIResponse` (`I :523`, `O :528`) and `ResponseContextManager` (`I :597`, `O :602`) back `with_streaming_response`. Tests rely on
the raw object having `.is_closed`, `.http_request.headers` and `.parse()`.

## 7. Streaming (settled)

**Question.** Does `stream=True` get its own method or an overload? **Answer: one method with three `@overload`
signatures and an implementation, in the sync class and again in the async class. There is no separate method.**
This is read in A's `resources/completions.py`:

| Piece | Lines (`@40155da`) |
|---|---|
| Overload 1, `stream: Literal[False] \| Omit = omit`, returns `Completion` | 48 |
| Overload 2, `stream: Literal[True]` with no default, placed after the required params, returns `Stream[Completion]` | 154 |
| Overload 3, `stream: bool`, returns the union of both | 260 |
| Implementation, decorated `@required_args` with two accepted argument sets (the second adds `stream`) | 366 |
| Async twin, with `AsyncStream` | 440, 546, 652, 758 |

The implementation picks the params type at run time (the streaming type when `stream` is true, else the
non-streaming one) and passes `stream_cls=Stream[Completion]` to `_post`. The same shape is at
`A resources/messages/messages.py:103,385,667,949@40155da`. A's `messages.stream()` (`:1031`) is a hand-written helper
over `lib/streaming/_messages.py`, so it is tier 3 and not how generated `stream=True` works.

**`_streaming.py`** (tier 2, 448 lines in A). `Stream[_T]` and `AsyncStream[_T]` are generic classes. The constructor takes
the cast type, the response and the client. Both the sync and the async class also take an optional `options` in A and O
(`A _streaming.py:52-58,171-177@40155da`, `O _streaming.py:29-35,94-100@b90fe1f`), and neither does in I (`I _streaming.py:28,91@12b6674`). The class has `__iter__`, `__next__`, `__enter__`, `__exit__` and
`close()` (async: `__aiter__`, `__anext__`, `await close()`). The `__stream__` generator closes the response in a `finally`
block. A wraps both classes in a metaclass (`A _streaming.py:24,45@40155da`), which is customer code. `ServerSentEvent` has
`event`, `id`, `retry`, `data` and `json()`. `SSEDecoder` splits chunks on blank lines, handles `data`, `event`, `id` and
`retry`, and ignores unknown fields. The file's first line says it was initially copied from `httpx-sse` (`A _streaming.py:1@40155da`).

**What the stock loop does.** It yields `process_data(data=sse.json(), ...)` for each event, and nothing else: it does
not special-case a `[DONE]` marker or event names (`I _streaming.py:50-62@12b6674`). A's loop is different: it parses a
`completion` event as is, adds a `type` from the event name for the message and content-block events when the data lacks
one (`A _streaming.py:89-100@40155da`), skips `ping` (`:102`), and raises through `_make_status_error` on `error`
(`:105-114`). Whether that dispatch is generator configuration or a retained patch is UNCONFIRMED.

**JSONL.** `_decoders/jsonl.py` (A only, 123 lines, no banner) has `JSONLDecoder[_T]` and `AsyncJSONLDecoder[_T]`
(`A _decoders/jsonl.py:13,70@40155da`), which read lines and call `json.loads` (`:50`). A method uses it as
`cast_to=JSONLDecoder[Model]` with streaming on (`A resources/beta/messages/batches.py:363,413@40155da`). Because the file has no banner and exists in one SDK, what
triggers it is UNCONFIRMED.

## 8. Pagination

Only A has `pagination.py` (200 lines, bannered). Page classes come in sync and async pairs, named by scheme:
`SyncPage`, `SyncTokenPage` and `SyncPageCursor`, and their `Async` twins (`A pagination.py:13,50,87,116,145,174@40155da`).

| Scheme | Fields besides `data` | Next-page params |
|---|---|---|
| Id-based (`SyncPage`) | `has_more`, `first_id`, `last_id` | `after_id=last_id`, or `before_id=first_id` when the request had `before_id` (`:35-47`) |
| Token (`SyncTokenPage`) | `has_more`, `next_page` | `page_token` (`:108-113`) |
| Cursor (`SyncPageCursor`) | `has_more`, `next_page` | `page` (`:166`) |

Each class extends `BaseSyncPage[_T]`, `BasePage[_T]` and `Generic[_T]`, and overrides `_get_page_items`, `has_next_page`
(false when `has_more` is false) and `next_page_info`, which returns a `PageInfo`. The base classes live in
`_base_client.py`: `BaseSyncPage.__iter__` walks all items through `iter_pages()`, and `get_next_page()` raises
`RuntimeError` when there is none. A list method returns `SyncPage[Model]` and calls `self._get_api_list(path,
page=SyncPage[Model], options=..., model=Model)` (`A resources/models.py:89,134@40155da`).

**The async signature is now read.** The async list method is a plain `def`, not `async def`, and returns
`AsyncPaginator[ModelInfo, AsyncPage[ModelInfo]]` (`A resources/models.py:220-233@40155da`). `AsyncPaginator`
(`A _base_client.py:284@40155da`) is awaitable (`__await__`, `:297`) and its page classes iterate with `async for` (`:313,339`). The class names follow the configured
scheme name. Offset and limit pages are not observed, so they are UNCONFIRMED.

## 9. Errors

**Hierarchy** (`_exceptions.py`, bannered, 140 lines in A). `<Pkg>Error(Exception)` is the root
(`I _exceptions.py:21@12b6674`). Under it, `APIError` (`message`, `request`, `body`) has `APIResponseValidationError`
(`response`, `status_code`), `APIStatusError` (`response`, `status_code`) and `APIConnectionError` (default message
`"Connection error."`), and `APITimeoutError` extends the connection error. The status subclasses are `BadRequestError` (400),
`AuthenticationError` (401), `PermissionDeniedError` (403), `NotFoundError` (404), `ConflictError` (409),
`UnprocessableEntityError` (422), `RateLimitError` (429) and `InternalServerError` (no fixed code)
(`I _exceptions.py:79-107@12b6674`). Each fixes `status_code` as a `Literal` with a pyright ignore comment
(`A _exceptions.py:96@40155da`).

**Mapper.** The stock mapper covers 400, 401, 403, 404, 409, 422, 429 and 500 or more, and falls through to
`APIStatusError` (`I _client.py:209-237@12b6674`). A adds customer subclasses `RequestTooLargeError`,
`ServiceUnavailableError`, `OverloadedError` and `DeadlineExceededError` (`A _exceptions.py:115-135@40155da`). Its mapper
selects 413 and 529 but sends 503 and 504 to `InternalServerError` (`A _client.py:276-288@40155da`), so two of the four
classes are never chosen. Whether that is intended is UNCONFIRMED.

**Message.** The body is parsed as JSON when possible. The message is `Error code: <status> - <body>`, or the text, or just
`Error code: <status>` (`A _base_client.py:418-427@40155da`).

**Exports.** All of these are re-exported from the package `__init__`, whose last loop rewrites `__module__` to the package
name (`I __init__.py:81-89@12b6674`).

## 10. Uploads, webhooks, websockets

**Uploads.** `_files.py` (tier 2, 123 lines in A) has the file-input checks, `to_httpx_files` and `async_to_httpx_files`
(a `PathLike` is read into bytes, async through `anyio.Path`), and `read_file_content`. O adds `deepcopy_with_paths`
(`O _files.py:128@b90fe1f`). `_utils/_utils.py` has `extract_files` (`:37`), `deepcopy_minimal` (`:179`) and `file_from_path`
(`:366`, all `@40155da`), where `<array>` marks list traversal in a path.

A generated upload method copies the body, extracts files by path, sets `Content-Type` to a multipart placeholder (httpx
writes the real boundary), and posts with `files=` (`A resources/beta/files.py:324-328@40155da`). The params type has
`file: Required[FileTypes]`. Multipart arrays use the client's query formatter (`A _base_client.py:598@40155da`). A raw
binary body is sent as `content=` with `BinaryTypes`.

**Webhooks.** None of the three repositories has webhook code or a `standardwebhooks` dependency. UNCONFIRMED in full: a
fourth reference is needed.

**Websockets.** None of the three has websocket code (a case-insensitive search found nothing). UNCONFIRMED.

## 11. Query serialisation (`_qs.py`, tier 2)

`Querystring` defaults to `array_format="repeat"` and `nested_format="brackets"` (`A _qs.py:23-31@40155da`). The array
formats are `comma`, `repeat`, `indices` and `brackets`, and the nested formats are `dots` and `brackets`. A mapping becomes
`key[sub]` or `key.sub`. A list becomes `k=a,b` (comma, `None` dropped), `k=a&k=b` (repeat), `k[0]=a` (indices) or
`k[]=a` (brackets). Booleans are `true` and `false`, and `None` and empty strings give no pair. `stringify`,
`stringify_items` and `parse` exist (`I _qs.py:36,55@12b6674`), and a call can override both formats. **Drift:** I raises
`NotImplementedError` for `indices` (`I _qs.py:103-104@12b6674`), while A and O implement it, so `indices` belongs to the newer vintage.

The choice is per API and is mirrored into the mock script. A uses `comma` for arrays (`A _client.py:152-153@40155da`)
and starts Steady with matching validator flags for comma arrays and bracket objects (`A scripts/mock:27@40155da`). O
uses `repeat` arrays (`O scripts/mock:35@b90fe1f`). This contradicts the docs' stated comma default, as the design noted,
so the default needs a per-language ruling in W3.

## 12. Tests

**Style.** pytest with pytest-asyncio (`asyncio_mode=auto`), respx for transport tests, `dirty-equals`, `time-machine` and
xdist. A collection hook adds the asyncio marker. `conftest.py` reads `TEST_API_BASE_URL` (default
`http://127.0.0.1:4010`), uses a fixed fake key, and gives a session-scoped `client` fixture with a `strict` flag and an
`async_client` fixture parametrised by a flag or `{"http_client": "aiohttp"}` (`I tests/conftest.py:46-76@12b6674`). It skips
aiohttp with respx (`:32-43`). A's conftest adds `inline_snapshot` and `http_snapshot` fixtures (`A tests/conftest.py:11-14@40155da`),
which are customer code.

**Resource tests** (bannered, `tests/api_resources/`). A class `Test<Resource>` uses `parametrize` over strict and loose
clients (`I tests/api_resources/test_embeddings.py:18@12b6674`). Each method gets four tests: `test_method_<m>`,
`test_method_<m>_with_all_params`, `test_raw_response_<m>` (asserts `is_closed`, the `X-Stainless-Lang: python` header and
a typed `parse()`, `:49-50`) and `test_streaming_response_<m>` (a context manager, not closed inside and closed after). A
`test_path_params_<m>` is added when there are path params. The async class adds an `aiohttp` id. Example values come from
the spec's examples. I's tests carry a skip marker saying Prism tests are disabled (`:20`), and O and A omit it. Why the marker is
emitted for I is UNCONFIRMED (I's mock was Prism). `assert_matches_type` is in `tests/utils.py` (`I tests/utils.py:49@12b6674`).

**`test_client.py`** (no banner) is large boilerplate. The size (roughly 1000 lines per class) was carried from the recon and not re-read: unverified. It covers copy
semantics, default headers and query, timeouts, retries (`test_retries_taken` at `I tests/test_client.py:878@12b6674`, then
`test_omit_retry_count_header` and `test_overwrite_retry_count_header`), retry-after parsing, base URL slashes, extra
JSON, headers and query, multipart arrays, binary upload, union responses, proxy environment, redirects and the context
manager.

**Mock server.** Prism in I, Steady in A and O. Steady is launched on `127.0.0.1:4010`, its health path is
`/_x-steady/health`, and the daemon waits up to 30 s (`A scripts/mock:32@40155da`). The spec URL comes from `.stats.yml`.
`scripts/test` starts the mock unless `TEST_API_BASE_URL` is set or one is already running.

## 13. Scripts and CI

- `scripts/bootstrap`: an optional `brew bundle` on macOS (the Brewfile has one line, for `uv` or `rye`). Then `uv python
  install` and `uv sync --all-extras` plus an `uv export` of `requirements-dev.lock` (A, `A scripts/bootstrap:23@40155da`), or
  `rye config --set-bool behavior.use-uv=true` and `rye sync --all-features` (`I scripts/bootstrap:25-27@12b6674`).
- `scripts/format`: `ruff format`, `ruff check --fix .`, `ruff format` again, then a docs formatter over `README.md` and
  every `api.md` (`A scripts/format:8-14@40155da`).
- `scripts/lint`: ruff, then pyright, then mypy, then an import check of the package. Both type checkers run.
- `scripts/test`: sets `DEFER_PYDANTIC_BUILD=false` (`A scripts/test:55@40155da`). In A, when `UV_PYTHON` is unset it
  runs the suite for the minimum and maximum Python (`:59-60`), each under Pydantic v2 and v1, and skips v1 on the
  maximum (`:67-69`). The Rye repos run pytest, then the nox Pydantic v1 session.
- CI (`ci.yml`): runs on push to all branches except the generated-branch patterns, and on pull requests. Jobs are
  `lint`, `build` and `test`, each with a 10 minute timeout (`A .github/workflows/ci.yml:19,39,79@40155da`). The runner is a
  `depot` machine for the Stainless-owned mirror repository and `ubuntu-latest` otherwise (`:21`). The build job uploads an
  artifact only on that mirror (`:76`). **There is no Python-version matrix in CI**: version and Pydantic coverage live in
  `scripts/test`. The mirror and upload steps are hosted-Stainless plumbing and must not be emitted by stainlex (P8).
- Release: A's `create-releases.yml` triggers release-please daily at 05:00 UTC and on push (`:4,19`), then runs
  `bin/publish-pypi`. I has no such workflow. O has its own `release-please` workflow. `release-doctor.yml` runs
  `bin/check-release-environment`, which requires a Stainless key and a PyPI token secret (`A bin/check-release-environment:5-9@40155da`).
  The Stainless key is hosted-service plumbing, to be dropped. A alone has `detect-breaking-changes` and `claude.yml`.

## 14. README and api.md

**`api.md`** (bannered, generated). A `# Shared Types` block first, then one `# <Resource>` heading per top-level
resource and `##` for nested ones (`O api.md:1-27@b90fe1f`). Under each: `Types:` with a fenced Python import of the
models, then `Methods:` with a raw HTML `<code>` line per method that links the method source and the return type. Path
placeholders keep the spec's names (`{agencyID}`) while the Python argument is `agency_id`. Paginated returns show the
page class. How a streaming method is rendered was not inspected, so it is UNCONFIRMED.

**README, stock form** (`O README.md` headings, `@b90fe1f`; O's heading lines were re-read, the claims about I's and A's READMEs were carried from the recon and are unverified). Title, badges, Documentation (line 14), Installation, Usage,
Async usage (45), With aiohttp (68), Using types (99), Handling errors (108), Retries (149), Timeouts (170), Advanced (197:
Logging, how to tell `None` from missing, raw response data, custom requests, HTTP client configuration, managing HTTP
resources), Versioning (334), Determining the installed version, Requirements (357) and Contributing (361). Pagination and
file-upload sections appear only when the API has them (I has no pagination section), and a nested-params section
appears in I. A's README is a short customer page (installation, getting started, requirements, contributing, licence),
since A's docs live elsewhere. The stock timeout text says one minute, and A's constant is ten, so the template reads the
constant (`A _constants.py:8@40155da`).
