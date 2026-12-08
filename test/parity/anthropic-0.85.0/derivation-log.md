# Derivation log: `stainless.yml` for `@anthropic-ai/sdk` 0.85.0

The `stainless.yml` beside this file is **DERIVED**. It is not Stainless's config for this SDK, which
Stainless does not publish. It was built mechanically on 2026-10-31 from three inputs, and every choice is
listed here so a mismatch can be traced to the derivation rather than to stainlex.

| Input | Source |
|---|---|
| `api.md` | The SDK repository at tag `sdk-v0.85.0` (commit `43686025cc44`), MIT. It is not in the npm package. Pinned in `reference.json` by its SHA-256 and fetched by `pnpm parity:fetch` into the git-ignored `.cache/`; never committed |
| `package.json` | The same tag |
| The spec | The archived spec pinned in `reference.json` by its SHA-256 |

## Rules

- `organization.name`: `anthropic`, from the `api.md` title. `docs` and `contact` are left out, because
  `api.md` does not give them.
- `environments.production`: `https://api.anthropic.com`, the spec's `servers[0]`.
- `client_settings.opts.api_key`: `type: string`, `read_env: ANTHROPIC_API_KEY`, as the SDK's client
  reads it. There is **no** `auth.security_scheme`, because the spec defines no `securitySchemes`. The
  real config must declare the `x-api-key` credential itself, so cases about auth headers are marked
  `needsRealConfig`.
  **Superseded 2026-11-10 (M3 task 222):** the config now declares the credential itself, in an auth
  block of its own; see "M3: the auth block" below. The text above is left as first written.
- `targets.typescript.package_name`: `@anthropic-ai/sdk`, from `package.json`.
- `resources`: one resource per `api.md` heading, with `Shared` as `$shared`. Heading depth gives
  `subresources`. A method's key is the snake_case of its `api.md` name, and its endpoint is the
  `verb path` in the method's code title.
- `models`: an `api.md` type name is kept only when the spec has a component of the same name. 287 names
  had none and were dropped. They are SDK-side names, for example `MessageParam`.
- A method with no endpoint in `api.md` is skipped, because it is a hand-written helper: `stream`.
- `edition` is left out, because it is unknown. Stainlex reads a missing edition as the oldest.

The full derivation has 33 methods in four top-level sections: `$shared`, `messages`, `models` and
`beta`. Nesting reaches three levels (`beta.messages.batches`, `beta.skills.versions`).

## Trimmed to the current milestone

The committed config holds only what the current milestone builds.

| Milestone | Resources kept | Why |
|---|---|---|
| M0 | `models`: `retrieve`, `list`, and its 7 models | The parity gate plan's M0 wire cases are `models.retrieve` and `models.list` |
| **M1** | adds `messages` (`create`, `count_tokens`) with 46 models, and its nested `batches` (`retrieve`) with 2 | Wire cases for `messages.create`, `countTokens` and nested resources (F6, F7), and the `api.md` surface cases |
| M2 | adds `beta` and its nested `models`, `messages`, `files` and `skills` | Multipart, binary, JSONL, streaming and pagination (F13–F15) |
| M3 | every resource and `$shared` | All 33 methods as wire cases |

The refuse cases do not use this block. Each one replaces `resources` with its own one-method variant,
defined in `cases.ts`.

## The M1 widening (2026-11-04)

`api.md` was fetched from
`https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/sdk-v0.85.0/api.md` on 2026-11-04
(SHA-256 `76296e8d…17c93e73`). The M1 rows apply the rules above to three `api.md` headings, matched by
their full path (`Messages > Batches` is not `Beta > Messages > Batches`).

| Heading | Methods kept | Types listed | Kept as models | Dropped (no component) |
|---|---|---|---|---|
| `Messages` | `create: post /v1/messages`, `count_tokens: post /v1/messages/count_tokens` | 167 (164 distinct) | 47 | 117 |
| `Messages > Batches` | `retrieve: get /v1/messages/batches/{message_batch_id}` | 9 | 2 | 7 |
| `Models` | unchanged from M0 | 7 | 7 | 0 |

- **Methods.** Only the methods the M1 wire cases call are kept. `stream` has no endpoint and is a
  hand-written helper. The other five `batches` methods (`create`, `list`, `delete`, `cancel`, `results`)
  wait for later milestones: `results` answers JSONL (F14) and `list` is paginated (F13).
- **Models.** A name is kept when the unadapted spec has a component that names it: one of the same name,
  or one that differs from it only in the case of letters inside the `api.md` name's runs of capitals,
  since that difference is the initialism a casing declares (D53). The value is the component's name, and
  the key is the snake_case of the `api.md` name. Models are listed in `api.md` order. One name is kept by
  the case rule: `JSONOutputFormat`, whose component is `JsonOutputFormat` (`json_output_format:
  JsonOutputFormat`). `ToolSearchToolBm25_20251119` is not: its component is
  `ToolSearchToolBM25_20251119`, and `api.md` shows no run of capitals where the two differ.
