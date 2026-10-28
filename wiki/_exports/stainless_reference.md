# Stainless — everything it provided

A complete, paraphrased reference of the Stainless SDK generator's features, captured 2026-10-28
after its hosted service began winding down. Every claim cites its source in the page it came from.

> **This file is generated. Do not edit it.**
> It is a concatenation of the canonical stainlex wiki pages, produced for sharing outside the
> wiki. Edit the source pages instead; this file is overwritten on every regeneration.
>
> Source pages listed under each heading. Generated from `stainlex/wiki/`.




---

# Reference

<!-- source: 03-stainless-reference/config-reference-client-and-runtime.md -->

## Config reference — client, auth, pagination and streaming

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This sub-page of the [config reference](config-reference.md) covers:

- `environments`
- `security` and `security_schemes`
- `client_settings`
- `query_settings` and `multipart_settings`
- `pagination`
- `streaming`

What the generated SDKs do with these keys at runtime is described in [SDK runtime features](sdk-runtime-features.md).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [R] | https://www.stainless.com/docs/reference/config/ |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [P] | https://www.stainless.com/docs/sdks/configure/pagination/ |
| [ST] | https://www.stainless.com/docs/sdks/configure/streaming/ |

Rows are sourced from [R] unless a row says otherwise.

### `environments`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `environments.*` | URL string (may contain `{var}`) | yes [S] | first entry | Maps an environment name to its base URL. The first entry is the default. `{var}` placeholders are filled from client options that set `server_variable`. | [F10](../02-spec/f10-client-and-environments.md) |

### `security` and `security_schemes`

`security_schemes.*` follows the OpenAPI shapes: http bearer, basic or digest; apiKey; and oauth2.
`x-stainless-auth` is the only Stainless addition.

OAuth 2.0 was a paid feature [C]:
- the SDK runs the client-credentials flow itself;
- for the authorization-code flow it generates only Bearer auth.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `security[]` | map scheme → scopes[] | no | spec `security` | Alternative auth requirement sets. An empty `{}` entry means no auth is accepted. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.type` | `http`, `apiKey` or `oauth2` | yes | — | Scheme kind. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.description` | string | no | — | Description. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.scheme` | `bearer`, `basic` or `digest` | yes (http) | — | HTTP auth scheme. Digest is skipped on unsupported targets (`Security/DigestAuthNotSupported`). | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.bearerFormat` | string | no | — | Bearer format hint. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.x-stainless-auth.scheme_keyword` | string | no | `Bearer` / `Basic` | Replaces the `Authorization` prefix, for example with `Token` [C]. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.x-stainless-auth.disable_base64` | boolean | no | — | Basic auth only: send the credentials without base64 encoding. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.in` | `header` or `query` | no | `header` [S] | Where an API key is sent. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.name` | string | yes (apiKey) | — | Header or query name for an API key. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.flows` | object | yes (oauth2) | — | OAuth flows: `implicit`, `password`, `clientCredentials`, `authorizationCode`. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.flows.*.tokenUrl` | string | yes (except implicit) | — | Token endpoint. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.flows.*.authorizationUrl` | string | yes (implicit, authorizationCode) | — | Authorization endpoint. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.flows.*.refreshUrl` | string | no | — | Refresh endpoint. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.flows.*.scopes` | map | yes | — | Available scopes. | [F11](../02-spec/f11-authentication.md) |

### `client_settings`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `client_settings.opts` | map name → ClientOpt | no | `{}` [S] | Extra client constructor arguments, such as API keys. In Go these are extra request options. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.default_client_name` | string | no | `organization.name` | Name of the generated client class. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.default_client_example_name` | string | no | `client` | Variable name used for the client in examples. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `client_settings.default_env_prefix` | string | no | `organization.name` | Prefix for generated environment variable names, such as `ACME_BASE_URL`. An explicit `read_env` value is not prefixed. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.idempotency.header` | string | yes, in this form | — | Header that carries the idempotency key. The key is a `stainless-retry-<uuid>` value on non-GET requests and stays the same across retries [C]. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `client_settings.omit_stainless_headers` | boolean | no | — | Stops all `X-Stainless-*` headers from being sent. Added in the 2026-03-04 changelog. | [F18](../02-spec/f18-escape-hatches.md) |
| `client_settings.default_headers` | map | no | `{}` [S] | Headers sent on every request. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.default_timeout` | ms or ISO 8601 | no | `PT60S` [S] (60 s) | Default timeout for each request. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `client_settings.default_retries.max_retries` | integer | yes, in this form | `2` [S] | Retries per request. `0` disables retries. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `client_settings.default_retries.initial_delay_seconds` | number | yes, in this form | `0.5` [S] | Delay before the first retry. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `client_settings.default_retries.max_delay_seconds` | number | yes, in this form | `8` [S] | Cap on the exponential backoff. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `client_settings.response_headers` | map string → string | no | — | No description in [R] or [S]. Purpose UNCONFIRMED. | [F18](../02-spec/f18-escape-hatches.md) |
| `client_settings.python.default_http_limits.max_connections` | integer | no | httpx default | Python connection-pool size. | [F22](../02-spec/f22-python.md) |
| `client_settings.python.default_http_limits.max_keepalive_connections` | integer | no | httpx default | Python keep-alive connection limit. | [F22](../02-spec/f22-python.md) |
| `client_settings.python.default_http_limits.keepalive_expiry` | number (s) | no | httpx default | Python idle keep-alive expiry. | [F22](../02-spec/f22-python.md) |

#### Client option — `client_settings.opts.*`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `client_settings.opts.*.type` | `boolean`, `number`, `string` or `integer` | yes | — | Value type. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.description` | string | no | — | Docstring. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.example` | any | no | — | Value used in tests and snippets. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.default` | any | no | — | Value used when the caller gives none. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.nullable` | boolean | no | — | Whether the option may be omitted. [R] describes it as "whether required". | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.read_env` | string | no | — | Environment variable the option falls back to. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.auth.security_scheme` | string | yes, in this form | — | The security scheme this option supplies credentials for. | [F11](../02-spec/f11-authentication.md) |
| `client_settings.opts.*.auth.role` | `value`, `username`, `password`, `client_id` or `client_secret` | no | — | Which credential part the option supplies. | [F11](../02-spec/f11-authentication.md) |
| `client_settings.opts.*.server_variable` | string | no | — | Fills this `{var}` in environment URLs. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.send_in_header` | string | no | — | Sends the value in this header on every request. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.send_as_query_param` | string | no | — | Fills this query param. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.send_as_body_param` | string | no | — | Fills this body param. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.send_as_path_param` | string | no | — | Fills this path param. It must be supplied on the client or on the call. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.required_in_tests` | boolean | no | — | Passes the option in the generated tests. | [F35](../02-spec/f35-tests-and-mock-server.md) |

### `query_settings` and `multipart_settings`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `query_settings.nested_format` | `brackets` or `dots` | no | `brackets` [S] | Nested objects render as `a[b]=c` or `a.b=c`. | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `query_settings.array_format` | `comma`, `repeat`, `indices` or `brackets` | no | `comma` [S] | Array rendering in query strings. | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `multipart_settings.array_format` | `comma`, `repeat`, `indices` or `brackets` | no | per language | Array rendering in multipart bodies. When unset, each language keeps its own default (see below). | [F19](../02-spec/f19-serialisation-and-presence.md) |

Per-language defaults for `multipart_settings.array_format` when it is unset:

- TypeScript and Python: `brackets`
- Ruby and PHP: `repeat`
- Go v1: dotted `indices`
- Java, Kotlin, C# and Go v2: inherit `query_settings.array_format`

### `pagination`

The value is a single scheme or an array of named schemes.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `pagination[].name` | string | yes (array form) | — | Scheme name, referenced by `paginated:`. | [F13](../02-spec/f13-pagination.md) |
| `pagination[].description` | string | no | — | Docstring. | [F13](../02-spec/f13-pagination.md) |
| `pagination[].type` | `cursor`, `cursor_id`, `cursor_url`, `offset`, `page_number` or `fake_page` | yes | — | Page type. `cursor_id` is the recommended choice [P]. `fake_page` is never described (UNCONFIRMED). | [F13](../02-spec/f13-pagination.md) |
| `pagination[].request` | map of schema fragments | yes | — | The request params involved, each optionally tagged with `x-stainless-pagination-property`. | [F13](../02-spec/f13-pagination.md) |
| `pagination[].response` | map of schema fragments | yes | — | The response fields involved, tagged the same way. | [F13](../02-spec/f13-pagination.md) |
| `pagination[].param_location` | `query` or `body` | no | `query` [S] | Where the page params are sent. | [F13](../02-spec/f13-pagination.md) |
| `pagination[].continue_on_empty_items` | boolean | no | — | Keeps fetching after an empty page, until no next page can be formed. | [F13](../02-spec/f13-pagination.md) |

Each field inside `request`/`response` can carry an `x-stainless-pagination-property` object with these fields:

- `purpose`
- `from_header`: read the value from this response header
- `is_top_level_array`: the response itself is the items array
- `required`

The purposes are:

| Page type | Purposes |
|---|---|
| any | `items`, `has_next_page`, `max_per_page` |
| offset | `offset_count_param`, `offset_total_count_field`, `offset_count_start_field` |
| cursor | `next_cursor_param`, `next_cursor_field`, `previous_cursor_param`, `previous_cursor_field` |
| cursor_id | `cursor_item_id`, `next_cursor_id_param`, `previous_cursor_id_param` |
| cursor_url | `cursor_url_field` |
| page_number | `page_number_param`, `current_page_number_field`, `total_page_count_field` |

### `streaming`

Handlers are tried in order and the first match wins. A `kind: fallthrough` handler belongs last [ST].

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `streaming.on_event[].kind` | `event`, `data` or `fallthrough` | no | inferred | What the handler matches: an SSE event type, a data prefix, or anything. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `streaming.on_event[].handle` | `yield`, `done`, `error`, `break` or `continue` | yes | — | The action on a match. At least one handler must `yield`. `done` drains the rest of the stream and ignores it. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `streaming.on_event[].event_type` | string, string[] or null | yes (event kind) | — | SSE event type(s) to match. `null` matches events with no `event:` line. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `streaming.on_event[].data_starts_with` | string | yes (data kind) | — | Matches when the data starts with this text, for example `[DONE]`. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `streaming.on_event[].error_property` | string | no | — | A property whose presence marks the chunk as an error. | [F14](../02-spec/f14-streaming-and-websockets.md) |

<!-- source: 03-stainless-reference/config-reference-readme-openapi-settings.md -->

## Config reference — `readme`, `settings` and `openapi`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page is a sub-page of the [config reference](config-reference.md)
and covers three sections of the config: README examples, SDK-wide settings, and OpenAPI transforms and code
samples.

**Sources.** All were retrieved on 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [R] | https://www.stainless.com/docs/reference/config/ |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |
| [RM] | https://www.stainless.com/docs/sdks/configure/readme/ |
| [T] | https://www.stainless.com/docs/openapi/transforms/reference/ |
| [DI] | https://www.stainless.com/docs/docs-integrations/ |
| [E] | https://www.stainless.com/docs/reference/editions/ |

Rows cite [R] unless they say otherwise.

### `readme`

Example slots:

- `default`: every other slot inherits from it, and it must have a response body.
- `headline`: the first snippet a reader sees.
- `pagination`: required whenever pagination is configured [RM].

Every slot is a ReadmeExampleMethod with the keys `type: request`, `endpoint`, `params`, `response_property`
and `assign_to`.

Per-language overrides sit under `readme.example_requests.<language>`, where `<language>` is one of
`typescript`, `python`, `go`, `java`, `kotlin`, `ruby`, `php`, `csharp`, `terraform`, `cli` or `sql`. Each
override takes the same slots. Python also has an extra `raw_streaming_response` slot.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `readme.example_requests` | object | yes [S] | — | The README example requests. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.default` | ReadmeExampleMethod | yes | — | Base example that every other slot inherits. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.headline` | ReadmeExampleMethod | yes | — | The first and most important example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.errors` | ReadmeExampleMethod | no | `default` | Error-handling example. The request itself must be well formed. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.errors.example_properties` | map | no | — | Response properties shown in the error example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.retries` | ReadmeExampleMethod | no | `default` | Retries example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.nested_params` | ReadmeExampleMethod | no | `default` | Nested-object params example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.http_agent` | ReadmeExampleMethod | no | `default` | Custom HTTP agent example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.raw_response` | ReadmeExampleMethod | no | `default` | Raw-response example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.timeouts` | ReadmeExampleMethod | no | `default` | Timeouts example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.default_headers` | ReadmeExampleMethod | no | `default` | Default-headers example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.pagination` | ReadmeExampleMethod | if paginated | — | Pagination example. It must use a paginated method. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.streaming` | ReadmeExampleMethod | if streaming | — | Streaming example. It must use a streaming method. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.file_uploads` | ReadmeExampleMethod plus file keys | no | — | File-upload example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.file_uploads.file_param` | string | yes, in this form | — | The request parameter that holds the file. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.file_uploads.file_path` | string | no | `my/file.txt` [S] | Path of the file the example uploads. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.python.raw_streaming_response` | ReadmeExampleMethod | no | — | Python-only example of a raw streaming response. | [F22](../02-spec/f22-python.md) |
| `readme.example_requests.*.type` | `request` | yes | — | Example kind. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.*.endpoint` | `verb /path` | yes | — | Endpoint the example calls. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.*.params` | map | yes | — | Query, body and path parameters for the example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.*.response_property` | string | no | — | Response property the example logs. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.*.assign_to` | string | no | — | Name of the variable the result is assigned to. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.object` | `{type: model, model, property}` | no | — | Model used to show how an object is built and read. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.nullable` | same | no | — | Model used to show a nullable field. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.enum` | `{type: model, model, option}` | no | — | Model and enum member used in the enum example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.union` | `{type: model, model, property}` | no | — | Model used in the union example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.intersection` | `{type: model, model, property}` | no | — | Model used in the intersection example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.*.model` | dotted path | yes | — | Model to use, for example `cards.transactions.transaction`. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.*.property` | string | yes (object form) | — | Property to show. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.*.option` | string | yes (enum form) | — | Enum member to show. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.include_stainless_attribution` | boolean | no | `true` [S] | Adds a "powered by Stainless" line. Stainless charged for setting this to `false`. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |

### `settings`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `settings.license` | `Apache-2.0`, `MIT` or `{name, contents, extension}` | no | `Apache-2.0` [S] | Licence for every SDK. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings.license.name` | SPDX id | yes, in this form | — | Name of a custom licence. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings.license.contents` | string | yes, in this form | — | Text of a custom licence. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings.license.extension` | string | no | — | File extension of the generated LICENSE file. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings.per_endpoint_security` | boolean | no | `true` from edition `2026-01-30` | Sends only the schemes that the operation's own `security` allows. | [F11](../02-spec/f11-authentication.md) |
| `settings.file_header` | string | no | — | Comment placed at the top of every generated file, before Stainless's own "generated" line. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings.mock_server` | `steady` | no | `steady` [S] | Mock server the generated tests run against. | [F35](../02-spec/f35-tests-and-mock-server.md) |
| `settings.disable_mock_tests` | boolean | no | mock tests off by default | `true` reports every generated test that calls the mock server as skipped. | [F35](../02-spec/f35-tests-and-mock-server.md) |
| `settings.disable_tests` | boolean | no | — | **Deprecated** [S]. Renamed to `disable_mock_tests`; found only in the schema. | [F35](../02-spec/f35-tests-and-mock-server.md) |
| `settings.unwrap_response_fields` | string[] | no | — | Response envelope fields, such as `data`, that are unwrapped automatically. | [F6](../02-spec/f06-resources-and-methods.md) |
| `settings.unwrap_multiproperty_response_fields` | boolean | no | — | Unwraps envelopes even when they have more than one property. | [F6](../02-spec/f06-resources-and-methods.md) |
| `settings.positional_params` | `false` only | no | — | `false` makes every parameter a named argument, SDK-wide. | [F6](../02-spec/f06-resources-and-methods.md) |
| `settings.require_websocket_dependencies` | boolean | no | — | Lists WebSocket dependencies as required rather than optional. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `settings.suggest_all_potential_models` | boolean | no | — | Raises `Model/Recommended` for every schema that could become a model, not only repeated ones. | [F7](../02-spec/f07-models-and-naming.md) |
| `settings.python.license_classifier` | string | no | — | Licence classifier written into the PyPI metadata. | [F22](../02-spec/f22-python.md) |
| `settings.normalizer` | `v1` | no | v2 from edition `2026-05-06` | Restores the V1 spec normaliser. Documented only in [E]; the exact type is UNCONFIRMED. | [F7](../02-spec/f07-models-and-naming.md) |

### `openapi`

The transform commands are `update`, `append`, `merge`, `remove`, `copy` and `move`. They run in order before
generation and fail loudly. Targets are JSONPath-Plus queries, and an array target can mix in
`{matches_schema, ignore}` entries that select every schema deep-equal to a template [T].

`openapi.transformations` is the old name. [R] treats it as interchangeable with `openapi.transforms`; [S]
marks it deprecated.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `openapi.transforms[].command` | command name | yes | — | Transform to apply. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].reason` | string | yes | — | Why the transform exists. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.target` | JSONPath, or array of JSONPaths and `matches_schema` entries | yes (update, append, merge, remove) | — | Nodes the transform acts on. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.target[].matches_schema` | JSONPath | yes, in this form | — | Template schema; every deep-equal schema is matched. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.target[].ignore` | path or path[] | no | — | Paths left out of the match, such as the template itself. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.value` | any | yes (update, append, merge) | — | Value to set, append or deep-merge. `append` fails if the property already exists. `update` fails if the path is missing. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.template` | boolean | no | — | `update` only: enables `{{value}}` substitution inside strings. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.keys` | string[] | no | whole node | `remove` only: keys to delete from the target. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.from` | JSONPath matching one node | yes (copy, move) | — | Source node. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.to` | JSONPath (copy also accepts an array) | yes (copy, move) | — | Destination. Its parent must exist. A move within the same parent is a rename. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transformations` | as `transforms` | no | — | **Deprecated** alias of `openapi.transforms`. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.code_samples` | provider name or map of provider flags | no | — | Writes SDK snippets into the output spec [DI]. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.readme` | boolean | no | — | Writes `x-readme.samples-languages`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.x-codeSamples` | boolean | no | — | Writes `x-codeSamples`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.redocly` | boolean | no | — | Alias for `x-codeSamples`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.mintlify` | boolean | no | — | Alias for `x-codeSamples`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.bump.sh` | boolean | no | — | Alias for `x-codeSamples`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.gitbook` | boolean | no | — | Alias for `x-codeSamples`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.stainless` | boolean | no | — | Writes `x-stainless-snippets`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_sample_languages` | map language → boolean | no | every configured target on; `curl` and `powershell` off | Languages included in the code samples. | [F36](../02-spec/f36-code-samples.md) |

<!-- source: 03-stainless-reference/config-reference-resources.md -->

## Config reference — resources, methods and models

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This sub-page of the [config reference](config-reference.md) covers
`resources.*`: resources, the four method variants and the two model variants.

**Sources**, all retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [R] | https://www.stainless.com/docs/reference/config/ |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |
| [ST] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [WH] | https://www.stainless.com/docs/sdks/configure/webhooks/ |
| [WS] | https://www.stainless.com/docs/sdks/configure/websockets/ |

**Conventions**

- `resources.*` also covers the reserved resources `$client` (methods sit on the client) and `$shared` (models
  only; methods are not allowed).
- Sub-resources nest the same shape recursively under `resources.*.subresources.*`.
- Language lists for `skip` and `only` use these values: `node`, `typescript`, `python`, `go`, `java`,
  `kotlin`, `ruby`, `terraform`, `cli`, `php`, `csharp`, `sql`, `http`, `openapi`.
- Every row is backed by [R] unless it names another source.

### Resource — `resources.*`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.models` | map name → string or Model | no | — | Named types in this resource. The value is a schema ref or a Model object. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.methods` | map name → string or Method | no | — | Methods in this resource. The value is the shorthand `verb /path` or a Method object. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.subresources` | map name → Resource | no | — | Nested namespaces, giving calls like `client.cards.transactions.retrieve()`. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.description` | string | no | — | Docstring for the resource. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.custom` | boolean | no | — | `true` swaps the generated resource for hand-written code kept in the repo. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.standalone_api` | boolean | no | — | `true` drops the names of this resource and its parents from generated type names. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.use_namespace_in_type_names` | boolean | no | language default | Forces resource-name prefixes on params and unnamed response types (`true`) or drops ancestor prefixes (`false`). By default Go prefixes and TypeScript does not. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.deprecated` | string or map language → string | no | — | Deprecation message for the resource. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.document` | boolean | no | — | `false` suppresses code-snippet documentation for the resource. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `resources.*.default_request_options.headers` | map | no | — | Headers sent on every request in this resource. | [F10](../02-spec/f10-client-and-environments.md) |
| `resources.*.skip` | boolean or language[] | no | — | Skips generation for the resource, everywhere or per language. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.only` | language[] | no | — | Generates the resource only for these languages. If both `skip` and `only` are set, `skip` wins and `Unsupported/SkipAndOnly` is raised. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.mcp` | boolean or object | no | — | Whether MCP tools are generated for the resource. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.mcp.tags` | string[] | no | — | Tags end users can filter tools by. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.terraform` | boolean or object | no | — | Opts the resource into the Terraform provider and configures it. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.name` | string | no | — | Terraform resource name; it is prefixed with the organisation name. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.timeouts` | boolean or object | no | — | Adds a timeouts attribute to the resource. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.timeouts.name` | string | no | `timeouts` [S] | Name of the timeouts attribute. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.timeouts.default` | ms or ISO 8601 | no | — | Default timeout for the whole Terraform operation, not for each request. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.resource` | boolean | no | — | Whether to generate the Terraform resource. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.data_source` | boolean or object | no | — | Whether to generate data sources, and how. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.data_source.filtering.find_one_by_property_name` | string | no | `find_one_by` [S] | Name of the filter attribute on singular data sources. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.data_source.response_items.collection_property_name` | string | no | `items` [S] | Name of the results attribute on list data sources. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.data_source.response_items.default_max_rows` | number | no | `1000` [S] | Default maximum number of rows fetched. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.data_source.response_items.max_rows_property_name` | string | no | `max_items` [S] | Name of the max-rows attribute. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.unsupported_delete_behavior` | `warning` or `no_warning` | no | — | What happens on delete when there is no delete endpoint: nothing either way, with or without a warning. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.skip_tests_reason` | string | no | — | Skips the provider tests and records the reason. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.version` | integer | no | — | Schema version used for state migrations. Resources only. | [F29](../02-spec/f29-terraform.md) |

### Method — `resources.*.methods.*` (shared by every variant)

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.methods.*.type` | `http`, `webhook_unwrap`, `websocket` or `alias` | no | `http` [S] | Selects the method variant. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.skip` | boolean or language[] | no | — | Skips the method, everywhere or per language. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.only` | language[] | no | — | Generates the method only for these languages. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.deprecated` | string or map language → string | no | — | Deprecation message. In the map form, `default` covers languages not listed. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.document` | boolean | no | — | `false` suppresses snippet documentation. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |

### HTTP method (`type: http`)

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.methods.*.endpoint` | `verb /path` | yes | — | The endpoint the method calls. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.paginated` | boolean or scheme name | no | inferred | Marks the method as paginated, optionally naming the scheme to match. Methods named `list_*` are matched automatically. | [F13](../02-spec/f13-pagination.md) |
| `resources.*.methods.*.unwrap_response` | string or `false` | no | — | Response property to return directly instead of the envelope. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.positional_params` | string[] | no | last path param | Params generated as positional arguments, in this order. All others become named. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.body_param_name` | string | no | — | Name of the argument holding the request body. Required when the body is not an object. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.skip_test_reason` | string or map language → string | no | — | Skips the generated test, everywhere or per language, with a reason. | [F35](../02-spec/f35-tests-and-mock-server.md) |
| `resources.*.methods.*.default_request_options.timeout` | ms, ISO 8601 or null | no | client default | Per-method timeout. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `resources.*.methods.*.default_request_options.max_retries` | number | no | client default | Per-method retry count. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `resources.*.methods.*.docs.response_property` | string or `false` | no | — | Response property referenced in snippets. `false` logs the whole response. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `resources.*.methods.*.streaming` | object | no | — | Makes the method an SSE or JSONL stream. Stainless sold SSE as a paid feature [ST]. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.type` | `sse` or `jsonl` | no | inferred, else `sse` | Streaming protocol. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.param_discriminator` | string or null | yes | — | Request param that switches streaming on. `null` means the endpoint always streams. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.params_type_name` | string | no | inferred | Base name for the `…NonStreaming` and `…Streaming` param types. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.method_name` | string or `{go, ruby}` | no | — | Name of the separate streaming method in languages that have one. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.stream_event_model` | `$resource.$model` | no | response schema | Model for each event. It must be defined in the same resource. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.synthesize_event_and_data_properties` | boolean | no | — | Exposes the whole SSE event (event and data) as the event model. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.skip` | language[] | no | — | Languages that get no streaming support for this method. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.terraform.method` | `create`, `read`, `list`, `upsert`, `update`, `delete` or `skip` | no | inferred | The CRUD role of the endpoint in the Terraform resource. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.methods.*.terraform.id_path_param` | string | no | — | Path param that carries the resource ID. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.methods.*.terraform.id_property` | string | no | — | Property, in the path, body or response, that holds the resource ID. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.methods.*.terraform.update_behavior` | `put` or `json_merge_patch` | no | merge-patch for PATCH, put otherwise | How update bodies are encoded. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.methods.*.terraform.default_timeout` | ms or ISO 8601 | no | — | Timeout for the whole operation. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.methods.*.mcp` | boolean or object | no | — | Whether an MCP tool is generated for the endpoint. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.methods.*.mcp.tags` | string[] | no | — | Filter tags. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.methods.*.mcp.tool_name` | string | no | — | Overrides the tool name. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.methods.*.mcp.description` | string | no | — | Overrides the tool description. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.methods.*.cli.enabled` | boolean | no | `true` [S] | Whether the method becomes a CLI command. | [F30](../02-spec/f30-cli-target.md) |
| `resources.*.methods.*.cli.filter` | GJSON string | no | — | Default response filter. `--filter` overrides it. | [F30](../02-spec/f30-cli-target.md) |
| `resources.*.methods.*.cli.format` | `auto`, `explore`, `json`, `pretty`, `raw` or `yaml` | no | target default | Default output format. `--format` overrides it. | [F30](../02-spec/f30-cli-target.md) |

### Webhook unwrap method (`type: webhook_unwrap`)

Generates a method that parses a webhook payload into a typed union and can verify Standard Webhooks
HMAC-SHA256 signatures. The spec must have a top-level `webhooks` section. Stainless sold this as a paid
feature [WH].

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.methods.*.event_types` | map event name → operation | no | all webhook operations | Event names mapped to operations in the spec's `webhooks` section. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.webhook_key_opt` | string, object or null | no | — | The client option that holds the signing key. `null` generates a method that does not verify. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.webhook_key_opt.name` | string | yes, in this form | — | Name of the client option. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.webhook_key_opt.encoding` | `base64` or `utf-8` | no | `base64` [S] | Encoding of the signing key. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.discriminator` | string or OpenAPI discriminator | no | — | Field that distinguishes payload types. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.description` | string | no | — | Docstring. Also used by the `websocket` variant. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.summary` | string | no | — | Short summary. Also used by the `websocket` variant. | [F17](../02-spec/f17-webhooks.md) |

### WebSocket method (`type: websocket`)

Experimental, and supported only in TypeScript and Python [R]. Only one WebSocket method is allowed per
resource [WS].

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.methods.*.path` | string | yes | — | The WebSocket path. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.client_event_schema_uri` | schema ref | yes | — | Union of events the client sends. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.server_event_schema_uri` | schema ref | yes | — | Union of events the server sends. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.query_params_schema_uri` | schema ref | no | — | Schema for the connection query params. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.event_name_separator` | string | no | — | Splits event names into nested Python helper methods. | [F14](../02-spec/f14-streaming-and-websockets.md) |

### Alias method (`type: alias`)

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.methods.*.to` | method name | yes | — | The HTTP method in the same resource that this alias points to. Used for renames and endpoint version migrations. | [F6](../02-spec/f06-resources-and-methods.md) |

### Model — `resources.*.models.*`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.models.*.type` | `model` or `alias` | no | `model` [S] | Selects the model variant. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.openapi_uri` | ref, bare name, JMESPath or JSONPath-plus | yes | — | The schema this model names. Every reference to it shares one type. A query must match exactly one schema. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.deduplicate` | string[] | no | — | Schemas that are not refs but are equal or close enough, rendered as references to this model. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.force_generation` | boolean | no | — | Generates the model even if no endpoint uses it. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.force_params_generation` | boolean | no | — | Generates the param class even if no endpoint uses it. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.param_model` | `$resource.$model` | no | — | The param version of this response model, with conversion helpers between them. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.to` | `$resource.$model` | yes, alias form | — | Target of a model alias, which may be in another resource. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.deprecated` | string or map | no | — | Deprecation message. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.skip` | boolean or language[] | no | — | Skips the model. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.only` | language[] | no | — | Generates the model only for these languages. | [F7](../02-spec/f07-models-and-naming.md) |

### Notes

- **Models in the spec.** Models and methods can also be declared in the spec with `x-stainless-model` and
  `x-stainless-method`. Config wins when both are set. See [OpenAPI extensions](openapi-extensions.md).
- **Java and Kotlin.** Alias models are not supported (`Java/UnsupportedAliasModel`). See the
  [diagnostics catalogue](diagnostics-catalogue.md).
- **Unconfirmed keys.** A method-level `cli.error_format` is mentioned in the description of
  `targets.cli.default_error_format` but is not defined. It is UNCONFIRMED.

<!-- source: 03-stainless-reference/config-reference-targets.md -->

## Config reference — `targets`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This sub-page of the [config reference](config-reference.md) lists every
`targets.<lang>` key. The language-specific behaviour behind them is on the [target pages](targets/index.md).

**Sources** (all retrieved 2026-10-28; archive copies are at `https://web.archive.org/web/2026*/<url>`):

| Key | Source |
|---|---|
| [R] | https://www.stainless.com/docs/reference/config/ |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |

Every row comes from [R] unless it is marked [S].

