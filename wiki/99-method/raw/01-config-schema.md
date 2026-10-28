# Raw evidence 01 — the `stainless.yml` config schema

> **Immutable record.** Verbatim output of research agent 1 (Explore, web only), retrieved 2026-10-28.
> Brief: "inventory the COMPLETE schema of the Stainless config file, paraphrased, source URL per section,
> mark anything unconfirmed as UNCONFIRMED." Do not edit; correct findings in the wiki page that uses them
> and note the discrepancy there.
>
> Archive links for every source: `https://web.archive.org/web/2026*/<source url>`.

---

I've assembled the inventory below. Stainless documents almost the entire config schema publicly, so most of this is confirmed from the official reference. The machine schema at `app.stainless.com/config.schema.json` returned HTTP 522 on every attempt, and no public repo commits a full real `stainless.yml` (SDK repos only carry `.stats.yml`), so those two sources could not be used for cross-checking.

Primary sources:
- **R** = Config reference: https://www.stainless.com/docs/reference/config/ (fuller text at `/docs/reference/config/index.md`)
- **E** = Editions: https://www.stainless.com/docs/reference/editions/

## 1. Top-level keys (R)

The file is `stainless.yml`. The reference example begins with a `# yaml-language-server: $schema=https://app.stainless.com/config.schema.json` line; an older mirrored config referenced `app.stainlessapi.com/config-internal.schema.json`.

| Key | Type | Purpose |
|---|---|---|
| `edition` | date string (`2025-10-08`, `2025-10-10`, `2026-01-30`, `2026-02-23`, `2026-05-06`) | Opts into newer, breaking defaults |
| `organization` | object, **required** | Org name and contact/security info |
| `targets` | map of language → target | Which SDKs to build and how to publish them |
| `environments` | map of name → base URL | First entry is the default |
| `resources` | map of name → Resource | SDK structure; special keys `$shared` and `$client` |
| `readme` | object | Example snippets for the README |
| `settings` | object | Settings applied to every SDK |
| `query_settings` | object | Query-string serialization |
| `multipart_settings` | `{array_format}` | Multipart array serialization (`comma`, `repeat`, `indices`, `brackets`) |
| `security` | array of `{scheme: [scopes]}` | Overrides the OpenAPI top-level `security` |
| `security_schemes` | map | Overrides `components.securitySchemes` |
| `client_settings` | object | Client constructor options, retries, timeouts, headers |
| `pagination` | one scheme or an array | Named page types |
| `unspecified_endpoints` | string[] | Endpoints deliberately ignored, e.g. `post /internal` |
| `codeflow` | object | GitHub release automation |
| `custom_casings` | map | Word casing and initialisms |
| `openapi` | object | Spec transforms and code-sample output |
| `streaming` | object | Global SSE event handling |
| `constants` | `{package: map}` | Constants exported from the root package (Python and TypeScript only) |
| `diagnostics` | `{ignored}` | Silences specific generator warnings |

## 2. Nested keys

**`organization`** (R): `name` (required, lowercase; doubles as the default client name), `docs`, `contact`, `security_contact` (defaults to `contact`), `security_policy_url`, `security_policy_terms`, `github_org`, `upload_spec` (bool; publishes the spec and enables mock-server tests in CI).