- **A name listed twice is kept once.** `Messages` lists `MessageDeltaEvent`, `ContentBlockStartEvent`
  and `ContentBlockStopEvent` twice (once among the types, once among the stream-event aliases at the end).
- **snake_case keys.** A name is split into words at each capitalised word (`Base64ImageSource` is
  `base64`, `image`, `source`). A run of capitals is split by taking off, from its front, each initialism
  in Stainless's default set, and what is left is one more word. So `URLPDFSource` is `url`, `pdf`,
  `source`, and its key is `url_pdf_source`. The model's type name is cased from this key.
- **Nesting.** `batches` is kept under `messages.subresources`, as `api.md`'s heading depth gives it. The
  `flattenSubresources` adaptation, which hoisted it to `messages_batches`, is deleted at M1 (F6).

### Casings (D53)

Each run of capitals in an in-scope `api.md` name, whether or not the name is kept as a model, is checked
against Stainless's default initialism set (Stainless config reference, `custom_casings`; Q26). A run
not in the set is declared as `custom_casings.<term>: { initialism: true }`.

| Run | Names that show it | In the default set? | Declared |
|---|---|---|---|
| `PDF` | `Base64PDFSource`, `URLPDFSource` | no (Q26) | `pdf: { initialism: true }` |
| `URL` | `URLImageSource`, `URLPDFSource` | yes | nothing |
| `JSON` | `InputJSONDelta`, `JSONOutputFormat` | no: the set has `jsonl`, not `json` | `json: { initialism: true }` |

`MCP` shows a run only under `Beta`, outside the M1 headings, so it is not declared. Without the `pdf`
entry, stainlex writes `Base64PdfSource` and `URLPdfSource`. Without the `json` entry and the
`json_output_format` model, `JSONOutputFormat` is not exported. `surface.acronym-casing` fails on
exactly these.

## M2a: raw responses (client task 23)

`Milestone.m2a` sits between `m1` and `m2`, and `currentMilestone` is now `m2a`. Two cases name it.

| Case | Compares | Status |
|---|---|---|
| `wire.models.retrieve.raw-response` | Both SDKs call `.withResponse()`; the `result` aspect compares `{ status, data }` | Promoted from planned work (F18-a) |
| `wire.models.retrieve.request-id` | `request_id` from `.withResponse()` | `needsRealConfig`: the real SDK reads `request-id`, the generated runtime reads `x-request-id` from one constant (M2-Q15, UNCONFIRMED) |

## M2b: uploads and downloads (task 69, 2026-11-07)

`Milestone.m2b` sits between `m2a` and `m2`, and `currentMilestone` is now `m2b` (plan assumption 6). F15's
writer lifts the multipart and binary refusals, so the derived config gains the two methods the wire cases
call, from the `Beta > Files` heading of `api.md`:

| Heading | Methods kept | Types listed | Kept as models | Dropped (no component) |
|---|---|---|---|---|
| `Beta > Files` | `upload: post /v1/files`, `download: get /v1/files/{file_id}/content` | 2 | 0 | 2 |

- **Endpoints.** `api.md` titles both methods with a `?beta=true` path, and the spec has an operation
  under each path, with and without the query. The real SDK sends no `?beta=true`: its `beta/files.ts`
  calls `/v1/files` and `/v1/files/{fileID}/content`, as a recording of both calls showed. The derived
  config therefore binds the spec operations without the query, whose bodies, responses and
  parameters are the same.
- **Models.** Neither `DeletedFile` nor `FileMetadata` is kept: the spec's components are
  `BetaFileDeleteResponse` and `BetaFileMetadataSchema`, which differ by more than the case of a run of
  capitals, so the M1 rule drops them. `Beta > Files` is not added to the surface headings, so the M1
  surface counts are unchanged.
- **Other methods.** `list`, `delete` and `retrieve_metadata` wait for later milestones; no case calls them.

| Case | Compares | Status |
|---|---|---|
| `wire.beta.files.upload.multipart` | Request (method, path, query and the multipart body as parsed parts, by field name, never the boundary), attempts, error and result | Replaces `refuse.multipart-request-body` |
| `wire.beta.files.download.binary` | Request, attempts, error and `{ status, contentType, text }` of an injected `application/octet-stream` answer | Replaces `refuse.binary-response` |

Both SDKs upload one standard `File` (`README.md`, `text/plain`), which each `Uploadable` takes, so no case
depends on either SDK's fallback media type. The tally moves from M2a's 43 passed and 3 skipped to 41 and 3.

**Header differences the cases do not compare (2026-11-07, task 70).** Two request headers differ between
the SDKs on these two cases:
- The generated `download` sends the spec's media type, `Accept: application/octet-stream`, where the real
  SDK sends `Accept: application/binary`.
- Neither generated call sends the real SDK's built-in `anthropic-beta: files-api-2025-04-14`.

