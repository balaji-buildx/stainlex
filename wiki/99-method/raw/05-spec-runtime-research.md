# Raw evidence 05 — spec-writing research: config semantics, extensions and SDK runtime

> **Immutable record.** Paraphrased notes from the agent that wrote feature pages F1–F19, gathered by
> direct fetches on **2026-10-28**. No source text is copied. Do not edit; correct findings on the wiki
> page that uses them and note the discrepancy there.
>
> Archive links for every source: `https://web.archive.org/web/2026*/<source url>`.
>
> Purpose: fill the gaps that raw 01–04 marked UNCONFIRMED or covered thinly — the `x-stainless-*`
> catalogue, `environments`, OAuth client credentials, per-endpoint security, response validation,
> retry/idempotency mechanics, error classes, webhook verification — and confirm behaviour against real
> Stainless-generated SDK source.

---

## Sources (all retrieved 2026-10-28)

| ID | Source |
|---|---|
| S1 | OpenAPI extensions — https://www.stainless.com/docs/openapi/extensions/ |
| S2 | Client settings guide — https://www.stainless.com/docs/sdks/configure/client/ |
| S3 | Config reference — https://www.stainless.com/docs/reference/config/ (read in two passes, 0–100k and 100k–end) |
| S4 | Pagination guide — https://www.stainless.com/docs/sdks/configure/pagination/ |
| S5 | SSE streaming guide — https://www.stainless.com/docs/sdks/configure/streaming/ |
| S6 | Webhook helpers guide — https://www.stainless.com/docs/sdks/configure/webhooks/ |
| S7 | WebSockets guide — https://www.stainless.com/docs/sdks/configure/websockets/ |
| S8 | Unstable endpoints guide — https://www.stainless.com/docs/sdks/configure/unstable-or-undocumented-endpoints/ |
| S9 | Diagnostics reference — https://www.stainless.com/docs/reference/diagnostics/ |
| S10 | Editions reference — https://www.stainless.com/docs/reference/editions/ |
| S11 | OpenAPI requirements — https://www.stainless.com/docs/openapi/requirements/ |
| S12 | Transforms reference — https://www.stainless.com/docs/openapi/transforms/reference/ |
| S13 | Multiple specs — https://www.stainless.com/docs/openapi/multiple/ |
| S14 | Workspace file reference — https://www.stainless.com/docs/reference/workspace/ |
| S15 | Configure guide (resources/methods/models) — https://www.stainless.com/docs/sdks/configure/ |
| S16 | Python SDK page — https://www.stainless.com/docs/sdks/python/ |
| S17 | TypeScript SDK page — https://www.stainless.com/docs/sdks/typescript/ |
| S18 | Migrate endpoints guide — https://www.stainless.com/docs/sdks/configure/migrate-endpoints/ |
| S19 | Changelog, per-endpoint security (2026-02-04) — https://www.stainless.com/changelog/codegen-support-for-per-endpoint-security |
| S20 | Support article on OAuth 2.0 — https://support.stainless.com/articles/4983677245-how-does-stainless-handle-oauth-2-0-authentication |
| S21 | lithic-python `_base_client.py` — https://raw.githubusercontent.com/lithic-com/lithic-python/main/src/lithic/_base_client.py |
| S22 | lithic-python `_constants.py` — https://raw.githubusercontent.com/lithic-com/lithic-python/main/src/lithic/_constants.py |
| S23 | openai-node `src/client.ts` — https://raw.githubusercontent.com/openai/openai-node/master/src/client.ts |
| S24 | lithic-node `src/client.ts` — https://raw.githubusercontent.com/lithic-com/lithic-node/main/src/client.ts |
| S25 | lithic-node `src/core/error.ts` — https://raw.githubusercontent.com/lithic-com/lithic-node/main/src/core/error.ts |
| S26 | lithic-node `src/core/pagination.ts` — https://raw.githubusercontent.com/lithic-com/lithic-node/main/src/core/pagination.ts |
| S27 | lithic-node `src/resources/webhooks.ts` — https://raw.githubusercontent.com/lithic-com/lithic-node/main/src/resources/webhooks.ts |
| S28 | lithic-node `src/internal/detect-platform.ts` — https://raw.githubusercontent.com/lithic-com/lithic-node/main/src/internal/detect-platform.ts |
| S29 | standardwebhooks JS library — https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/libraries/javascript/src/index.ts |
| S30 | Standard Webhooks spec — https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md |
| S31 | openai-go `option/requestoption.go` — https://raw.githubusercontent.com/openai/openai-go/main/option/requestoption.go |
| S32 | lithic-java README — https://github.com/lithic-com/lithic-java |
| S33 | lithic-python README — https://github.com/lithic-com/lithic-python |
| S34 | openai-python README — https://raw.githubusercontent.com/openai/openai-python/main/README.md |