**`resources.<name>`** (R; guide at https://www.stainless.com/docs/sdks/configure/):
- `methods`: map of name → either the string shorthand `"get /path"` or a Method object.
- `models`: map of name → either a schema string (`"#/components/schemas/X"` or just `"X"`) or a Model object.
- `subresources`: nested Resources, giving calls like `client.a.b.list`.
- Other keys: `description`, `custom`, `standalone_api`, `use_namespace_in_type_names`, `deprecated` (string or per-language map), `document` (bool), `mcp` (bool or `{tags}`), `default_request_options.headers`, `skip` (bool or language list), `only` (language list), `terraform` (bool or object with `name`, `timeouts`, `resource`, `data_source`, `unsupported_delete_behavior`, `skip_tests_reason`, `version`).
- `$shared` may contain models only. `$client` holds methods that sit directly on the client.
- Language values used by `skip`/`only`: `node`, `typescript`, `python`, `go`, `java`, `kotlin`, `ruby`, `terraform`, `cli`, `php`, `csharp`, `sql`, `http`, `openapi`.

**Method object** (R):
- `type` picks the variant: `http` (default), `websocket`, `webhook_unwrap`, or `alias`.
- HTTP methods:
  - `endpoint` (required)
  - `paginated` (bool or a page-scheme name)
  - `unwrap_response` (string or false)
  - `positional_params` (string[])
  - `body_param_name`
  - `skip_test_reason` (string or per-language map)
  - `default_request_options` (`timeout` in ms or ISO 8601, `max_retries`)
  - `docs.response_property`
  - `streaming` (`type` sse/jsonl, `param_discriminator` (string or null), `params_type_name`, `stream_event_model`, `method_name`, `synthesize_event_and_data_properties`, `skip`)
  - `terraform` (`method` create/read/list/upsert/update/delete/skip, `id_path_param`, `id_property`, `update_behavior` put/json_merge_patch, `default_timeout`)
  - `mcp` (bool or `{tags, tool_name, description}`)
  - `cli` (`enabled`, `filter` as GJSON, `format`)
  - plus `skip`, `only`, `deprecated`, `document`
- `webhook_unwrap`: `event_types`, `webhook_key_opt` (string, `{name, encoding: base64|utf-8}`, or null), `discriminator`, `description`, `summary`.
- `websocket` (experimental; TypeScript and Python only): `path`, `client_event_schema_uri`, `server_event_schema_uri`, `query_params_schema_uri`, `event_name_separator`.
- `alias`: `to`, the name of another method in the same resource.

**Model object** (R):
- Normal model: `type: model`, `openapi_uri` (required; a ref, bare name, or JSONPath/JMESPath query), `deduplicate` (string[]), `force_generation`, `force_params_generation`, `param_model` (`$resource.$model`), `skip`, `only`, `deprecated`.
- Alias: `type: alias` with `to: resource.model`.

**`pagination`** entries (R; guide at https://www.stainless.com/docs/sdks/configure/pagination/):
- Entry keys: `name`, `type` (`offset`, `cursor`, `cursor_id`, `cursor_url`, `page_number`, `fake_page`), `request` and `response` (maps written as OpenAPI-style schema fragments), `param_location` (query or body), `description`, `continue_on_empty_items`.
- Each field's role comes from an `x-stainless-pagination-property` block: `purpose`, plus optional `from_header`, `is_top_level_array`, `required`.
- Purposes common to all types: `items`, `has_next_page`, `max_per_page`.
- Purposes per type:
  - offset: `offset_count_param`, `offset_total_count_field`, `offset_count_start_field`
  - cursor: `next_cursor_param`, `previous_cursor_param`, `next_cursor_field`
  - cursor_id: `cursor_item_id`, `next_cursor_id_param`, `previous_cursor_id_param`
  - cursor_url: `cursor_url_field`
  - page_number: `page_number_param`, `current_page_number_field`, `total_page_count_field`
- Methods whose names start with `list_` are paginated automatically when they match a scheme; any other method needs `paginated:`.
- `fake_page` appears in the reference but the guide never explains it (UNCONFIRMED what it does).

**`client_settings`** (R; https://www.stainless.com/docs/sdks/configure/client/):
- Top-level keys: `opts`, `default_client_name`, `default_client_example_name`, `default_env_prefix`, `idempotency.header`, `omit_stainless_headers`, `default_headers`, `default_timeout` (default 60s), `default_retries` (`max_retries`, `initial_delay_seconds`, `max_delay_seconds`; defaults 2, 0.5s, 8s), `response_headers`, `python.default_http_limits` (`max_connections`, `max_keepalive_connections`, `keepalive_expiry`).
- Each `opts.<name>` entry: `type` (boolean/number/string/integer), `description`, `example`, `default`, `nullable`, `read_env`, `auth: {security_scheme, role}` (role is value/username/password/client_id/client_secret), `server_variable` (fills a `{var}` in an environment URL), `send_in_header`, `send_as_query_param`, `send_as_body_param`, `send_as_path_param`, `required_in_tests`.

**`targets.<lang>`** (R):
- Keys shared by every target: `edition` (e.g. `typescript.2025-10-10`), `production_repo` (string or null), `readme_title`, `screencast`, `skip`, `keep_files`, `publish.github.release_assets`, `publish.release` (`branch`, `prerelease`).
- **typescript**: `package_name`; publish to `npm` (bool or `{auth_method: access-token|oidc, release_environment}`) and `jsr`; `options` are `mcp_server` (bool or object: `package_name`, `enable_code_tool`, `enable_docs_tool`, `generate_cloudflare_worker`, `instructions`, `oauth_resource_metadata`, `publish.docker`), `browser` (`state` allow/disallow/dangerous_allow), `node_migration`, `enable_treeshaking`, `package_manager` (pnpm/yarn).
- **node**: deprecated; use `typescript` instead.
- **python**: `package_name`, `project_name`; publish to `pypi` (`auth_method` api-token/oidc); `options` are `use_uv`, `python_version_range`, `websockets_extra_name`, `standardwebhooks_extra_name`.
- **go**: `package_name`; `options` are `go_module_path_override`, `option_package_name`, `client_name`, `go_language_version`, `code_style`, `enable_v2`, `union_property_getters`, `subtle_union_naming`, `remove_params_suffix`, `path_param_encoding`, `escape_html_in_json`, `nullable_map_items`, `back_compat_options_field_name`.
- **java / kotlin**: `reverse_domain`; publish to `maven` (`group_id`, `artifact_id`, `sonatype_platform`, `sonatype_host`) plus `docs`, `proguard`, `graalvm_metadata`, `spring_boot_starter`; `options.gradle_properties`.
- **ruby**: `gem_name`, `package_name`, `publish.rubygems`, `options.client_name`.
- **php**: `package_name`, `composer_package_name`, `publish.packagist`.
- **csharp**: `package_name`, `publish.nuget`, `strong_name`, `options.language_version`.
- **terraform**: `provider_name`, `publish.hashicorp_registry`, plus options covering the Go SDK, docs, timeouts and data sources.
- **cli**: `binary_name`, default output formats, `publish.homebrew`.
- **openapi**: `options.files.<name>.with` (code-samples and/or transforms).
- **sql**: `extension_name`, `publish.pgxn`.

**`readme`** (R; https://www.stainless.com/docs/sdks/configure/readme/):
- `example_requests` covers `default`, `headline`, `errors`, `retries`, `nested_params`, `http_agent`, `raw_response`, `timeouts`, `default_headers`, `pagination`, `streaming` and `file_uploads`, plus per-language overrides (Python adds `raw_streaming_response`).
- Each example is `{type: request, endpoint, params, response_property, assign_to}`; file uploads also take `file_param` and `file_path`.
- Other keys: `example_types` and `include_stainless_attribution`.

**`settings`** (R): `license` (Apache-2.0, MIT, or a custom `{name, contents, extension}`), `per_endpoint_security`, `file_header`, `mock_server` (only `steady`), `disable_mock_tests`, `unwrap_response_fields`, `unwrap_multiproperty_response_fields`, `positional_params: false`, `require_websocket_dependencies`, `suggest_all_potential_models`, `python.license_classifier`.
- The editions page also names `settings.normalizer: v1` and `prefer_title_over_refnames`. Neither appears in the config reference, and the editions page doesn't say which section `prefer_title_over_refnames` belongs to (UNCONFIRMED placement).

**Other sections** (R):
- `query_settings`: `nested_format` is brackets (default) or dots; `array_format` is comma (default), repeat, indices or brackets.
- `security_schemes`: OpenAPI-style http bearer/basic/digest, apiKey (`in`, `name`) and oauth2 `flows`. Stainless adds an `x-stainless-auth` block with `scheme_keyword` and `disable_base64`.
- `streaming.on_event[]`: each handler has `kind` (event/data/fallthrough), `handle` (yield/done/error/break/continue), `event_type`, `data_starts_with`, `error_property`. Handlers are evaluated in order and the first match wins. Guide: https://www.stainless.com/docs/sdks/configure/streaming/
- `openapi.transforms[]`: each entry is `{command, reason, args}`. Commands are update (`target`, `value`, `template`), append, merge, remove (`keys`), copy and move (`from`, `to`). A target may also be `{matches_schema, ignore}`. The config reference shows the entry without `command`; the transforms reference includes it. Reference: https://www.stainless.com/docs/openapi/transforms/reference/
- `openapi.code_samples`: either a provider name string, or booleans for `readme`, `x-codeSamples`, `redocly`, `mintlify`, `bump.sh`, `gitbook`, `stainless`. `openapi.code_sample_languages` lists the languages.
- `custom_casings.<term>`: `{initialism: bool}` or `{snake, pascal, capital, camel}`. The reference also lists a `{singular, plural}` form.
- `codeflow`: `release_environment`, `publish_packages`, `reviewers`, `code_owners`, `detect_breaking_changes`.
- `diagnostics.ignored`: maps a diagnostic name (e.g. `Model/NotFound`) to `true` or to a list of `{location|target, reason}`. Full list of diagnostics: https://www.stainless.com/docs/reference/diagnostics/

**`.stats.yml`** is not the config. Stainless writes it into each generated SDK repo. The ones I checked (anthropic-sdk-python, cloudflare-python) contain only `configured_endpoints: N`. I have seen other keys in such files before (`openapi_spec_url`, `openapi_spec_hash`, `config_hash`), but could not confirm them here (UNCONFIRMED).

## 3. Versioning (E)

- There are two kinds of edition:
  - Top-level editions are dated: `2025-10-08` (original behavior), `2025-10-10` (no changes; default for new projects), `2026-01-30` (per-endpoint security on), `2026-02-23` (union variants named from the schema `title`), `2026-05-06` (V2 spec normalizer).
  - Language editions carry a prefix, e.g. `python.2025-11-20`, `go.2026-04-15`.
- **When `edition` is missing, the oldest edition applies.**
- **The top-level edition does not carry over to targets;** each target needs its own `edition`.
- Each breaking default can still be turned off individually, e.g. `settings.per_endpoint_security: false` or `settings.normalizer: v1`.

## 4. Illustrative YAML (assembled from the docs, not copied from a real customer file)

```yaml
# yaml-language-server: $schema=https://app.stainless.com/config.schema.json
edition: 2026-01-30
organization: { name: acme, docs: https://docs.acme.com, contact: dev@acme.com }
targets:
  typescript: { package_name: acme, production_repo: acme/acme-node, edition: typescript.2025-10-10, publish: { npm: true } }
  python: { package_name: acme, project_name: acme-sdk, publish: { pypi: true } }
environments: { production: https://api.acme.com, sandbox: https://sandbox.acme.com }
client_settings:
  opts:
    api_key: { type: string, read_env: ACME_API_KEY, auth: { security_scheme: BearerAuth } }
  idempotency: { header: Idempotency-Key }
  default_retries: { max_retries: 2, initial_delay_seconds: 0.5, max_delay_seconds: 8 }
query_settings: { nested_format: brackets, array_format: comma }
pagination:
  - name: cursor_page
    type: cursor
    request:
      after: { type: string, x-stainless-pagination-property: { purpose: next_cursor_param } }
    response:
      data: { type: array, items: { type: object } }
      next_cursor: { type: string, x-stainless-pagination-property: { purpose: next_cursor_field } }
resources:
  $shared: { models: { address: Address } }
  $client: { methods: { health: get /health } }
  accounts:
    models: { account: "#/components/schemas/Account" }
    methods:
      list: get /accounts
      retrieve: { endpoint: get /accounts/{id}, positional_params: [id] }
      create: { endpoint: post /accounts, skip_test_reason: needs fixtures }
    subresources:
      cards: { methods: { list: { endpoint: get /accounts/{id}/cards, paginated: cursor_page } } }
streaming: { on_event: [ { data_starts_with: "[DONE]", handle: done }, { kind: fallthrough, handle: yield } ] }
readme:
  example_requests:
    default: { type: request, endpoint: post /accounts, params: { name: Jane } }
    headline: { type: request, endpoint: get /accounts/{id}, params: { id: acc_1 } }
    pagination: { type: request, endpoint: get /accounts, params: { limit: 10 } }
settings: { license: Apache-2.0 }
unspecified_endpoints: [ "post /internal/debug" ]
openapi:
  transforms:
    - { command: remove, reason: hide internal field, args: { target: "$.components.schemas.Account.properties.internal" } }
codeflow: { detect_breaking_changes: true }
diagnostics: { ignored: { Model/NotFound: true } }
```

## 5. Gaps (UNCONFIRMED)
- The JSON schema at `app.stainless.com/config.schema.json` could not be fetched (HTTP 522), so required/optional flags beyond `organization`, `package_name` and `endpoint` have not been checked against it.
- Where `prefer_title_over_refnames` lives, and the exact form of `settings.normalizer`.
- What `fake_page` pagination does.
- What `client_settings.response_headers` is for (the reference gives no description).
- Every `.stats.yml` key other than `configured_endpoints`.

Per-endpoint `x-stainless-*` OpenAPI extensions (https://www.stainless.com/docs/openapi/extensions/) live in the spec rather than in `stainless.yml`, so I did not inventory them here. A migration tool must handle those as well.

---

## Addendum (orchestrator, 2026-10-28) — schema recovery attempt

Before the wiki was written, the machine schema was sought from every available source:

| Source | Result |
|---|---|
| `https://app.stainless.com/config.schema.json` | HTTP 522 (origin unreachable), retried |
| npm `stainless-language-server` | does not exist on the public registry (E404) |
| archive.org Wayback availability + CDX APIs | HTTP 429 / empty result |
| `github.com/stainless-api/stainless-api-cli` | repo exists (generated Go CLI); no schema file at root |
| Open VSX `stainless/vscode-stainless` | **exists** — may bundle the schema; not downloaded (requires a file download, deferred to the user) |

`stainless-api-cli/.stats.yml` confirms the three keys marked UNCONFIRMED above:
`configured_endpoints`, `openapi_spec_url`, `openapi_spec_hash`, `config_hash`.

**Consequence:** decision D5 is worded "accepts every *documented* `stainless.yml` key"; schema completeness
is a recorded gap (open question Q8).