Neither difference weakens a case. The `request` aspect compares method, path, query and body only, and the
API-header cases are `needsRealConfig` skips. They are named here so that a later header aspect does not
rediscover them.

## M2b: streaming and JSON Lines (task 73, 2026-11-07)

F14's writer lifts the streaming and JSON Lines refusals, so the derived config gains what the two wire cases call:

| Change | Derived from |
|---|---|
| `messages.create` becomes `{ endpoint: post /v1/messages, streaming: { param_discriminator: stream } }` | `api.md` lists `create` as `({ ...params }) -> Message`, but the real SDK's `messages.ts` has three overloads switched by the body's `stream` property, one returning `Stream<RawMessageStreamEvent>` (AN-M2b 10); the block is the plan's pinned value |
| `messages.batches.results: get /v1/messages/batches/{message_batch_id}/results` | `api.md`'s `Messages > Batches` heading lists `results(messageBatchID) -> MessageBatchIndividualResponse`; the spec answers it with `application/x-jsonl`, so it is MB-1 and needs no block, and the real SDK returns a `JSONLDecoder` of that type (AN-M2b 9) |

- **Event type.** No `stream_event_model` is set, as the plan pins the block. The spec gives `POST /v1/messages`
  no `text/event-stream` response, so the events are typed by the chosen JSON schema, `Message`, where the real
  SDK types them `RawMessageStreamEvent`. The spec's `MessageStreamEvent` component is the closest model, and is
  declared as `message_stream_event`; naming it in `stream_event_model` is left for the surface work (M3). The
  wire cases compare items as JSON, so the type does not change what they compare.
- **No `on_event`.** The generated SDK yields every event (one fallthrough `yield`, M2-Q41); the real SDK yields
  only its named message and content-block events. The injected stream sends only events of that kind.

| Case | Compares | Status |
|---|---|---|
| `wire.messages.create.streaming` | Request (the body carries `stream: true`), attempts, error, and the items both streams yield from an injected `text/event-stream` answer (`message_start`, `message_stop`); Prism cannot serve one for this spec | Replaces `refuse.streaming-config` |
| `wire.messages.batches.results.jsonl` | Request, attempts, error, and the items of an injected `application/x-jsonl` answer of two lines | Replaces `refuse.jsonl-response` |

- **The real `results()` is custom code.** In 0.85.0 it retrieves the batch first and downloads its `results_url`,
  which no generated method can know. The real call therefore uses the reference client's own `get` on the
  results path with the options its generated JSON Lines methods send (`Accept: application/binary`,
  `__binaryResponse: true`; AN-M2b 9), and reads the lines itself. The request compared is that download.
- **`Accept` differs, outside the comparison** (2026-11-07, task 73 fix round 1). The request aspect compares the
  method, path, query and body, never headers. The generated `results` sends `Accept: application/x-jsonl`, the
  spec's media type (T12); the real SDK sends `Accept: application/binary`, as it does for task 69's binary download,
  where the generated SDK sends `application/octet-stream`. Whether Stainless sends `application/binary` for every
  non-JSON response is an open question (UNCONFIRMED); the writer is not aligned yet.
- **Tally.** The planned cases already counted as passes (expected failures), so promoting them changes nothing;
  removing the two refusals moves the run from 41 passed and 3 skipped to 39 and 3.

## M2a: platform headers and `User-Agent` (client task 32, 2026-11-07)

- `client_settings.default_timeout: 600000` is added. It is the SDK's own default of 10 minutes
  (`BaseAnthropic.DEFAULT_TIMEOUT`, `client.ts:402`), not a value read from a Stainless config, so each
  attempt of the generated client has the real one's time limit.
- **Correction, 2026-11-07 (task 32 fix round 1, ruling OD-42).** The first version of this entry said
  the real SDK sends `x-stainless-timeout: 600` on a call that sets no timeout. The recorded request
  has no such header: `buildHeaders` reads the call's own options (`client.ts:939`), not the copy that
  `client.ts:937` fills with the client's timeout. Neither SDK now sends the header for such a call, so
  the `stainless-headers` comparison no longer depends on this default.

| Case | Compares | Status |
|---|---|---|
| `wire.models.retrieve.stainless-headers` | Every `x-stainless-*` header; OS, arch, runtime version and package version by presence | Promoted from M2 to M2a: the generated client now sends the six platform headers beside the retry count (F18 contract 9), and no timeout header for a call that sets none (OD-42) |
| `wire.models.retrieve.user-agent` | `<client class>/JS ` exactly, the version after it by presence (ruling N4) | Promoted from M2 to M2a: the generated client sends `Anthropic/JS 0.1.0-alpha.1`, and the version is the one part no config sets (N3) |

Both promotions were first predicted by reading the code. The controller's parity run found
`stainless-headers` failing on `x-stainless-timeout`, which led to OD-42. After fix round 1 the case was
re-run, filtered, and passes.

## M2b close: the merged tally, 39 passed and 3 skipped (task 86 part 2, 2026-11-07)