---

## 1. `x-stainless-*` catalogue (S1)

S1 documents 31 extension entries (some names appear in two sections). Grouped as the page groups them:

- **Operation:** `x-stainless-method` (string `resource.sub.method`, `$client.x` for client-level; or
  object with `path` plus method options such as `deprecated`); `x-stainless-snippets` (per-language
  hand-written snippets overriding generated docs examples); `x-stainless-deprecation-message` (string,
  with `deprecated: true`; also valid on schemas); `x-stainless-examples` (custom examples with `title`,
  per-language `request`, `response`).
- **Schema:** `x-stainless-model` (string `resource.model` / `$shared.x`, or object with `path`) — declares
  a model from the spec side; `x-stainless-skip` (bool or language list) — do not generate the schema;
  `x-stainless-model-skip` (bool or list) — no named model, inline type still generated;
  `x-stainless-model-only` (language list); `x-stainless-override-schema` (a schema that replaces this one
  for generation only); `x-stainless-param` (top-level request-body schemas and parameters; `false` = no
  named params type, string = its name); `x-stainless-empty-object` (bool; empty object rather than
  unknown; also parameters); `x-stainless-any` (`true`; accepts any JSON, silences the bare-`{}` note).
- **Naming and enums:** `x-stainless-naming` (map language → name-category → name, e.g. `type_name`);
  `x-stainless-variantName` (names a `oneOf`/`anyOf` variant without making it a model);
  `x-stainless-renameMap` (enum renames: new name → original value, for non-identifier values);
  `x-stainless-const` (bool; single-value enum never widens, SDK fills it automatically);
  `x-stainless-nominal` (bool; distinct enum type vs alias; Go only today); `x-stainless-enum-deprecations`
  (array parallel to `enum`: `false`, `true` or a message).
- **Pagination:** `x-stainless-pagination-property` (object with `purpose`). S1's purpose list omits
  `has_next_page`, `max_per_page` and `previous_cursor_param`, which S3 and raw 01 list.
- **Request behaviour:** `x-stainless-useDefault` (bool; send the schema `default` when the caller omits
  the value; top-level parameters); `x-stainless-soft-required` (parameters only; required in the
  signature, not enforced on the wire).
- **Webhooks:** section present but empty on S1.
- **Language-specific:** `x-stainless-typescript-use-array-suffix` (`true`; appends `Item` to a type used
  in an array; legacy, kept for back-compat).
- **Terraform:** `x-stainless-terraform-configurability` (`required|computed|optional|computed_optional`);
  `x-stainless-collection-type` (`list|set`, default `list`); `x-stainless-terraform-always-send` (bool;
  computed/computed-optional only).
- **Media type:** `x-stainless-only` (language list on a Media Type Object).
- Parameter placement: `useDefault`, `empty-object`, `param`, `soft-required` are valid on Parameter
  Objects. S1 does not document extensions on security schemes or the document root.
- `x-stainless-auth` is documented only inside `security_schemes` in S3 (`scheme_keyword` on every scheme
  type; `disable_base64` on basic). Whether it is also read from `components.securitySchemes`:
  UNCONFIRMED.
- Non-`x-stainless` extension read by Stainless: `x-enum-descriptions` (enum member descriptions; S11).

## 2. Config semantics (S2, S3, S10, S15)

- **`environments`** is a string-to-string map (name → base URL); the first entry is the default. S3
  shows no object form. `client_settings.opts.*.server_variable` fills a `{var}` in an environment URL.