### Keys shared by every target

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.*.edition` | `<lang>.YYYY-MM-DD` | no | the oldest edition for that target | The target edition. It is independent of the top-level edition. | [F3](../02-spec/f03-editions.md) |
| `targets.*.production_repo` | `org/repo[#branch]` or null | no (yes for terraform) | none (staging only) | The customer-owned repo to publish from, with an optional target branch. | [F37](../02-spec/f37-custom-code-preservation.md) |
| `targets.*.readme_title` | string | no | — | The README heading, in the form `<Title> API Library`. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `targets.*.screencast` | URL | no | — | A demo video for the README: .mp4, .webm or .mov, under 10 MB. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `targets.*.skip` | boolean | no | — | Turns off generation for this target. | [F20](../02-spec/f20-target-contract.md) |
| `targets.*.keep_files` | string[] | no | — | Repo paths that codegen must never delete. | [F37](../02-spec/f37-custom-code-preservation.md) |
| `targets.*.publish.github.release_assets` | (path or `{name, path}`)[] | yes, in this form | — | Extra files attached to each GitHub Release. | [F39](../02-spec/f39-publishing.md) |
| `targets.*.publish.github.release_assets[].name` | string | no | — | Display name for the asset. | [F39](../02-spec/f39-publishing.md) |
| `targets.*.publish.github.release_assets[].path` | string | yes | — | Path to the asset, relative to the repo root. | [F39](../02-spec/f39-publishing.md) |
| `targets.*.publish.release.branch` | string | no | `main` [S] | The branch release-please targets. | [F38](../02-spec/f38-versioning-and-release.md) |
| `targets.*.publish.release.prerelease` | boolean | no | `true` [S] | Whether GitHub Releases are marked as pre-releases. | [F38](../02-spec/f38-versioning-and-release.md) |

### TypeScript — `targets.typescript`

Editions: `typescript.2025-10-08` and `typescript.2025-10-10`. See [TypeScript](targets/typescript.md).

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.typescript.package_name` | string | yes | — | Name of the npm package and the import. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.publish.npm` | boolean or object | yes | — | Publish to npm. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.npm.auth_method` | `access-token` or `oidc` | no | `access-token` [S] | How the npm publish authenticates. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.npm.release_environment` | string | no | — | GitHub environment for the publish workflow. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.jsr` | boolean or object | no | — | Publish to JSR. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.jsr.package_name` | string | yes, in this form | — | The JSR package name. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.jsr.use_access_token` | boolean | no | OIDC | Use an access token instead of OIDC. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.jsr.release_environment` | string | no | — | GitHub environment for the publish workflow. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.options.browser.state` | `allow`, `disallow` or `dangerous_allow` | no | `allow` [S] | Whether the SDK runs in browsers. `dangerous_allow` requires an explicit opt-in flag. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.browser.message` | string | no | — | The error thrown when the SDK is used in a browser that is not allowed. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.browser.headers` | map | no | — | Headers sent on requests made from browsers. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.node_migration.previous_version` | string | yes, in this form | — | Version string used in the node→typescript migration guide. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.node_migration.migrated_version` | string | yes, in this form | — | Target version string used in the migration guide. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.enable_treeshaking` | boolean | no | — | Lets users import a subset of resources, for smaller bundles. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.package_manager` | `pnpm` or `yarn` | no | `yarn` [S]; pnpm from `typescript.2025-10-10` | Package manager used to build the SDK. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.mcp_server` | boolean or object | no | — | Generates an MCP server in `packages/mcp-server`. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.package_name` | string | no | `<typescript-package>-mcp` | Name of the MCP package. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.enable_code_tool` | boolean | no | `true` [S] | Code-execution tool: runs model-written TypeScript against the SDK in a sandbox. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.enable_docs_tool` | boolean | no | `true` [S] | SDK docs-search tool. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.enable_get_agentic_help_tool` | boolean | no | — | **Deprecated** [S]: the tool was removed. Present only in the schema. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.generate_cloudflare_worker` | boolean | no | — | Emits a Cloudflare Worker that serves as a remote MCP server with its own OAuth. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.instructions` | string | no | none | Instructions sent to the client when the server initialises. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.oauth_resource_metadata.authorization_servers` | string[] | yes, in this form | — | OAuth authorisation servers advertised over Streamable HTTP. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.oauth_resource_metadata.scopes_supported` | string[] | no | — | Scopes advertised. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.publish.docker` | false, image name, or object | no | — | Docker image publishing. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.options.mcp_server.publish.docker.image_name` | string | yes, in this form | — | Image name, for example `myorg/my-api-mcp`. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.options.mcp_server.publish.docker.registry` | string | no | `docker.io` [S] | Registry to push to. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.options.mcp_server.publish.docker.release_environment` | string | no | — | GitHub environment for the Docker workflow. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.options.mcp_server.publish.github.release_assets` | as shared key | no | — | Release assets for the MCP package. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.publish.release.branch` | string | no | `main` [S] | Release branch for the MCP package. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.publish.release.prerelease` | boolean | no | `true` [S] | Whether MCP releases are marked as pre-releases. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.host.stainless` | boolean | yes, in this form | — | **Deprecated** [S]: published the server to Stainless hosting, which became a dashboard toggle. Present only in the schema. | [F31](../02-spec/f31-mcp-server.md) |

### Node (deprecated) — `targets.node`

`targets.node` is deprecated in favour of `typescript`. Its only edition is `node.2025-10-08`. It accepts the
TypeScript keys `package_name`, `publish.npm` (boolean only), `publish.jsr.*`, `options.mcp_server.*` and
`options.browser.*`, with the same meanings.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.node.package_name` | string | yes | — | Package name. | [F21](../02-spec/f21-typescript.md) |
| `targets.node.publish.npm` | boolean | yes | — | Publish to npm. | [F39](../02-spec/f39-publishing.md) |
| `targets.node.options.browser.state` | as TypeScript | no | — | Browser support. | [F21](../02-spec/f21-typescript.md) |
| `targets.node.options.mcp_server` | as TypeScript | no | — | MCP server. | [F31](../02-spec/f31-mcp-server.md) |

### Python — `targets.python`

Editions: `python.2025-10-08` and `python.2025-11-20`. See [Python](targets/python.md).

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.python.package_name` | string | yes | — | Import name. | [F22](../02-spec/f22-python.md) |
| `targets.python.project_name` | string | no | `package_name` | The `pip install` distribution name. | [F22](../02-spec/f22-python.md) |
| `targets.python.publish.pypi` | boolean or object | yes | — | Publish to PyPI. | [F39](../02-spec/f39-publishing.md) |
| `targets.python.publish.pypi.auth_method` | `api-token` or `oidc` | no | `api-token` [S] | How the PyPI publish authenticates. | [F39](../02-spec/f39-publishing.md) |
| `targets.python.publish.pypi.release_environment` | string | no | — | GitHub environment for the publish workflow. | [F39](../02-spec/f39-publishing.md) |
| `targets.python.publish.pypi.package_name` | string | no | — | Deprecated in favour of `project_name` (`Python/PyPiPackageNameDeprecated`). | [F39](../02-spec/f39-publishing.md) |
| `targets.python.options.use_uv` | boolean | no | true from `python.2025-11-20` | Use uv rather than Rye. | [F22](../02-spec/f22-python.md) |
| `targets.python.options.use_eager_iterables` | boolean | no | — | Generate an eager iterable type so that Pydantic validates items up front. Present only in the schema [S]. | [F22](../02-spec/f22-python.md) |
| `targets.python.options.python_version_range` | string | no | `>= 3.9` [S] | Supported Python range. | [F22](../02-spec/f22-python.md) |
| `targets.python.options.websockets_extra_name` | string | no | — | Rename the WebSocket extra. | [F22](../02-spec/f22-python.md) |
| `targets.python.options.standardwebhooks_extra_name` | string | no | — | Rename the Standard Webhooks extra. | [F22](../02-spec/f22-python.md) |

### Go — `targets.go`

Editions: `go.2025-10-08`, `go.2026-2-3`, `go.2026-03-10` and `go.2026-04-15`. The changes in the three newer
editions are UNCONFIRMED. See [Go](targets/go.md).

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.go.package_name` | string | yes | — | Name of the root package. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.go_module_path_override` | string | no | `{host}/{repo}` | Overrides the module path. The major-version suffix is still appended. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.option_package_name` | string | no | `option` [S] | Name of the options package. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.client_name` | string | no | `Client` [S] | Name of the client struct; the constructor becomes `New<Name>`. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.go_language_version` | string | no | — | Go version used. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.code_style` | `v2`, `v2_migration`, `v1` or null | no | — | Undocumented; its meaning is UNCONFIRMED. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.enable_v2` | boolean (prose also mentions `migration`) | no | `false` | Turns on the V2 generator, which is not backward compatible with V1. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.union_property_getters` | boolean | no | `true` [S] | Getters for nested union properties. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.subtle_union_naming` | boolean | no | — | Drops the `-Union` suffix and the `Of-` prefix from union names. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.remove_params_suffix` | boolean | no | — | Drops the `-Param` suffix (V2 only). | [F23](../02-spec/f23-go.md) |
| `targets.go.options.path_param_encoding` | boolean | no | true | `false` stops path params being URI-encoded. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.escape_html_in_json` | boolean | no | true | Matches the stdlib behaviour of escaping HTML in JSON. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.nullable_map_items` | boolean | no | true from `go.2026-04-15` | Uses pointers for nullable items inside maps and arrays. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.back_compat_options_field_name` | boolean | no | `true` [S] | `false` makes the `Options` field on client and service structs private. | [F23](../02-spec/f23-go.md) |

### Java and Kotlin — `targets.java`, `targets.kotlin`

Both targets accept the same keys, each with the edition `<lang>.2025-10-08`. See [Java](targets/java.md) and
[Kotlin](targets/kotlin.md).

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.java.reverse_domain` | string | yes | — | Base package, for example `com.example.api`. | [F24](../02-spec/f24-java.md) |
| `targets.java.publish.maven` | boolean or object | yes | — | Publish to Maven Central. | [F39](../02-spec/f39-publishing.md) |
| `targets.java.publish.maven.group_id` | string | no | `reverse_domain` | Maven groupId. | [F39](../02-spec/f39-publishing.md) |
| `targets.java.publish.maven.artifact_id` | string | no | `<org>-java` | Maven artifactId. | [F39](../02-spec/f39-publishing.md) |
| `targets.java.publish.maven.sonatype_platform` | `portal` or `ossrh` | no | `ossrh` [S] | Sonatype flow to use. New accounts should use `portal`. | [F39](../02-spec/f39-publishing.md) |
| `targets.java.publish.maven.sonatype_host` | string | no | `s01.oss.sonatype.org` [S] | Sonatype host. | [F39](../02-spec/f39-publishing.md) |
| `targets.java.publish.docs` | boolean | no | `true` [S] | Ship HTML docs in the JAR. | [F24](../02-spec/f24-java.md) |
| `targets.java.publish.proguard` | boolean | no | `true` [S] | Ship ProGuard keep rules. | [F24](../02-spec/f24-java.md) |
| `targets.java.publish.graalvm_metadata` | boolean | no | — | Ship GraalVM reachability metadata. | [F24](../02-spec/f24-java.md) |
| `targets.java.publish.spring_boot_starter` | boolean | no | — | Publish a Spring Boot starter artifact. | [F24](../02-spec/f24-java.md) |
| `targets.java.options.gradle_properties.jvm_min_memory` | string | no | `2g` | Gradle JVM minimum heap. | [F24](../02-spec/f24-java.md) |
| `targets.java.options.gradle_properties.jvm_max_memory` | string | no | `8g` | Gradle JVM maximum heap. | [F24](../02-spec/f24-java.md) |
| `targets.kotlin.reverse_domain` | string | yes | — | As for Java. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.publish.maven` | boolean or object | yes | — | As for Java, including `group_id`, `artifact_id`, `sonatype_platform` and `sonatype_host`. | [F39](../02-spec/f39-publishing.md) |
| `targets.kotlin.publish.maven.group_id` | string | no | `reverse_domain` | Maven groupId. | [F39](../02-spec/f39-publishing.md) |
| `targets.kotlin.publish.maven.artifact_id` | string | no | `<org>-java` per [R] (the Kotlin suffix is UNCONFIRMED) | Maven artifactId. | [F39](../02-spec/f39-publishing.md) |
| `targets.kotlin.publish.maven.sonatype_platform` | `portal` or `ossrh` | no | `ossrh` [S] | Sonatype flow to use. | [F39](../02-spec/f39-publishing.md) |
| `targets.kotlin.publish.maven.sonatype_host` | string | no | `s01.oss.sonatype.org` [S] | Sonatype host. | [F39](../02-spec/f39-publishing.md) |
| `targets.kotlin.publish.docs` | boolean | no | `true` [S] | Ship HTML docs. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.publish.proguard` | boolean | no | `true` [S] | Ship ProGuard rules. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.publish.graalvm_metadata` | boolean | no | — | Ship GraalVM metadata. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.publish.spring_boot_starter` | boolean | no | — | Publish a Spring Boot starter. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.options.gradle_properties.jvm_min_memory` | string | no | `2g` | Gradle JVM minimum heap. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.options.gradle_properties.jvm_max_memory` | string | no | `8g` | Gradle JVM maximum heap. | [F25](../02-spec/f25-kotlin.md) |

### Ruby, PHP and C#

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.ruby.gem_name` | string | yes | — | Gem name. | [F26](../02-spec/f26-ruby.md) |
| `targets.ruby.package_name` | string or null | no | PascalCase of `gem_name` | Name of the root module. | [F26](../02-spec/f26-ruby.md) |
| `targets.ruby.publish.rubygems` | boolean | yes | — | Publish to RubyGems. | [F39](../02-spec/f39-publishing.md) |
| `targets.ruby.options.client_name` | string | no | `Client` [S] | Name of the client class. | [F26](../02-spec/f26-ruby.md) |
| `targets.php.package_name` | string | yes | — | Root namespace inside the library, for example `Acme\Client`. | [F27](../02-spec/f27-php.md) |
| `targets.php.composer_package_name` | `vendor/name` | no | placeholder [S] | Composer and Packagist name. | [F27](../02-spec/f27-php.md) |
| `targets.php.composer_repository_url` | URL | no | — | Repository URL used by Composer and Packagist. Present only in the schema [S]. | [F27](../02-spec/f27-php.md) |
| `targets.php.publish.packagist` | boolean | yes, in this form | — | Publish to Packagist. Requires a public repo. | [F39](../02-spec/f39-publishing.md) |
| `targets.php.options` | empty object | no | — | No options defined. | [F27](../02-spec/f27-php.md) |
| `targets.csharp.package_name` | string | yes | — | Root namespace and package. | [F28](../02-spec/f28-csharp.md) |
| `targets.csharp.publish.nuget` | boolean | yes | — | Publish to NuGet. | [F39](../02-spec/f39-publishing.md) |
| `targets.csharp.strong_name.originator_key` | base64 .snk | yes, in this form | — | Assembly originator key used for strong naming. | [F28](../02-spec/f28-csharp.md) |
| `targets.csharp.strong_name.public_key` | string | yes, in this form | — | Matching public key. | [F28](../02-spec/f28-csharp.md) |
| `targets.csharp.options.language_version` | `10` or `12` | no | `12` [S] | C# language version (not the .NET version). | [F28](../02-spec/f28-csharp.md) |
| `targets.csharp.options.dotnetStandardTests` | boolean | no | `true` [S] | Also run the tests on .NET 4.6.2, to check .NET Standard 2.0 compatibility. | [F28](../02-spec/f28-csharp.md) |

### Terraform, CLI, OpenAPI and SQL

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.terraform.provider_name` | string | yes | — | Provider name that users import. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.publish.hashicorp_registry` | boolean | yes | — | Release to the Terraform Registry. The repo must be named `terraform-provider-<name>`. | [F39](../02-spec/f39-publishing.md) |
| `targets.terraform.options.go_module_path_override` | string | no | — | Module path override. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.go_sdk_package` | string | no | — | Go SDK package to depend on. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.go_sdk_version` | string | no | — | Go SDK version to depend on. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.go_language_version` | string | no | — | Go version. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.infer_all_services` | boolean | no | true for new projects | Infer every possible resource and data source. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.generate_docs` | boolean | no | `true` [S] | Generate tfplugindocs documentation. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.timeouts` | boolean or `{name, default}` | no | name `timeouts` [S] | Timeouts attribute on every resource. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.timeouts.name` | string | no | `timeouts` [S] | Attribute name. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.timeouts.default` | ms or ISO 8601 | no | — | Default operation timeout. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.data_source.filtering.find_one_by_property_name` | string | no | `find_one_by` [S] | Filter attribute name. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.data_source.response_items.collection_property_name` | string | no | `items` [S] | List attribute name. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.data_source.response_items.default_max_rows` | number | no | `1000` [S] | Default maximum rows. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.data_source.response_items.max_rows_property_name` | string | no | `max_items` [S] | Max-rows attribute name. | [F29](../02-spec/f29-terraform.md) |
| `targets.cli.binary_name` | string | no | repository name | Name of the binary. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.default_format` | `auto`, `explore`, `json`, `jsonl`, `pretty`, `raw` or `yaml` | no | — | Default output format. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.default_json_get_format` | same set | no | — | Default format for GET endpoints that return JSON. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.default_error_format` | same set | no | — | Default format for error output. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.options.go_module_path_override` | string | no | — | Module path override. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.options.go_sdk_package` | string | no | — | Go SDK package to wrap. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.options.go_sdk_version` | string | no | — | Go SDK version to wrap. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.options.go_language_version` | string | no | — | Go version. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.publish.release_environment` | string | no | `codeflow.release_environment` | GitHub environment for the GoReleaser workflow. | [F39](../02-spec/f39-publishing.md) |
| `targets.cli.publish.macos` | boolean or `{}` | no | — | macOS signing and notarisation. Exact semantics UNCONFIRMED. | [F39](../02-spec/f39-publishing.md) |
| `targets.cli.publish.homebrew.tap_repo` | `org/homebrew-x` | yes, in this form | — | Homebrew tap repository. | [F39](../02-spec/f39-publishing.md) |
| `targets.cli.publish.homebrew.homepage` | URL | no | — | Formula homepage. | [F39](../02-spec/f39-publishing.md) |
| `targets.cli.publish.homebrew.description` | string | no | — | Formula description. | [F39](../02-spec/f39-publishing.md) |
| `targets.openapi.options.files.*.with` | (`code-samples` or `transforms`)[] | yes, in this form | — | Output spec files and what each one contains. | [F32](../02-spec/f32-openapi-target.md) |
| `targets.sql.extension_name` | string | yes | — | PostgreSQL extension name. | [F33](../02-spec/f33-sql-target.md) |
| `targets.sql.publish.pgxn` | boolean | yes | — | Publish to PGXN. | [F39](../02-spec/f39-publishing.md) |
| `targets.sql.options` | empty object | no | — | No options defined. | [F33](../02-spec/f33-sql-target.md) |

**Open items (UNCONFIRMED):**

- The Go docs page shows a `targets.go.module_path` key that [R] and [S] do not define.
- The Terraform docs example uses `package_name` under the target.
- `typescript` `package_manager: npm` appears in a docs comment, but the enum allows only pnpm and yarn.
- The MCP-only blocks `code_exec_permissions` and `oauth_authorization_flow` appear on the MCP docs pages but
  are absent from [R] and [S]. See [MCP](targets/mcp.md).

<!-- source: 03-stainless-reference/config-reference.md -->

## Config reference — every `stainless.yml` key

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page and its four sub-pages list every key Stainless documented, at
every nesting level. For each key they give the type, the default, what it does, and the stainlex feature
that owns it.

**Sources** (all retrieved 2026-10-28; archive copies are at `https://web.archive.org/web/2026*/<url>`):

| Key | Source |
|---|---|
| [R] | Config reference, https://www.stainless.com/docs/reference/config/ |
| [S] | The machine JSON schema, recovered from the Wayback capture https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (captured 2026-05-17). The live `https://app.stainless.com/config.schema.json` still returns HTTP 522. |
| [E] | Editions, https://www.stainless.com/docs/reference/editions/ |
| [G] | Configure guide, https://www.stainless.com/docs/sdks/configure/ |

Research notes: [raw 07](../99-method/raw/07-reference-research.md) and [raw 01](../99-method/raw/01-config-schema.md).

---

### How to read these tables

- **Path notation.**
  - `*` stands for a map key you choose (a resource name, an option name).
  - `[]` stands for an array element.
  - `targets.*.` marks a key that every target accepts.
  - The type and meaning of each method-variant key are on [config-reference-resources](config-reference-resources.md).
- **Req.** "yes" means the schema [S] lists the key as required inside its parent.
- **Default.** Values come from the schema [S] or the reference prose [R]. "—" means none was documented.
- **Owner.** The [stainlex feature](../02-spec/index.md) responsible for honouring the key. Under
  [P1](../01-principles/principles.md), a key that stainlex does not honour yet raises a diagnostic. It is
  never dropped silently.
- **Unconfirmed defaults are labelled UNCONFIRMED.** Every row is backed by [R] unless it names another source.

### Sub-pages

| Page | Covers |
|---|---|
| [Resources, methods and models](config-reference-resources.md) | `resources.*` and every method variant (`http`, `webhook_unwrap`, `websocket`, `alias`) and model variant |
| [Client, auth, pagination and streaming](config-reference-client-and-runtime.md) | `environments`, `security`, `security_schemes`, `client_settings`, `query_settings`, `multipart_settings`, `pagination`, `streaming` |
| [Targets](config-reference-targets.md) | Every `targets.<lang>` key, including the MCP server options |
| [Readme, settings and OpenAPI](config-reference-readme-openapi-settings.md) | `readme`, `settings`, `openapi` (transforms and code samples) |

---

### Top-level keys

The schema [S] requires four top-level keys: `organization`, `environments`, `resources` and `readme`. The
reference [R] marks only `organization` as non-optional, but its own example always includes the other
three.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `edition` | date string | no | oldest (`2025-10-08`) | The top-level edition: an opt-in to breaking changes in config interpretation. Accepted values are `2025-10-08`, `2025-10-10`, `2026-01-30`, `2026-02-23` and `2026-05-06`. The last appears in [S] and [E] but not in the enum in [R]. It does not cascade to targets. See [editions](editions.md). | [F3](../02-spec/f03-editions.md) |
| `prefer_title_over_refnames` | boolean | no | true from edition `2026-02-23` | A top-level opt-out. Set it to `false` to name union variants by schema-ref name rather than `title`. Documented only in [E]; it is absent from [R] and [S]. | [F7](../02-spec/f07-models-and-naming.md) |
| `organization` | object | yes | — | Organisation metadata rendered into the README and SECURITY.md. | [F2](../02-spec/f02-config-file.md) |
| `targets` | map of target → object | no | `{}` [S] | The outputs to generate and how to publish them. See [targets](config-reference-targets.md). | [F20](../02-spec/f20-target-contract.md) |
| `environments` | map name → URL | yes [S] | — | Named base URLs; the first is the default. | [F10](../02-spec/f10-client-and-environments.md) |
| `resources` | map name → Resource | yes [S] | — | The SDK structure. `$shared` holds models only and `$client` holds methods placed on the client. | [F6](../02-spec/f06-resources-and-methods.md) |
| `readme` | object | yes [S] | — | The README example snippets. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings` | object | no | `{}` [S] | SDK-wide generation settings. | [F2](../02-spec/f02-config-file.md) |
| `query_settings` | object | no | `{}` [S] | How nested objects and arrays are serialised in the query string. | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `multipart_settings` | object | no | `{}` [S] | How arrays are serialised in multipart bodies. | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `security` | array of `{scheme: [scopes]}` | no | the spec's top-level `security` | Overrides the security requirements in the OpenAPI spec. An empty object means auth is optional. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes` | map | no | `components.securitySchemes` | Overrides the scheme definitions in the spec. | [F11](../02-spec/f11-authentication.md) |
| `client_settings` | object | no | `{}` [S] | Client constructor options, headers, retries, timeouts and idempotency. | [F10](../02-spec/f10-client-and-environments.md) |
| `pagination` | scheme or array of schemes | no | — | Named page schemes. | [F13](../02-spec/f13-pagination.md) |
| `unspecified_endpoints` | string[] | no | — | Endpoints, written `verb /path`, that are deliberately left out of every SDK. | [F6](../02-spec/f06-resources-and-methods.md) |
| `codeflow` | object | no | — | Release automation in GitHub. | [F38](../02-spec/f38-versioning-and-release.md) |
| `custom_casings` | map | no | `{}` [S] | Per-term casing and initialism overrides. | [F7](../02-spec/f07-models-and-naming.md) |
| `openapi` | object | no | — | Spec transforms and code-sample output. | [F5](../02-spec/f05-openapi-transforms.md) |
| `streaming` | object | no | — | Global SSE event handlers. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `constants` | object | no | — | Constants exported from the root package. Python and TypeScript only. | [F7](../02-spec/f07-models-and-naming.md) |
| `diagnostics` | object | no | — | Suppression of individual diagnostics. | [F4](../02-spec/f04-diagnostics.md) |

The reference [R] opens its example file with a `# yaml-language-server: $schema=…config.schema.json` comment.
Stainlex reads that comment as an editor hint only.

### `organization`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `organization.name` | string | yes | — | The lowercase organisation name. The client name defaults to it; use `custom_casings` to change its capitalisation. | [F10](../02-spec/f10-client-and-environments.md) |
| `organization.docs` | string | no | — | Link to the API documentation, shown in the README. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `organization.contact` | string | no | — | Support email, shown in the README. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `organization.security_contact` | string | no | `contact` | Email for reporting vulnerabilities, written into SECURITY.md. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `organization.security_policy_url` | string | no | — | Link to the security policy, written into SECURITY.md. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `organization.security_policy_terms` | string | no | — | Extra policy terms, written as their own section of SECURITY.md. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `organization.github_org` | string | no | `stainless-sdks` [S] | The GitHub organisation the production SDKs live in. | [F37](../02-spec/f37-custom-code-preservation.md) |
| `organization.upload_spec` | boolean | no | `true` [S] | Publishes the input spec with the SDK so that CI can run mock-server tests. Turning it off also stops tests running automatically in CI. | [F35](../02-spec/f35-tests-and-mock-server.md) |

### `codeflow`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `codeflow.release_environment` | string | no | — | The GitHub environment the release workflow runs in. | [F39](../02-spec/f39-publishing.md) |
| `codeflow.publish_packages` | boolean | no | `true` [S] | Whether the GitHub automation includes publishing to registries. | [F39](../02-spec/f39-publishing.md) |
| `codeflow.reviewers` | string[] | no | — | Default reviewers assigned to the release PR. | [F38](../02-spec/f38-versioning-and-release.md) |
| `codeflow.code_owners` | map glob → owners[] | no | — | The CODEOWNERS file content written into each SDK repo. An Enterprise feature at Stainless. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `codeflow.detect_breaking_changes` | boolean | no | — | Compiles the previous release's public-API tests against the new SDK and reports failures as likely breaking changes. An Enterprise feature at Stainless. | [F41](../02-spec/f41-breaking-change-detection.md) |

### `custom_casings`

Each entry is keyed by a term (`custom_casings.<term>`) and takes one of three shapes:

- an initialism config;
- a casing config;
- a `{singular, plural}` pair of casing configs, for terms whose pluralisation needs customising.

There are 39 built-in initialisms [R]: 3ds, ach, acl, ai, api, ats, cpu, crm, db, dns, e2e, eeoc, gb, gpu,
hd, hris, html, http, https, id, ip, iso, jsonl, kb, kyb, kyc, lfs, mb, mp3, mp4, nft, saml, sdk, sku, sms,
ss, ssh, sso and url.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `custom_casings.*.initialism` | boolean | yes, in this form | — | `true` treats the term as an abbreviation such as API or CPU. `false` removes a built-in initialism. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.snake` | string | yes, in this form | — | How the term renders in snake_case. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.pascal` | string | yes, in this form | — | How the term renders in PascalCase. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.capital` | string | yes, in this form | — | How the term renders as spaced Capital Words. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.camel` | string | yes, in this form | — | How the term renders in camelCase. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.singular` | casing config | yes, in this form | — | Casings for the singular form. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.plural` | casing config | yes, in this form | — | Casings for the plural form. | [F7](../02-spec/f07-models-and-naming.md) |

### `constants`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `constants.package` | map name → value | yes | — | Values exported from the SDK's root package. Python and TypeScript only. | [F7](../02-spec/f07-models-and-naming.md) |

### `diagnostics`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `diagnostics.ignored` | map code → `true` or entry[] | yes | — | Suppresses a diagnostic code, such as `Model/NotFound`, everywhere (`true`) or only at listed places. Codes are listed in the [diagnostics catalogue](diagnostics-catalogue.md). | [F4](../02-spec/f04-diagnostics.md) |
| `diagnostics.ignored.*[].location` | string | yes, in this form | — | Suppresses the code only at this spec or config location. | [F4](../02-spec/f04-diagnostics.md) |
| `diagnostics.ignored.*[].target` | language | yes, in this form | — | Suppresses the code only for this target. | [F4](../02-spec/f04-diagnostics.md) |
| `diagnostics.ignored.*[].reason` | string | yes | — | Why the code is suppressed. A list entry may also be a plain string [R]. | [F4](../02-spec/f04-diagnostics.md) |

---

### Discrepancies and open items

- **Schema versus reference.**
  - [S] has five keys that [R] omits:
    - `targets.python.options.use_eager_iterables`
    - `targets.php.composer_repository_url`
    - `targets.typescript.options.mcp_server.enable_get_agentic_help_tool` (deprecated)
    - `targets.typescript.options.mcp_server.host.stainless` (deprecated)
    - `settings.disable_tests` (deprecated)
  - Each is listed on the relevant sub-page.
  - [S] also flags `openapi.transformations` as deprecated in favour of `openapi.transforms`.
- **Edition-only keys.** `settings.normalizer` and `prefer_title_over_refnames` are documented only in [E].
  The exact type of `settings.normalizer` (the value `v1` is shown) is UNCONFIRMED.
- **Named in prose but never defined.** These names appear in prose or diagnostic text but are not defined as
  keys, so they are not listed as keys here:
  - `no_params_suffix`
  - `run_check_in_path`
  - method `cli.error_format`
  - `streaming.param_type_name`
  - `targets.go.module_path`
  - the MCP docs blocks `code_exec_permissions` and `oauth_authorization_flow`

  They are UNCONFIRMED. See [raw 07](../99-method/raw/07-reference-research.md).
- **Doc slip.** The editions page example writes `settings.client_opts`. It means `client_settings.opts`.

<!-- source: 03-stainless-reference/diagnostics-catalogue.md -->

## Diagnostics catalogue

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page catalogues every diagnostic code Stainless documented, explains
the severity scale, and describes how codes are suppressed. Stainlex keeps these codes verbatim so that
existing `diagnostics.ignored` entries keep working ([F4](../02-spec/f04-diagnostics.md),
[P6](../01-principles/principles.md)).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [Q] | https://www.stainless.com/docs/quickstart-studio/ |
| [PUB] | https://www.stainless.com/docs/sdks/publish/ |
| [A] | https://github.com/stainless-api/upload-openapi-spec-action |

The meanings below are paraphrased. Messages in [D] carry `{placeholders}` such as the endpoint or schema
path, and most entries also suggest a fix.

### Severities

| Severity | Mark | Meaning [D] | Release guidance [D][PUB] |
|---|---|---|---|
| **Fatal** | F | Generation cannot run at all | — |
| **Error** | E | Undesired or unexpected behaviour, such as code that will not compile or a request that cannot be made [Q] | Fix before a 0.0.1 release; stay alpha or beta while any remain |
| **Warning** | W | Potentially undesired behaviour that harms the user experience without breaking the rest of the SDK | Fix before 1.0.0; stay on 0.0.x while any remain |
| **Note** | N | A possible improvement or misconfiguration | Investigate before 1.0.0; stay on 0.x.y while any are unacknowledged |

The generator always tries to produce output, even when diagnostics are present [Q].

### Suppression and failure thresholds

- **Suppressing in config.** `diagnostics.ignored` maps a code to `true` (suppress everywhere) or to a list of
  `{location, reason}`, `{target, reason}` or plain-string entries [R]. See the [config reference](config-reference.md).
- **Suppressing from editors.** The Studio and the language server offer an "ignore" quick action
  ([platform workflow](platform-workflow.md)).
- **Failing CI.** The GitHub Action's `fail_on` input sets the lowest severity that fails a CI build: `never`,
  `note`, `warning`, `error` or `fatal`. The default is `error` [A].
- **Unknown editions.** An unknown edition raises `Config/UnknownEdition`.

### Counts

[D] documents **218 codes** in **38 sections**: 7 Fatal, 70 Error, 79 Warning and 62 Note.

**Correction to [raw 03](../99-method/raw/03-platform-and-workflow.md):** the Misc section's codes have no
`Misc/` prefix. Only `FormatterCommandError` exists; `Misc/FormatterCommandError` does not.

### Owning feature by category

| Category prefix | Stainlex owner |
|---|---|
| `API`, Misc command errors | [F40](../02-spec/f40-preview-builds-and-ci.md), [F35](../02-spec/f35-tests-and-mock-server.md) |
| `Config`, `Transform` | [F2](../02-spec/f02-config-file.md), [F3](../02-spec/f03-editions.md), [F5](../02-spec/f05-openapi-transforms.md) |
| `Endpoint`, `Method`, `Resource`, `Response` | [F6](../02-spec/f06-resources-and-methods.md) |
| `Model`, `Name`, `Schema` | [F7](../02-spec/f07-models-and-naming.md) |
| `OAS`, `Operation`, `Path`, `Parameter`, `Reference` | [F1](../02-spec/f01-openapi-ingestion.md), [F19](../02-spec/f19-serialisation-and-presence.md) |
| `ClientOpt`, `Environment` | [F10](../02-spec/f10-client-and-environments.md) |
| `Security` | [F11](../02-spec/f11-authentication.md) |
| `Pagination` | [F13](../02-spec/f13-pagination.md) |
| `Streaming`, `WebSocket` | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `Webhook` | [F17](../02-spec/f17-webhooks.md) |
| `Unsupported` | [F20](../02-spec/f20-target-contract.md) |
| `TypeScript`, `Python`, `Go`, `Java`, `Ruby`, `Php`, `CSharp` | F21–F28, for example [F21](../02-spec/f21-typescript.md) |
| `Terraform`, `CLI`, `MCP`, `Sql` | [F29](../02-spec/f29-terraform.md), [F30](../02-spec/f30-cli-target.md), [F31](../02-spec/f31-mcp-server.md), [F33](../02-spec/f33-sql-target.md) |
| `Readme`, `ReadmeExample` | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |

### Every documented code

| Code | Sev | Meaning (paraphrased) |
|---|---|---|
| `API/AppNotAuthorized` | E | The Stainless GitHub App lacks authorisation; it must be re-authorised. |
| `CLI/UnsupportedMethodType` | W | A method that is not HTTP is left out of the CLI. |
| `CLI/UnsupportedCookie` | W | A method with cookie params is left out of the CLI. |
| `CLI/UnsupportedContentType` | W | A method whose content type the CLI cannot send is left out. |
| `CSharp/CollapsedUnionHasRedundantModel` | N | A union reduces to its enum variant and both are models; only the enum model is used. |
| `CSharp/SchemaUnionDiscriminatorMissing` | N | A union with several object variants has no discriminator. |
| `ClientOpt/UnnecessarilyRequired` | W | A security client option is marked required when it need not be. |
| `ClientOpt/NotFound` | W | An unknown client option is referenced and ignored. |
| `Config/OpenAPIReferenceInvalid` | E | A config value points at an invalid spec location. |
| `Config/UnknownEdition` | E | The edition value is not one of the known editions. |
| `Config/Deprecated` | N | A config key has been renamed; the old name will be rejected in future. |
| `Endpoint/NotHttp` | E | A configured endpoint string is not a valid `verb /path`; it is skipped. |
| `Endpoint/NotFound` | E | A configured endpoint does not exist in the spec; it is skipped. |
| `Endpoint/NotSpecified` | E | The endpoint is listed in `unspecified_endpoints`, so no code is generated. Same message as `IsIgnored`. |
| `Endpoint/BothSpecifiedAndUnspecified` | E | The endpoint is both ignored and configured; it is still generated. |
| `Endpoint/NotConfigured` | N | A spec endpoint is missing from the config and is skipped. |
| `Endpoint/IsIgnored` | N | The endpoint is deliberately ignored through `unspecified_endpoints`. |
| `Environment/InvalidURL` | E | An environment URL template cannot be parsed. |
| `Environment/ProtocolRelativeURL` | N | An environment URL has no scheme (`//host`). |
| `Go/DuplicateVariantNameForUnion` | E | Two union variants map to the same Go name. |
| `Go/SnippetNotValid` | E | A Go example snippet is invalid. |
| `Go/AddedParamsSuffix` | W | A model's param type gained a `Param` suffix in Go; `x-stainless-go-rename-response-model` may be needed. |
| `Go/SchemaVariantRequiresDiscriminator` | W | A union variant lacks the discriminator property. |
| `Go/SchemaVariantTypeNotSupported` | W | Go does not yet support this variant type. |
| `Go/MultipleFormatsInUnion` | N | Union variants use different string formats. |
| `Go/DuplicateVariantDeserializationConditions` | N | Two variants deserialise under the same condition, so one can never be chosen. |
| `Go/SchemaUnionDiscriminatorMissing` | N | An object union has no discriminator. |
| `Go/NameNotAllowed` | N | A name is not allowed in Go; the reason is given. |
| `Java/UnsupportedAliasModel` | E | Alias models are not supported for Java or Kotlin and must be removed. |
| `Java/NameIsReserved` | W | A schema name clashes with a reserved name and is renamed. |
| `Java/NestedAndParentClassNamesConflict` | W | A nested class has the same name as a parent class and is renamed. |
| `Java/NameNotAllowed` | N | A name is not allowed in Java. |
| `Java/SchemaUnionDiscriminatorMissing` | N | An object union has no discriminator. |
| `Java/CollapsedUnionHasRedundantModel` | N | Same issue as the C# collapsed-union diagnostic, for Java and Kotlin. |
| `MCP/NoToolsEnabled` | E | Every MCP tool is switched off; at least one is required. |
| `Method/InvalidBinaryUpload` | E | An upload endpoint is defined incorrectly. |
| `Method/NameNotValid` | E | A method name is invalid. |
| `Method/XStainlessInvalid` | E | An `x-stainless-method` value is invalid. |
| `Method/MatchedMultiplePages` | W | Several pagination schemes match; the extras are ignored. |
| `Method/PaginatedWithoutMatchingScheme` | W | A method is marked paginated but no scheme matches. |
| `Method/ExpectedMatchPaginationScheme` | W | The named scheme does not match the method. |
| `Method/ExpectedNoPagination` | W | A scheme matched unexpectedly; pagination is skipped. |
| `Method/MissingEnvelopeUnwrap` | W | The configured unwrap property is missing, so unwrapping is off. |
| `Method/AmbiguousEnvelopeUnwrap` | W | Several properties match for unwrapping, so it is turned off. |
| `Method/PathNotValid` | W | A path does not start with `/`; the method is skipped. |
| `Method/RequestBodyNotSupported` | W | A GET endpoint has a request body. |
| `Method/XStainlessDuplicate` | W | A duplicate `x-stainless-method` is skipped. |
| `Method/XStainlessAlreadyConfigured` | W | The annotation is ignored because config already defines the method. |
| `Method/XStainlessInvalidSyntax` | W | An endpoint with a malformed `x-stainless-method` is ignored. |
| `Method/OptionalBinaryRequestBody` | N | An optional binary upload body was made required. |
| `Method/PathHasRepeatedComponent` | N | A path repeats a component, which is probably a mistake. |
| `Method/BodyRootParamUnnamed` | N | Check the fallback name chosen for the body params. |
| `Method/DefinesBaseURLWithMultipleEnvironments` | N | An operation-level server URL overrides every environment. |
| `Model/NotFound` | E | A model's path is missing from the spec and is ignored. |
| `Model/GeneratedNameClash` | E | Generated names clash and may not compile. |
| `Model/DuplicateName` | E | A model name is already taken; the model is skipped. |
| `Model/XStainlessInvalid` | E | An `x-stainless-model` value is invalid. |
| `Model/XStainlessInvalidSyntax` | W | An `x-stainless-model` value is malformed. |
| `Model/ParamsSuffixNameClash` | W | `no_params_suffix` is ignored to avoid a clash. |
| `Model/DuplicateDefinition` | W | A schema declared as two models; the duplicate is ignored. |
| `Model/IsConstant` | N | A single-value schema is a model, so it will not be filled in automatically. |
| `Model/Recommended` | N | A schema should become a model, usually because it is repeated. |
| `Model/NeedsRename` | N | A model name could be improved; a suggestion is given. |
| `Model/IsIndirect` | N | Config points at a `$ref` wrapper that could point to its target directly. |
| `Name/Collision` | W | A generated name in some language may be undesirable. |
| `Name/NotSnakeCase` | N | A config name is not snake_case. |
| `Name/Renamed` | N | Names were changed to satisfy language rules. |
| `OAS/ReferenceNotFound` | E | A `$ref` target is missing from the spec. |
| `OAS/NotValid` | E | Invalid spec content at a path. |
| `OAS/InvalidExample` | N | An example does not match its schema. |
| `OAS/InvalidUnionExample` | N | An example matches no union variant. |
| `OAS/InvalidDefault` | N | A default does not fit its schema and is ignored. |
| `Operation/PathTemplateVariableMissingParameter` | W | A path template variable has no parameter. |
| `Pagination/MissingProperty` | E | The field for a purpose cannot be inferred because more than one candidate exists. |
| `Pagination/UnsupportedPurposePlacement` | E | A purpose is set somewhere other than an object property. |
| `Pagination/UnsupportedItemsSchemaType` | E | The items field is not an array. |
| `Pagination/UnusedPurposeConfig` | E | A purpose is declared but never used. |
| `Pagination/DuplicatePurpose` | E | A purpose is declared more than once. |
| `Pagination/ExpectedItemsToBeObject` | E | The paginated items are not objects. |
| `Pagination/ExpectedHasNextPageToBeBoolean` | E | `has_next_page` is not a boolean. |
| `Pagination/DuplicateName` | W | Two schemes share a name; the duplicate is ignored. |
| `Pagination/NotConfigured` | N | No pagination is configured; confirm the API returns no pages. |
| `Parameter/SchemaTypeNotValid` | E | A path param has an unsupported type. |
| `Parameter/MissingBrackets` | E | An array query param lacks the `[]` suffix that other array params use. |
| `Parameter/NotFound` | W | An unknown name in `positional_params` is ignored. |
| `Parameter/NotValid` | W | A parameter is invalid; the reason is given. |
| `Parameter/DuplicateNames` | W | Duplicate params were renamed. |
| `Parameter/ShadowedName` | W | A param is dropped because a `name[]` variant shadows it. |
| `Parameter/BracketsFormatNotSet` | W | A `name[]` param is present but the brackets array format is not set. |
| `Parameter/MissingName` | W | A param without a name is ignored. |
| `Parameter/MissingSchema` | W | A param without a schema defaults to string. |
| `Parameter/InvalidLocation` | W | A param with an invalid `in` is ignored. |
| `Parameter/Duplicate` | W | A duplicate param is ignored. |
| `Parameter/NameHasBrackets` | N | A trailing `[]` was removed from the SDK name. |
| `Parameter/PathIsOptional` | N | Optional path params are unsupported and treated as required. |
| `Parameter/PathIsNullable` | N | Nullable path params are unsupported. |
| `Parameter/PathTemplateVariableMissing` | N | A path param has no template variable and is ignored. |
| `Parameter/HeaderIsNullable` | N | Nullable header params are unsupported. |
| `Path/RepeatedTemplateVariable` | N | A path repeats a template variable. |
| `Php/UnnamedType` | N | PHP could not choose a meaningful type name, so a placeholder is used. |
| `Python/PackageNameNotAllowed` | E | The Python package name is invalid. |
| `Python/RequestParamShadowsDefault` | E | A param shadowed a request option and was renamed. |
| `Python/PyPiPackageNameDeprecated` | W | `publish.pypi.package_name` is deprecated; use `project_name`. |
| `Python/PublishingWithoutOIDC` | W | PyPI publishing does not use trusted (OIDC) publishing. |
| `Python/DuplicateDeclaration` | W | Two Python types have the same name. |
| `Python/NameNotAllowed` | N | A name is not allowed in Python. |
| `Readme/MissingStreamingSnippet` | W | Streaming is configured but there is no streaming README example. |
| `Readme/MissingPaginationSnippet` | W | Pagination is configured but there is no pagination README example. |
| `ReadmeExample/CustomConfigNotValid` | E | A custom example check is misconfigured (`run_check_in_path` has no path). |
| `ReadmeExample/MethodNotPaginated` | W | The pagination example uses a method that is not paginated. |
| `ReadmeExample/MethodNotStreaming` | W | The streaming example uses a method that does not stream. |
| `ReadmeExample/MissingNestedParam` | W | The nested-params example has no nested object; an alternative is suggested. |
| `ReadmeExample/MissingParam` | N | An example omits a required param. |
| `ReadmeExample/InvalidParameter` | N | An example value does not match its schema. |
| `ReadmeExample/ReadOnlyProperty` | N | An example sends a read-only property. |
| `ReadmeExample/UnknownProperty` | N | An example passes a param the method does not have. |
| `ReadmeExample/UnknownResponseProperty` | N | `response_property` is not on the response. |
| `Reference/NotFound` | E | A reference cannot be resolved. |
| `Reference/NotASchema` | E | A reference resolves to something that is not a schema. |
| `Resource/NotFound` | E | A resource path is missing from the config. |
| `Resource/HasEmptyName` | E | A resource name is empty or blank. |
| `Resource/HasConflict` | E | A resource name conflicts with another. |
| `Response/TypeNotObjectForEnvelope` | E | Envelope unwrapping is set but the response is not an object. |
| `Response/UnsupportedHeaderType` | E | A response header schema is not a primitive type. |
| `Response/UnsupportedContentType` | N | A response content type is unsupported. |
| `Response/SchemaTypeNotValidForText` | N | A text content type has a schema that is not a string. |
| `Ruby/PaginationTypeUnsupported` | E | Ruby does not support this page type yet. |
| `Ruby/UnexpectedParams` | E | Ruby cannot generate a method for these params. |
| `Ruby/UnimplementedType` | W | Ruby passes this type through untyped. |
| `Ruby/MultipleNamedModelsInIntersection` | W | Ruby supports only one named model per intersection. |
| `Ruby/DuplicateEnumName` | W | Enum members collide in Ruby and were renamed. |
| `Ruby/UnnamedType` | N | Ruby uses a placeholder type name. |
| `Ruby/NameShadowedBuiltin` | N | A method was renamed so it does not shadow a Ruby builtin. |
| `Ruby/NameNotAllowed` | N | An illegal Ruby identifier was renamed. |
| `Schema/InconsistentEnumMembers` | E | Enum members have different types. |
| `Schema/RecursiveMustBeModel` | E | A recursive schema that is not a model is ignored. |
| `Schema/DirectlyReferencesSelf` | E | A schema that is its own `$ref` is ignored. |
| `Schema/ExternalReference` | E | A `$ref` points outside the spec (a file or URL) and cannot be resolved. |
| `Schema/TypeNotValid` | E | The schema type is unsupported. |
| `Schema/CannotInferEnumMemberName` | E | No valid name can be made for an enum member in some language. |
| `Schema/PropertyNameCollision` | E | Two properties render to the same name in some language. |
| `Schema/EnumIsAmbiguous` | W | An enum that contains only `null` is ignored. |
| `Schema/ConstEnumHasMultipleMembers` | W | `x-stainless-const` on a multi-member enum is ignored. |
| `Schema/TypeMissing` | W | No type can be inferred. |
| `Schema/PatternNotValid` | W | An invalid regex pattern is ignored and may break tests. |
| `Schema/EnumDescriptionNotValid` | W | An enum description is malformed; the reason is given. |
| `Schema/CannotInferName` | W | A schema got a placeholder name. |
| `Schema/CannotInferUnionVariantName` | W | A union variant got a placeholder name. |
| `Schema/DeprecationMessageWithoutDeprecation` | W | A deprecation message is set but the schema is not deprecated. |
| `Schema/ConstAndEnumMismatch` | W | `const` and `enum` disagree; the outcome is stated. |
| `Schema/DiscriminatedUnionVariantMissingProperty` | W | A variant lacks the discriminator property. |
| `Schema/ObjectHasNoProperties` | N | An object has no type information. |
| `Schema/EnumHasOneMember` | N | Confirm that a one-member enum is intended. |
| `Schema/DeprecatedWithoutMessage` | N | A schema is deprecated but has no message. |
| `Schema/StringFormatNotSupported` | N | A string format is unsupported. |
| `Schema/ArrayMissingItems` | N | An array has no `items`. |
| `Schema/IsAmbiguous` | N | A schema has no type. |
| `Schema/EnumMemberTypeNotValid` | N | An enum member is not a primitive. |
| `Schema/EnumDuplicateMembers` | N | An enum repeats members. |
| `Schema/MultipleEnumMemberTypes` | N | Enum members have mixed types; `anyOf` is likely intended. |
| `Schema/RequiredPropertyNotDefined` | N | `required` names properties that are not defined. |
| `Security/SchemeNotFound` | E | A referenced security scheme does not exist. |
| `Security/InvalidSchemeRole` | E | An `auth.role` is not valid for the scheme. |
| `Security/DigestAuthNotSupported` | W | Digest auth is skipped on targets that do not support it. |
| `Security/SchemeNotValid` | W | An invalid security config is skipped. |
| `Security/MissingConfiguration` | N | No valid root `security` exists, so the SDKs have no auth. |
| `Sql/TooManyFunctionArgs` | W | A SQL function would exceed PostgreSQL's 100-argument limit and is not generated. |
| `Streaming/UnsupportedParamsStructure` | E | A streaming method's params are a union, which is unsupported. |
| `Streaming/DuplicateFallthroughEvents` | W | More than one fallthrough handler exists, so all are ignored. |
| `Streaming/ConflictingEventTypeHandling` | W | Several handlers share an event type, so all are ignored. |
| `Streaming/CannotInferParamsName` | N | No params type name can be inferred, so a default is used. |
| `Terraform/ResourceCannotBeInferred` | E | A Terraform resource cannot be built. |
| `Terraform/ResourceHasAmbiguousProperties` | E | A resource has untyped properties. |
| `Terraform/UnknownInUnion` | E | A union variant with an undefined type is skipped. |
| `Terraform/UnsupportedAttributeRendering` | E | An attribute type cannot be rendered as a positional Go SDK param, so it is skipped. |
| `Terraform/UnsupportedRequest` | W | A method's request type is unsupported. |
| `Terraform/UnsupportedResponse` | W | A method's response type is unsupported and ignored. |
| `Terraform/UnsupportedDeleteBehaviorUnspecified` | W | There is no delete operation and `unsupported_delete_behavior` is not set. |
| `Terraform/ResourceHasNamingCollision` | W | A property name collides with another attribute. |
| `Terraform/DataSourceAttributeTypeMismatch` | W | Request and response types differ, so the request type is used. |
| `Terraform/UnsupportedQueryType` | W | A query property type is unsupported in Terraform. |
| `Terraform/XStainlessAlwaysSendInvalid` | W | `x-stainless-terraform-always-send` is not allowed here and is ignored. |
| `Terraform/XStainlessConfigurabilityInvalid` | W | The configurability value is not one of the four allowed values. |
| `Terraform/XStainlessCollectionInvalid` | W | `x-stainless-collection-type` is not allowed here and is ignored. |
| `Terraform/PotentiallyConfusingPaginationAttribute` | N | A property looks like a pagination field that should be hidden. |
| `Transform/Failed` | E | A transform command failed. |
| `Transform/Useless` | N | A transform changed nothing and can be removed. |
| `TypeScript/NpmPackageNameNotValid` | E | The npm package name is invalid. |
| `TypeScript/PublishingWithoutOIDC` | W | npm publishing does not use trusted (OIDC) publishing. |
| `Unsupported/WebSocketEventVariantIsNotAnObject` | W | A WebSocket event variant that is not an object is skipped. |
| `Unsupported/WebSocketEventDiscriminatorValue` | W | A discriminator value that is not a string produces no types. |
| `Unsupported/SkipAndOnly` | W | Both `skip` and `only` are set; only `skip` applies. |
| `Unsupported/StubMethod` | N | Stub methods are unsupported for a language. |
| `Unsupported/WebhookUnwrap` | N | Webhook-unwrap tests are unsupported for a language. |
| `Unsupported/WebSocketMethod` | N | WebSocket methods are unsupported for a language. |
| `WebSocket/EventSchemaIsNotAUnion` | E | An event schema is not a union, so no event types are generated. |
| `WebSocket/EventSchemaIsNotADiscriminatedUnion` | E | An event union has no discriminator. |
| `WebSocket/MultipleMethodsOnResource` | E | A resource has more than one WebSocket method. |
| `WebSocket/EventMissingDiscriminator` | W | An event without the discriminator property is skipped. |
| `WebSocket/EventDiscriminatorNotAnEnum` | W | An event whose discriminator is not an enum is skipped. |
| `WebSocket/DependenciesRequiredButNoEndpoints` | W | WebSocket dependencies are required but there are no WebSocket endpoints. |
| `Webhook/OASWebhooksMissing` | E | The spec has no `webhooks` section, so the unwrap method is skipped. |
| `Webhook/OperationNotFound` | E | An event type names a webhook operation that does not exist. |
| `Webhook/UnsupportedContentType` | E | A webhook operation has no JSON body. |
| `BootstrapCommandError` | F | The bootstrap command failed after generation. |
| `FormatterCommandError` | F | The formatter failed after generation. |
| `FatalError` | F | Unexpected generator failure. |
| `UserGeneratedFatalError` | F | The build failed because of a config or spec error. |
| `OpenAPISpecFatalError` | F | The spec cannot be parsed. |
| `MissingDependencySDK` | F | A target depends on another SDK that is not configured; for example, Terraform and CLI need Go. |
| `NoHTTPMethodFound` | F | No endpoints are configured, so there is nothing to generate. |
| `InvalidInternalState` | E | Internal generator error; retry. |
| `BuildCommandError` | E | A build command failed and generation stopped. |
| `LinterCommandError` | E | The linter reported issues. |
| `TestCommandError` | E | The tests reported an error. |
| `LinkCommandError` | E | A link step failed. |
| `UnlinkCommandError` | E | An unlink step failed. Its message duplicates the link error's. |
| `InvalidInternalStateWarning` | W | Something unexpected happened, but the output is still correct. |

### Open items (UNCONFIRMED)

- **Missing codes.** [D] may not list every code the generator emitted. Codes seen only in real build logs
  were not collected.
- **Unexplained keys.** `run_check_in_path` and `no_params_suffix` appear only inside diagnostic messages. Their
  config shape is unknown.
- **Link commands.** The exact meaning of the `Link` and `Unlink` command steps is not documented.

<!-- source: 03-stainless-reference/docs-platform.md -->

## Docs platform

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page covers the documentation products Stainless offered:

- the Astro-based **Stainless Docs Platform**, with its SDKJSON-driven API reference;
- **code samples** written back into the OpenAPI spec for third-party docs tools.

The owning stainlex features are [F45](../02-spec/f45-docs-site.md) and [F36](../02-spec/f36-code-samples.md).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [DP] | https://www.stainless.com/docs/docs-platform/ |
| [DQ] | https://www.stainless.com/docs/docs-platform/quickstart/ |
| [DH] | https://www.stainless.com/docs/docs-platform/hosting-and-deploys/ |
| [DS] | https://www.stainless.com/docs/docs-platform/advanced/custom-sdk-json/ |
| [DC] | https://www.stainless.com/docs/docs-platform/customization/ai-chat/ |
| [DA] | https://www.stainless.com/docs/docs-platform/customization/analytics/ |
| [DD] | https://www.stainless.com/docs/docs-platform/customization/custom-domain/ |
| [PS] | https://www.stainless.com/docs/docs-platform/project-structure/ |
| [DI] | https://www.stainless.com/docs/docs-integrations/ |
| [GR] | https://www.stainless.com/docs/openapi/generate-repo/ |
| [PR] | https://www.stainless.com/pricing |
| [SC] | https://scalar.com/resources/stainless-wind-down (written by a competitor) |

---

### Stainless Docs Platform

#### What it is
- **A site you own.** Each docs site is a complete Astro project that belongs to the customer. Stainless's
  integration `stainlessDocs` lives in the `@stainless-api/docs` package [DP][DS].
- **Status.** The platform was in public beta, and its APIs could still break before 1.0 [DP]. The public beta
  began in 2026-03, per the changelog ([raw 07](../99-method/raw/07-reference-research.md)).
- **Where the repo lives.** The site's repository was created in `stainless-sdks`. At the wind-down, customers
  had to fork it out and take over CI, hosting and the domain themselves [SC].

#### API and SDK reference
- **SDKJSON.** The reference is generated from **SDKJSON**, a description of each SDK's public surface built
  from the spec and `stainless.yml` [DS].
- **Per-language pages.** Each language gets its own page, with language-specific signatures, parameters,
  return types and types. Readers can switch language. There is also a full HTTP reference with curl
  snippets [DP].
- **Sidebar.** `generateAPIReferenceItems()` builds the reference sidebar [DS].
- **Custom generation.** SDKJSON generation can be overridden with a custom `generateSDKJSON` hook, or by
  loading files from disk with `fileSystemSDKJSONLoader`. This removes the need to call the Stainless API [DS].
- **Live preview.** The local dev server watches the spec and config and regenerates the reference while
  you edit [DP].

#### Guides and authoring
- **Formats.** Guides can be written in Markdown, MDX or Markdoc, under `src/content/docs/` [PS][DP].
- **Components.** A component library is provided. Starlight components and plugins are compatible but
  experimental [DP].
- **Extras.** Variables and shared data, Markdown partials, a logo, styles and fonts (Geist by default),
  Open Graph images, and navigation, tabs and routing ([llms.txt page list](https://www.stainless.com/docs/llms.txt)).

#### Search and AI
- **Search index.** The index is built from SDK metadata rather than by scraping HTML. Results can be
  filtered by language and narrowed by resource, method, type or property [DP].
- **Algolia.** Optional, configured with keys in the hosting project [DH].
- **Chat widget.** A RAG "chat widget" sits in the bottom-right corner. The customer supplies the backend
  handler [DC][DP].
- **Markdown for LLMs.** Every page has an LLM-friendly Markdown version at its URL plus `.md` [DP].
- **llms.txt.** Whether customer sites generated an `llms.txt` is UNCONFIRMED: [raw 03](../99-method/raw/03-platform-and-workflow.md)
  claims they did, but the docs-platform pages do not say so.

#### Hosting
- **Stainless hosting.** Sites were hosted on a `*.stldocs.app` subdomain on Cloudflare, rebuilt on every
  push. They could have a custom domain [DP][DD], and Stainless served a `robots.txt` on `stldocs.app`
  hosts [DH].
- **Self-hosting.** Fork the repo and deploy it to Cloudflare Pages, Vercel, Netlify, GitHub Pages or any other
  static host. Cache headers need tuning on hosts other than Cloudflare [DH].
- **Analytics.** GA4, Google Tag Manager, Plausible, Fathom, Clicky, Matomo, or any other provider [DA].
- **Plan-gated features.** The pricing page lists these docs features with plan-dependent availability [PR]:
  custom domain, AI Markdown rendering, custom JS/CSS, a complete component library, Git as the source of
  truth, AI chat, password-protected docs, and removing "powered by Stainless". The tier for each feature is
  UNCONFIRMED; see [pricing](pricing-and-tiers.md).

### Third-party docs integrations and code samples

- **Snippet output.** `openapi.code_samples` writes SDK usage snippets into a **decorated spec** [DI]:

  | Provider value | Extension written |
  |---|---|
  | `mintlify`, `gitbook`, `bump.sh`, `redocly`, `x-codeSamples` | `x-codeSamples` |
  | `readme` | `x-readme.samples-languages` |
  | `stainless` | `x-stainless-snippets` |

- **Languages.** `openapi.code_sample_languages` picks the languages. By default every configured target is
  on, and curl and PowerShell are off ([config reference](config-reference-readme-openapi-settings.md)).
- **Delivery.** The decorated spec reaches the docs tool in one of three ways [DI][GR]:
  - the GitHub Action output `documented_spec_path`;
  - a hosted, auto-updating "documented spec URL", turned on under Release, then Setup OpenAPI publishing;
  - the [OpenAPI target](targets/openapi.md) repo, which writes `openapi.with-code-samples.yml` and
    `openapi.with-transforms.yml`.
- **Per-provider guides.** Stainless had dedicated guides for ReadMe, Mintlify, GitBook and Bump.sh [DI].
- **Overrides.** Hand-written snippets in `x-stainless-snippets` and `x-stainless-examples` replace the
  generated ones ([OpenAPI extensions](openapi-extensions.md)).

### What disappears with the wind-down

- **Hosting.** `*.stldocs.app` hosting and the Stainless-run build and deploy pipeline [SC].
- **The Stainless API behind SDKJSON.** Stainlex generates SDKJSON locally instead.
- **Stainless-hosted search and docs APIs.** This includes the docs API behind the MCP docs-search tool
  ([MCP](targets/mcp.md)).

### Open items (UNCONFIRMED)

- The SDKJSON file format. No public schema was found.
- The `llms.txt` support mentioned above.
- Password-protected docs and their plan tier.
- How the AI chat backend contract was versioned.

<!-- source: 03-stainless-reference/editions.md -->

## Editions

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records Stainless's edition mechanism, which let users opt in to
breaking changes one dated step at a time, and what every documented edition changed.

Stainlex's implementation is [F3](../02-spec/f03-editions.md), following principle
[P9](../01-principles/principles.md).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |
| [TS] | https://www.stainless.com/docs/sdks/typescript/ |
| [PY] | https://www.stainless.com/docs/sdks/python/ |
| [GO] | https://www.stainless.com/docs/sdks/go/ |
| [PIN] | https://www.stainless.com/docs/enterprise/pin-sdk-versions/ |

### The mechanism

- **Purpose.** An edition is a dated opt-in to changes that break backward compatibility, such as a new
  default or a renamed property. Each edition includes every change up to its date [E].
- **Two kinds.**
  - The **top-level** `edition` (for example `2026-01-30`) covers config and cross-language behaviour.
  - A **language edition** sits inside a target (for example `targets.typescript.edition:
    typescript.2025-10-10`) and covers that target writer only [E].
- **Default is the oldest.** When an `edition` is missing, Stainless uses the oldest available edition, at the
  top level and in every target alike [E].
- **No cascade.** A top-level edition does not flow down into targets. A target without its own `edition`
  gets the oldest language edition [E].
- **Independent adoption.** The top-level and language editions need not match, and targets need not match
  each other, so they can be adopted one language at a time. Stainless sometimes released language editions
  with no top-level counterpart [E].
- **Per-setting opt-outs.** Each breaking default can be switched back off individually (listed below).
- **Unknown values are rejected.** An unknown value raises `Config/UnknownEdition`, an Error
  ([diagnostics](diagnostics-catalogue.md)).
- **Not the same as pinning.** Generator pinning is a separate, Enterprise-only Studio setting that freezes
  the generator version itself [PIN] ([pricing](pricing-and-tiers.md)).

### Top-level editions

| Edition | What changed | Opt-out | Source |
|---|---|---|---|
| `2025-10-08` | The first edition, describing the original behaviour. Used whenever `edition` is absent. | — | [E] |
| `2025-10-10` | A placeholder with no functional change. Stainless made it the default for **new** projects. | — | [E] |
| `2026-01-30` | Per-endpoint security on by default. The SDK sends only the auth schemes allowed by the operation's own `security`, not every configured credential. | `settings.per_endpoint_security: false` | [E] |
| `2026-02-23` | Union variants take their name from the schema `title` before its `#/components/schemas` name. Variants that are models, or that set `x-stainless-variantName`, are unaffected. | `prefer_title_over_refnames: false` (top-level key) | [E] |
| `2026-05-06` | Turns on the V2 OpenAPI normaliser. It fixes V1 bugs: changed meaning, inconsistent simplification, duplicated types caused by inlining, dropped intersection members, orphaned diagnostic locations, and generic metadata winning over specific. It can produce breaking changes. | `settings.normalizer: v1` | [E], [S] |

**Order of variant naming from `2026-02-23`** [E]:

1. model name
2. `x-stainless-variantName`
3. `title`
4. `#/components/schemas` name
5. a generic `UnionVariantN`

Before this edition, steps 3 and 4 were the other way round.

**Discrepancy:** the `edition` enum in [R] stops at `2026-02-23`. The value `2026-05-06` appears only in [E]
and the schema [S].

### Language editions

| Edition | What changed | Opt-out / related key | Source |
|---|---|---|---|
| `typescript.2025-10-08` | Initial TypeScript edition and the default. | — | [TS] |
| `typescript.2025-10-10` | Build package manager changes from yarn to pnpm. | `targets.typescript.options.package_manager` | [TS], [S] |
| `node.2025-10-08` | Only edition of the deprecated `node` target. | — | [R] |
| `python.2025-10-08` | Initial Python edition. | — | [PY] |
| `python.2025-11-20` | Default package manager changes from Rye to uv. uv is a prerequisite for PyPI OIDC publishing. | `targets.python.options.use_uv` | [PY], [R] |
| `go.2025-10-08` | Initial Go edition. It is the only one the Go page describes. | — | [GO] |
| `go.2026-2-3` | Listed in the [R] enum (the date is written this way in the source). Changes UNCONFIRMED. | — | [R] |
| `go.2026-03-10` | Listed in the [R] enum. Changes UNCONFIRMED. | — | [R] |
| `go.2026-04-15` | Makes `nullable_map_items` default to true, so pointers are used for nullable map and array items. Any other changes are UNCONFIRMED. | `targets.go.options.nullable_map_items` | [R] |
| `java.2025-10-08`, `kotlin.2025-10-08`, `ruby.2025-10-08`, `php.2025-10-08`, `csharp.2025-10-08` | The initial, and only, edition for each language. | — | [R] |
| `terraform.2025-10-08`, `cli.2025-10-08`, `openapi.2025-10-08` | The initial, and only, edition for each target. | — | [R] |
| `sql.2025-12-08` | The initial, and only, SQL edition. | — | [R] |

The MCP server has no editions of its own: it follows the TypeScript target's edition. See
[MCP](targets/mcp.md).

### What stainlex keeps

- **Same edition strings, same defaults.** A `stainless.yml` that names an edition gets that edition's
  behaviour. One that names none gets the oldest behaviour ([P9](../01-principles/principles.md)).
- **Opt-outs read the same way.** Every opt-out key listed above is honoured. Generator pinning is free in
  stainlex ([P10](../01-principles/principles.md)).

### Open items (UNCONFIRMED)

- **Go editions.** What `go.2026-2-3` and `go.2026-03-10` change, and the full content of `go.2026-04-15`. No
  Stainless page or changelog entry describes them.
- **Go V3.** The config reference mentions a "Go V3" generator in passing ([config reference](config-reference-targets.md)).
  Nothing else documents it.
- **`settings.normalizer`.** Whether it accepts values other than `v1` (for example `v2` on an older edition).
- **Later editions.** Whether Stainless shipped any further editions after the 2026-05-18 wind-down.

<!-- source: 03-stainless-reference/openapi-extensions.md -->

## OpenAPI extensions — the `x-stainless-*` catalogue

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. Stainless also read vendor extensions placed directly in the OpenAPI spec.
This page lists every one that was documented: where it goes, the shape of its value, what it does, and which
stainlex feature honours it.

The umbrella feature is [F8](../02-spec/f08-openapi-extensions.md). The Owner column names the feature that
implements each individual behaviour.

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [X] | https://www.stainless.com/docs/openapi/extensions/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [TF] | https://www.stainless.com/docs/terraform/ |
| [DI] | https://www.stainless.com/docs/docs-integrations/ |

### Background

- **Extensions and config can be combined.** Many extensions have a config equivalent, and the two can be
  used together [X].
- **Some exist only as extensions.** A few have no config equivalent at all.
- **They can be added without editing the spec.** Use `openapi.transforms` with a `merge` command
  ([config reference](config-reference-readme-openapi-settings.md)).
- **Precedence when both are set.** A method already configured in `stainless.yml` makes Stainless ignore the
  annotation and raise `Method/XStainlessAlreadyConfigured` [D].

---

### Operation extensions (on Operation Objects)

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-method` | operation | dotted string `resource.sub.method` (prefix `$client.` for client-level), or an object with `path` plus any Method config key | Names the resource and method for the operation, as if it were declared under `resources`. Diagnostics for invalid or duplicate use: `Method/XStainlessInvalid`, `Method/XStainlessInvalidSyntax`, `Method/XStainlessDuplicate`. [X] | [F6](../02-spec/f06-resources-and-methods.md) |
| `x-stainless-snippets` | operation | map of language → code string | Hand-written snippets that replace the generated examples in API docs. It is also the output format of `openapi.code_samples: stainless` [DI]. [X] | [F36](../02-spec/f36-code-samples.md) |
| `x-stainless-deprecation-message` | operation or schema with `deprecated: true` | string | Deprecation text used in docs and language annotations such as Java `@Deprecated`. Without `deprecated: true` it raises `Schema/DeprecationMessageWithoutDeprecation` [D]. [X] | [F6](../02-spec/f06-resources-and-methods.md) |
| `x-stainless-examples` | operation | object or array: title, per-language request code, response | Custom examples shown in the generated API docs. [X] | [F45](../02-spec/f45-docs-site.md) |

### Schema extensions (on Schema Objects)

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-model` | schema | dotted `resource.model` (`$shared.` allowed), or an object with `path` plus any Model config key | Declares the schema as a named model, so it is not inlined everywhere it is used. Invalid syntax raises `Model/XStainlessInvalid` or `Model/XStainlessInvalidSyntax`. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-skip` | schema (also property or parameter schemas, via transforms) | `true` or a list of languages | Leaves the schema out of every SDK, or out of the listed languages only. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-model-skip` | schema | `true` or a list of languages | Stops the schema becoming a named model while keeping it as an inline type. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-model-only` | schema | list of languages | Generates the named model only in the listed languages. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-override-schema` | schema | a Schema Object | Swaps in a different schema at generation time, for example one that the mock server cannot handle. [X] | [F8](../02-spec/f08-openapi-extensions.md) |
| `x-stainless-param` | top-level request-body schema, or parameter | `false` or a name string | `false` stops a named params type being generated; a string renames that type. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-empty-object` | schema or parameter | boolean | Marks an object with no properties and `additionalProperties: false` as a deliberately empty object rather than an unknown type. [X] | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `x-stainless-any` | schema | `true` | Confirms that a `{}` schema really means "any JSON value", which silences the diagnostic. [X] | [F7](../02-spec/f07-models-and-naming.md) |

### Naming and enums

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-naming` | schema or property | map language → map of name category (such as `type_name` or `method_argument`) → name | Overrides generated names per language and per usage. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-variantName` | a variant inside `oneOf`/`anyOf` | string | Names a union variant explicitly. Only a model name ranks above it in variant naming [E]. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-renameMap` | enum schema | map new name → original value | Gives enum members usable identifiers, for example for numeric values. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-const` | single-value enum | boolean | Promises the enum will never grow. SDKs may then fill the value in automatically. If the enum has more than one member, `Schema/ConstEnumHasMultipleMembers` is raised. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-nominal` | enum schema | boolean (alias by default) | Makes the enum a distinct type instead of an alias. Go only. [X] | [F23](../02-spec/f23-go.md) |
| `x-stainless-enum-deprecations` | enum schema | array parallel to `enum`: `false`, `true` or a message | Deprecates individual enum members. [X] | [F7](../02-spec/f07-models-and-naming.md) |

### Pagination

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-pagination-property` | properties inside `pagination[].request` and `pagination[].response` in the config, not in the spec itself | `{purpose, from_header?, is_top_level_array?, required?}` | Gives a field its role in a page scheme. All 17 purposes are listed in the [client and runtime reference](config-reference-client-and-runtime.md). [X][R] | [F13](../02-spec/f13-pagination.md) |

### Request behaviour

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-useDefault` | parameter or schema | boolean | Sends the schema `default` when the caller omits the value. Works on top-level params only. By default, the SDK never sends defaults. [X] | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `x-stainless-soft-required` | parameter only | boolean | Makes the parameter required in the method signature without enforcing it on the wire. [X] | [F6](../02-spec/f06-resources-and-methods.md) |

### Authentication

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-auth` | security scheme, in the spec's `components.securitySchemes` or the config's `security_schemes` | `{scheme_keyword?, disable_base64?}` | `scheme_keyword` replaces the `Authorization` prefix, for example `Token` instead of `Bearer`. `disable_base64` (basic auth only) sends the credentials unencoded. Documented in [R] and [C], not on [X]. | [F11](../02-spec/f11-authentication.md) |

### Language-specific

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-typescript-use-array-suffix` | schema | `true` | Gives the type an `Item` suffix wherever the schema appears as an array element. It exists only so older SDKs keep their names. [X] | [F21](../02-spec/f21-typescript.md) |
| `x-stainless-go-rename-response-model` | schema | `true` | Advised by the `Go/AddedParamsSuffix` diagnostic. It keeps a param-only model's previous Go name after the model starts appearing in responses. Documented only in [D]; its exact semantics are UNCONFIRMED. | [F23](../02-spec/f23-go.md) |

### Terraform extensions

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-terraform-configurability` | property schema | `required`, `optional`, `computed` or `computed_optional` | Overrides the inferred configurability of the attribute. Useful when the API fills in a value whose default the spec does not state. [X][TF] | [F29](../02-spec/f29-terraform.md) |
| `x-stainless-collection-type` | array property | `list` (default) or `set` | Chooses a Terraform list or set attribute. [X] | [F29](../02-spec/f29-terraform.md) |
| `x-stainless-terraform-always-send` | computed or computed-optional property | boolean | Always includes the attribute in update requests, taking the value from state when the user has not set it. [X] | [F29](../02-spec/f29-terraform.md) |

### Media type extensions

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-only` | Media Type Object, for example under `requestBody.content.multipart/form-data` | list of languages | Uses this media type only when generating the listed languages. [X] | [F8](../02-spec/f08-openapi-extensions.md) |

### Where each extension may be placed

| Extension | On schemas | On parameters |
|---|---|---|
| useDefault | yes | yes |
| empty-object | yes | yes |
| soft-required | no | yes |
| param | yes | yes |

Source: [X].

---

### Related, but not `x-stainless-*`

- **Docs-tool extensions.** `x-codeSamples` and `x-readme.samples-languages` are written into the output spec
  by `openapi.code_samples` for third-party docs tools [DI]. See [docs platform](docs-platform.md).

### Gaps (UNCONFIRMED)

- **Webhooks.** The extensions page has a "Webhooks" heading with nothing under it [X]. No webhook extension
  is documented.
- **`x-stainless-snippets` languages.** The example on [X] uses `node`. Whether other target names are
  accepted as keys is UNCONFIRMED.
- **Precedence.** When both are present, the precedence between `x-stainless-naming` and `custom_casings`
  is UNCONFIRMED.
- **Count.** 28 extensions are documented in all:
  - 26 on [X];
  - `x-stainless-auth`, from [R] and [C];
  - `x-stainless-go-rename-response-model`, from [D].

<!-- source: 03-stainless-reference/overview.md -->

## Stainless — product overview

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page describes Stainless as a product: what went in, what came out,
which parts were hosted, who used it, and where the wind-down stands. The rest of this folder documents each
part in detail ([index](index.md)).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [HOME] | https://www.stainless.com/docs/ |
| [L] | https://www.stainless.com/docs/llms.txt |
| [QS] | https://www.stainless.com/docs/quickstart-studio/ |
| [PUB] | https://www.stainless.com/docs/sdks/publish/ |
| [BLOG] | https://www.stainless.com/blog/stainless-is-joining-anthropic |
| [PR] | https://www.stainless.com/pricing |
| [SC] | https://scalar.com/resources/stainless-wind-down (a competitor's account) |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |

### What Stainless was

Stainless was a hosted generator. From an OpenAPI spec, it produced SDKs in many languages, plus a docs site,
a CLI, an MCP server and more [HOME]. It was founded in early 2022 [BLOG].

Its pitch was SDKs that read as hand-written: idiomatic in each language, light on dependencies, and kept in
step with the API on every spec change.

### Inputs

| Input | What it carries | Reference |
|---|---|---|
| OpenAPI spec (3.0 or 3.1) | Endpoints, schemas, security. Swagger 2 must be converted first | [OpenAPI extensions](openapi-extensions.md) |
| `stainless.yml` | SDK structure (resources, methods, models), client options, pagination, streaming, README examples, targets, publishing, transforms, editions | [Config reference](config-reference.md) |
| `x-stainless-*` extensions in the spec | Per-operation and per-schema hints | [OpenAPI extensions](openapi-extensions.md) |
| Custom code | Hand-written commits on the SDK's integrated branch | [Repo and release](repo-and-release.md) |

The machine schema for `stainless.yml` was served at `app.stainless.com/config.schema.json`. That URL now
returns HTTP 522. A Wayback capture dated 2026-05-17 survives [S]. It requires `organization`,
`environments`, `resources` and `readme`.

### Outputs

| Output | Target | Stainless maturity | Page |
|---|---|---|---|
| TypeScript SDK | `typescript` (formerly `node`) | GA | [TypeScript](targets/typescript.md) |
| Python SDK | `python` | GA | [Python](targets/python.md) |
| Go SDK | `go` | GA | [Go](targets/go.md) |
| Java and Kotlin SDKs | `java`, `kotlin` | GA (2025-03) | [Java](targets/java.md), [Kotlin](targets/kotlin.md) |
| Ruby SDK | `ruby` | GA (2025-05) | [Ruby](targets/ruby.md) |
| PHP SDK | `php` | GA (2026-01) | [PHP](targets/php.md) |
| C# SDK | `csharp` | GA (2026-01) | [C#](targets/csharp.md) |
| Terraform provider | `terraform` | GA per changelog; the docs banner still said "experimental" | [Terraform](targets/terraform.md) |
| CLI | `cli` | GA (2026-01) | [CLI](targets/cli.md) |
| MCP server | `typescript.options.mcp_server` | Experimental | [MCP](targets/mcp.md) |
| Decorated OpenAPI repo | `openapi` | — | [OpenAPI](targets/openapi.md) |
| PostgreSQL extension | `sql` | Experimental | [SQL](targets/sql.md) |
| Docs site and API reference | Docs Platform | Public beta | [Docs platform](docs-platform.md) |
| Code samples in the spec | `openapi.code_samples` | — | [Docs platform](docs-platform.md) |

**Around each SDK.** Stainless also generated:
- a README and `api.md`;
- tests that run against a mock server;
- a changelog and release PRs;
- CI and publish workflows ([repo and release](repo-and-release.md)).

**Shared runtime behaviour.** Every SDK behaved the same way on retries, timeouts, pagination, streaming,
errors and similar concerns ([SDK runtime features](sdk-runtime-features.md)).

### Hosted pieces

Stainlex must replace each of these locally, or drop it ([P8](../01-principles/principles.md)).

| Hosted piece | What it did | Reference |
|---|---|---|
| Generator service | All generation ran on Stainless servers, triggered from the Studio, the `stl` CLI, the GitHub Action or spec polling | [Platform workflow](platform-workflow.md) |
| Studio | Web editor for the spec and config, with SDK preview, builds, diagnostics, branches and AI commit messages | [Platform workflow](platform-workflow.md) |
| Config repo and staging repos | Stainless-owned git repos, in the `stainless-sdks` org | [Repo and release](repo-and-release.md) |
| Stainless GitHub App (`stainless-app[bot]`) | Pushed code to production repos, opened release and conflict PRs, OIDC for the Action | [Repo and release](repo-and-release.md) |
| Preview package hosting | `pkg.stainless.com` tarballs and staging Maven repos | [Repo and release](repo-and-release.md) |
| Docs hosting | `*.stldocs.app` on Cloudflare, plus the SDKJSON and search APIs | [Docs platform](docs-platform.md) |
| MCP hosting and docs API | `*.stlmcp.com` (deprecated), and the docs-search API behind the MCP docs tool | [MCP](targets/mcp.md) |
| Stainless API | Projects, branches, configs (including `guess`), builds (including `compare`), diagnostics, target outputs, orgs, user [L] | [Platform workflow](platform-workflow.md) |
| Accounts | Organisations, seats, SSO, member sync, billing | [Pricing and tiers](pricing-and-tiers.md) |

### Notable customers

**Named on the Stainless site** [PR][BLOG]:
- Cloudflare
- Letta
- Lithic
- Modern Treasury
- MUX
- OpenAI
- Replicate
- Turbopuffer
- Weights & Biases

**Anthropic** is described as one of Stainless's oldest and closest partners [BLOG].

**Repos used as evidence.** The research for this wiki read generated SDK repos from OpenAI, Anthropic,
Lithic, Courier, Dodo Payments, Arcade and Gitpod ([raw 02](../99-method/raw/02-sdk-runtime-and-targets.md)).

**Reach.** Stainless estimated that about a quarter of professional developers had used an SDK or docs site
it generated [BLOG].

### Wind-down status (as of 2026-10-28)

- **Announcement.** On **2026-05-18**, Stainless announced it was joining Anthropic [BLOG].
- **Products affected.** All hosted products are being wound down, the SDK generator and the Docs Platform
  included [BLOG][SC].
- **Effective immediately.** New signups, projects and SDKs stopped on that day [BLOG].
- **Ownership.** Customers own the SDKs generated so far and may change them freely [BLOG].
- **Transition page.** Transition help is at `app.stainless.com/transition`, which returned HTTP 522 on
  2026-10-28 [BLOG].
- **No shutdown date.** None has been published for existing projects. Nothing has been announced about
  open-sourcing the generator [BLOG].
- **Docs-site customers** must fork their Astro repo out of `stainless-sdks` and take over CI, hosting and
  the domain [SC].
- **The core migration risk.** Regenerating from OpenAPI alone changes an SDK's public surface. Naming,
  namespaces and pagination decisions live in `stainless.yml`, not in the spec [SC]. This is why stainlex
  reads `stainless.yml` natively ([why now](../00-orientation/why-now.md),
  [F46](../02-spec/f46-stainless-migration.md)).

Full notes: [raw 04](../99-method/raw/04-wind-down-and-prior-art.md) and
[raw 07](../99-method/raw/07-reference-research.md).

<!-- source: 03-stainless-reference/platform-workflow.md -->

## Platform workflow

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page describes the hosted tooling around Stainless's generator:

- the Studio and the `stl` CLI
- the workspace file and the language server
- config branches, preview builds and the GitHub Action
- AI commit messages, config guessing and spec polling

All of it depended on Stainless's hosted service. Stainlex rebuilds each piece to run locally
([P8](../01-principles/principles.md)).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [QS] | https://www.stainless.com/docs/quickstart-studio/ |
| [QC] | https://www.stainless.com/docs/quickstart-cli/ |
| [W] | https://www.stainless.com/docs/reference/workspace/ |
| [LS] | https://www.stainless.com/docs/tools/stainless-language-server/ |
| [B] | https://www.stainless.com/docs/sdks/test/branches/ |
| [PB] | https://www.stainless.com/docs/sdks/test/preview-builds/ |
| [AI] | https://www.stainless.com/docs/sdks/test/ai-commit-messages/ |
| [AB] | https://www.stainless.com/docs/sdks/publish/automate-builds/ |
| [GM] | https://www.stainless.com/docs/tools/github-member-sync/ |
| [L] | https://www.stainless.com/docs/llms.txt (also the API reference index) |
| [A] | https://github.com/stainless-api/upload-openapi-spec-action, as summarised in [raw 03](../99-method/raw/03-platform-and-workflow.md) |
| [CLI] | https://github.com/stainless-api/stainless-api-cli |

---

### Studio

The Studio was Stainless's web editor. Stainlex's equivalent is the self-hosted Studio,
[F43](../02-spec/f43-studio.md).

**Layout.** The Studio has three panes [QS]:
- an SDK preview showing structure, snippets and types;
- an editor for both the OpenAPI spec and `stainless.yml`;
- builds and diagnostics.

**Saving and building.**
- Nothing is saved automatically. "Save & build" (or Cmd+S) saves the changes and starts a build.
- The Studio warns before you leave with unsaved changes [B].
- One build does three things [QS]:
  - pushes to the **config repo**;
  - pushes to the **staging repo**;
  - pushes to the **production repo**, if one is linked.

**Diagnostics.**
- The generator always produces output.
- Clicking a diagnostic opens its details and a suggested fix [QS].
- Codes and severities are listed in the [diagnostics catalogue](diagnostics-catalogue.md).

**What the preview does not show.** Custom code ([repo and release](repo-and-release.md)).

**Settings tab.** Holds per-SDK generator version pinning, an Enterprise feature
([pricing](pricing-and-tiers.md)).

### Config branches

Config branches are covered by [F40](../02-spec/f40-preview-builds-and-ci.md).

**Creating and saving** [B]:
- Create a branch from any source branch, or by typing a new name. A branch typed by name is created from
  `main`.
- Branch status is one of: up to date, unsaved changes, or N builds ahead of `main`.
- The Studio does not show when a branch is behind `main`.

**Sharing and installing** [B]:
- A build of the branch can be downloaded. The build log also gives an install command pointing at a
  `pkg.stainless.com` tarball, which is useful for early-access programmes.
- "Copy branch URL" shares the branch with collaborators.

**Rebase and reset.**
- A branch can be rebased on `main` or reset to it.
- If a rebase conflicts, you clone the config repo and resolve it by hand [B].

**Merge to main.**
- Squash-merges the branch with a Conventional Commit message. The message drives the version bump.
- Merges that do not change the SDK get a placeholder commit message.
- The branch is deleted after the merge [B].

**Custom code on branches.**
- Custom code layers as `codegen/<b>`, then `integrated/<b>`, then `<b>`.
- On merge, branch custom code is copied to the parent branch and conflict resolutions are replayed
  ([repo and release](repo-and-release.md)).

### Preview builds and the GitHub Action

**Requirements.** Preview builds need the spec in a GitHub or GitLab repo, changed through pull or merge
requests [PB].

**Authentication.** Either of [PB]:
- the Stainless GitHub App, over OIDC (`id-token: write`);
- a `STAINLESS_API_KEY` secret. This is required on GitLab.

**Workflow.** The Action is `stainless-api/upload-openapi-spec-action` [A], run from
`.github/workflows/stainless.yml` [PB]. On a PR:
- the head builds on Stainless branch `preview/<head ref>`;
- the base builds on `preview/base/<head ref>`;
- a comment is posted on the PR.

**The PR comment shows** [PB][A]:
- per-target status;
- Studio and code links;
- install instructions;
- SDK diffs (this claim comes from a blog post);
- editable commit messages.

**Release builds.** Release builds reuse the latest preview builds [PB].

| Subaction | Purpose [A] |
|---|---|
| `build` | Build on push. Inputs: `branch` (default `main`), `merge_branch`, `base_revision`/`base_branch`, `guess_config`, `config_path`, `commit_message`, `fail_on`, `documented_spec_path` |
| `preview` | Build a PR's head and base on `preview/…` branches and comment on the PR. Supports `multiple_commit_messages` |
| `merge` | Build from the merged `preview/<ref>` after the PR merges |
| `checkout-pr-ref` | Check out the base or head commit (not available on GitLab) |
| `prepare/combine` | Merge several specs into one |
| `prepare/swagger` | Convert Swagger 2 to OpenAPI 3 |

**Outputs.**
- `outcomes` and `base_outcomes`: JSON keyed by language, each entry with an install URL.
- `documented_spec_path` [A].

**`fail_on`.** One of `never`, `note`, `warning`, `error` or `fatal`. Defaults to `error` [A].

### Other ways to trigger builds

- **Push-based.** A workflow (`stainless-push.yml`) builds on every push to `main`. It needs
  `STAINLESS_PROJECT` and the spec path; the config path is optional, for keeping the config in your own
  repo [AB].
- **Polling.** Stainless fetches a stable spec URL every hour. This is set up in the dashboard under Release,
  then OpenAPI spec sync [AB].
- **Third-party.** A community Dagger module uploads the spec and config [L].

### The `stl` CLI

The CLI was generated by Stainless itself, in Go. The docs label it experimental and warn against using it in
automated scripts [QC]. Stainlex's replacement is the `stainlex` CLI, [F42](../02-spec/f42-stainlex-cli.md).

**Install.** Either of:
- `brew install stainless-api/tap/stl`
- `go install …/stainless-api-cli/cmd/stl@latest` [QC][LS]

| Command | What it does [QC][raw 03] |
|---|---|
| `stl auth login` / `status` | Sign in (SSO also works) and show status |
| `stl init` | Wizard that creates or links a project and writes the workspace file |
| `stl workspace init --project` | Set up a workspace |
| `stl preview [--watch]` | Build from local files and show a TUI with progress, diagnostics and links |
| `stl builds create` | Start a build. Flags: `--branch`, `--project`, `--revision`, `--commit-message`, `--target-commit-messages`, `--enable-ai-commit-messages` |
| `stl skills` | Install an agent skill into `.claude/` or `.agents/` (changelog, 2026-03-17) |

**Global flags.**
- `--api-key` (or `STAINLESS_API_KEY`)
- `--format`, `--transform` (GJSON), `--base-url`, `--debug`

**Resource commands.** Commands mirroring the Stainless API resources are likely (UNCONFIRMED) [L]:
- `projects`, plus `branches` (create, retrieve, list, delete, rebase, reset)
- `configs` (retrieve, guess)
- `builds` (list, create, retrieve, compare), plus build diagnostics and target-output download
- `orgs`, `user`
- a project-level `generate_commit_message`

### Workspace file

The workspace file applies to the CLI and the language server. File locations [W]:
- `.stainless/workspace.json` (recommended)
- `stainless-workspace.json` (legacy)

| Key | Meaning [W] |
|---|---|
| `project` | Stainless project name |
| `openapi_spec` | Path to the spec (JSON or YAML), relative to the workspace file |
| `stainless_config` | Path to `stainless.yml` |
| `targets.<name>.output_path` | Where each target's SDK is written |

**Discovery.**
- Tools walk up the directory tree to find the file.
- With no file, they fall back to `openapi.yml`/`openapi.json` plus a `*.stainless.yml` in the current
  directory [W].
- `stl init` lays the files out under `.stainless/` [QC].

### Language server

Stainlex's equivalent is [F44](../02-spec/f44-language-server.md).

**What it brings.** The Studio's IntelliSense to local editors [LS][raw 03]:
- diagnostics;
- completion;
- go-to-definition and find-references between config and spec;
- quick fixes and "ignore";
- code lenses;
- a live view of the transformed spec.

**Editors** [LS]:
- VS Code, from the marketplace;
- Cursor, through Open VSX;
- Neovim, through the npm package `@stainless-api/stainless-language-server --stdio`, rooted at
  `.stainless/workspace.json`;
- Zed, through an extension that was never published.

**Correction to raw 03.** The npm package is scoped. The unscoped `stainless-language-server` package does not
exist on npm.

**Activation.** It activates when a workspace file exists, and it needs the `stl` CLI [LS].

### AI helpers on the platform

**AI commit messages** [AI]:
- Generated in Conventional Commit form, for example `feat(api): …`.
- With the feature off, the message falls back to `feat(api): api update`.
- Switched on by an organisation-level setting.
- Used in three places:
  - Studio branch builds, pre-filled in the merge dialog;
  - preview builds, where the message can be edited in the PR comment;
  - the CLI, through `--enable-ai-commit-messages`, which cannot preview or edit the message.
- The docs page writes `str builds create`, a typo for `stl`.

**Config guess.** On the first build, an LLM drafts `stainless.yml` from the spec. It is exposed as the API's
`configs.guess` and as the Action's `guess_config` input [L][A]. The spec's `info.contact` and `servers` feed
the guess and are not read again afterwards (config reference example). Stainlex's equivalent is
[F9](../02-spec/f09-config-bootstrap.md).

### Organisation management

- **GitHub member sync.** Full-org sync is a paid feature. Members gain access within about a minute, and
  manual invites are then turned off [GM].
- **Enterprise-only.** Team-to-role mapping, SSO through WorkOS, and SCIM (still in development)
  ([pricing](pricing-and-tiers.md)).

### Open items (UNCONFIRMED)

- The full `stl` resource-command list and its flags.
- Whether the Studio UI exposed the Builds `compare` endpoint.
- The complete list of Action inputs: they were read from the README summary, not `action.yml`.

<!-- source: 03-stainless-reference/pricing-and-tiers.md -->

## Pricing and tiers

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records which Stainless capabilities were free, which were
paid, and which were Enterprise-only. Every one of them is free in stainlex ([P10](../01-principles/principles.md)).

**The pricing is now moot.** Stainless stopped new signups on 2026-05-18 ([overview](overview.md)).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [PR] | https://www.stainless.com/pricing. Only the Free column renders in the static HTML; paid prices load through JavaScript. |
| [ENT] | https://www.stainless.com/docs/enterprise/ and its 13 sub-pages |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [ST] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [WH] | https://www.stainless.com/docs/sdks/configure/webhooks/ |
| [T] | https://www.stainless.com/docs/sdks/test/generated-tests/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [GM] | https://www.stainless.com/docs/tools/github-member-sync/ |
| [MR] | https://www.stainless.com/docs/mcp/remote/ |
| [WEB] | A web-search summary of the live pricing page, plus third-party listings (Fern, G2, toolradar and others). Weak evidence. |

### Plans

**Plan names.** The pricing page lists **Free**, **Starter**, **Pro** and **Enterprise** [PR]. Its FAQ also
mentions a **Business** plan, which may be an older name [PR].

**What counts as a generator.** A single SDK, docs site or MCP server [PR].

**How SDKs are counted.** Only SDKs published to the customer's own GitHub org count. Iterating in staging
is free [PR].

| Plan | Price | Confirmed limits |
|---|---|---|
| Free | $0 [PR] | Up to 5 generators. 5 seats. At most 25 endpoints. 100 CI preview builds a month, capped at 25 a day. Custom code in "limited files only". Email support. Standard terms [PR]. |
| Starter | **UNCONFIRMED:** $79 per generator per month [WEB]. Older third-party figures: $250 per SDK, or about $99 | Free for qualifying non-commercial open-source projects [PR]. Endpoint overage is billed per SDK per endpoint [WEB]. |
| Pro | **UNCONFIRMED:** $499 per generator per month [WEB]. One third-party figure: about $800 | — |
| Business | UNCONFIRMED | Pay by purchase order or invoice. SOC2 report available on request [PR, FAQ]. |
| Enterprise | Custom | Everything under [ENT]. |

**Billing and cancellation** [PR].
- Billing is monthly or annual, by card or ACH.
- On cancellation the customer keeps the SDK code, which is Apache-2.0, but receives no further updates.
- On-premise deployment of the generator was not offered.

### Capability by tier

In the tier column, "Paid" means the docs say "a paid feature" without naming the tier.

| Capability | Stainless tier | Evidence | stainlex: free (P10) |
|---|---|---|---|
| SDK generation, all GA languages | Free (within the limits above) | [PR] | ✔ free (P10) |
| More than 25 endpoints, more than 5 generators, more seats | Paid | [PR] | ✔ free (P10) |
| Preview builds beyond 100 a month or 25 a day | Paid | [PR] | ✔ free (P10): runs in your own CI |
| Private SDKs | Early access, free while in early access | [PR] | ✔ free (P10) |
| Custom code beyond "limited files" | Paid | [PR] | ✔ free (P10) |
| Removing "powered by Stainless" (`readme.include_stainless_attribution: false`) | Paid | [R][PR] | ✔ free (P10) |
| OAuth 2.0 (client credentials, plus authorization-code guidance) | Paid | [C] | ✔ free (P10) |
| Webhook unwrap and verification | Paid | [WH] | ✔ free (P10) |
| SSE streaming | Paid | [ST] | ✔ free (P10) |
| "Webhooks, streaming, and async" row on the pricing page | Plan-dependent; tier UNCONFIRMED | [PR] | ✔ free (P10) |
| Mock-server endpoint tests | Paid | [T] | ✔ free (P10) |
| GitHub member sync (full org) | Paid | [GM] | ✔ free (P10): not applicable, no hosted org |
| Hosted remote MCP (`*.stlmcp.com`) | Paid, since deprecated | [MR] | ✔ free (P10): self-hosted |
| Docs features: custom domain, AI Markdown, custom JS/CSS, component library, Git source of truth, AI chat, password-protected docs | Plan-dependent; tier per feature UNCONFIRMED | [PR] | ✔ free (P10) |
| Breaking-change detection (`codeflow.detect_breaking_changes`) | Enterprise | [ENT][R] | ✔ free (P10) |
| Generator version pinning | Enterprise | [ENT] | ✔ free (P10) |
| Code owners (`codeflow.code_owners`) | Enterprise | [ENT] | ✔ free (P10) |
| AI helpers (stream accumulators, structured output, tool-call helpers) | Enterprise | [ENT] | ✔ free (P10): scope set by [F21](../02-spec/f21-typescript.md) and the other target features |
| Advanced release management (commit messages, annotated release PRs, publish on approval) | Enterprise | [ENT] | ✔ free (P10): automation only, no managed service |
| GitHub team sync, SSO (WorkOS), SCIM (in development), audit logs | Enterprise | [ENT] | ✔ free (P10): not applicable, no hosted accounts |
| Issue triage, account manager and SLAs, premium support, white-glove onboarding, migration support | Enterprise services | [ENT] | ✔ free (P10): community support only, no paid services |

### Notes

- **Why tiering mattered.** It shaped which configs customers actually wrote. For example, only paid
  customers could set `include_stainless_attribution: false` or use `webhook_unwrap`. Stainlex must still
  accept all of these keys ([P1](../01-principles/principles.md)).
- **Exact Starter and Pro prices are still UNCONFIRMED.** The static page does not render them. Wayback
  copies of `/pricing` from before 2026-05-18 may resolve this.

<!-- source: 03-stainless-reference/repo-and-release.md -->

## Repos and releases

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records how Stainless managed the repositories behind each SDK:

- the staging and production repos;
- the branch model;
- the custom-code merge algorithm;
- release PRs, changelogs and versioning;
- publishing to each registry.

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [PUB] | https://www.stainless.com/docs/sdks/publish/ |
| [CC] | https://www.stainless.com/docs/sdks/configure/custom-code/ |
| [B] | https://www.stainless.com/docs/sdks/test/branches/ |
| [T] | https://www.stainless.com/docs/sdks/test/generated-tests/ |
| [SEC] | https://www.stainless.com/docs/security/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [BCD] | https://www.stainless.com/docs/enterprise/breaking-change-detection/ |
| [LANG] | The per-registry sections of the docs pages /sdks/typescript, /python, /java, /kotlin, /ruby, /php, /csharp, /go, /terraform/, /cli/ and /mcp/docker/ |
| [raw 03] | [Platform and workflow notes](../99-method/raw/03-platform-and-workflow.md), including observed SDK repos |

---

### Staging and production repos

The owning features are [F37](../02-spec/f37-custom-code-preservation.md) and
[F46](../02-spec/f46-stainless-migration.md).

**Before publishing: staging repos.**
- Generated code is pushed to a **staging repo** in the Stainless-owned `stainless-sdks` GitHub org, one repo
  per language [PUB].
- The **config repo** tracks every change to the config and the spec (https://www.stainless.com/docs/quickstart-studio/).

**After publishing: production repos.**
- Code goes to a customer-owned **production repo**, one per language. It can be public or private.
- The production repo is linked through the Stainless GitHub App (`stainless-app[bot]`), set with
  `targets.*.production_repo` (`org/repo#branch`) [PUB][R].
- A Terraform provider repo must be named `terraform-provider-<name>`.
- When a production repo is linked, the custom code in the staging repo is copied into it. After that, custom
  code may be added to either repo [CC].

**Stainlex** has no staging repo. Generation writes straight into the user's repo
([P8](../01-principles/principles.md)).

### Branch model

| Branch | Lives in | Role | Source |
|---|---|---|---|
| `generated` | SDK repo | Pure generator output; never edited | [PUB][CC] |
| `next` | SDK repo | Integrated branch, holding generated plus custom code. It exists once a production repo is linked; before that, `main` plays this role | [CC] |
| `main` (or the branch from `production_repo`) | SDK repo | Release target | [PUB] |
| `release-please--*` | SDK repo | Release PR branch, based on `next` | [PUB] |
| `codegen/<b>`, `integrated/<b>`, `<b>` | SDK repo | Per config branch: generated only, then plus inherited custom code, then plus branch-only custom code. Only `<b>` is for humans | [CC] |
| `generated--merge-conflict`, `integrated--merge-conflict` | SDK repo | Created for conflict PRs | [raw 03] |
| `main`, `preview/<ref>`, `preview/base/<ref>` | Config repo | Config `main` and the PR preview branches | [raw 03] |

Branches no one may edit or force-push: `generated`, `codegen/**` and `integrated/**`. The integrated branch
must only ever be fast-forwarded [CC].

### Custom-code merge algorithm

1. **Commit.** Each codegen run commits its output to `generated`.
2. **Append.** The change is appended to the head of the integrated branch, leaving custom commits in place.
   [raw 03] describes this step as a git cherry-pick.
3. **Merge.** If the generated change touches lines a human edited, Stainless runs a **semantic three-way
   merge** (an AST-based merge) [CC].
4. **Escalate.** If that merge fails, Stainless opens a **conflict PR** (Stainless called it a "merge conflict PR"). While it is open, Stainless stops
   updating the integrated branch, and so stops updating the release PR. Merging the PR resolves the conflict
   [CC].
5. **Branch builds.** Custom code from the parent branch is included. Commits may be squashed. On merge, branch
   custom code is copied to the parent, and conflict resolutions are replayed with a rerere-style mechanism
   [CC][raw 03].

**Guidance from [CC]:**
- Prefer config over custom code.
- Put new code in new files (`src/lib`, `examples/`).
- Use Conventional Commits.
- Use `keep_files` for files that codegen would otherwise delete.

**Inspecting custom code.** All custom code is shown by `git diff generated..next` [raw 03].

**Stale release PRs.** A release PR left open for more than 60 days also pauses codegen. This was seen in a
bot note and is UNCONFIRMED as policy [raw 03].

**Stainlex** implements this algorithm in [F37](../02-spec/f37-custom-code-preservation.md).

### Release PRs, versions and changelog

The owning feature is [F38](../02-spec/f38-versioning-and-release.md).

**The release PR.**
- Every change to `next` updates a release PR against `main`, titled `release: X.Y.Z`.
- Stainless never merges it unreviewed, so the customer decides how often to release [PUB].
- Editing the PR title overrides the version, pre-release tags included.

**Versioning.**
- The first release is `0.1.0-alpha.1`.
- Bumps follow Conventional Commits:
  - `feat` → minor
  - `fix` → patch
  - breaking (`!`) → major, but only once the version is ≥ 1.0.0 [PUB]
- `docs` commits also produce a release [raw 03].

**Recommended progression** [PUB]:
1. Alpha or beta while diagnostic errors remain.
2. `0.0.x` while warnings remain. The step after alpha is usually `0.0.1`.
3. `0.x.y` while notes are unacknowledged.
4. `1.0.0` once all of the above are clean.

**Leaving alpha.** Set the version in the PR title. If there is no release PR, push an empty Conventional
Commit to `next` [PUB].

**Changelog.**
- release-please writes `CHANGELOG.md`, grouped by commit type [raw 03].
- The repo carries `release-please-config.json` and `.release-please-manifest.json` [raw 03].
- Config keys: `targets.*.publish.release.{branch, prerelease}` and the `codeflow.*` keys [R].

**Dependency security.**
- Stainless scans generator dependencies and ships fixes through the normal release PR flow.
- Customers are expected to merge release PRs regularly [SEC].

**Breaking-change detection.**
- `codeflow.detect_breaking_changes` compiles the previous release's public-API tests against the new SDK.
  Failures are reported as likely breaking changes.
- It was Enterprise-only and worked in GitHub only; Studio support was planned [R][BCD].
- Stainlex's equivalent is [F41](../02-spec/f41-breaking-change-detection.md).

### Repo artefacts

These files were observed in SDK repos. They are UNCONFIRMED as universal [raw 03][T]:

- `.stats.yml`, containing `configured_endpoints`, `openapi_spec_url`, `openapi_spec_hash` and `config_hash`
- `api.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`
- workflows: `.github/workflows/ci.yml`, `publish-<registry>.yml`, `release-doctor.yml`,
  `detect-breaking-changes.yml`
- scripts: `scripts/bootstrap`, `lint`, `test`, `mock`, `format`

The `./examples` directory belongs to the customer and is never touched by codegen [T].

### Publishing per registry

Publishing is owned by [F39](../02-spec/f39-publishing.md). Each publish runs in a GitHub workflow in the
production repo when the release PR is merged.

| Registry | Config | Credentials | Source |
|---|---|---|---|
| npm | `publish.npm: true`, or `{auth_method: oidc}` | Trusted publishing (OIDC) through `publish-npm.yml` after a first manual publish; otherwise `NPM_TOKEN` (granular tokens expire after 90 days) | [LANG] |
| JSR | `publish.jsr` | OIDC by default; `JSR_TOKEN` when `use_access_token: true` | [LANG] |
| PyPI | `publish.pypi` | OIDC (needs uv and edition `python.2025-11-20` or later), otherwise `PYPI_TOKEN`. Without OIDC, `Python/PublishingWithoutOIDC` is raised | [LANG] |
| Maven Central | `publish.maven`, `sonatype_platform` | `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_SIGNING_KEY`, `GPG_SIGNING_PASSWORD`; namespace verified by DNS TXT | [LANG] |
| Go | none | Nothing to configure: the module is served from the git tag (`v…`) through the Go proxy. The repo must be public | [LANG] |
| RubyGems | `publish.rubygems` | `GEM_HOST_API_KEY` | [LANG] |
| Packagist | `publish.packagist` | `PACKAGIST_USERNAME`, `PACKAGIST_SAFE_KEY`; public repo only | [LANG] |
| NuGet | `publish.nuget` | `NUGET_API_KEY`; optional strong naming | [LANG] |
| Terraform Registry | `publish.hashicorp_registry` | HashiCorp GitHub App; `GPG_SIGNING_KEY` and `GPG_SIGNING_PASSWORD` (RSA or DSA keys, not ECC); GoReleaser | [LANG] |
| Homebrew / GitHub Releases (CLI) | `publish.homebrew.tap_repo` | `HOMEBREW_TAP_GITHUB_TOKEN`. Optional macOS notarisation: `MACOS_SIGN_P12`, `MACOS_SIGN_PASSWORD`, `MACOS_NOTARY_KEY`, `MACOS_NOTARY_KEY_ID`, `MACOS_NOTARY_ISSUER_ID` | [LANG] |
| Docker (MCP) | `mcp_server.publish.docker` | `DOCKERHUB_TOKEN` secret and a `DOCKERHUB_USERNAME` repo variable | [LANG] |
| PGXN (SQL) | `publish.pgxn` | UNCONFIRMED | [LANG] |
| GitHub Releases (any target) | `publish.github.release_assets` | Repo token | [R] |

**Release environment.** `codeflow.release_environment`, or a per-registry `release_environment`, runs the
publish in a protected GitHub environment [R].

**Preview packages.** Hosted preview packages were Stainless-only infrastructure:
- `pkg.stainless.com` tarballs for npm and Python;
- a staging Maven repo per Java build (2026-02).

They disappear with the hosted service ([platform workflow](platform-workflow.md)).

### Open items (UNCONFIRMED)

- The default release-please changelog sections.
- The exact cherry-pick versus semantic-merge sequence.
- The 60-day pause.
- PGXN secrets.

<!-- source: 03-stainless-reference/sdk-runtime-features.md -->

## SDK runtime features

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page describes the behaviour that every Stainless-generated SDK
shared, whatever its language. Stainlex treats that behaviour as the **target contract**
([F20](../02-spec/f20-target-contract.md), [P7](../01-principles/principles.md)).

Per-language detail is on the [target pages](targets/index.md). The config keys are on
[config reference — client and runtime](config-reference-client-and-runtime.md).

**Sources.** All were retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [P] | https://www.stainless.com/docs/sdks/configure/pagination/ |
| [ST] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [WS] | https://www.stainless.com/docs/sdks/configure/websockets/ |
| [WH] | https://www.stainless.com/docs/sdks/configure/webhooks/ |
| [U] | https://www.stainless.com/docs/sdks/configure/unstable-or-undocumented-endpoints/ |
| [V] | https://www.stainless.com/docs/design/runtime-request-validation/ |
| [OR] | https://www.stainless.com/docs/openapi/requirements/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [RM] | Generated READMEs, as observed in [raw 02](../99-method/raw/02-sdk-runtime-and-targets.md): lithic-node, lithic-python, lithic-go and openai-python |

Claims sourced only from [RM] describe what particular customer SDKs did. They are not documented generator
guarantees.

---

### Summary of defaults

| Behaviour | Default | Source | Stainlex |
|---|---|---|---|
| Retries | 2 (3 attempts in total) | [C], [R] | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| Backoff | Exponential, starting at 0.5 s, capped at 8 s, with 25 % jitter | [C] | F12 |
| Retried conditions | Connection errors, 408, 409, 429, ≥500 | [C] | F12 |
| Timeout | 60 s (`PT60S`) | [C], [R] | F12 |
| Idempotency key | `stainless-retry-<uuid>` on every non-GET request, in the configured header | [C] | F12 |
| Query encoding | Nested objects as brackets, arrays as comma-separated | [R] | [F19](../02-spec/f19-serialisation-and-presence.md) |

### Authentication

- **Where it comes from.** The spec's `security` and `securitySchemes`, which can be overridden in config.
  Credentials normally come from client options that read environment variables [C].
- **Supported schemes** [C]:
  - HTTP Bearer
  - API key in a header
  - HTTP Basic, with options that take the roles `username` and `password`
  - several API keys at once, all of them sent when all are provided
  - optional auth, written as an empty `{}` security entry
  - a custom `Authorization` prefix, set with `x-stainless-auth.scheme_keyword`
- **API key in the query string.** `security_schemes.*.in: query` exists in the config schema [R]. How each
  SDK behaves with it is UNCONFIRMED.
- **OAuth 2.0 client credentials.** A paid feature. The SDK fetches the token from `tokenUrl` on the first
  request, caches it, refreshes it when it expires, and retries failures under the normal retry policy [C].
- **OAuth 2.0 authorization code.** Not generated. Users pass a Bearer token and use a third-party OAuth
  library for the flow [C].
- **Per-endpoint security.** From edition `2026-01-30`, the SDK sends only the schemes the operation allows
  ([editions](editions.md)). Owner: [F11](../02-spec/f11-authentication.md).

### Environments and client options

- **Environments.** Named base URLs. The first is the default. Users can also override the base URL, through
  a `<PREFIX>_BASE_URL` environment variable among other routes [R][RM].
- **Client options.** Each option can:
  - read an environment variable;
  - have a default value;
  - be sent as a header, query, body or path parameter;
  - fill a `{var}` in an environment URL.

  In Go, options are request options rather than constructor fields [C]. Owner:
  [F10](../02-spec/f10-client-and-environments.md).

### Retries, timeouts and idempotency

- **Disabling retries.** Users set `max_retries: 0`, or the API responds with `X-Should-Retry: false` [C].
- **Server control.** `X-Should-Retry: true` forces a retry and `false` prevents one. Any other value, or no
  header, means the default rules apply [C].
- **Retry-After.** `Retry-After` (seconds) and `Retry-After-Ms` are honoured when the value is positive and
  under one minute [C].
- **Timeouts.** A timeout raises a timeout error, and timeouts are retried [RM]. Go has no default timeout:
  it relies on `context` deadlines, with a per-attempt `WithRequestTimeout` [RM].
- **Idempotency.** The idempotency header value stays the same across retries of one call. Every SDK lets
  the caller override it [C].
- **Per-method overrides.** `default_request_options.timeout` and `max_retries` [R].
- Owner: [F12](../02-spec/f12-retries-timeouts-idempotency.md).

### Pagination

- **Page types.** `cursor`, `cursor_id` (the recommended choice), `cursor_url`, `offset` and `page_number`.
  `fake_page` also appears in the schema but is never explained [P][R].
- **Helpers.** Every SDK gets an auto-iterator that fetches the next page while looping, plus manual
  helpers: has-next-page, get-next-page and page info [P][RM].
- **Which methods are paginated.** Methods named `list_*` that match a scheme are paginated automatically;
  others opt in with `paginated:` [P].
- Owner: [F13](../02-spec/f13-pagination.md).

### Streaming (SSE and JSONL)

- **Paid at Stainless.** SSE was a paid feature [ST].
- **One endpoint, two modes.** A request parameter (`param_discriminator`, for example `stream`) switches
  the response between JSON and a stream.
  - TypeScript and PHP: an overload taking `stream: true`.
  - Python, Go and others: a separate streaming method, because the return types differ [ST].
- **Always-streaming endpoints** set `param_discriminator: null`.
- **Event handling.** Events go through the ordered `streaming.on_event` handlers: `yield`, `done` (drain
  the rest and ignore it), `error`, `break` and `continue` [ST].
- Owner: [F14](../02-spec/f14-streaming-and-websockets.md).

### WebSockets

- **Status.** Experimental, TypeScript and Python only, declared with a method of `type: websocket` [R][WS].
- **Events.** Client and server events are discriminated unions.
- **Python helpers.** Python generates helpers named from `event_name_separator`.
- **Limit.** One WebSocket method per resource.
- **Optional dependencies.** WebSocket dependencies are optional unless
  `settings.require_websocket_dependencies` is set [WS][R].
- Owner: F14.

### File uploads and binary responses

- **Declaring uploads.** Uploads come from `multipart/form-data` properties declared with
  `type: string, format: binary` [C].
- **Language helpers.** Each language accepts its usual file values [C][RM]:
  - TypeScript: streams, `File` and fetch `Response`, plus `toFile`.
  - Python: bytes, file objects, `PathLike`, or a tuple.
  - Go: `io.Reader`.
  - Java and Kotlin: `Path`, `InputStream` or `byte[]`.
  - Ruby: `Pathname` or `StringIO`.
- **Arrays.** `multipart_settings.array_format` controls how arrays are encoded.
- Owner: [F15](../02-spec/f15-file-uploads.md).

### Errors

The error hierarchy observed in [RM] has one base API error. Under it sit a connection error, which has a
timeout subclass, and a status error. The status error has these subclasses:

| Status | Class |
|---|---|
| 400 | BadRequest |
| 401 | Authentication |
| 403 | PermissionDenied |
| 404 | NotFound |
| 409 | Conflict |
| 422 | UnprocessableEntity |
| 429 | RateLimit |
| ≥500 | InternalServer |
| other | a generic status error |

Language differences:
- Go returns a single `*Error` with request and response dump helpers.
- Java, Kotlin and C# add IO, retryable and invalid-data exceptions.

The class names differ slightly from language to language. Owner: [F16](../02-spec/f16-errors.md).

### Webhooks

- **Paid at Stainless** [WH].
- **What is generated.** A `webhook_unwrap` method parses a payload into the event union from the spec's
  `webhooks` section, using a `discriminator`.
- **Verification.** When `webhook_key_opt` names a client option, the method first verifies the Standard
  Webhooks signature: HMAC-SHA256 over the `webhook-id`, `webhook-timestamp` and `webhook-signature`
  headers. The key encoding defaults to base64.
- **Unverified variant.** Setting `webhook_key_opt: null` produces a method that does not verify.
  Customers often shipped both variants [WH][R].
- Owner: [F17](../02-spec/f17-webhooks.md).

### Escape hatches

| Facility | Behaviour | Source |
|---|---|---|
| Raw responses | Access to headers, status and the raw body alongside the parsed value, for example `.withResponse()` (TS), `.with_raw_response` (Python), `WithResponseInto` (Go), `withRawResponse()` (JVM). A request ID is read from `x-request-id`. | [RM] |
| Undocumented endpoints | Generic `get`/`post`/`request` methods on the client call any path. Stainless recommends this for unstable endpoints rather than putting them in the SDK. | [U][RM] |
| Extra params | Extra headers, query and body fields on any call, for example Python `extra_*`, Go `WithJSONSet` and JVM `putAdditional*`. Unknown response fields are kept (`model_extra`, `ExtraFields`). | [RM] |
| Per-call options | Override retries, timeout and headers on a single call. | [RM] |
| Custom HTTP client | TS `fetch`/`fetchOptions`, Python httpx client, Go `WithHTTPClient` plus middleware, JVM pluggable client (OkHttp by default), PHP PSR-18. | [RM] |
| Logging | A `<PREFIX>_LOG` environment variable. TS also has `logLevel` and accepts a custom logger, with auth headers redacted. | [RM] |

Owner: [F18](../02-spec/f18-escape-hatches.md).

### Platform headers

Every SDK sends these headers on every request [C]:

| Header | Meaning |
|---|---|
| `X-Stainless-Arch` | CPU architecture |
| `X-Stainless-Lang` | SDK language |
| `X-Stainless-OS` | Operating system |
| `X-Stainless-Package-Version` | SDK version |
| `X-Stainless-Runtime` | Runtime name |
| `X-Stainless-Runtime-Version` | Runtime version |
| `X-Stainless-Retry-Count` | 0 for the first attempt, then 1, 2 and so on |
| `X-Stainless-Timeout` | Overall timeout in seconds, only when set |
| `X-Stainless-Read-Timeout` | Per-chunk read timeout, only when set |

Language extras:
- Python adds `X-Stainless-Async`.
- Java and Kotlin add `X-Stainless-Kotlin-Version` and `X-Stainless-OS-Version`.
- MCP servers add `X-Stainless-MCP: true`.

`client_settings.omit_stainless_headers` suppresses every header in this section. It exists for APIs with
strict header allow-lists, and it costs the API owner the client telemetry [C]. Stainlex keeps the
mechanism but never phones home ([P8](../01-principles/principles.md)). Owner: F18.

### Serialisation, nullability and validation

- **Nullable versus omitted.** SDKs distinguish a field that was omitted from one sent as null [RM]:
  - Python uses `None` plus `model_fields_set`.
  - Go v2 uses `param.Opt` and `omitzero`.
  - Java and Kotlin use `JsonField` and `JsonMissing`.
- **Enums are open.** Unknown values are tolerated [RM].
- **Defaults are not sent.** Schema `default` values are never sent unless the schema sets
  `x-stainless-useDefault`. `readOnly` fields are left out of request types [OR].
- **No runtime request validation.** Requests are checked only by the type system, not at runtime. Stainless
  gave four reasons: code size, performance, forward compatibility, and the need to send undocumented values [V].
- **Response validation.** Java and Kotlin validate lazily, with an opt-in `validate()` [RM]. Strict
  response validation in Python is UNCONFIRMED.
- Owner: [F19](../02-spec/f19-serialisation-and-presence.md).

### Async

| Language | Async model [RM] |
|---|---|
| Python | A separate async client, with an optional aiohttp backend |
| Java | `.async()`, returning `CompletableFuture` |
| Kotlin | `suspend` functions, with `Flow` for paging |
| TypeScript, C# | Async throughout |

### Open items (UNCONFIRMED)

- Query-string API keys at runtime.
- TypeScript `defaultHeaders` and `defaultQuery` options.
- Strict validation in Python.
- Per-language default timeouts for PHP and C#.
- The purpose of `client_settings.response_headers`.



---

# Targets

<!-- source: 03-stainless-reference/targets/cli.md -->

## CLI target — `targets.cli`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively; this page records what the Stainless **CLI target** generated: a
command line tool for the customer's API. It is not the Stainless `stl` CLI, which is covered in
[platform workflow](../platform-workflow.md). The owning stainlex feature is
[F30](../../02-spec/f30-cli-target.md).

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [CLI] | https://www.stainless.com/docs/cli/ |
| [R] | https://www.stainless.com/docs/reference/config/ (sections `targets.cli` and `resources.*.methods.*.cli`) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/cli-generator-general-availability |
| [RS] | https://releases.sh/stainless/stainless-com-changelog (third-party mirror of the Stainless changelog) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **GA on 2026-01-29** [GA]. The announcement lists:
  - paging of streaming and paginated output through a terminal pager;
  - generated man pages and `--help`;
  - shell completion;
  - an interactive TUI for nested data;
  - suitability for AI agents that run shell commands.
- **2026-03-03:** generated CLIs gained raw binary downloads to a configurable output path [RS]. Raw 02
  records the flag as `--output`; the flag name is **UNCONFIRMED** against the docs.
- Reference repository: `stainless-api/stainless-api-cli`, which is the Stainless API's own CLI,
  generated by this target [CLI].

### Requirements

- **It wraps the Go SDK.** `targets.go` must be enabled, and the Go SDK must have a public production
  repo [CLI].
- **Go 1.22 or later** is needed only to build or install locally. End users installing through Homebrew
  or a release binary need no Go [CLI].
- **Deeply nested parameters are awkward as flags.** Users may need to pass them as JSON or YAML [CLI].

### What is generated and its shape

**Command shape**
- The form is `<binary> [resource [sub-resource…]] <method> --flag value` [CLI].
- Methods on `$client` become top-level commands.
- Method names and flags are kebab-case, for example `current-status` and `--full-name` [CLI].
- Nested body fields are addressed with dotted flags, for example `--name.full-name` [CLI].

**Input**
- `--help` works at every level [CLI].
- A request body can be piped on stdin as JSON or YAML [CLI].
- **Files** [CLI]:
  - A value of the form `@path` uploads the file. This works inside JSON/YAML blobs too.
  - `\@` escapes a literal leading `@`.
  - For JSON endpoints the CLI sniffs the file type and sends text as a string, or binary as a base64
    string.
  - An explicit encoding prefix such as `@data://` forces the choice.

**Top-level flags** [CLI]
- `--help`/`-h`, `--version`/`-v`
- `--base-url`
- `--format`
- `--debug`: logs HTTP requests and responses.

**Authentication and configuration**
- Environment variable names come from `client_settings.opts.*.read_env`, the same mechanism the SDKs
  use [CLI].
- Stainless recommends environment variables over flags in CI, to keep secrets out of logs [CLI].

**Output formats** (`--format`) [CLI][R]

| Value | What it prints |
|---|---|
| `auto` | Currently means `json` |
| `json` | Formatted, syntax-highlighted JSON (the default display) |
| `jsonl` | JSON on a single line |
| `raw` | The server's response bytes as received |
| `yaml` | YAML |
| `pretty` | A boxed, human-readable, YAML-like layout |
| `explore` | An interactive TUI. Vim/arrow keys navigate, `p` prints, `r` shows raw, `q` quits. Uses `$PAGER` (default `less`) |

**Transforms**
- `--transform` filters or reshapes the response with a GJSON query [CLI].
- `--transform-error` applies the same to error responses [CLI].
- `resources.*.methods.*.cli.filter` sets a per-method default GJSON filter, which `--filter` overrides
  [R].

**Errors**
- `targets.cli.default_error_format` sets how error responses are rendered.
- It can be overridden by a method-level `cli.error_format` and by the `--format-error` flag [R].
- The method-level `error_format` key does **not** appear in the method's `cli` object in [R]; it is
  **UNCONFIRMED**.

**Pagination**
- Paginated endpoints stream items lazily into the terminal pager and fetch more pages as the user
  scrolls [CLI].
- The CLI backs off on HTTP 429 according to the response headers [CLI].

**Man pages and completions**
- Man pages are produced for published builds. Locally, `./scripts/run @manpages` writes them to
  `./man/man1/` [CLI].
- Tab completion is provided for Bash, Zsh and Fish, and is bundled with Homebrew installs [CLI].

**Local testing**
- `./scripts/run <resource> <method> …` runs the CLI from the repo.
- `go install ./cmd/<binary>` installs it [CLI].

**Unsupported cases** — each raises a warning and omits the method [D]:
- non-HTTP methods: `CLI/UnsupportedMethodType`;
- cookie parameters: `CLI/UnsupportedCookie`;
- unsupported content types: `CLI/UnsupportedContentType`.

### Editions

| Edition | Change |
|---|---|
| `cli.2025-10-08` | The initial CLI edition, and the default when `edition` is absent [CLI][R] |

See [editions](../editions.md).

### Config keys

All keys are from [R]. Keys every target shares are in [config reference — targets](../config-reference-targets.md).

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.cli.edition` | string | oldest (`cli.2025-10-08`) | Target edition |
| `targets.cli.binary_name` | string | the repository name | Name of the binary |
| `targets.cli.default_format` | `auto` \| `explore` \| `json` \| `jsonl` \| `pretty` \| `raw` \| `yaml` | — (`auto` behaves as `json`) | Default output format for every method |
| `targets.cli.default_json_get_format` | same enum | — | Default for GET endpoints that return JSON (not binary). Overrides `default_format` for them |
| `targets.cli.default_error_format` | same enum | — | Default rendering of error responses |
| `targets.cli.options.go_module_path_override` | string | `{host}/{full_name}` | Custom Go module path. The major-version suffix is still appended |
| `targets.cli.options.go_sdk_package` | string | — | Which Go SDK package the CLI wraps |
| `targets.cli.options.go_sdk_version` | string | — | Which Go SDK version the CLI wraps |
| `targets.cli.options.go_language_version` | string | — | Go version to build with |
| `targets.cli.publish.release_environment` | string | `codeflow.release_environment` | GitHub environment for the GoReleaser publish workflow |
| `targets.cli.publish.macos` | boolean \| object (empty) | — | macOS signing and notarisation of release binaries. The object form has no documented fields |
| `targets.cli.publish.homebrew.tap_repo` | string (required when `homebrew` is set) | — | Tap repository, e.g. `org/homebrew-tools` |
| `targets.cli.publish.homebrew.homepage` | string | — | Formula homepage |
| `targets.cli.publish.homebrew.description` | string | — | Formula description |
| `resources.*.methods.*.cli.enabled` | boolean | `true` [SCH] | Whether the method becomes a CLI command |
| `resources.*.methods.*.cli.filter` | string (GJSON) | — | Default response filter. Overridden by `--filter` |
| `resources.*.methods.*.cli.format` | `auto` \| `explore` \| `json` \| `pretty` \| `raw` \| `yaml` | target default | Per-method output format. Note that `jsonl` is absent from this enum in [R] |

### Registry and secrets

- **Mechanism.** Releases are built with GoReleaser as cross-platform binaries on GitHub Releases,
  installed through a Homebrew tap, or with `go install …/cmd/<binary>@latest` [CLI].
- **Homebrew tap** [CLI]:
  - Create a public repo whose name starts with `homebrew-`.
  - Create a fine-grained GitHub token with read/write on that repo's Contents and Pull requests.
  - Store the token as the secret `HOMEBREW_TAP_GITHUB_TOKEN`.
- **macOS notarisation** [CLI]:
  - Needs an Apple Developer account.
  - Secrets:
    - `MACOS_SIGN_P12`: the base64 `.p12` certificate.
    - `MACOS_SIGN_PASSWORD`
    - `MACOS_NOTARY_KEY`: the base64 `.p8` API key.
    - `MACOS_NOTARY_KEY_ID`
    - `MACOS_NOTARY_ISSUER_ID`
  - A `notarize` block goes in `.goreleaser.yml`.
  - A quarantine-removal workaround exists for testing only.
- **Secret scoping.** Stainless advises putting these secrets in a GitHub environment restricted to `main`
  (for example `production`) and pointing `targets.cli.publish.release_environment` at it, so that
  feature-branch workflows cannot read them [CLI].
- Release PR and versioning mechanics are in [repo and release](../repo-and-release.md).

### Stainlex owner

- Feature: [F30 — CLI target](../../02-spec/f30-cli-target.md).
- It depends on the Go target, [F23](../../02-spec/f23-go.md).
- Keys: [config reference — targets](../config-reference-targets.md) and
  [config reference — resources](../config-reference-resources.md).

### Open items

- The binary-download flag name (`--output`) and its config, if any (**UNCONFIRMED**).
- The method-level `cli.error_format` key, named in [R]'s prose but absent from the schema
  (**UNCONFIRMED**).
- The default of `resources.*.methods.*.cli.enabled`: resolved, `true` [SCH].
- What `targets.cli.publish.macos` does when it is `true` but no notarisation secrets are set
  (**UNCONFIRMED**).
- Whether streaming (SSE) endpoints print incrementally. The GA note mentions streaming and paging
  together (**UNCONFIRMED** detail).

<!-- source: 03-stainless-reference/targets/csharp.md -->

## C# target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `csharp` target did, so stainlex's
[F28](../../02-spec/f28-csharp.md) can match it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [CS] | https://www.stainless.com/docs/sdks/csharp/ |
| [R] | https://www.stainless.com/docs/reference/config/ (C# section) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/c-sdk-generator-is-generally-available |
| [AC] | https://platform.claude.com/docs/en/api/sdks/csharp (customer docs for a Stainless-generated SDK; customer-specific values flagged) |
| [CO] | https://github.com/trycourier/courier-csharp (README) |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported**; general availability announced **2026-01-13** [CS], [GA].
- Showcase repos: anthropic-sdk-csharp, courier-csharp, arcade-dotnet [CS].

### Supported runtime versions

- Any environment implementing **.NET Standard 2.0** [GA], [AC].
- Observed target frameworks: .NET 8 and .NET Framework 4.7.2 (courier-csharp) [CO].
- C# language version 10 or 12 (`options.language_version`) [R].
- `options.dotnetStandardTests` runs unit tests on .NET Framework 4.6.2 to prove .NET Standard 2.0
  compatibility [R].
- Dependencies are minimal, mostly back-ports of newer .NET features and test tooling [GA].

### Language-specific API shape

Raw 02 marked most C# runtime behaviour UNCONFIRMED. The GA post and the published docs of the
Anthropic C# SDK (generated by Stainless) now confirm the shape below; values that the customer
overrides are flagged.

- **Client.** `new()` client reading API key and base URL from environment variables, or object
  initialisers (`new() { ApiKey = ... }`) [AC], [CO].
- **Method call shape.** `await client.Resource.Method(params)` where `params` is a `...Params` class and
  the result is a `Task<Model>` [AC], [CO].
- **Unions.** Implicit conversions into union types; `TryPick...` accessors to read a variant [GA], [AC].
- **Models.** Custom `Equals` overrides on non-streaming types [GA].
- **Per-call options.** `WithOptions(o => o with { ... })` on a client or service returns a modified
  view that reuses connection pools [AC].
- **Retries.** 2 by default for connection errors, 408, 409, 429 and 5xx; `MaxRetries` property [AC].
- **Timeouts.** `Timeout` (a `TimeSpan`). The Anthropic SDK's 10-minute default is a customer override;
  the generator default is **UNCONFIRMED** (assumed the shared 60 s contract).
- **Errors.** A base exception, an API exception with one subclass per status (400, 401, 403, 404, 422,
  429, 5xx, unexpected) and a shared 4xx parent, plus SSE, I/O and invalid-data exceptions [AC],
  [raw 02]. Class names carry the client prefix.
- **Pagination.** `Paginate()` returns `IAsyncEnumerable` across pages; manual `Items`, `HasNext()`,
  `Next()` [GA], [AC].
- **Streaming.** Methods with a `Streaming` suffix return `IAsyncEnumerable` (`await foreach`, LINQ
  friendly); SSE and JSONL [GA], [S], [AC].
- **Binary responses.** Return an `HttpResponse` that can be read as a `Stream` [AC]; uploads accept
  `Stream` and `byte[]`, lazily [GA].
- **Raw responses.** `client.WithRawResponse.Resource.Method(...)` exposes status, headers and
  `Deserialize()` [AC].
- **Response validation.** Lazy by default (invalid data throws only on access); `Validate()` or a
  `ResponseValidation` option for eager checks [AC].
- **Undocumented requests.** Supported [GA]; exact API **UNCONFIRMED**.
- **Logging.** `<PREFIX>_LOG=debug` [AC].
- **Diagnostics.** `CSharp/SchemaUnionDiscriminatorMissing`, `CSharp/CollapsedUnionHasRedundantModel`
  [D].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change |
|---|---|
| `csharp.2025-10-08` | Initial edition; used when the target has no `edition` [CS] |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.csharp` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.csharp.package_name` | string (required) | — | Root package/namespace holding client, options and methods (e.g. `MyCompany.Client`) |
| `targets.csharp.edition` | `csharp.2025-10-08` \| string | oldest | Target edition |
| `targets.csharp.readme_title` | string | — | README heading |
| `targets.csharp.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.csharp.screencast` | string | — | README screencast URL |
| `targets.csharp.skip` | boolean | false | Skip this target |
| `targets.csharp.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.csharp.publish.nuget` | boolean (required) | — | Publish to NuGet |
| `targets.csharp.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.csharp.publish.release.branch` | string | — | release-please target branch |
| `targets.csharp.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.csharp.strong_name.originator_key` | string (required in object) | — | Base64 assembly originator key (`.snk`) |
| `targets.csharp.strong_name.public_key` | string (required in object) | — | Matching public key |
| `targets.csharp.options.language_version` | `"10"` \| `"12"` | `"12"` [SCH] | C# language version (not .NET version) |
| `targets.csharp.options.dotnetStandardTests` | boolean | `true` [SCH] | Also run unit tests on .NET Framework 4.6.2 |

Note the camelCase `dotnetStandardTests`, unlike every other snake_case key [R].

**Strong naming** [CS]: with both `strong_name` keys set, Stainless commits an `Open.snk` file to the repo
and signs at build and publish time. Microsoft recommends committing these keys because strong naming is
an identity mechanism, not a security one. The keys are generated with the .NET `sn` tool.

### Registry and secrets

- **NuGet.** Create an API key with the push privilege scoped to the package (or a glob), store it as
  repository secret `NUGET_API_KEY`, set `package_name` and `publish.nuget: true` [CS].

Shared mechanics: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F28 C# target](../../02-spec/f28-csharp.md); publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** generator default timeout; the undocumented-request API; custom HTTP client hook;
  exception base names without a customer prefix; nullable-vs-omitted representation.

<!-- source: 03-stainless-reference/targets/go.md -->

## Go target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `go` target did, so stainlex's
[F23](../../02-spec/f23-go.md) can match it. The Go SDK is also the foundation of the
[Terraform](terraform.md) and [CLI](cli.md) targets.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [GO] | https://www.stainless.com/docs/sdks/go/ |
| [R] | https://www.stainless.com/docs/reference/config/ (Go section) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [CC] | https://www.stainless.com/docs/sdks/configure/custom-code/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [X] | https://www.stainless.com/docs/openapi/extensions/ |
| [CL] | https://www.stainless.com/changelog/products/go |
| [V2] | https://www.stainless.com/changelog/go-sdk-generator-v2 |
| [LG] | https://github.com/lithic-com/lithic-go (README) |
| [AG] | https://github.com/anthropics/anthropic-sdk-go (README) |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported** (GA) [GO]. Showcase repos: cloudflare-go, orb-go, knock-go [GO].
- **Generator V2** released 2025-05-07: no more `F(...)` wrapper constructors, pointer-free JSON model
  using `omitzero`, struct-based unions with shared-field access and generated variant helpers [CL], [V2].
  V2 is not backwards compatible with V1 and is enabled per target (`options.enable_v2`) [R].
- **Default path/query parameters** via client options shipped 2025-03-17 [CL].
- The config reference mentions a "Go V3" that always applies `nullable_map_items` [R]; no docs page or
  changelog entry describes V3. **UNCONFIRMED.**

### Supported runtime versions

- Not stated by the docs [GO]. Observed: Go 1.22+ (lithic-go) [LG], Go 1.25+ (anthropic-sdk-go) [AG];
  raw 02 saw 1.22–1.26 [raw 02]. `options.go_language_version` pins it explicitly [R].
- Modules at v2.0.0+ must carry the `/vN` suffix in the module path; Stainless appends it automatically
  [GO], [R].

### Language-specific API shape

- **Client.** `NewClient(...)` taking functional options from an `option` package, e.g.
  `option.WithAPIKey` (defaults to the environment variable) and `option.WithEnvironmentSandbox()`; client
  opts surface as extra request options [C], [LG]. The struct name is configurable (`client_name`).
- **Method call shape.** `client.Resource.Method(ctx, params, ...option.RequestOption)`; `context` is the
  first argument; create methods are named `New` [C], [LG].
- **Params.** V2: plain values with `param.Opt[T]`, `omitzero`, `param.Null` [raw 02]; V1 (Lithic style):
  `F()`, `Null()`, `Raw()` wrappers [LG]. Params types carry a `Param` suffix unless
  `remove_params_suffix` (V2 only) [R]; `Go/AddedParamsSuffix` warns when a suffix is added [D].
- **Responses.** Each struct has a `.JSON` metadata field exposing per-field presence/validity and raw
  JSON, plus `ExtraFields` for unknown properties [LG], [raw 02].
- **Unions.** V2 structs with `AsAny()` and generated variant helpers [S], [V2];
  `union_property_getters` and `subtle_union_naming` tune them [R].
- **Enums.** Aliases by default; `x-stainless-nominal: true` makes a distinct named type (Go only) [X].
- **Errors.** A single `*Error` type (via `errors.As`) with status code, `DumpRequest()` and
  `DumpResponse()`; transport errors are returned unwrapped [LG].
- **Retries and timeouts.** 2 retries by default (`option.WithMaxRetries`); no default overall timeout —
  callers use `context` deadlines; `option.WithRequestTimeout` applies per attempt [LG].
- **Pagination.** `ListAutoPaging()` iterator (`Next`, `Current`, `Err`) and `List()` returning a page with
  `GetNextPage()` [LG].
- **Streaming.** A separate `...Streaming` method returning an iterator (`Next`, `Current`, `Err`) [S].
- **Raw responses.** `option.WithResponseInto(&resp)` [LG].
- **Undocumented requests.** `client.Get` / `client.Post`; `option.WithJSONSet`, `option.WithQuerySet` [LG].
- **Middleware and HTTP client.** `option.WithMiddleware` (applied left to right) and
  `option.WithHTTPClient` [LG], [raw 02].
- **File uploads.** `io.Reader` params plus a helper to set filename and content type [LG], [raw 02].
- **Custom code in staging repos.** Imports of the production module path are resolved with a `replace`
  directive in `go.mod` while the SDK lives in `stainless-sdks` [CC].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change | Source |
|---|---|---|
| `go.2025-10-08` | Initial edition; used when the target has no `edition` | [GO] |
| `go.2026-2-3` | Listed in the config-reference enum only; content **UNCONFIRMED** | [R] |
| `go.2026-03-10` | Listed in the config-reference enum only; content **UNCONFIRMED** | [R] |
| `go.2026-04-15` | `options.nullable_map_items` defaults to true from this edition (the only documented effect) | [R] |

Note the irregular spelling `go.2026-2-3` exactly as it appears in [R]. The Go docs page, the editions
page and the Go changelog describe none of the three 2026 editions [GO], [E], [CL]. See
[editions](../editions.md).

### `targets.go` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.go.package_name` | string (required) | — | Name of the root package holding the client, options and methods |
| `targets.go.edition` | `go.2026-04-15` \| `go.2026-03-10` \| `go.2026-2-3` \| `go.2025-10-08` \| string | oldest | Target edition |
| `targets.go.readme_title` | string | — | README heading |
| `targets.go.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.go.screencast` | string | — | README screencast URL |
| `targets.go.skip` | boolean | false | Skip this target |
| `targets.go.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.go.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.go.publish.release.branch` | string | — | release-please target branch |
| `targets.go.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.go.options.go_module_path_override` | string | `{repository.host}/{repository.full_name}` | Custom module import path (major suffix still appended) |
| `targets.go.options.option_package_name` | string | `option` [SCH] | Name of the internal `option` package |
| `targets.go.options.client_name` | string | `Client` (constructor `NewClient`) | Client struct name; constructor becomes `New<Name>` |
| `targets.go.options.go_language_version` | string | — | Go version written into the module |
| `targets.go.options.code_style` | `v2` \| `v2_migration` \| `v1` \| null | — | Undocumented style selector; meaning **UNCONFIRMED** |
| `targets.go.options.enable_v2` | boolean | false | Enable the V2 generator (docs also mention a `migration` value) |
| `targets.go.options.union_property_getters` | boolean | `true` [SCH] | Getters for nested union properties without switching on the variant |
| `targets.go.options.subtle_union_naming` | boolean | — | Drop the `-Union` suffix and `Of-` variant prefix (not recommended for large APIs) |
| `targets.go.options.remove_params_suffix` | boolean | — | Drop the `-Param` suffix (V2 only; models can then not be shared by params and responses) |
| `targets.go.options.path_param_encoding` | boolean | true (encoding on) | false stops automatic URI-encoding of path params |
| `targets.go.options.escape_html_in_json` | boolean | true | Mirror the standard library's HTML escaping in JSON |
| `targets.go.options.nullable_map_items` | boolean | true from `go.2026-04-15` | Pointer element types for nullable map/array items (V2 only) |
| `targets.go.options.back_compat_options_field_name` | boolean | `true` [SCH] | false makes the client/service `options` field private |

Notes:
- The Go docs page configures a `targets.go.module_path` key [GO], but the config reference has no such
  key (it has `package_name` and `options.go_module_path_override`) [R]. **UNCONFIRMED** whether
  `module_path` was accepted; stainlex should diagnose it rather than drop it ([P1](../../01-principles/principles.md)).
- `targets.go.publish` is optional and has no registry flag: Go has no package registry upload [R], [GO].
- Extension `x-stainless-go-rename-response-model` (on a schema) appears only in the diagnostics page,
  attached to a Go params-suffix diagnostic [D].

### Registry and secrets

- No registry and no secrets. Merging the release PR creates a `vX.Y.Z` git tag, GoReleaser builds the
  release, and the Go module proxy caches the module; pkg.go.dev indexing may need a manual request after
  the first release [GO].
- Released versions are immutable in the proxy; fixes ship as new patch versions [GO].
- Install failures usually mean a private repo, tags without the `v` prefix, or a module path that does
  not match the repo URL [GO].

Publishing mechanics shared by all targets: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F23 Go target](../../02-spec/f23-go.md); consumers [F29 Terraform](../../02-spec/f29-terraform.md) and
  [F30 CLI](../../02-spec/f30-cli-target.md); publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** content of `go.2026-2-3` and `go.2026-03-10`; the "Go V3" generator; `code_style`
  semantics; whether `enable_v2` accepted the string `migration` (comment says so, type says boolean);
  `targets.go.module_path`; the default minimum Go version.

<!-- source: 03-stainless-reference/targets/java.md -->

## Java target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `java` target did, so stainlex's
[F24](../../02-spec/f24-java.md) can match it. Its sibling is the [Kotlin target](kotlin.md).

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [JV] | https://www.stainless.com/docs/sdks/java/ |
| [R] | https://www.stainless.com/docs/reference/config/ (Java section) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [KJ] | https://www.stainless.com/docs/design/kotlin-and-java/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/java-kotlin-general-availability |
| [MV] | https://www.stainless.com/changelog/staging-maven-repos-for-java-builds |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) (openai-java, lithic-java READMEs) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported**; general availability announced **2025-03-07** together with Kotlin [JV], [GA].
  (Raw 02 recorded "May 2025"; the GA changelog entry dates it March 2025.)
- Showcase repos: openai-java, hiddenlayer-sdk-java, lithic-java, modern-treasury-java [JV].
- Since 2026-02-18 every successful Java build also produced a hosted staging Maven repository for early
  testing, matching the npm/PyPI preview packages [MV]. Hosted; no stainlex equivalent beyond local
  artefacts ([P8](../../01-principles/principles.md)).

### Supported runtime versions

- Java 8+ observed in generated READMEs [raw 02]; automatic cleanup of unreachable resources such as the
  HTTP client needs Java 9+ [GA].
- Jackson 2.13.4 or later [GA].
- The Java SDK is **implemented in Kotlin** to share code (including custom code) with the Kotlin SDK;
  custom Java code goes in a `java/` directory beside `kotlin/` [KJ].

### Language-specific API shape

- **Client.** Built from a builder, e.g. an `...OkHttpClient` under `<reverse_domain>.client.okhttp`
  (OkHttp is the default transport); a `-core` artifact plus a pluggable `HttpClient` interface allow
  other transports [R], [raw 02].
- **Models.** Immutable classes with builders; helper builder methods for lists and union members [GA],
  [raw 02].
- **Nullable vs omitted.** Nullable schemas surface as `java.util.Optional`; fields are wrapped in
  `JsonField` / `JsonValue` / `JsonMissing` so absent, null and unknown values stay distinguishable;
  unknown properties via `_additionalProperties()` [KJ], [raw 02].
- **Validation.** Responses validate lazily on property access; `validate()` or `responseValidation(true)`
  opt in to eager checks [raw 02].
- **Errors.** Status-specific exceptions (BadRequest, Unauthorized, PermissionDenied, NotFound,
  UnprocessableEntity, RateLimit, InternalServer, unexpected status) plus `IoException`,
  `RetryableException` and `InvalidDataException` [raw 02].
- **Async.** `.async()` returns a client whose methods return `CompletableFuture` [KJ], [raw 02].
- **Pagination.** Lazy iterables exposed as `java.util.stream.Stream` [KJ], [raw 02].
- **Streaming.** `createStreaming(params)` returns a closeable `StreamResponse` whose `stream()` yields
  events; SSE and JSONL supported [S], [GA].
- **Raw responses.** `withRawResponse()` [raw 02], [GA].
- **Undocumented requests.** `putAdditional*` builder methods for extra body/query/header values
  [raw 02].
- **Per-call options.** A `RequestOptions` argument (retries, timeout, headers) [raw 02].
- **Uploads and downloads.** Multipart fields accept `byte[]`, `InputStream` or `Path` and stream without
  buffering; binary responses return a streamable body [GA].
- **Logging.** `logLevel()` [raw 02].
- **Platform headers.** Adds `X-Stainless-Kotlin-Version` and `X-Stainless-OS-Version` [C].
- **Unsupported.** Alias models (`type: alias`) cannot be generated for Java/Kotlin
  (`Java/UnsupportedAliasModel`) [D].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change |
|---|---|
| `java.2025-10-08` | Initial edition; used when the target has no `edition` [JV] |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.java` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.java.reverse_domain` | string (required) | — | Package root, e.g. `com.example.api` |
| `targets.java.edition` | `java.2025-10-08` \| string | oldest | Target edition |
| `targets.java.readme_title` | string | — | README heading |
| `targets.java.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.java.screencast` | string | — | README screencast URL |
| `targets.java.skip` | boolean | false | Skip this target |
| `targets.java.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.java.publish.maven` | boolean \| object (required) | — | Publish to Maven Central |
| `targets.java.publish.maven.group_id` | string | `reverse_domain` | Maven groupId |
| `targets.java.publish.maven.artifact_id` | string | `<organization.name>-java` | Maven artifactId |
| `targets.java.publish.maven.sonatype_platform` | `portal` \| `ossrh` | `ossrh` [JV] | Sonatype flow; new publishers should use `portal` |
| `targets.java.publish.maven.sonatype_host` | string | `s01.oss.sonatype.org` [SCH] | Sonatype host override (undescribed) |
| `targets.java.publish.docs` | boolean | `true` [SCH] | Include generated HTML docs in the published JAR |
| `targets.java.publish.proguard` | boolean | `true` [SCH] | Include ProGuard keep rules in the JAR |
| `targets.java.publish.graalvm_metadata` | boolean | — | Include GraalVM reachability metadata in the JAR |
| `targets.java.publish.spring_boot_starter` | boolean | — | Also generate and publish a Spring Boot starter artifact |
| `targets.java.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.java.publish.release.branch` | string | — | release-please target branch |
| `targets.java.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.java.options.gradle_properties.jvm_min_memory` | string | `2g` | Gradle JVM minimum heap (`8g`, `8192m` style) |
| `targets.java.options.gradle_properties.jvm_max_memory` | string | `8g` | Gradle JVM maximum heap |

Diagnostics specific to Java include `Java/NameIsReserved`, `Java/NestedAndParentClassNamesConflict`,
`Java/NameNotAllowed`, `Java/SchemaUnionDiscriminatorMissing`, `Java/CollapsedUnionHasRedundantModel`,
`Java/UnsupportedAliasModel` [D]; see the [diagnostics catalogue](../diagnostics-catalogue.md).

### Registry and secrets

Maven Central via Sonatype [JV]:

1. Choose the flow: Central Portal (`sonatype_platform: portal`, recommended for new publishers) or legacy
   OSSRH (the default, kept for backward compatibility).
2. Register a namespace equal to the reverse-DNS form of a domain you own, and prove ownership with a DNS
   TXT record (Portal: the verification key; OSSRH: the JIRA ticket ID).
3. Generate a GPG key pair, publish the public key to a keyserver.
4. Add repository secrets `SONATYPE_USERNAME`, `SONATYPE_PASSWORD` (account password for OSSRH, user
   token for Portal), `GPG_SIGNING_KEY` (armored private key) and `GPG_SIGNING_PASSWORD`.

The Kotlin target uses the same process [JV]. Shared mechanics: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F24 Java target](../../02-spec/f24-java.md); sibling [F25 Kotlin](../../02-spec/f25-kotlin.md);
  publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** what `sonatype_host` changes; the generator's default Java floor (8+ observed only);
  default values of `docs`, `proguard`, `graalvm_metadata`, `spring_boot_starter`.

<!-- source: 03-stainless-reference/targets/kotlin.md -->

## Kotlin target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `kotlin` target did, so stainlex's
[F25](../../02-spec/f25-kotlin.md) can match it. It shares almost everything with the
[Java target](java.md); this page lists only what differs plus the full key table.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [KT] | https://www.stainless.com/docs/sdks/kotlin/ |
| [R] | https://www.stainless.com/docs/reference/config/ (Kotlin section) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [KJ] | https://www.stainless.com/docs/design/kotlin-and-java/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [GA] | https://www.stainless.com/changelog/java-kotlin-general-availability |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) (lithic-kotlin README) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported**; GA announced **2025-03-07** together with Java [KT], [GA].
- Showcase repos: dodopayments-kotlin, lithic-kotlin, modern-treasury-kotlin, finch-api-kotlin (the
  docs list mirrors Java's with Kotlin repos) [KT].

### Why a separate SDK from Java

Stainless generates two SDKs because one surface cannot be idiomatic for both languages [KJ]:

| Concern | Java SDK | Kotlin SDK |
|---|---|---|
| Nullable schema | `Optional<T>` | Kotlin nullable type `T?` |
| Lazy iteration (pagination) | `Stream` | `Sequence` |
| Async | `CompletableFuture` | `suspend` functions (with `Flow` for paging per [raw 02]) |

### Supported runtime versions

- Not stated by the docs [KT]. Shares the Java SDK's Jackson ≥ 2.13.4 dependency floor [GA].
  Minimum Kotlin and JVM versions are **UNCONFIRMED**.

### Language-specific API shape

Same as [Java](java.md) unless noted: immutable models with builders, `JsonField`-style field wrappers,
lazy response validation, OkHttp default transport with a pluggable `HttpClient`, `withRawResponse()`,
`putAdditional*` extras, `RequestOptions`, `logLevel()`, and the same error classes [raw 02], [GA].

- **Nullability** is expressed with Kotlin nullable types rather than `Optional` [KJ].
- **Async** uses coroutines (`suspend`) [KJ].
- **Pagination** iterates lazily as a `Sequence` [KJ].
- **Streaming.** The streaming guide shows `createStreaming(params)` consumed inside `use { ... }` and read
  through `stream()` [S]. raw 02 had marked Kotlin streaming exposure UNCONFIRMED; this example resolves
  the call shape, but whether a `Flow`-based variant also exists is **UNCONFIRMED**.
- **Platform headers.** `X-Stainless-Kotlin-Version`, `X-Stainless-OS-Version` [C].
- Alias models are unsupported for Java and Kotlin (`Java/UnsupportedAliasModel`) — see
  [diagnostics catalogue](../diagnostics-catalogue.md).
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change |
|---|---|
| `kotlin.2025-10-08` | Initial edition; used when the target has no `edition` [KT] |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.kotlin` keys

Source for every row: [R], unless stated. The key set is identical to Java's.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.kotlin.reverse_domain` | string (required) | — | Package root, e.g. `com.example.api` |
| `targets.kotlin.edition` | `kotlin.2025-10-08` \| string | oldest | Target edition |
| `targets.kotlin.readme_title` | string | — | README heading |
| `targets.kotlin.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.kotlin.screencast` | string | — | README screencast URL |
| `targets.kotlin.skip` | boolean | false | Skip this target |
| `targets.kotlin.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.kotlin.publish.maven` | boolean \| object (required) | — | Publish to Maven Central |
| `targets.kotlin.publish.maven.group_id` | string | `reverse_domain` | Maven groupId |
| `targets.kotlin.publish.maven.artifact_id` | string | documented as `<organization.name>-java` (text copied from Java; **UNCONFIRMED** for Kotlin) | Maven artifactId |
| `targets.kotlin.publish.maven.sonatype_platform` | `portal` \| `ossrh` | `ossrh` [KT] | Sonatype publishing flow |
| `targets.kotlin.publish.maven.sonatype_host` | string | `s01.oss.sonatype.org` [SCH] | Sonatype host override (undescribed) |
| `targets.kotlin.publish.docs` | boolean | `true` [SCH] | Include HTML docs in the JAR |
| `targets.kotlin.publish.proguard` | boolean | `true` [SCH] | Include ProGuard keep rules |
| `targets.kotlin.publish.graalvm_metadata` | boolean | — | Include GraalVM reachability metadata |
| `targets.kotlin.publish.spring_boot_starter` | boolean | — | Also publish a Spring Boot starter |
| `targets.kotlin.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.kotlin.publish.release.branch` | string | — | release-please target branch |
| `targets.kotlin.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.kotlin.options.gradle_properties.jvm_min_memory` | string | `2g` | Gradle JVM minimum heap |
| `targets.kotlin.options.gradle_properties.jvm_max_memory` | string | `8g` | Gradle JVM maximum heap |

### Registry and secrets

Identical to Java: Maven Central through Sonatype Central Portal or OSSRH, with secrets
`SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_SIGNING_KEY`, `GPG_SIGNING_PASSWORD` [KT]. Steps are on the
[Java page](java.md#registry-and-secrets); shared mechanics on [repo and release](../repo-and-release.md).

### Stainlex owner

- [F25 Kotlin target](../../02-spec/f25-kotlin.md); sibling [F24 Java](../../02-spec/f24-java.md);
  publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** Kotlin/JVM version floors; default `artifact_id` suffix for Kotlin; whether streaming
  also offers a `Flow`; `sonatype_host` semantics.

<!-- source: 03-stainless-reference/targets/mcp.md -->

## MCP server — `targets.typescript.options.mcp_server`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records how Stainless generated a **Model Context Protocol
(MCP) server** from an API.

The MCP server is **not a target of its own**. It is an option of the TypeScript target, generated as a
subpackage of the TypeScript SDK. The owning stainlex feature is [F31](../../02-spec/f31-mcp-server.md).

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [MCP] | https://www.stainless.com/docs/mcp/ |
| [PERM] | https://www.stainless.com/docs/mcp/permissions/ |
| [REM] | https://www.stainless.com/docs/mcp/remote/ |
| [OA] | https://www.stainless.com/docs/mcp/oauth/ |
| [DK] | https://www.stainless.com/docs/mcp/docker/ |
| [R] | https://www.stainless.com/docs/reference/config/ (sections `targets.typescript.options.mcp_server`, `resources.*.mcp`, `resources.*.methods.*.mcp`) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- The docs label MCP server generation **experimental** [MCP].
- **Two hosted pieces are deprecated:**
  - Stainless-hosted remote servers at `<project>.stlmcp.com`, which were a paid feature [REM];
  - the Stainless-hosted code-execution sandbox (`--code-execution-mode=stainless-sandbox`). Once it is
    retired the code tool can return `410 Gone`, and users should switch to local execution [MCP].
- **History.** Earlier generations exposed one tool per endpoint, with a per-tool `jq_filter`
  (raw 02, July 2025). The current docs describe only the two-tool design below. The exact switch date
  is **UNCONFIRMED**.

### Requirements

- **A TypeScript target.** The server lives at `packages/mcp-server` in the TypeScript SDK repo [MCP].
- **Deno** for local code execution, either installed on the host or added as an npm dependency. Without
  it, the code tool returns an error [MCP].
- **Node and npx** to run the published package (**UNCONFIRMED** minimum Node version).

### What is generated and its shape

**Two tools, not one per endpoint** [MCP]
- **Code execution tool.**
  - The model submits TypeScript that runs against the generated SDK, and the tool returns whatever that
    code returns or prints.
  - `--code-execution-mode=local` runs the code in a Deno subprocess.
  - The subprocess may read the server's install directory and environment variables, and may reach the
    API host. It may not write files, spawn processes or reach other hosts.
- **Docs search tool.**
  - It looks up SDK usage documentation.
  - The documentation is LLM-oriented Markdown, served by a public Stainless API built from the latest
    spec and config.
  - That API is on by default and can be switched off in Studio.
  - `enable_docs_tool` requires that API [MCP][R].
- **Disabling both tools** is an error: `MCP/NoToolsEnabled` [D].

**Code-execution permissions** [PERM]
- **Three settings**, under `code_exec_permissions` in config or as flags on the server:
  - `allow_http_gets` / `--allow-http-gets`
  - `allowed_methods` / `--allowed-methods`: regex list
  - `blocked_methods` / `--blocked-methods`: regex list
- **Resolution:**
  - Patterns match dotted SDK method names, such as `users.messages.list`.
  - The allowed set is the `allowed_methods` matches, plus every GET method when `allow_http_gets` is
    true; `blocked_methods` matches are then removed.
  - If neither allow setting is given, everything not blocked is allowed.
  - Flags override config values.
- **Not a security boundary.** Enforcement is static analysis of the submitted code, so it can be
  bypassed by obfuscation. Stainless says real protection must come from scoped API credentials.

**Tool selection metadata** [R]
- `mcp` on a resource or method turns tool generation on or off.
- `tags` let end users filter which resources and endpoints are included.
- On a method, `tool_name` and `description` override the defaults.
- These keys date from the one-tool-per-endpoint design. How they apply under the two-tool design is
  **UNCONFIRMED**.

**Transports** [REM]
- **stdio** (local) is the default.
- `--transport=http --port=<n>` serves Streamable HTTP for remote use.
- Stainless suggests MCP Inspector for testing, and `mcp-remote` for stdio-only clients.

**Authentication** [REM][OA]
- **Header-based auth:** the same scheme the TypeScript SDK uses, for example Bearer or Basic.
- **Public servers:** the server can hold an API key in its environment.
- **OAuth-capable APIs:** set `oauth_resource_metadata.authorization_servers` (plus optional
  `scopes_supported`) so clients are redirected to the authorisation server. Deploying anywhere requires
  dynamic client registration.
- **Pre-registered OAuth apps** (Google-style, with no dynamic registration):
  - Set an `oauth_authorization_flow` block with `token_url`, `authorization_url` and `scopes` [OA].
  - Run the server with `--oauth-client-id` and `--oauth-client-secret`.
  - The server then runs the whole authorisation-code flow and refreshes the token.

**Cloudflare Worker** [REM]
- `generate_cloudflare_worker: true` emits `packages/mcp-server/cloudflare-worker`. This is a Worker that
  acts as its own OAuth server: it collects API keys on a consent screen and issues the MCP client a
  token for that server.
- The consent screen is configured through a generated `ServerConfig` with `clientProperties` of type
  `string`, `number`, `password` or `select`.
- The Worker cannot run local code execution. Remote servers that need the code tool should use the
  Docker image instead.

**Distribution** [MCP][DK]
- **npm:** published with the same version as the SDK, as `<npm-package>-mcp` by default, and run with
  `npx`.
- **MCPB bundle:** attached to every GitHub release for one-click install.
- **Deeplinks:** install buttons in the README for Cursor, VS Code and Claude Code.
- **Docker image:**
  - Set `mcp_server.publish.docker`.
  - Generated files: `Dockerfile`, `.dockerignore`, `bin/docker-tags` and a workflow.
  - Tags: the exact version, `latest` for stable releases, and pre-release tags.
  - Docker Hub is the default registry; `registry` overrides it, for example `ghcr.io`.

**Instructions**
- `instructions` is text sent to the client when the MCP session initialises. By default none is
  sent [R].

**Header**
- The server adds an `X-Stainless-MCP` header to requests (raw 02; **UNCONFIRMED** against current docs).

### Editions

The MCP server uses the **TypeScript editions** (`typescript.2025-10-08`, `typescript.2025-10-10`). It has
no edition line of its own [MCP]. See [TypeScript](typescript.md) and [editions](../editions.md).

### Config keys

Keys are documented in [R] unless noted. `code_exec_permissions.*` and `oauth_authorization_flow.*`
appear only in [PERM] and [OA], not in [R]'s schema.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.typescript.options.mcp_server` | boolean \| object | off | Generate the MCP server under `packages/mcp-server` |
| `targets.typescript.options.mcp_server.package_name` | string | `<typescript-package>-mcp` | npm name of the server package |
| `targets.typescript.options.mcp_server.enable_code_tool` | boolean | `true` [SCH] | Generate the code-execution tool |
| `targets.typescript.options.mcp_server.enable_docs_tool` | boolean | `true` [SCH] | Generate the docs-search tool. Needs the docs search API exposed |
| `targets.typescript.options.mcp_server.generate_cloudflare_worker` | boolean | — | Emit a deployable Cloudflare Worker with its own OAuth server |
| `targets.typescript.options.mcp_server.instructions` | string | no instructions | Text sent to clients at initialisation |
| `targets.typescript.options.mcp_server.enable_get_agentic_help_tool` | boolean | — | **Deprecated**, schema-only [SCH]: the get-agentic-help tool was removed from generation |
| `targets.typescript.options.mcp_server.host.stainless` | boolean (required in object) | — | **Deprecated**, schema-only [SCH]: published to Stainless hosting; replaced by a dashboard toggle |
| `targets.typescript.options.mcp_server.oauth_resource_metadata.authorization_servers` | string[] (required in block) | — | Authorisation servers advertised to clients over Streamable HTTP |
| `targets.typescript.options.mcp_server.oauth_resource_metadata.scopes_supported` | string[] | — | Scopes advertised to clients |
| `targets.typescript.options.mcp_server.oauth_authorization_flow.token_url` | string | — | Token endpoint for pre-registered OAuth apps [OA] |
| `targets.typescript.options.mcp_server.oauth_authorization_flow.authorization_url` | string | — | Authorisation endpoint [OA] |
| `targets.typescript.options.mcp_server.oauth_authorization_flow.scopes` | string[] | — | Scopes requested [OA] |
| `targets.typescript.options.mcp_server.code_exec_permissions.allow_http_gets` | boolean | — | Allow every GET-backed method [PERM] |
| `targets.typescript.options.mcp_server.code_exec_permissions.allowed_methods` | string[] (regex) | all allowed | Methods to allow [PERM] |
| `targets.typescript.options.mcp_server.code_exec_permissions.blocked_methods` | string[] (regex) | — | Methods to block, applied after allows [PERM] |
| `targets.typescript.options.mcp_server.publish.docker` | false \| string \| object | — | Docker publishing. A string is the image name |
| `targets.typescript.options.mcp_server.publish.docker.image_name` | string (required in object) | — | Image name, e.g. `myorg/my-api-mcp` |
| `targets.typescript.options.mcp_server.publish.docker.registry` | string | `docker.io` [SCH] | Alternative registry |
| `targets.typescript.options.mcp_server.publish.docker.release_environment` | string | — | GitHub environment for the Docker publish workflow |
| `targets.typescript.options.mcp_server.publish.github.release_assets` | (string \| {name, path})[] | — | Extra files attached to GitHub Releases |
| `targets.typescript.options.mcp_server.publish.release.branch` | string | `main` [SCH] | release-please target branch |
| `targets.typescript.options.mcp_server.publish.release.prerelease` | boolean | `true` [SCH] | Mark GitHub Releases as pre-releases |
| `resources.*.mcp` | boolean \| object | — | Generate MCP tools for this resource |
| `resources.*.mcp.tags` | string[] | — | Tags end users can filter on |
| `resources.*.methods.*.mcp` | boolean \| object | — | Generate an MCP tool for this endpoint |
| `resources.*.methods.*.mcp.tags` | string[] | — | Filter tags for the endpoint |
| `resources.*.methods.*.mcp.tool_name` | string | derived | Override the tool name |
| `resources.*.methods.*.mcp.description` | string | the endpoint's description | Override the tool description |

**Runtime flags documented for the generated server** (these are not config keys) [MCP][PERM][REM][OA]:
- `--code-execution-mode=local|stainless-sandbox` (the second is deprecated)
- `--allow-http-gets`, `--allowed-methods`, `--blocked-methods`
- `--transport=http`, `--port`
- `--oauth-client-id`, `--oauth-client-secret`
- `--debug`, `--help`

### Registry and secrets

- **npm.** Published alongside the TypeScript SDK, so it uses the same npm credentials or OIDC setup. See
  [TypeScript](typescript.md) and [repo and release](../repo-and-release.md).
- **Docker** [DK]:
  - The repository **secret** `DOCKERHUB_TOKEN` holds a personal or organisation access token with
    read/write rights.
  - The repository **variable** `DOCKERHUB_USERNAME` holds the username or organisation name.
  - The image publishes when a release PR is merged, or when the workflow is run manually.
- **MCPB.** Attached to GitHub releases automatically [MCP].

### Stainlex owner

- Feature: [F31 — MCP server](../../02-spec/f31-mcp-server.md).
- It depends on the TypeScript target, [F21](../../02-spec/f21-typescript.md).
- Keys: [config reference — targets](../config-reference-targets.md) and
  [config reference — resources](../config-reference-resources.md).
- Stainlex does not host servers or sandboxes ([P8](../../01-principles/principles.md)). The
  `stainless-sandbox` mode and `*.stlmcp.com` hosting have no equivalent; local, Docker and Worker
  deployment cover those uses.

### Open items

- Defaults of `enable_code_tool` and `enable_docs_tool`: resolved, both `true` [SCH].
- How `resources.*.mcp` and `methods.*.mcp` (`tags`, `tool_name`, `description`) affect the two-tool
  design (**UNCONFIRMED**).
- `code_exec_permissions` and `oauth_authorization_flow` are missing from the published config schema;
  their exact types beyond the doc examples are **UNCONFIRMED**.
- The minimum Node and Deno versions (**UNCONFIRMED**).
- The date the docs-search API stopped being served after the wind-down. A stainlex equivalent must be
  served locally (**UNCONFIRMED**).

<!-- source: 03-stainless-reference/targets/openapi.md -->

## OpenAPI target — `targets.openapi`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively; this page records the Stainless **OpenAPI target**. That target
published the customer's spec, plus decorated variants of it, to a Git repository of its own. The owning
stainlex feature is [F32](../../02-spec/f32-openapi-target.md).

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [OR] | https://www.stainless.com/docs/openapi/generate-repo/ |
| [DI] | https://www.stainless.com/docs/docs-integrations/ |
| [R] | https://www.stainless.com/docs/reference/config/ (sections `targets.openapi` and `openapi`) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- No maturity label appears on the target's page [OR].
- It has a dated edition line and is listed alongside the SDK targets in [R].
- Status recorded here: **available, label not stated**. Whether it was GA is **UNCONFIRMED**.

### Why it exists

Stainless gives four uses for the repo [OR]:
- a stable public URL that docs sites can point at;
- a Git history of API changes, whose commit messages are the
  [AI-generated commit messages](../platform-workflow.md) when those are enabled;
- a place to accept issues and pull requests against the spec;
- a way to publish the transformed and code-sample variants next to the base spec.

### What is generated

**Repos**
- Every Stainless build pushes the specs to a staging repo, `stainless-sdks/<project>-openapi`, and to
  the linked production repo [OR].
- No publishing setup is needed beyond linking `production_repo` [OR].

**Default files.** Which files appear depends on the rest of the config [OR]:

| File | When it appears | Contents |
|---|---|---|
| `openapi.json` or `openapi.yml` | always | The base input spec |
| `openapi.with-transforms.yml` | when `openapi.transforms` is set | The spec after the [transforms](../config-reference-readme-openapi-settings.md) have run |
| `openapi.with-code-samples.yml` | when `openapi.code_samples` is set | The spec with SDK snippets under `x-codeSamples` (or the provider-specific field) |

**Custom file set**
- `targets.openapi.options.files` replaces the defaults with an explicit map [OR][R]:
  - each key is an output filename;
  - its `with` list chooses which features are applied: `code-samples`, `transforms`, both, or neither.
- For example, one file can carry the base spec while a second carries both transforms and samples.

**Relation to the "documented spec"** [DI]
- The spec decorated with code samples is also exposed in two other ways:
  - as an output of the GitHub Action, `documented_spec_path`;
  - at a Stainless-hosted "published documented spec URL" that Studio switches on.
- The OpenAPI target is the third, repository-based route.
- The provider-to-extension mapping (`x-codeSamples`, `x-readme.samples-languages`, `x-stainless-snippets`)
  is set by `openapi.code_samples`. It is documented in [docs platform](../docs-platform.md) and the
  [config reference](../config-reference-readme-openapi-settings.md).

### Editions

| Edition | Change |
|---|---|
| `openapi.2025-10-08` | The initial OpenAPI-target edition, and the default when `edition` is absent [OR][R] |

See [editions](../editions.md).

### Config keys

All keys are from [R]. The shared target keys (`readme_title`, `production_repo`, `screencast`, `skip`,
`keep_files`) are in [config reference — targets](../config-reference-targets.md). This target documents no
`publish` block.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.openapi.edition` | string | oldest (`openapi.2025-10-08`) | Target edition |
| `targets.openapi.production_repo` | string \| null | — | Repo the spec files are pushed to on every build. `#branch` is optional; the default branch is `main` |
| `targets.openapi.options.files` | map of filename → object | the default set above | An explicit list of output files |
| `targets.openapi.options.files.*.with` | array of `code-samples` \| `transforms` (required) | — | The features applied to that file. An empty array gives the base spec |

The spec-level keys that feed this target (`openapi.transforms`, `openapi.code_samples`,
`openapi.code_sample_languages`) are documented in
[config reference — readme, openapi and settings](../config-reference-readme-openapi-settings.md).

### Registry and secrets

- No package registry is involved. Publishing means a push to the production repo on every build; there
  is no release PR or tag step [OR].
- Whether release-please runs on this repo is **UNCONFIRMED**.
- General repo mechanics are in [repo and release](../repo-and-release.md).

### Stainlex owner

- Feature: [F32 — OpenAPI target (decorated spec)](../../02-spec/f32-openapi-target.md).
- The decorated content comes from [F5 — transforms](../../02-spec/f05-openapi-transforms.md) and
  [F36 — code samples](../../02-spec/f36-code-samples.md).
- Stainlex writes the files from the user's own CI. The hosted "documented spec URL" has no stainlex
  equivalent ([P8](../../01-principles/principles.md)).

### Open items

- Whether the base file is named `.json` or `.yml`. [OR] says it follows the input format; the exact rule
  is **UNCONFIRMED**.
- The maturity label (**UNCONFIRMED**).
- Whether `targets.openapi` accepts the shared `publish.github` / `publish.release` blocks. [R] lists none
  (**UNCONFIRMED**).

<!-- source: 03-stainless-reference/targets/php.md -->

## PHP target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `php` target did, so stainlex's
[F27](../../02-spec/f27-php.md) can match it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [PHP] | https://www.stainless.com/docs/sdks/php/ |
| [R] | https://www.stainless.com/docs/reference/config/ (PHP section) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/php-generator-general-availability |
| [AP] | https://github.com/anthropics/anthropic-sdk-php (README) |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) (dodopayments-php, anthropic-php READMEs) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported**; general availability announced **2026-01-08** [PHP], [GA].
- Showcase repos: anthropic-sdk-php, stagehand-php, dodopayments-php [PHP].

### Supported runtime versions

- PHP 8.1+ observed in generated READMEs [AP], [raw 02]; the docs and GA post state no minimum [PHP],
  [GA]. Generator default **UNCONFIRMED**.
- HTTP goes through a PSR-18 client; users without one install e.g. Guzzle [AP]. The GA post says the
  HTTP stack is built on PHP-FIG standards [GA]. Use of PSR-17 factories is **UNCONFIRMED**.

### Language-specific API shape

- **Client.** `new Client(apiKey: ...)` with named arguments; namespace root from `package_name` (e.g.
  `Acme\Client`) [R], [AP].
- **Method call shape.** Named arguments on resource methods (`$client->messages->create(maxTokens: ...,
  model: ...)`), or an equivalent params class; typed array shapes are annotated for static analysis
  [AP], [GA]. Per-call options through a `requestOptions:` argument [AP], [raw 02].
- **Models.** Lightweight value objects implementing interfaces such as `ArrayAccess` and `Stringable`,
  with `::with()` style copies; automatic conversion of times and integers [GA], [raw 02].
- **Pagination.** Page objects implement `IteratorAggregate`; a `pagingEachItem()` helper walks items
  [GA], [raw 02].
- **Streaming.** A `stream: true` style request returns an iterator consumed with `foreach`; SSE and JSONL;
  resources clean up automatically [S], [GA].
- **Escape hatches.** Raw and undocumented requests (`client->request`), `extraQueryParams`,
  `extraBodyParams`, `extraHeaders`, and access to the underlying transport [GA], [raw 02].
- **Names.** Types the generator cannot name get a placeholder (`Php/UnnamedType`) [D].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change |
|---|---|
| `php.2025-10-08` | Initial edition; used when the target has no `edition` [PHP] |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.php` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.php.package_name` | string (required) | — | Root namespace used inside the library (e.g. `Acme\Client`) |
| `targets.php.composer_package_name` | string | placeholder value [SCH] | Composer/Packagist name, `vendor/package` form |
| `targets.php.composer_repository_url` | string (URL) | — | Schema-only key [SCH]: repository URL used by Composer and Packagist |
| `targets.php.edition` | `php.2025-10-08` \| string | oldest | Target edition |
| `targets.php.readme_title` | string | — | README heading |
| `targets.php.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.php.screencast` | string | — | README screencast URL |
| `targets.php.skip` | boolean | false | Skip this target |
| `targets.php.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.php.publish.packagist` | boolean | — | Publish releases to Packagist |
| `targets.php.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.php.publish.release.branch` | string | — | release-please target branch |
| `targets.php.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.php.options` | empty object | — | Declared but has no documented keys |

`targets.php.publish` itself is optional for PHP, unlike most SDK targets [R].

### Registry and secrets

- **Packagist** [PHP]: set `composer_package_name` first (it must be free on Packagist and follow Composer
  naming); connect a Packagist account to GitHub and submit the production repo, which **must be public**;
  copy the "Safe API Token"; add repository secrets `PACKAGIST_USERNAME` and `PACKAGIST_SAFE_KEY`; the
  Stainless GitHub app (or a Stainless API key) must be available to the repo's Actions.

Shared mechanics: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F27 PHP target](../../02-spec/f27-php.md); publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** default PHP floor; PSR-17 use; default timeout; retry defaults in PHP (assumed shared
  contract); full list of `requestOptions` keys.

<!-- source: 03-stainless-reference/targets/python.md -->

## Python target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `python` target did, so stainlex's
[F22](../../02-spec/f22-python.md) can match it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [PY] | https://www.stainless.com/docs/sdks/python/ |
| [R] | https://www.stainless.com/docs/reference/config/ (Python section, `client_settings.python`, `settings.python`) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [WS] | https://www.stainless.com/docs/sdks/configure/websockets/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [CL] | https://www.stainless.com/changelog/products/python |
| [LP] | https://github.com/lithic-com/lithic-python (README, a Stainless-generated SDK) |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported** (GA) [PY]. Showcase repos: openai-python, anthropic-sdk-python,
  metronome-python, stagehand-python, composio-base-py [PY].
- Notable changes: uv became the default package manager for new projects on 2025-12-02 (edition
  `python.2025-11-20`); PyPI trusted publishing via OIDC shipped 2026-02-03 [CL].

### Supported runtime versions

- The docs page does not state a minimum Python version [PY]. **UNCONFIRMED** as a generator default.
- Observed in generated SDKs: Python 3.9+ (lithic-python) [LP]; raw 02 saw 3.9–3.10 across customers
  [raw 02].
- `targets.python.options.python_version_range` lets the customer override the supported range [R].
- Dependencies: httpx for HTTP and Pydantic for response models [raw 02], [LP].

### Language-specific API shape

- **Client.** A sync class and an async class (`AsyncX`); options read their environment variable
  (e.g. `LITHIC_API_KEY`); `environment="sandbox"` picks a named environment [LP], [raw 02].
- **Params and responses.** Request params are `TypedDict`s passed as keyword arguments; responses are
  Pydantic models with `to_json()` / `to_dict()` [LP].
- **Enums** are `Literal[...]` types, not `enum.Enum`, so new server values pass through without an SDK
  upgrade [PY].
- **Nullable vs omitted.** Both read as `None`; `model_fields_set` tells them apart. Unknown response
  fields are kept in `model_extra` [LP].
- **Errors.** `APIError` base; `APIConnectionError` (with `APITimeoutError`) and `APIStatusError` with a
  subclass per status (e.g. `NotFoundError`, `RateLimitError`) [LP].
- **Retries and timeouts.** 2 retries by default; default timeout 1 minute; float seconds or an
  `httpx.Timeout`; per-call overrides via `with_options()` [LP].
- **Pagination.** List methods auto-iterate; manual control through `has_next_page()`,
  `next_page_info()`, `get_next_page()` [LP].
- **Streaming.** Separate streaming methods (not a `stream=True` overload alone): the docs show a
  `.stream(...)` context manager for sync and async iteration [S], [raw 02].
- **WebSockets** (early access, TypeScript and Python only): `connect()` returns a sync or async context
  manager supporting pull iteration or `@connection.on(...)` handlers with `dispatch_events()`; with
  `event_name_separator` set, nested helpers such as `connection.room.send_message(...)` are generated.
  Needs the `websockets` extra [WS].
- **Raw responses.** `.with_raw_response` (then `.parse()`) and `.with_streaming_response` [LP].
- **Undocumented requests.** `client.get` / `client.post` with `cast_to`; `extra_query`, `extra_body`,
  `extra_headers` on any call [LP].
- **Custom HTTP client.** `http_client=DefaultHttpxClient(...)`; the `[aiohttp]` extra with
  `DefaultAioHttpClient()` for the async client [LP].
- **Connection limits.** `client_settings.python.default_http_limits` (`max_connections`,
  `max_keepalive_connections`, `keepalive_expiry`) sets httpx limits [R].
- **Logging.** `<PREFIX>_LOG=info|debug` [LP].
- **Webhooks.** Verification needs the `[webhooks]` extra (renameable via
  `standardwebhooks_extra_name`) [R], [LP].
- **Platform header.** Python adds `X-Stainless-Async` [C].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change | Opt-out |
|---|---|---|
| `python.2025-10-08` | Initial edition; used when the target has no `edition` [PY] | — |
| `python.2025-11-20` | Default package manager changes from Rye to uv [PY], [CL] | `options.use_uv: false` |

PyPI OIDC publishing requires uv, so it requires `python.2025-11-20` or later (or `use_uv: true`) [PY].
The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.python` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.python.package_name` | string (required) | — | Import name (`from <package_name> import ...`) |
| `targets.python.project_name` | string | `package_name` [PY] | PyPI distribution name (`pip install <project_name>`) |
| `targets.python.edition` | `python.2025-11-20` \| `python.2025-10-08` \| string | oldest | Target edition |
| `targets.python.readme_title` | string | — | README heading |
| `targets.python.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.python.screencast` | string | — | README screencast URL (≤ 10 MB video) |
| `targets.python.skip` | boolean | false | Skip this target |
| `targets.python.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.python.publish.pypi` | boolean \| object (required) | — | Publish to PyPI |
| `targets.python.publish.pypi.auth_method` | `api-token` \| `oidc` | `api-token` | `PYPI_TOKEN` secret or OIDC trusted publishing |
| `targets.python.publish.pypi.release_environment` | string | — | GitHub environment for the publish workflow |
| `targets.python.publish.pypi.package_name` | string | — | Deprecated; use `project_name` (`Python/PyPiPackageNameDeprecated`) [D] |
| `targets.python.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.python.publish.release.branch` | string | — | release-please target branch |
| `targets.python.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.python.options.use_uv` | boolean | per edition: false, then true from `python.2025-11-20` | Use uv instead of Rye |
| `targets.python.options.use_eager_iterables` | boolean | — | Schema-only key [SCH]: generate an eager iterable type so Pydantic validates list items up front instead of consuming them lazily |
| `targets.python.options.python_version_range` | string | `>= 3.9` [SCH] | Required Python range for users |
| `targets.python.options.websockets_extra_name` | string | `websockets` [WS] | Name of the pip extra for WebSocket support |
| `targets.python.options.standardwebhooks_extra_name` | string | `webhooks` | Name of the pip extra for Standard Webhooks support |

Related Python-only keys outside `targets` (documented on the [config reference](../config-reference.md)):
`client_settings.python.default_http_limits.*` and `settings.python.license_classifier` (PyPI license
classifier) [R]. Readme examples may add a Python-only `raw_streaming_response` slot [R].

Diagnostics specific to this target include `Python/PackageNameNotAllowed`,
`Python/RequestParamShadowsDefault`, `Python/PublishingWithoutOIDC`, `Python/DuplicateDeclaration`,
`Python/NameNotAllowed` [D]; see the [diagnostics catalogue](../diagnostics-catalogue.md).

### Registry and secrets

- **PyPI, OIDC (recommended).** Add a (pending) trusted publisher on PyPI for the repo with workflow name
  `publish-pypi.yml`, optionally restricted to the environment in `codeflow.release_environment`; set
  `publish.pypi.auth_method: oidc`. Fails with "no access token" under Rye [PY].
- **PyPI, token.** Repository secret `PYPI_TOKEN` [PY].
- **Preview packages.** Successful builds produced hosted installable Python packages [raw 02]; hosted,
  so no stainlex equivalent beyond local artefacts ([P8](../../01-principles/principles.md)).

Publishing mechanics shared by all targets: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F22 Python target](../../02-spec/f22-python.md); WebSockets in [F14](../../02-spec/f14-streaming-and-websockets.md);
  publishing in [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** the generator's default minimum Python version; strict response validation in Python
  (raw 02 gap); whether the config comment's example extra name `websocket` (singular) or the guide's
  `websockets` is the real default (guide says `websockets`).

<!-- source: 03-stainless-reference/targets/ruby.md -->

## Ruby target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `ruby` target did, so stainlex's
[F26](../../02-spec/f26-ruby.md) can match it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [RB] | https://www.stainless.com/docs/sdks/ruby/ |
| [R] | https://www.stainless.com/docs/reference/config/ (Ruby section) |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/ruby-general-availability |
| [AR] | https://github.com/anthropics/anthropic-sdk-ruby (README) |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) (openai-ruby README) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported**; general availability announced **2025-05-06** [RB], [GA]. (Raw 02 had this date
  only from a search snippet; the GA entry confirms it.)
- Showcase repos: anthropic-sdk-ruby, increase-ruby, imagekit-ruby, telnyx-ruby [RB].

### Supported runtime versions

- The GA post names Ruby 3 (for RBS and pattern matching) but no minimum [GA]. Observed floors: Ruby
  3.2+ (anthropic-sdk-ruby) [AR], 3.3+ (raw 02) [raw 02]. Generator default **UNCONFIRMED**.
- Dependencies are minimal: the standard library `net/http` plus `connection_pool` [GA].

### Language-specific API shape

- **Client.** `<RootModule>::Client.new(api_key: ...)`; the key defaults to its environment variable;
  root module and client class names are configurable (`package_name`, `options.client_name`) [R], [AR].
- **Method call shape.** Keyword arguments on resource methods, e.g. `client.messages.create(...)`;
  per-call `request_options:` hash [AR], [raw 02].
- **Types.** Sorbet RBI annotations (no `sorbet-runtime` needed), RBS signatures compatible with steep,
  and YARD docs published to Gemdocs [GA].
- **Models.** `BaseModel` data containers that support pattern matching [GA], [raw 02]; enums are symbols
  and stay open to new values [raw 02].
- **Streaming.** SSE and JSONL streams are Ruby Enumerators (`stream.each`) [GA], [S].
- **Uploads and downloads.** Lazy, with `Pathname` support; also `StringIO` and a `FilePart` helper [GA],
  [raw 02].
- **Raw responses.** `last_response` [raw 02].
- **Undocumented requests.** `client.request` [raw 02].
- **Concurrency.** Thread-safe connection pool [raw 02], [GA].
- **Middleware.** Described as planned at GA [GA]; **UNCONFIRMED** whether it shipped.
- **Limits.** Some pagination types were not yet supported (`Ruby/PaginationTypeUnsupported`); only one
  named model per intersection (`Ruby/MultipleNamedModelsInIntersection`); unsupported schema types pass
  through as `Object` (`Ruby/UnimplementedType`); methods shadowing Ruby built-ins are renamed
  (`Ruby/NameShadowedBuiltin`) [D].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change |
|---|---|
| `ruby.2025-10-08` | Initial edition; used when the target has no `edition` [RB] |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.ruby` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.ruby.gem_name` | string (required) | — | Gem name |
| `targets.ruby.package_name` | string \| null | PascalCase of `gem_name` (`super-acme` → `SuperAcme`) | Root module name |
| `targets.ruby.edition` | `ruby.2025-10-08` \| string | oldest | Target edition |
| `targets.ruby.readme_title` | string | — | README heading |
| `targets.ruby.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.ruby.screencast` | string | — | README screencast URL |
| `targets.ruby.skip` | boolean | false | Skip this target |
| `targets.ruby.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.ruby.publish.rubygems` | boolean (required) | — | Publish to RubyGems |
| `targets.ruby.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.ruby.publish.release.branch` | string | — | release-please target branch |
| `targets.ruby.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.ruby.options.client_name` | string | `Client` | Client class name |

### Registry and secrets

- **RubyGems.** Create an API key with the push privilege (with MFA set to "UI and gem signin" and the key's
  MFA requirement off), store it as repository secret `GEM_HOST_API_KEY`, set `gem_name` and
  `publish.rubygems: true` [RB].
- YARD docs appear on Gemdocs automatically [GA].

Shared mechanics: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F26 Ruby target](../../02-spec/f26-ruby.md); publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** default Ruby floor; middleware support; exact retry/timeout defaults in Ruby (assumed
  to follow the shared contract).

<!-- source: 03-stainless-reference/targets/sql.md -->

## SQL target — `targets.sql`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively; this page records the Stainless **SQL target**. It generated a
PostgreSQL extension that exposes the customer's REST API as typed SQL functions. The owning stainlex
feature is [F33](../../02-spec/f33-sql-target.md).

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [SQL] | https://www.stainless.com/docs/sdks/sql/ |
| [R] | https://www.stainless.com/docs/reference/config/ (the `targets.sql` entry in the top-level table) |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Experimental** [SQL].
- Stainless said it had not been tested exhaustively in production, might lack expected features, and
  could change in breaking ways.
- The first edition is dated `sql.2025-12-08`, so the target dates from around December 2025 [SQL][R].

### Requirements

- **PostgreSQL 14 or later**, with **PL/Python** (`plpython3u`) available. The extension makes its HTTP
  calls from Python running inside the database [SQL].
- PostgreSQL builds compiled from source need `--with-python` [SQL].
- **A `python` target.** The extension depends on the generated Python SDK [SQL].

### What is generated and its shape

**Mapping from API to PostgreSQL** [SQL]

| API concept | PostgreSQL construct |
|---|---|
| Resource | A schema, e.g. `users` |
| Object | A composite type |
| Operation | A SQL function (retrieve, list, create, update, delete) |
| Paginated list | A set-returning function that pages automatically |

**Usage shape**
- Load the extensions: `CREATE EXTENSION plpython3u;`, then `CREATE EXTENSION <extension_name>;` [SQL].
- Set the API key as a database-level setting named `<extension_name>.api_key`. It takes effect in the
  next session [SQL].
- **Call shapes** [SQL]:
  - positional, e.g. a retrieve that takes an ID;
  - named, with `:=`;
  - set-returning lists that are queried with `SELECT * FROM …`.

**Limits**
- PostgreSQL caps function arguments at 100. An operation with more is skipped, with the warning
  `Sql/TooManyFunctionArgs` [D].
- PostgreSQL functions have no HTTP timeout of their own. Stainless advises `statement_timeout` at
  session or database level [SQL].

**Troubleshooting** [SQL]
- `plpython3u` is missing: install the distro's PL/Python package.
- Permission is denied when setting the API key: it needs superuser or `ALTER DATABASE` rights.
- The extension is not found: check `pg_config --sharedir`/extension and the `.control` file, then
  restart the server.

### Editions

| Edition | Change |
|---|---|
| `sql.2025-12-08` | The initial SQL edition, and the default when `edition` is absent [SQL][R] |

See [editions](../editions.md).

### Config keys

All keys are from [R]. `targets.sql` is defined inline in the top-level `targets` table rather than in its
own section. The shared keys `readme_title`, `screencast`, `skip` and `keep_files` are in
[config reference — targets](../config-reference-targets.md).

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.sql.edition` | string | oldest (`sql.2025-12-08`) | Target edition |
| `targets.sql.extension_name` | string (required) | — | The PostgreSQL extension name used in `CREATE EXTENSION`. Must be a valid identifier: lowercase letters, digits and underscores, starting with a letter [SQL] |
| `targets.sql.production_repo` | string \| null | — | Repo the extension is pushed to. `#branch` is optional |
| `targets.sql.publish.pgxn` | boolean (required) | — | Publish to PGXN on release |
| `targets.sql.publish.github.release_assets` | (string \| {name, path})[] | — | Extra files attached to GitHub Releases |
| `targets.sql.publish.release.branch` | string | — | release-please target branch |
| `targets.sql.publish.release.prerelease` | boolean | — | Mark GitHub Releases as pre-releases |
| `targets.sql.options` | object (empty) | — | Reserved. No options are documented |

### Registry and secrets

- **PGXN** (PostgreSQL Extension Network) [SQL]:
  - Merging a release PR tags the version.
  - The extension is then packaged and uploaded to PGXN.
  - Users install it with `pgxn install <extension_name>`.
- The PGXN credentials or secrets the publish workflow needs are **not documented** (**UNCONFIRMED**).
- General release mechanics are in [repo and release](../repo-and-release.md).

### Stainlex owner

- Feature: [F33 — SQL target (Postgres extension)](../../02-spec/f33-sql-target.md).
- It depends on the Python target, [F22](../../02-spec/f22-python.md).
- Keys: [config reference — targets](../config-reference-targets.md).

### Open items

- The PGXN publishing secrets (**UNCONFIRMED**).
- How auth schemes other than a single API key map to database settings (**UNCONFIRMED**).
- How streaming, uploads and webhooks behave in SQL, if they are supported at all (**UNCONFIRMED**).
- Whether the extension pins the Python SDK version it imports (**UNCONFIRMED**).

<!-- source: 03-stainless-reference/targets/terraform.md -->

## Terraform provider target — `targets.terraform`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively; this page records exactly what the Stainless **Terraform** target
generated and how it was configured, so that [F29](../../02-spec/f29-terraform.md) can reproduce it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [TF] | https://www.stainless.com/docs/terraform/ |
| [R] | https://www.stainless.com/docs/reference/config/ (sections `targets.terraform`, `resources.*`, `resources.*.methods.*`) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [X] | https://www.stainless.com/docs/openapi/extensions/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/terraform-provider-general-availability |

Archive copies are at `https://web.archive.org/web/2026*/<url>`, because the Stainless docs may disappear
with the wind-down.

---

### Maturity

- **Two Stainless sources disagree.** The docs page opens by calling the Terraform generator
  experimental, and it links that word to a changelog entry [TF]. The linked entry, dated 2025-05-06,
  announces that the generator is generally available [GA].
- **Recorded status: GA as of 2025-05-06, with a lingering "experimental" banner in the docs.** The
  changelog is the dated, more specific statement. The banner may simply be stale, but that is
  **UNCONFIRMED**.
- Reference provider named in the docs: `cloudflare/terraform-provider-cloudflare` [TF].

### Requirements

- **The Go target is required.** The provider is built on top of the generated Go SDK, so `targets.go`
  must also be enabled [TF]. The GA changelog adds that Stainless switched the Go SDK on automatically
  if it was missing [GA].
- **Repo naming.** The production repo must be named `terraform-provider-<name>`, which is a Terraform
  Registry rule [TF][R].
- **An API that is close to CRUD.** The fewer configuration overrides are needed, the more each
  resource's create, read and update calls share one request/response shape and field names [TF].
- **Go toolchain.** For local testing, `./scripts/bootstrap` installs Go and the dependencies, and
  `go build` produces `terraform-provider-<name>` [TF]. The minimum Go version is **UNCONFIRMED**; it
  follows `targets.terraform.options.go_language_version` or the Go target's own version.

### What is generated

**Resources and data sources**
- Each enabled Stainless resource can become:
  - a Terraform **resource**;
  - **data sources**: a singular lookup and a list form, the latter paged up to a configurable maximum
    row count [TF][R].
- `targets.terraform.options.infer_all_services: true` turns on every resource and data source the
  generator can infer. The docs say this is set for all new projects. When it is false or absent, nothing
  is generated unless a resource opts in with `resources.*.terraform` [TF].

**CRUD mapping**
- Every method is assigned a Terraform role (`resources.*.methods.*.terraform.method`) [R]:
  - `create` must be a POST;
  - `read` and `list` must be a GET;
  - `update` must be a PUT or PATCH;
  - `delete` must be a DELETE;
  - `upsert` creates or updates, via PUT or PATCH;
  - `skip` excludes the method.
- **Identity** [TF][R]:
  - `id_property` names the request or response property that holds the ID; it is used on create.
  - `id_path_param` names the path parameter that carries the ID; it is used on read, update and delete.
- **Update encoding** (`update_behavior`) [R]:
  - `put` replaces the whole resource.
  - `json_merge_patch` sends only the changed fields.
  - When unset, PATCH endpoints use merge-patch and every other verb uses put.

**Configurability**
- Every attribute is required, optional, computed, or computed-and-optional [TF].
- Inference rules [TF]:
  - Required in the create request body → **required**.
  - Not required → **optional**.
  - Only present in create/update responses, or marked read-only → **computed**.
- The `x-stainless-terraform-configurability` extension overrides the inference [TF][X].

**Timeouts**
- `timeouts` adds a timeout attribute to resources. The block takes a custom attribute name and a default
  in milliseconds or ISO 8601 [R].
- It can be set on the target, on a resource, or per method through `default_timeout`.
- It governs the whole Terraform operation, not the per-request HTTP timeout [R].

**State versions and migrations**
- `resources.*.terraform.version` is the resource's schema version. It applies to resources only, not
  data sources, and is normally bumped by one per breaking schema change [R].
- The state migration itself is a hand-written Go function, kept through custom code [TF].
- The docs give examples of breaking changes: renaming a resource, renaming an attribute, removing an
  attribute [TF].

**Missing delete**
- If a resource has no delete endpoint, `unsupported_delete_behavior` decides whether users see a warning
  (`warning`) or nothing (`no_warning`) [R].
- If that key is unset, the diagnostic `Terraform/UnsupportedDeleteBehaviorUnspecified` fires [D].

**Docs and examples**
- Registry-format docs are written under `./docs/resources` and `./docs/data-sources`, with examples
  under `./examples` [TF].
- `targets.terraform.options.generate_docs` enables tfplugindocs output [R].

**Tests**
- **Acceptance tests are the customer's job.** Stainless recommends at least one per resource and data
  source, written with HashiCorp's acceptance-test framework against real infrastructure [TF].
- They run only when `TF_ACC=1` is set [TF].
- `resources.*.terraform.skip_tests_reason` skips generated tests and records why [R].

**Import**
- Whether generated resources support `terraform import` is **not documented** (**UNCONFIRMED**).

### Editions

| Edition | Change |
|---|---|
| `terraform.2025-10-08` | The initial Terraform edition, and the default when `edition` is absent [TF][R] |

The top-level edition does not cascade into this target. See [editions](../editions.md).

### Config keys

Every key below is documented in [R] unless a note says otherwise. Keys that every target shares
(`readme_title`, `screencast`, `skip`, `keep_files`, `publish.github.release_assets`, `publish.release.*`)
are listed once in [config reference — targets](../config-reference-targets.md).

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.terraform.edition` | string | oldest (`terraform.2025-10-08`) | Target edition |
| `targets.terraform.production_repo` | string \| null (required) | — | Repo the Registry publishes from. Must be named `terraform-provider-<name>` |
| `targets.terraform.provider_name` | string (required) | — | Provider name that users import. Usually one word, prefixed by the org name |
| `targets.terraform.publish.hashicorp_registry` | boolean (required) | — | Release to the Terraform Registry |
| `targets.terraform.options.go_module_path_override` | string | `{host}/{full_name}` of the repo | Custom Go module path |
| `targets.terraform.options.go_sdk_package` | string | — | Go SDK package to depend on |
| `targets.terraform.options.go_sdk_version` | string | — | Go SDK version to depend on |
| `targets.terraform.options.go_language_version` | string | — | Go version to build with |
| `targets.terraform.options.infer_all_services` | boolean | true for new projects; absent means off [TF] | Infer every resource and data source from the config |
| `targets.terraform.options.generate_docs` | boolean | `true` [SCH] | Generate tfplugindocs output |
| `targets.terraform.options.timeouts` | boolean \| object | — | Add a timeout attribute to resources |
| `targets.terraform.options.timeouts.name` | string | `timeouts` [SCH] | Attribute name for the timeout |
| `targets.terraform.options.timeouts.default` | number \| string | — | Default operation timeout, in ms or ISO 8601. Overridable per resource or method |
| `targets.terraform.options.data_source.filtering.find_one_by_property_name` | string | `find_one_by` [SCH] | Attribute for the find-one filter on singular data sources |
| `targets.terraform.options.data_source.response_items.collection_property_name` | string | `items` | Attribute holding the list data source's results |
| `targets.terraform.options.data_source.response_items.default_max_rows` | number | `1000` [SCH] | Rows fetched by default |
| `targets.terraform.options.data_source.response_items.max_rows_property_name` | string | `max_items` [SCH] | Attribute users set to cap the row count |
| `resources.*.terraform` | boolean \| object | — | Turn Terraform on or off for one resource, or configure it |
| `resources.*.terraform.name` | string | derived | Terraform resource name (prefixed by the org name) |
| `resources.*.terraform.resource` | boolean | — | Generate the Terraform resource |
| `resources.*.terraform.data_source` | boolean \| object | — | Generate data sources. Takes the same `filtering` / `response_items` object as the target option |
| `resources.*.terraform.timeouts` | boolean \| object (`name`, `default`) | — | Per-resource timeout attribute. Inherited by subresources |
| `resources.*.terraform.unsupported_delete_behavior` | `warning` \| `no_warning` | — | Behaviour when no delete endpoint exists |
| `resources.*.terraform.skip_tests_reason` | string | — | Skip generated tests, with a reason |
| `resources.*.terraform.version` | integer | — | Schema version used for state upgrades |
| `resources.*.methods.*.terraform.method` | `create` \| `read` \| `list` \| `upsert` \| `update` \| `delete` \| `skip` | inferred from verb and path | Terraform role of the endpoint |
| `resources.*.methods.*.terraform.id_path_param` | string | inferred | Path parameter that carries the resource ID |
| `resources.*.methods.*.terraform.id_property` | string | inferred | Property that represents the ID (path, body or response) |
| `resources.*.methods.*.terraform.update_behavior` | `put` \| `json_merge_patch` | merge-patch for PATCH, put otherwise | Update body encoding |
| `resources.*.methods.*.terraform.default_timeout` | number \| string | — | Whole-operation timeout for this method |

**Doc discrepancy.** The configuration example on [TF] writes `package_name` under `targets.terraform`.
The reference [R] lists `provider_name` and has no `package_name` for this target. Stainlex treats
`provider_name` as canonical; whether `package_name` was also accepted there is **UNCONFIRMED**.

### OpenAPI extensions used by this target

These belong in the spec, not the config. The full catalogue is [OpenAPI extensions](../openapi-extensions.md).

| Extension | Placed on | Value | Effect |
|---|---|---|---|
| x-stainless-terraform-configurability | schema property | `required` \| `optional` \| `computed` \| `computed_optional` | Overrides the inferred configurability [X][TF] |
| x-stainless-collection-type | array property | `list` (default) \| `set` | Renders the attribute as a Terraform list or set [X] |
| x-stainless-terraform-always-send | computed or computed-optional property | boolean | On update, always sends the value; if the user did not set it, the value comes from state [X] |
| x-stainless-skip | schema / parameter | `[terraform]` | Common pattern: hide pagination parameters from Terraform (example under the merge transform) [R] |

### Diagnostics specific to Terraform

There are 14 codes in the `Terraform/` category [D]. Each is listed in the
[diagnostics catalogue](../diagnostics-catalogue.md). In summary:

- Errors cover resources that cannot be inferred, untyped properties, unknown union variants, and
  attribute renderings that are not supported.
- Warnings cover unsupported request, response or query types; missing delete behaviour; naming
  collisions; request/response type mismatches on data sources; and invalid values for the three
  Terraform extensions.
- One note flags attributes that look like pagination parameters.

### Registry and secrets

- **Registry setup** [TF]:
  - Connect the production repo to the Terraform Registry through the HashiCorp GitHub App and its
    webhooks.
  - Generate a PGP key. Only RSA or DSA keys are accepted, not the default ECC type, and the public key
    must be published to a keyserver.
- **Repository secrets** [TF]:
  - `GPG_SIGNING_KEY`: the ASCII-armoured private key.
  - `GPG_SIGNING_PASSWORD`: its passphrase.
- **Release flow** [TF]:
  - Set `targets.terraform.publish.hashicorp_registry: true`.
  - Merging the release PR creates a tag. GoReleaser builds and attaches the artefacts, and the Registry
    then imports the release.
- **Beta releases.** The docs recommend a beta release once error diagnostics are cleared and resources
  are tested [TF].
- The general release mechanics are in [repo and release](../repo-and-release.md).

### Stainlex owner

- Feature: [F29 — Terraform provider target](../../02-spec/f29-terraform.md).
- It depends on the Go target, [F23](../../02-spec/f23-go.md).
- Key paths: [config reference — targets](../config-reference-targets.md) and
  [config reference — resources](../config-reference-resources.md).
- Free in stainlex ([P10](../../01-principles/principles.md)).

### Open items

- Whether the target is GA or experimental: the docs banner contradicts the 2025-05-06 changelog
  (**UNCONFIRMED** which reflects final status).
- `terraform import` support and OpenTofu compatibility (**UNCONFIRMED**, both undocumented).
- Defaults for `generate_docs` (`true`), `timeouts.name` (`timeouts`) and `default_max_rows` (`1000`): resolved from [SCH].
- Whether `package_name` is accepted on `targets.terraform` (**UNCONFIRMED**; the docs example only).
- The minimum Go version for the generated provider (**UNCONFIRMED**).

<!-- source: 03-stainless-reference/targets/typescript.md -->

## TypeScript target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `typescript` target (and the
deprecated `node` target it replaced) did, so stainlex's [F21](../../02-spec/f21-typescript.md) can match it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [TS] | https://www.stainless.com/docs/sdks/typescript/ |
| [R] | https://www.stainless.com/docs/reference/config/ (TypeScript, MCP and Node sections) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [WS] | https://www.stainless.com/docs/sdks/configure/websockets/ |
| [V] | https://www.stainless.com/docs/design/runtime-request-validation/ |
| [CL] | https://www.stainless.com/changelog/products/typescript |
| [V2] | https://www.stainless.com/changelog/typescript-sdk-generator-v2/ |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) (README survey of openai-node, lithic-node) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- Stainless labelled TypeScript **fully supported** [TS].
- The current generator is "v2", released **2025-05-06**. It replaced `node-fetch` with the built-in
  `fetch`, removed every runtime dependency, dropped end-of-life Node versions (Node 16 is no longer
  supported) and made several breaking API changes [CL], [V2].
- The older `node` target is **deprecated** in favour of `typescript` [R]. See
  [the node target](#deprecated-node-target) below.
- Showcase repos named by Stainless: openai-node, anthropic-sdk-typescript, lithic-node,
  modern-treasury-node, turbopuffer-typescript [TS].

### Supported runtime versions

| Runtime | Support per [TS] |
|---|---|
| Node.js | 18+ LTS (Node 20+ recommended for TypeScript projects) |
| Deno | 1.28+ |
| Bun | 1.0+ |
| Cloudflare Workers, Vercel Edge Runtime | supported |
| Nitro | 2.6+ (older versions had export-map problems) |
| Browsers (Chrome, Firefox, Safari, Edge) | only when `options.browser.state` allows it |
| React Native | with polyfills for `URL`, `fetch` (streaming-capable) and `crypto.getRandomValues` |
| Jest | 28+, Node environment only (`jsdom` unsupported) |

- Compiler floor: `target` ES2015 or later, `lib` ES2018 or later, `moduleResolution` `bundler` or
  `NodeNext` [TS].
- Runtime type packages: `@types/node` ≥ 18.18.7, `@types/bun` ≥ 1.2.0, `@cloudflare/workers-types` [TS].
- TypeScript compiler version floor ≥ 4.9 was observed in generated READMEs, not stated by the docs
  [raw 02]. **UNCONFIRMED** as a generator guarantee.

### Language-specific API shape

- **Dependencies.** Zero runtime dependencies; HTTP goes through the platform `fetch` [TS], [V2].
- **Client.** A class constructed with an options object; options declared in `client_settings.opts`
  appear as camelCase constructor fields (e.g. `petStoreVersion`) [C].
- **Models.** Request and response types are type-level constructs (interfaces and discriminated
  unions), never runtime classes. Stainless chose this for bundle size, speed, forward compatibility and
  exhaustive `switch` checking, and because `instanceof` breaks with duplicate package copies [TS].
- **Property names.** JSON property names are kept exactly as the API sends them; there is no
  snake_case-to-camelCase mapping and no plan to add one [TS].
- **No runtime request validation.** Shape is checked by the type system only; value constraints are
  left to the API [V].
- **Streaming.** A method whose `streaming.param_discriminator` is set gets a `stream: true` overload; the
  result is async-iterable (`for await`) and also emits events such as `chunk` [S], [raw 02].
- **WebSockets** (early access, TypeScript and Python only). Generates a per-resource WebSocket class
  with an event-emitter API and typed `send`; separate Node (needs the `ws` package) and browser entry
  points. A browser client is generated only when the auth scheme works without custom headers [WS].
- **Raw responses.** `.asResponse()` and `.withResponse()` [raw 02].
- **Undocumented requests.** Generic `client.get` / `client.post` verbs [raw 02].
- **Custom HTTP client.** `fetch` and `fetchOptions` client options (proxies via undici, Bun or Deno)
  [raw 02].
- **Logging.** A `logLevel` option, a `<PREFIX>_LOG` environment variable and a pluggable logger (e.g.
  pino); auth headers are redacted at debug level [raw 02].
- **File uploads.** `toFile`, `File`, fetch `Response` and Node `ReadStream` are accepted [C], [raw 02].
- **Browser guard.** With `browser.state: dangerous_allow`, users must pass `dangerouslyAllowBrowser:
  true` [TS].
- **Tree shaking** (`options.enable_treeshaking: true`): the package ships both ESM (`.mjs`) and CJS
  output, a lightweight base class per resource, and a `tree-shakable` entry point exporting
  `createClient(...).withResources({...})` so bundlers can drop unused resources [TS].
- **MCP server.** `options.mcp_server` adds a `packages/mcp-server` subpackage; see [MCP server](mcp.md) [R].
- Shared behaviour (retries, timeouts, errors, pagination, headers) is documented once in
  [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change | Opt-out |
|---|---|---|
| `typescript.2025-10-08` | Initial edition; used when the target has no `edition` [TS] | — |
| `typescript.2025-10-10` | Default package manager changes from yarn to pnpm [TS] | `options.package_manager: yarn` |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.typescript` keys

Source for every row: [R], unless stated. "—" means no default is documented.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.typescript.package_name` | string (required) | — | Import name and `package.json` name |
| `targets.typescript.edition` | `typescript.2025-10-10` \| `typescript.2025-10-08` \| string | oldest (`typescript.2025-10-08`) [E] | Target edition |
| `targets.typescript.readme_title` | string | — | README heading, rendered as `<Title> API Library` |
| `targets.typescript.production_repo` | string \| null | — | Linked production repo `org/repo`, optional `#branch` (default branch `main`) |
| `targets.typescript.screencast` | string | — | URL of an .mp4/.webm/.mov under 10 MB shown in the README |
| `targets.typescript.skip` | boolean | false | Skip generating this target |
| `targets.typescript.keep_files` | string[] | — | Repo-relative paths codegen must not delete |
| `targets.typescript.publish.npm` | boolean \| object (required) | — | Publish to npm |
| `targets.typescript.publish.npm.auth_method` | `access-token` \| `oidc` | `access-token` | npm auth: `NPM_TOKEN` secret or OIDC trusted publishing |
| `targets.typescript.publish.npm.release_environment` | string | — | GitHub environment for the npm publish workflow |
| `targets.typescript.publish.jsr` | boolean \| object | — | Publish to JSR |
| `targets.typescript.publish.jsr.package_name` | string (required in object form) | — | JSR package name, e.g. `@scope/name` |
| `targets.typescript.publish.jsr.use_access_token` | boolean | false (OIDC) | Use a `JSR_TOKEN` access token instead of GitHub OIDC |
| `targets.typescript.publish.jsr.release_environment` | string | — | GitHub environment for the JSR publish workflow |
| `targets.typescript.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra files uploaded to the GitHub Release after publishing |
| `targets.typescript.publish.release.branch` | string | — | Branch release-please targets for release PRs and the changelog |
| `targets.typescript.publish.release.prerelease` | boolean | — | Mark GitHub Releases as pre-releases |
| `targets.typescript.options.mcp_server` | boolean \| object | — | Generate the MCP server subpackage; subkeys on [MCP server](mcp.md) |
| `targets.typescript.options.browser.state` | `allow` \| `disallow` \| `dangerous_allow` | `disallow` for most SDKs per [TS]; the schema default is `allow` [SCH] (conflict, UNCONFIRMED which applied) | Whether the SDK runs in a browser |
| `targets.typescript.options.browser.message` | string | — | Error message thrown when browser use is blocked |
| `targets.typescript.options.browser.headers` | map string→string | — | Headers sent on requests made from a browser |
| `targets.typescript.options.node_migration.previous_version` | string | — | Version quoted in the generated node→typescript `MIGRATION.md` |
| `targets.typescript.options.node_migration.migrated_version` | string | — | New version quoted in that guide |
| `targets.typescript.options.enable_treeshaking` | boolean | — (off) | Emit tree-shakable output |
| `targets.typescript.options.package_manager` | `pnpm` \| `yarn` | per edition: yarn, then pnpm from `typescript.2025-10-10` [TS] | Package manager for install and build |

Notes:
- The TypeScript docs page also lists `npm` as a `package_manager` value in a comment, while the config
  reference enum allows only `pnpm` and `yarn` [TS], [R]. **UNCONFIRMED** whether `npm` was accepted.
- `TypeScript/NpmPackageNameNotValid` (error) rejects invalid npm names, and
  `TypeScript/PublishingWithoutOIDC` (warning) flags token-based publishing; see the
  [diagnostics catalogue](../diagnostics-catalogue.md).

### Deprecated `node` target

`targets.node` used the pre-v2 generator (`node-fetch`) [R], [TS]. Its keys were the shared ones
(`readme_title`, `production_repo`, `screencast`, `skip`, `keep_files`, `publish.github.release_assets`,
`publish.release.*`), plus [R]:

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.node.edition` | `node.2025-10-08` \| string | oldest | Target edition |
| `targets.node.package_name` | string (required) | — | Import and `package.json` name |
| `targets.node.publish.npm` | boolean (required) | — | Publish to npm (no object form, no OIDC) |
| `targets.node.publish.jsr` | boolean \| object | — | Same shape as the TypeScript JSR object |
| `targets.node.options.mcp_server` | boolean \| object | — | MCP subpackage |
| `targets.node.options.browser.state` / `.message` / `.headers` | as TypeScript | — | Browser guard |

**Migration path** documented by Stainless [TS]: resolve any open conflict PR; add a `typescript` target
with the same `package_name`, `production_repo: null`, `publish.npm: false` and `node_migration`
versions; build and review the generated `MIGRATION.md` in the new staging repo; then point the
`typescript` target at the production repo, enable npm publishing and remove `node` (never build with both
targets on the same `production_repo`). The release PR then carries a major bump if the SDK is past 1.0.

### Registry and secrets

- **npm, OIDC (recommended).** npm only allows trusted publishing on an existing package, so the first
  release is published by hand from `dist/`. Then a GitHub Actions trusted publisher is added on npm with
  workflow file `publish-npm.yml`, optionally restricted to the environment named in
  `codeflow.release_environment`, and `publish.npm.auth_method: oidc` is set [TS]. OIDC support shipped
  2026-01-05 [CL].
- **npm, token.** Secret `NPM_TOKEN` (classic Automation token, or a granular token with read/write; granular
  tokens expire after 90 days). Scoped packages need a granular token for the right org, and 2FA-on-publish
  must be off [TS].
- **JSR.** Default is GitHub OIDC: link the repo to the JSR package and allow unrestricted publishing so
  the Stainless app can publish. Alternative: secret `JSR_TOKEN` with `use_access_token: true` [TS].
- **Preview packages.** Any TypeScript build was installable from a `pkg.stainless.com` URL keyed by repo
  and git SHA (from 2025-04-24) [CL]. This was hosted and has no stainlex equivalent beyond local tarballs
  ([P8](../../01-principles/principles.md)).

Publishing mechanics shared by all targets: [repo and release](../repo-and-release.md).

### Stainlex owner

- Target: [F21 TypeScript target](../../02-spec/f21-typescript.md); MCP option: [F31](../../02-spec/f31-mcp-server.md).
- Shared runtime: [SDK runtime features](../sdk-runtime-features.md); keys:
  [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  publishing: [repo and release](../repo-and-release.md), [F39](../../02-spec/f39-publishing.md).

### Open items

- **UNCONFIRMED:** whether `package_manager: npm` was valid; the TypeScript compiler floor (4.9 observed
  only); exact `defaultHeaders` / `defaultQuery` client options (raw 02 gap).