The task 87 proof run (`e66d194`, parity unfiltered) shows 39 passed and 3 skipped. This is M2a's 43 and 3, less the
four `refuse.*` cases that tasks 69 and 73 retired (43 to 41 to 39), with M2a's two promotions
(`wire.models.retrieve.stainless-headers` and `wire.models.retrieve.user-agent`) counted as must-pass. They sat as M2
expected failures, which already counted as passed, so the count did not move, and they now pass as real comparisons.
Skipped: `request-id`, `auth-headers` and `api-headers` (`needsRealConfig`). `wire.models.list.page-result` is still an
expected failure at `m2`. The case-by-case table is in
[the parity gate plan, section 14](../../../wiki/07-implementation/phase-1/parity-gate-plan-v1.md).

## Compile config (M2c task 101, 2026-11-07)

`compile.stainless.yml` holds the **full** derivation, untrimmed: every `api.md` heading and all 33 methods (TS-1).
Only the compile case builds it. `stainless.yml` stays trimmed to the current milestone. It was generated
mechanically from the cached `api.md` (SHA-256 `76296e8d…17c93e73`) and the pinned spec by a one-off script that
applies the rules above. That script reproduces the committed `Messages`, `Messages > Batches` and `Models` model
lists exactly, so the rules were applied as written. The script is not committed: it was a one-time derivation.

| Heading | Methods | Types listed | Kept as models | Dropped (no component) |
|---|---|---|---|---|
| `Shared` (`$shared`) | 0 | 12 | 10 | 2 |
| `Messages` | 2 | 167 (164 distinct) | 47 | 117 |
| `Messages > Batches` | 6 | 9 | 2 | 7 |
| `Models` | 2 | 7 | 7 | 0 |
| `Beta` | 0 | 12 | 11 | 1 |
| `Beta > Models` | 2 | 7 | 7 | 0 |
| `Beta > Messages` | 2 | 200 (199 distinct) | 59 | 140 |
| `Beta > Messages > Batches` | 6 | 9 | 2 | 7 |
| `Beta > Files` | 5 | 2 | 0 | 2 |
| `Beta > Skills` | 4 | 4 | 0 | 4 |
| `Beta > Skills > Versions` | 4 | 4 | 0 | 4 |
| **Total** | **33** | | **145** | **284** |

- **Dropped count.** 284 of the 429 names (distinct within each heading), not the M0 derivation's 287. The M1 case rule (D53)
  keeps two of the 287: `JSONOutputFormat` and `BetaJSONOutputFormat`, whose components are `JsonOutputFormat` and
  `BetaJsonOutputFormat`. The last difference of one is not traced, because the M0 count was not recorded per
  heading. The dropped names are SDK-side names, as before.
- **Endpoints.** Each endpoint is the code title's `verb path`, `?beta=true` included, because the real SDK sends that
  query on every `beta` call except `files` (its `beta/models.ts`, `beta/messages/*.ts` and `beta/skills/*.ts`). The
  spec has an operation under each `?beta=true` path. `Beta > Files` keeps the M2b rule: no query, as the real
  `beta/files.ts` sends none.
- **Streaming.** `messages.create` keeps M2b task 73's `streaming: { param_discriminator: stream }`. The same block is
  put on `beta.messages.create`, because the real `beta/messages/messages.ts` has the same three `stream` overloads,
  returning `Stream<BetaRawMessageStreamEvent>`. It is an extension of the M2b rule to the second heading, which no
  Stainless config states.
- **Casings (D53 over every heading).** `pdf` and `json` as before, and `mcp: { initialism: true }`, because `MCP`
  shows a run under `Beta` (`BetaMCPToolConfig`, `BetaRequestMCPServerURLDefinition`) and is not in the default set.
- **No `pagination` block, no `stream_event_model`.** The derivation states neither, as before.
- **Not in `api.md`: `completions`.** The repository's `tests/api-resources/completions.test.ts` tests
  `client.completions`, but `api.md` has no `Completions` heading. The spec does have `POST /v1/complete`. The rules
  derive resources from `api.md` only, so the compile config has no `completions` resource. **OD-51.1 (2026-11-07):**
  the compile case excludes `completions.test.ts` by name, beside the two stream tests, rather than widening the
  derivation beyond `api.md`.

## M2c: the browser guard (task 117, 2026-11-07)

- `targets.typescript.options.browser.state: dangerous_allow` is added (ruling M2-Q26). The real client
  throws `AnthropicError` when it is built in a browser-like environment without
  `dangerouslyAllowBrowser: true` (`client.ts:395-399`), which is what `dangerous_allow` writes. Stainlex's
  default is `disallow`, so without this line the generated client would refuse even the opt-in.
- `message` and `headers` are not set. Anthropic's own `anthropic-dangerous-direct-browser-access` header,
  sent when the option is set, is the SDK's custom code, not a Stainless config value, and is not written
  (client plan constraints).