- **`client_settings`** (S3 second pass): `default_client_example_name` (default `client`),
  `default_client_name` (default: organization name), `default_env_prefix` (default: organization name;
  produces `<PREFIX>_BASE_URL`; does not affect explicit `read_env`), `idempotency.header`,
  `omit_stainless_headers` (bool), `default_headers` (string map sent on every request),
  `response_headers` (string map, purpose not described — UNCONFIRMED), `default_timeout` (ms number or
  ISO 8601; default 60 s), `default_retries` (`max_retries`, `initial_delay_seconds`,
  `max_delay_seconds`; exponential backoff; `max_retries: 0` disables), `python.default_http_limits`
  (follows httpx defaults).
- **Opts** (S2, S3): `type` (boolean, number, string, integer), `description`, `example`, `default`,
  `nullable`, `read_env`, `auth: {security_scheme, role}`, `server_variable`, `send_in_header`,
  `send_as_query_param`, `send_as_body_param`, `send_as_path_param`, `required_in_tests`. S2 says
  `nullable: false` makes the option required at construction; S3's wording is ambiguous. Roles:
  `value`, `username`, `password`, `client_id`, `client_secret`.
- **Retries** (S2): defaults 2 retries / 0.5 s / 8 s; jitter 25 %, not configurable.
- **Idempotency** (S2): header value `stainless-retry-{uuid}`, sent on every non-GET request.
- **`security_schemes`** (S3): http bearer (optional `bearerFormat`), basic, digest; apiKey with `in`
  (header or query) and `name`; oauth2 `flows` (implicit, password, clientCredentials,
  authorizationCode, each with scopes and optional `refreshUrl`). Overrides
  `components.securitySchemes`; top-level `security` overrides the spec's `security`; `- {}` in a
  security list allows unauthenticated calls (S2).
- **OAuth2 client credentials** (S2): paid. Token URL from `flows.clientCredentials.tokenUrl`, or from
  the config when the spec lacks it. Token fetched on first request, cached, reused until expiry, then
  re-fetched automatically. Token requests follow the SDK retry policy; on exhausting retries the SDK
  raises (or returns) an error. S2 says nothing about refresh tokens or expiry buffers. **Conflict:** S20
  (support article, undated) says SDKs do not generate token-management code and recommends a pre-request
  hook (`beforeRequest` TS, `prepare_request` Python, `PrepareRequest` Java). S2 is the newer, canonical
  docs page.
- **Multiple API keys** (S2): without per-endpoint security, every provided credential is sent on every
  request.
- **Per-endpoint security** (S19): sends only the credentials that the operation's `security` list names;
  an operation-level `security` overrides the global one. On for new projects; existing projects opt in
  with edition `2026-01-30`. S19 names no opt-out, but S10 and S3 give `settings.per_endpoint_security:
  false`. S19 does not say what happens when a required credential is missing.