- The default error text the real SDK throws is not compared and not copied; stainlex writes its own.
- **Tally.** No case is added, removed or promoted. The run after the rebase onto `2d15160d` gave 49 passed and 3
  skipped, the same as before. `compile.real-api-resources-tests` is still an expected failure, at `m2`.
- `compile.stainless.yml` gets the same line (preflight scan rows 14 and 52), added after the rebase onto task
  101. The compile case compiles Anthropic's pinned `tests/` against the generated SDK. A grep of the pinned files
  finds no `dangerouslyAllowBrowser`, so the extra `ClientOptions` member changes nothing those tests compile.

## M2c: `anthropic-version` as a default header, and the compile case promoted (task 135, 2026-11-08)

- `client_settings.default_headers: { anthropic-version: '2023-06-01' }` is added to both `stainless.yml` and
  `compile.stainless.yml` (ruling OD-59). The real client sends that header itself, hard-coded in `buildHeaders`
  (`client.ts`), and has no params field for it on any method, although the spec declares it as an optional header
  parameter on every operation. Under OD-59 a header parameter named by a `default_headers` key (or an option's
  `send_in_header`) is client-managed and left out of params, so `messages.batches.cancel(id, options?)` now takes
  no params, as the real one does. Declaring the header here is a derivation choice, not a Stainless fact: no
  Stainless config for this SDK is published, and the rule is UNCONFIRMED against Stainless.
- `anthropic-beta` is not declared: it stays a params field, `betas`, as in the real SDK.
- `x-api-key`, also an optional header parameter on many operations, is left as it is: the `api_key` option has no
  `send_in_header` here (there is no `auth` block, see Rules), so it is still an optional params field, which the
  real SDK does not have. No case compiles or sends it.
  **Superseded 2026-11-10 (M3 task 222):** `x-api-key` is now client-managed through the auth block; see "M3: the
  auth block" below.
- **Tally.** The full parity run gives 49 passed and 3 skipped, unchanged. `compile.real-api-resources-tests` moves
  from an expected failure at `m2` to must-pass at the new `m2c` milestone (`currentMilestone` is now `M2c`): it
  compiles 9 files with 0 errors (27 before task 135: 22 `path` request options, 4 from the missing
  `internal/builtin-types`, 1 from the `anthropic-version` params field on `batches.cancel`). An expected failure
  already counted as passed, so the count does not move. Every other case keeps its status, the wire cases included,
  with the client now sending `anthropic-version` on every request.

## M2: the `pagination` block (task 137, ruling OD-75, 2026-11-08)

- `stainless.yml` gains one scheme, derived from the reference SDK's `Page` class in `src/core/pagination.ts`
  (`@anthropic-ai/sdk` 0.85.0). Every key and purpose is from the config reference, "`pagination`"
  (`wiki/03-stainless-reference/config-reference-client-and-runtime.md`):
  - `name: page`, after the class name `Page`. `type: cursor`, because `Page.nextPageRequestOptions()` resends
    the request with a cursor value read from a response field, not from an item. That is the `cursor` type;
    `cursor_id` reads the last item's ID.
  - `after_id` (`next_cursor_param`) and `last_id` (`next_cursor_field`): forwards, `query.after_id = this.last_id`.
  - `before_id` (`previous_cursor_param`) and `first_id` (`previous_cursor_field`): when the request set
    `before_id`, `query.before_id = this.first_id`.
  - `data` (`items`): `getPaginatedItems()` returns `this.data`.
  - `has_more` (`has_next_page`): `hasNextPage()` returns false when `has_more === false`.
  - `PageParams.limit` has no purpose a `cursor` scheme accepts, so it is left out. The method's own `limit`
    query parameter is unchanged.
- `models.list` is `{ endpoint: get /v1/models, paginated: page }`. The real `ModelsResource.list` returns
  `PagePromise<ModelInfosPage, ModelInfo>`, and the generated one now does too. The trimmed config has no other
  method that returns a `Page`. The real SDK's other `Page` methods are `messages.batches.list`, `beta.models.list`,
  `beta.messages.batches.list` and `beta.files.list`; `beta.skills.list` and `beta.skills.versions.list` return a
  `PageCursor`.
- `compile.stainless.yml` is unchanged. The compile case passes without the block, and adding it there (with a
  second, `PageCursor`, scheme) is a separate derivation.
- The build adds one Warning, `Readme/MissingPaginationSnippet`, beside the existing `Readme/MissingStreamingSnippet`,
  because the derivation sets no `readme.example_requests`.
- **Tally.** With `currentMilestone` at `M2`, the full parity run gives 49 passed and 3 skipped. `page-result` moves
  from an expected failure, which counted as passed, to a must-pass case that passes. No other case moved.

## M3: the auth block (task 222, OD-59 follow-up, 2026-11-10)

Both `stainless.yml` and `compile.stainless.yml` gain the same three keys. Every key and its meaning is from the
config reference (`wiki/03-stainless-reference/config-reference.md`, top-level keys `security` and
`security_schemes`; `config-reference-client-and-runtime.md`, "`security` and `security_schemes`"), and every value
from the reference SDK's `src/client.ts` (`@anthropic-ai/sdk` 0.85.0):

| Key | Value | Derived from |
|---|---|---|
| `security_schemes.ApiKeyAuth` | `{ type: apiKey, in: header, name: X-Api-Key }` | `apiKeyAuth()` returns `{ 'X-Api-Key': this.apiKey }` (`client.ts:481-486`). `X-Api-Key` is the reference's spelling; the rule matches names in any case, as the spec's parameter is `x-api-key` |
| `security` | `[{ ApiKeyAuth: [] }]` | `authHeaders()` sends the API key on every request (`client.ts:477-479`). Without a root list, no operation inherits the scheme and the build raises `Security/MissingConfiguration` (F11) |
| `client_settings.opts.api_key.auth.security_scheme` | `ApiKeyAuth` | The `apiKey` option is the value of that header. `role` is left out: `value` is the default (F11) |

- **Config only; the spec is not adapted.** The spec has no `components.securitySchemes`, and the config reference
  says `security_schemes` overrides (defaults to) `components.securitySchemes` and `security` overrides the spec's
  root list. F11 "Scheme sources" and `SecuritySchemeSourceService` read a config scheme whose name the spec lacks as
  an added scheme. So `adaptations.ts` is unchanged and Prism, which serves the unadapted spec, still validates no
  credential.
- **The scheme name `ApiKeyAuth`** has no source: Stainless publishes no config for this SDK. It is named after the
  reference's `apiKeyAuth()` method, as the `page` scheme is named after its `Page` class (OD-75). Provisional.
- **The rule (OD-59 follow-up).** A header parameter named by an `apiKey` scheme sent in a header, which a client
  option binds, is client-managed, beside `default_headers` keys and `send_in_header` (`isClientManagedParameter`).
  So the optional `x-api-key` header parameter on the spec's 32 operations leaves every params type, as in the real
  SDK. The rule is UNCONFIRMED against Stainless, as OD-59 is.
- **Not derived: `authToken`.** The real client also has `authToken` (`ANTHROPIC_AUTH_TOKEN`), sent as
  `Authorization: Bearer` by `bearerAuth()` (`client.ts:488-493`). `api.md` does not name it and the spec has no
  bearer scheme, so it is not added. It stays an open client-surface difference, for the surface diff to classify.
- **Wire effect.** The generated client now sends `x-api-key` on every request; before, the `api_key` option had no
  transport and the generated client sent no credential. The `request` aspect compares method, path, query and body,
  never headers, so no other wire case moves.
- **Cases.** `wire.models.retrieve.auth-headers` and `wire.models.retrieve.api-headers` lose `needsRealConfig`.
  `auth-headers` compares `x-api-key` and `authorization`; `api-headers` compares `anthropic-version` (a default
  header since task 135) and `anthropic-beta`. `wire.models.retrieve.request-id` stays skipped: it is the
  `request-id` against `x-request-id` gap (M2-Q15), which no auth block touches.

- **Tally.** The full parity run (no network, local `.cache`) gives 51 passed and 1 skipped, up from 49 and 3:
  `auth-headers` and `api-headers` pass as must-pass `M2` cases. `compile.real-api-resources-tests` still compiles 9
  files with 0 errors. Every other case keeps its status.
- **Fix round 1 (ruling OM-9, 2026-11-10).** Under per-endpoint security an auth-scheme header is client-managed only
  on a method whose effective security names the scheme. The derived configs set no `edition`, which stainlex reads as
  the oldest, so per-endpoint security is off and `x-api-key` stays client-managed on every method, as before.

## M3: the `pagination` block of `compile.stainless.yml` (task 223a, ruling OM-10, 2026-11-10)

- The surface diff (task 221) found every `list` returning `APIPromise<…ListResponse>`. The cause is the config, not
  the generator: `compile.stainless.yml` had no `pagination` block (task 137 left it out, above), so the build raised
  `Pagination/NotConfigured` and paged nothing.
- `compile.stainless.yml` gains three schemes, one per page class of the reference SDK's `src/core/pagination.ts`
  (`@anthropic-ai/sdk` 0.85.0), each `type: cursor` for the reason given for `page` above. Keys and purposes are from
  the config reference, "`pagination`" (`wiki/03-stainless-reference/config-reference-client-and-runtime.md`):
  - `page`: as in `stainless.yml`.
  - `token_page` (`TokenPage`): `page_token` (`next_cursor_param`) from `next_page` (`next_cursor_field`),
    `nextPageRequestOptions()` setting `query.page_token = this.next_page`; `data` (`items`), `has_more`
    (`has_next_page`). No method of the SDK returns a `TokenPage`; the scheme is derived because the reference
    exports the class and its params and response types from the client namespace, and a scheme is what writes
    them.
  - `page_cursor` (`PageCursor`): as `token_page`, with `page` (`next_cursor_param`): `query.page = this.next_page`.
    Its `page` fragment is `nullable: true` (fix round 1 of task 223a), because the reference declares
    `PageCursorParams.page?: string | null` (`core/pagination.ts`). The spec's own `page` query parameter is
    `anyOf [string, null]` too, and `SkillListParams` inherits the field.
  - `limit` is in each class's params interface (`PageParams.limit`, `TokenPageParams.limit`,
    `PageCursorParams.limit`). It has no purpose a `cursor` scheme accepts, and the config reference lets a request
    field go untagged ("each optionally tagged"), so it is listed untagged in all three. This differs from
    `stainless.yml`'s `page`, which leaves it out (task 137); the trimmed config is unchanged.