- **Editions** (S10): `2025-10-08` original; `2025-10-10` no changes (default for new projects);
  `2026-01-30` per-endpoint security (opt-out `settings.per_endpoint_security: false`); `2026-02-23`
  union variant names prefer schema `title` (opt-out **top-level** `prefer_title_over_refnames: false` —
  resolves raw 01's placement question); `2026-05-06` V2 normalizer (opt-out `settings.normalizer: v1`).
  Missing top-level edition → oldest; a target without an edition → that target's oldest, never the
  top-level one. Target editions confirmed: `typescript.2025-10-08` (initial), `typescript.2025-10-10`
  (default package manager yarn → pnpm; opt-out `options.package_manager: yarn`) (S17);
  `python.2025-10-08` (initial), `python.2025-11-20` (Rye → uv; opt-out `options.use_uv: false`) (S16).
- **Settings** (S3): `license` (default Apache-2.0), `per_endpoint_security`, `file_header`,
  `mock_server` (`steady` only), `python.license_classifier`, `disable_mock_tests`,
  `unwrap_response_fields` (array, e.g. `["data"]`), `positional_params` (only `false`, disables
  positional params SDK-wide), `require_websocket_dependencies`, `unwrap_multiproperty_response_fields`
  (bool), `suggest_all_potential_models` (bool).
- **Query settings** (S3): `nested_format` brackets (default, `a[b]=c`) or dots; `array_format` comma
  (default, `in=foo,bar`), repeat, indices, brackets.
- **Multipart settings** (S3): `array_format` comma/repeat/indices/brackets. Per-language default when
  unset: TypeScript and Python `brackets`; Ruby and PHP `repeat`; Go v1 `indices` (dot-separated); Java,
  Kotlin, C# and Go v2 inherit `query_settings.array_format`.
- **Pagination scheme** (S3): `name`, `description`, `type` (cursor, cursor_id, cursor_url, fake_page,
  offset, page_number), `request`, `response`, `param_location` (query default, or body),
  `continue_on_empty_items` (default false: keep fetching after an empty page when true).
  `x-stainless-pagination-property`: `purpose`, `is_top_level_array`, `from_header`, `required`.
  `fake_page` still undescribed (UNCONFIRMED); lithic-node has a `SinglePage` class whose
  `nextPageRequestOptions` always returns null (S26) — plausibly the same idea, UNCONFIRMED.
- **Pagination matching** (S4): `list_*` methods match automatically; `paginated: true` opts others in;
  `paginated: <name>` pins a scheme; with several schemes, matching uses request params and response
  fields that exist with the right types; varying items keys need one scheme per key.
- **Streaming method keys** (S3): `type` `sse` or `jsonl` (inferred from response schema, else `sse`),
  `param_discriminator` (required; `null` = always streams), `params_type_name`, `method_name` (string
  or per-language `go`/`ruby` map), `stream_event_model` (`$resource.$model`),
  `synthesize_event_and_data_properties`, `skip`. S5 covers SSE only and does not mention JSONL.
- **`streaming.on_event`** (S3, S5): ordered, first match wins; `kind` event/data/fallthrough;
  `event_type` null, string or list (null matches events without an `event:` line);
  `data_starts_with`; `handle` yield/done/error/break/continue; `error_property` on a yield handler raises
  when the property is present and truthy. `done` keeps draining but ignores later events; `break` stops
  immediately without draining. At least one handler must yield. Behaviour when nothing matches: not
  stated (UNCONFIRMED). Diagnostics: `Streaming/DuplicateFallthroughEvents`,
  `Streaming/ConflictingEventTypeHandling`, `Streaming/CannotInferParamsName`,
  `Streaming/UnsupportedParamsStructure` (S9).
- **Webhook unwrap** (S3, S6): `event_types`, `webhook_key_opt` (opt name, or `{name, encoding}` with
  `encoding` `base64` default or `utf-8`, or `null`), `discriminator` (field name or OpenAPI
  discriminator object), `description`, `summary`. Generated from the OpenAPI 3.1 top-level `webhooks`
  section. With a key opt the method takes `(payload, headers)`; a second method without a key gives an
  unverified variant. Key is base64 with optional `whsec_` prefix. Paid.
- **WebSocket method** (S7): early access, TypeScript and Python only; `path`,
  `client_event_schema_uri`, `server_event_schema_uri` (both required, discriminated unions),
  `query_params_schema_uri`, `event_name_separator` (Python helper namespaces). One WebSocket method per
  resource. Reconnect only when the user supplies an `onReconnecting` / `on_reconnecting` handler; retry
  count, initial delay and max delay configurable; auto-reconnect on close codes 1001, 1005, 1006, 1011,
  1012, 1013, 1015; sends during reconnect are queued in memory (default 1 MB). Browser class only for
  unauthenticated, query-param or `Sec-WebSocket-Protocol` auth. Node needs `ws`; Python needs
  `websockets` via an extra renamed by `targets.python.options.websockets_extra_name`.
- **Method keys** (S3): `endpoint` (required), `paginated`, `unwrap_response` (string or `false`),
  `positional_params` (default: the last path parameter is positional), `body_param_name` (required when
  the body is not an object), `skip_test_reason`, `default_request_options` (`timeout` ms or ISO 8601,
  `max_retries`), `docs.response_property` (`false` disables), `deprecated` (string or per-language map
  with `default`), `document` (`false` suppresses snippet docs), `skip`, `only`, `mcp`, `cli`,
  `terraform`. Alias: `to` must be an HTTP method in the same resource; used for renames (S18).
- **Resource keys** (S3): `models`, `methods`, `subresources`, `description`, `custom`, `standalone_api`
  (no resource-name prefix on type names), `use_namespace_in_type_names`, `default_request_options`
  (headers), `terraform`, `mcp`, `deprecated`, `document`, `skip`, `only`.
- **Model keys** (S3): `type` (default `model`), `openapi_uri` (ref, bare name, or JSONPath/JMESPath that
  matches exactly one schema), `deduplicate`, `force_generation` (default false),
  `force_params_generation`, `param_model`, `skip`, `only`; alias model `type: alias`, `to` (may be in
  another resource), `deprecated`.
- **Constants** (S3): `constants.package` record, exported from the root package; Python and TypeScript
  only.
- **Custom casings** (S3): initialism `{initialism: bool}` (`false` removes a default initialism),
  casing `{snake, pascal, capital, camel}`, or `{singular, plural}`. Default initialisms include 3ds, ach,
  acl, ai, api, ats, cpu, crm, db, dns, e2e, eeoc, gb, gpu, hd, hris, html, http, https, id, ip, iso,
  jsonl, kb, kyb, kyc, lfs, mb, mp3, mp4, nft, saml, sdk, sku, sms, ss, ssh, sso, url.
- **OpenAPI config** (S3): `code_sample_languages` is a **map of language → boolean** (default: all
  configured targets on, except curl and powershell) — raw 01 described it as a list.
- **Diagnostics config** (S3): `diagnostics.ignored` maps a diagnostic type to `true` or a list of
  ignores, each a location plus reason or a target language plus reason.
- **TypeScript target extras** (S17): `publish.jsr.package_name`, `publish.jsr.use_access_token`,
  `options.node_migration.previous_version` / `migrated_version`, `options.package_manager` adds `npm`.

## 3. Spec handling (S11, S12, S13, S14)

- OpenAPI 3.0+; Swagger 2 must be upgraded first. `additionalProperties: {}` and `propertyNames`
  unsupported (use `additionalProperties: true`). `oneOf`/`anyOf` → union; `discriminator.propertyName`
  recommended for multi-object unions; `allOf` flattened into one object unless an entry is a `$ref`
  model. `date`/`date-time` map to language date types (plain string in TypeScript). `enum` and `const`
  supported. Empty schema = any JSON (note unless `x-stainless-any`). Request `default`s are never sent
  (server-side); header defaults via `client_settings.default_headers`; response defaults ignored.
  `readOnly` dropped from request types, kept in responses, `computed` in Terraform. S11 is silent on
  3.1-specific features, `nullable`, `writeOnly`, `format: binary`, external refs, `operationId`.
- Transforms (S12): commands and args as raw 01 describes; JSONPath-Plus; values deep-cloned; `update`
  fails when the path does not exist; `append` on an object fails if a property exists; `copy`/`move`
  `from` must match exactly one node; `copy` cannot create array indices; `remove` deletes array items in
  descending index order; `move` within one parent renames; cannot update the document root. Error texts
  include "did not match any nodes". `Transform/Failed` (Error) and `Transform/Useless` (Note) per S9.
- Multiple specs (S13): combine with the Redocly CLI before upload, or run one project per spec. No
  config key for multiple specs.
- Workspace (S14): `.stainless/workspace.json` (legacy `stainless-workspace.json`), searched upward from
  the current directory; keys `project`, `openapi_spec`, `stainless_config`, `targets.<name>.output_path`;
  all paths relative to the workspace file. Fallback without a workspace: `openapi.yml`/`openapi.json`
  or `*.stainless.yml` in the current directory.

## 4. Diagnostics (S9)

- Severities: Fatal (no generation), Error (resolve before 0.0.1), Warning (before 1.0.0), Note (investigate
  before 1.0.0). S9 does not document `diagnostics.ignored` or the format of a location.
- Codes not in raw 03 that F1–F19 rely on: `Endpoint/NotSpecified`, `Endpoint/NotHttp`,
  `Config/UnknownEdition` (Error), `Config/Deprecated` (Note), `Config/OpenAPIReferenceInvalid`,
  `ClientOpt/NotFound`, `ClientOpt/UnnecessarilyRequired`, `Environment/InvalidURL`,
  `Environment/ProtocolRelativeURL`, `Method/MatchedMultiplePages`,
  `Method/PaginatedWithoutMatchingScheme`, `Method/ExpectedMatchPaginationScheme`,
  `Method/MissingEnvelopeUnwrap`, `Method/AmbiguousEnvelopeUnwrap`, `Method/BodyRootParamUnnamed`,
  `Method/InvalidBinaryUpload`, `Method/OptionalBinaryRequestBody`,
  `Method/DefinesBaseURLWithMultipleEnvironments`, `Method/XStainless*`, `Model/XStainless*`,
  `Pagination/*` (7 errors, 1 warning, 1 note), `Security/SchemeNotFound`, `Security/InvalidSchemeRole`,
  `Security/DigestAuthNotSupported`, `Security/MissingConfiguration`, `Webhook/OASWebhooksMissing`,
  `Webhook/OperationNotFound`, `Webhook/UnsupportedContentType`, `WebSocket/*`, `Unsupported/SkipAndOnly`,
  `Schema/ExternalReference`, `OAS/NotValid`, Misc fatals `OpenAPISpecFatalError`, `FatalError`,
  `UserGeneratedFatalError`, `NoHTTPMethodFound`.

## 5. Runtime behaviour confirmed in generated source

- **Retry decision** (S21, S23): `x-should-retry: true|false` overrides everything; otherwise retry 408,
  409, 429 and ≥ 500; connection errors and timeouts retried while retries remain (Node: not when the
  request body is a stream).
- **Server delay** (S21, S23): `retry-after-ms` first, then `retry-after` as seconds, then as an HTTP
  date. Python honours it when 0 < value ≤ 60 s; Node honours it when 0 ≤ value ≤ 60 000 ms. Otherwise
  backoff.
- **Backoff** (S21, S22, S23): `min(0.5 × 2^n, 8)` seconds × `(1 − 0.25 × random)`, i.e. 0.75–1.0 of the
  base. Python's in-code comment ("plus or minus half a second") contradicts its own formula.
- **Defaults** (S22, S24): 2 retries; timeout 60 s (Python: 60 s total, 5 s connect); Python connection
  limits 100 connections / 20 keep-alive. OpenAI's 600 s timeout is a customer override (S23).
- **Idempotency** (S21, S23, S24): generated only for non-GET requests, only when the client has an
  idempotency header configured and the caller supplied no key; created once before the retry loop so
  every attempt carries it. Prefixes in code: `stainless-python-retry-<uuid4>`,
  `stainless-node-retry-<uuid4>` (S2 documents the generic `stainless-retry-{uuid}`). TypeScript exposes a
  per-request `idempotencyKey` (S23).
- **Platform headers** (S21, S28): `X-Stainless-Lang`, `-Package-Version`, `-OS`, `-Arch`, `-Runtime`,
  `-Runtime-Version`; per request `X-Stainless-Retry-Count` (unless caller-set), `X-Stainless-Timeout`
  (Node, whole seconds), `X-Stainless-Read-Timeout` (Python). `X-Stainless-Async` is not in lithic-python
  `_base_client.py` (UNCONFIRMED). `X-Stainless-Raw-Response` is an internal Python header
  (`stream` → streamed body, `true` → legacy raw response). `User-Agent` is `<ClientClass>/JS <ver>` or
  `<ClientClass>/Python <ver>`. TypeScript can also send `X-Stainless-Helper-Method`.
- **Environments in code** (S24): `environment` defaults to the first (production); `baseURL` defaults
  to `<PREFIX>_BASE_URL`; giving both a base URL (option or env var) and an explicit `environment`
  throws an "Ambiguous URL" error. `withOptions` creates a new client; setting `environment` clears the
  base URL.
- **TypeScript options** (S23, S24): `apiKey`, `environment`, `baseURL`, `timeout`, `fetchOptions`,
  `fetch`, `maxRetries`, `defaultHeaders` (per-request `null` removes a header), `defaultQuery`
  (per-request `undefined` removes a param), `logLevel` (option → `<PREFIX>_LOG` → `warn`), `logger`
  (default `console`, redacts auth headers, cookies, tokens, secrets, URL credentials). Resolves raw 02's
  UNCONFIRMED `defaultHeaders`/`defaultQuery`.
- **Python** (S21, S33, S34): `_strict_response_validation` switches between strict validation and lenient
  construction; either way a Pydantic failure raises `APIResponseValidationError` (not described in the
  Stainless docs). `Omit` removes a default header or query value; `NotGiven` means "use client default".
  Response `None` covers both null and absent; `model_fields_set` distinguishes them; unknown fields in
  `model_extra`. `with_options()`, `.with_raw_response`, `.with_streaming_response`, `extra_headers`,
  `extra_query`, `extra_body`, `client.get/post(..., cast_to=...)`, `DefaultHttpxClient`,
  `DefaultAioHttpClient` with the `[aiohttp]` extra. `<PREFIX>_LOG` = `info` or `debug`. Uploads: bytes,
  file-like, `PathLike`, or `(filename, contents, media type)`.
- **Errors** (S25): `<Client>Error` → `APIError` → `APIUserAbortError`, `APIConnectionError` →
  `APIConnectionTimeoutError`; status classes 400 BadRequest, 401 Authentication, 403 PermissionDenied,
  404 NotFound, 409 Conflict, 422 UnprocessableEntity, 429 RateLimit, ≥ 500 InternalServer, else base
  `APIError`. Fields `status`, `headers`, `error` (parsed body). Message: body `message` (stringified if
  not a string), else whole body, else fallback; prefixed by status; `"<status> status code (no body)"`;
  `"(no status code or body)"`. Defaults: "Connection error.", "Request timed out.", "Request was aborted."
- **Java** (S32): no 409 class; `UnexpectedStatusCodeException` for others; `LithicIoException`,
  `LithicRetryableException`, `LithicInvalidDataException`; lazy response validation with `validate()`,
  per-request or client-wide `responseValidation(true)` — documented as not forwards-compatible.
  `putAdditionalHeader/QueryParam/BodyProperty`, `JsonValue.from`, `JsonMissing.of`,
  `_additionalProperties()`, `withRawResponse()`, `async()`, `<PREFIX>_LOG`, `-core` artifact plus
  `HttpClient` interface, `proxy`.
- **Go** (S31): `WithBaseURL`, `WithEnvironment<Name>`, `WithHTTPClient`, `WithMiddleware` (in order
  given), `WithMaxRetries` (0 = one attempt), `WithMaxRetryDelay`, `WithHeader/Add/Del`,
  `WithQuery/Add/Del`, `WithJSONSet/Del` (sjson paths), `WithResponseBodyInto`, `WithResponseInto`,
  `WithRequestBody`, `WithRequestTimeout` (per attempt). Default 2 retries.
- **Pagination in code** (S26, S21): `hasNextPage` is false when the page has no items, otherwise true
  when next-page request options exist; cursor pages also require `has_more`. Backward paging uses the
  first item and `ending_before`. `getNextPage` throws when there is none. Items iterate across pages
  via async iterator; an unawaited list promise is itself iterable.
- **Webhooks in code** (S27, S29, S30): lithic-node delegates to the `standardwebhooks` library. Signed
  content `id.timestamp.body`; HMAC-SHA256, base64; `webhook-signature` holds space-separated `v1,<sig>`
  entries, any match accepts; constant-time comparison; `whsec_` stripped then base64-decoded; timestamp
  tolerance 300 s each way ("too old" / "too new"); errors on missing headers, bad timestamp, no match.
  The Standard Webhooks spec gives no number, only "some allowable tolerance". Secret resolves from the
  argument, then the client option, then `<PREFIX>_WEBHOOK_SECRET`.