- Each `list` method pins its scheme, as `models.list` does in `stainless.yml`, so a scheme that stopped fitting
  would warn (`Method/ExpectedMatchPaginationScheme`) instead of silently not paging: `page` for `models.list`,
  `messages.batches.list`, `beta.models.list`, `beta.messages.batches.list` and `beta.files.list`; `page_cursor` for
  `beta.skills.list` and `beta.skills.versions.list`. All seven fit.
- The build adds one Warning, `Readme/MissingPaginationSnippet`, and drops the `Pagination/NotConfigured` Note.

## M3: `required` on the page body fields of `compile.stainless.yml` (task 223d, 2026-11-10)

- The reference SDK declares every page body field required: `PageResponse` has `has_more: boolean`,
  `first_id: string | null` and `last_id: string | null`, and `TokenPageResponse` and `PageCursorResponse` have
  `has_more` and `next_page` (`@anthropic-ai/sdk` 0.85.0 `core/pagination.d.ts`). The surface diff read them as
  optional on the generated side.
- The config reference lets a `request`/`response` field's `x-stainless-pagination-property` carry `required`
  (`wiki/03-stainless-reference/config-reference-client-and-runtime.md`, "`pagination`"; F13), and stainlex reads it
  (`PaginationSchemeService`; F13: it drops the field's `?`, UNCONFIRMED). So `has_more`, `first_id`, `last_id` and
  `next_page` gain `required: true` in all three schemes of `compile.stainless.yml`. `data` was already required (the
  `items` purpose). The trimmed `stainless.yml` is unchanged, so no M2 case moves.
- Not derivable: `has_more` stays `boolean | null`, because stainlex writes every response field of a scheme
  nullable. That row stays a *fix* under `page-body-field-nullability`, for a ruling.
- **Fix round (OM-13 amendment, 2026-11-10).** stainlex no longer writes every page response field nullable:
  a required field is nullable only when its fragment is. The reference declares the cursors `first_id`,
  `last_id` and `next_page` `string | null` and `has_more` `boolean`, so the three cursor fragments gain
  `nullable: true` (the OpenAPI 3.0 form F13's property maps take; task 223a read it for requests) and
  `has_more` stays non-nullable. The `page-body-field-nullability` rule is gone.

## M7: the Python and Go sections (task 629, 2026-11-14)

`compile.stainless.yml`, the full derivation, gains `targets.python` and `targets.go` for the Python and Go parity
runs (tasks 634, 635). The spec is the same: the Python and Go pins name the same spec SHA-256 (`04225437…`). Each
value comes from the published SDK at its pin and cites the line that states it, as `path:line@sha7`:
anthropic-sdk-python v0.90.0 (commit `40155dac`) and anthropic-sdk-go v1.31.0 (commit `80df704e`), both pinned under
`test/reference/` and read from `pnpm reference:fetch`'s cache. The trimmed `stainless.yml` is unchanged.

| Key | Value | Cited line |
|---|---|---|
| `targets.python.package_name` | `anthropic` | `pyproject.toml:105@40155da` (`packages = ["src/anthropic"]`) |
| `targets.python.project_name` | `anthropic` | `pyproject.toml:2@40155da` |
| `targets.python.options.use_uv` | `true` | `pyproject.toml:52-53@40155da` (`[tool.uv]`, `managed = true`) |
| `targets.python.options.python_version_range` | `>= 3.9` | `pyproject.toml:22@40155da` (`requires-python`) |
| `targets.go.package_name` | `anthropic` | `client.go:3@80df704` |
| `targets.go.module_path` | `github.com/anthropics/anthropic-sdk-go` | `go.mod:1@80df704` |
| `targets.go.options.go_language_version` | `1.23.0` | `go.mod:3@80df704` |
| `client_settings.python.default_http_limits` | `max_connections: 1000`, `max_keepalive_connections: 100` | `src/anthropic/_constants.py:11@40155da` |
| `settings.python.license_classifier` | `License :: OSI Approved :: MIT License` | `pyproject.toml:38@40155da` |

The two Python blocks outside `targets` sit where the TS derivation keeps its client settings: `client_settings.python`
inside `client_settings`, and a new `settings` block after it. `keepalive_expiry` is left out: `_constants.py:11`
sets no value for it.

Left out, because no line states the value:

- `edition` (both targets): unknown, as for TypeScript.
- Python `use_eager_iterables`, `websockets_extra_name`, `standardwebhooks_extra_name`: `pyproject.toml` has no such
  extra or type to cite; absence is not a value.
- Python `publish.pypi`: the publish workflow is pinned but not in the cache read here.
- Go `go_module_path_override` and `production_repo`: `module_path` already gives the module, and a second source
  could only conflict (`Go/ModulePathConflict`).
- Go `code_style`, `enable_v2`, `union_property_getters`, `subtle_union_naming`, `remove_params_suffix`,
  `path_param_encoding`, `escape_html_in_json`, `nullable_map_items`, `back_compat_options_field_name`: each is a
  behaviour that would have to be inferred from generated code; no line states the flag.
- Go `option_package_name: option` (`option/requestoption.go:3@80df704`) and `client_name: Client`
  (`client.go:21@80df704`, `client.go:50@80df704`): citable, but the Go writer does not honour them yet, so each
  raises `Config/NotYetHonoured` (Error) and the Go parity build (task 635) would refuse. Restore them once the Go
  writer honours them (coordinator ruling, 2026-11-14).

The TS builds (adapted, refusal and compile) keep only the `typescript` target (`toTypeScriptOnlyConfig` in
`parity-workspace.ts`): their workspace file gives only it an output path, and the CLI refuses an enabled target
with none. So the TS output and `surface-differences.json` are unchanged; `parity.spec.ts` pins the file's SHA-256.
Loaded with all three targets enabled, the config raises no `Config/UndocumentedKey` and no
`Config/NotYetHonoured`.

### Re-audit against the Go and Python writers (task 629, 2026-11-28)

The Go writer has gained `client_name` (task 460), `enable_v2` (task 444) and `escape_html_in_json` (task 457) since
the list above was made, so the left-out keys were checked again. Four keys are added to `compile.stainless.yml`.
They supersede the matching bullets above:

| Key | Value | Cited line |
|---|---|---|
| `targets.python.publish.pypi.auth_method` | `api-token` | `bin/publish-pypi:7@40155da` (`uv publish --token=$PYPI_TOKEN`) |
| `targets.python.publish.pypi.release_environment` | `production-release` | `.github/workflows/publish-pypi.yml:11@40155da` |
| `targets.go.options.client_name` | `Client` | `client.go:21@80df704`, `client.go:50@80df704` (restored: now honoured) |
| `targets.go.options.enable_v2` | `true` | derived: `packages/param/option.go:29@80df704` |
| `targets.go.options.escape_html_in_json` | `true` | `internal/requestconfig/requestconfig.go:147@80df704` |

- `publish.pypi`: the pinned workflow and script were read from a cache that has them, and their bytes match the
  SHA-256 that `test/reference/anthropic-sdk-python-0.90.0/reference.json` pins. The publish uses a PyPI token, which
  is what `api-token` means. That is also the default, which raises `Python/PublishingWithoutOIDC` (a Warning) when
  the Python output is written.
- `enable_v2` is **derived**, because no line of A names the flag. A has the v2 shape: `param.Opt[T]` in
  `packages/param`, beside `packages/respjson` and `packages/ssestream` (F23, "v1 and v2 are told apart by shape
  only"). Without the flag, stainlex selects v1 (`SurfaceSelectionService`), which A is not. The real pair links the
  flag to the shape: `test/fixtures/config/real/kernel-hypeman-ebac6953/stainless.yml:26` sets `enable_v2: true`, and
  hypeman-go 0.21.0, on the same spec, has the same `packages/param/option.go:29@8dd4897`.
- `escape_html_in_json: true` is the line the Go writer fills from this key, and also its default. So it changes
  no output, but it records what A states.
- Still left out:
  - Go `option_package_name: option` (`option/requestoption.go:3@80df704`): it still raises `Config/NotYetHonoured`
    (`honoured-keys.constant.ts`, follow-up 460-K), so the Go parity build would refuse.
  - Go `code_style`, `union_property_getters`, `subtle_union_naming`, `remove_params_suffix`, `path_param_encoding`,
    `nullable_map_items`, `back_compat_options_field_name`: no line states them, and the effect of each is
    UNCONFIRMED or not yet written.

The models task 481 declares are not absorbed. The Python surface fixture adds three models to the derived config
it builds, each labelled derived (task 481): `messages.models.message_tokens_count`, `beta.models.anthropic_beta` and
`beta.files.models.file_metadata`. They stay in that fixture's overlay, for three reasons:
- They are resource-level `models:` entries, and `targets.python` has no key that declares a model.
- Both derived files feed TS. The trimmed `stainless.yml` drives the TS parity cases and holds the anchors the
  overlay inserts after. This file drives the TS compile case.
- `toTypeScriptOnlyConfig` drops only targets. So a model declared in either file would be written by TS too, and
  the TS parity output would move.

Loaded with all three targets enabled, the config still raises only the `Config/DefaultApplied` note for `readme`.
