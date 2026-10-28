# Raw evidence 02 — generated SDK runtime features and per-target options

> **Immutable record.** Verbatim output of research agent 2 (Explore, web only), retrieved 2026-10-28.
> Brief: "inventory what the GENERATED SDKs contain and the per-target options; cross-language runtime
> feature set; per target; tests/mock server/README/api.md/changelog; source URL per item; UNCONFIRMED where
> unverified." Do not edit; correct findings in the wiki page that uses them.
>
> Archive links for every source: `https://web.archive.org/web/2026*/<source url>`.

---

This inventory is built from the Stainless docs, its changelog and blog, and the generated SDK READMEs of OpenAI, Lithic, Dodo Payments, Courier, Arcade and Anthropic. OpenAI customizes its READMEs, so I treat Lithic's as closer to what the generator produces by default. **C# runtime behaviour is barely verified:** only the error hierarchy and the .NET floor came from READMEs I could read in full.

## 1. Features shared by every language

**Main sources:**
- Docs: [client settings](https://www.stainless.com/docs/sdks/configure/client/), [pagination](https://www.stainless.com/docs/sdks/configure/pagination/), [streaming](https://www.stainless.com/docs/sdks/configure/streaming/), [webhooks](https://www.stainless.com/docs/sdks/configure/webhooks/), [config reference](https://www.stainless.com/docs/reference/config/).
- READMEs: [openai-python](https://github.com/openai/openai-python), [openai-node](https://github.com/openai/openai-node), [openai-go](https://github.com/openai/openai-go), [openai-java](https://github.com/openai/openai-java), [openai-ruby](https://github.com/openai/openai-ruby), [lithic-node](https://github.com/lithic-com/lithic-node), [lithic-python](https://github.com/lithic-com/lithic-python), [lithic-go](https://github.com/lithic-com/lithic-go), [lithic-java](https://github.com/lithic-com/lithic-java), [lithic-kotlin](https://github.com/lithic-com/lithic-kotlin), [dodopayments-php](https://github.com/dodopayments/dodopayments-php).

**Editions (important for a clone).** Each target has dated editions that pin generator behaviour, e.g. `typescript.2025-10-08` and `python.2025-11-20` (which makes uv the default instead of Rye). A top-level `edition` also exists; `2026-01-30` turns on per-endpoint security. Sources: the per-language docs pages and the [changelog](https://www.stainless.com/changelog/).

**Auth** (`security`, `security_schemes`, `client_settings.opts[*].auth`):
- Supported: Bearer, API key in a header, Basic (options with `role: username` and `role: password`), and multiple API keys.
- OAuth2 client credentials is a paid feature; the SDK fetches, caches and refreshes the token.
- Nothing is generated for the OAuth authorization-code flow; the user supplies a Bearer token.
- `x-stainless-auth.scheme_keyword` sets a custom prefix such as `Token`.
- Options can set `read_env`, `default`, `nullable` and `send_in_header`.
- API keys in the query string: UNCONFIRMED.

**Environments.** Named base URLs (Lithic offers `environment: 'sandbox'`, `.sandbox()` and `WithEnvironmentSandbox()`) plus a `*_BASE_URL` environment variable. The top-level `environments` key exists, but I did not read its schema.

**Retries** (`client_settings.default_retries`):
- 2 retries (3 attempts total), exponential backoff starting at 0.5s, capped at 8s, with 25% jitter.
- Retried: connection errors, 408, 409, 429 and 5xx.
- A response header `X-Should-Retry: true/false` overrides the decision. `Retry-After` and `Retry-After-Ms` are honoured when the value is positive and under 60s.
- `max_retries: 0` turns retries off.

**Timeouts** (`client_settings.default_timeout`, ISO 8601 or milliseconds):
- The generator default appears to be 60s. That is my inference: every Lithic SDK shows 1 minute, and OpenAI overrides it to 10 minutes.
- Go has no default timeout; it relies on `context` deadlines plus `WithRequestTimeout`, which applies to each attempt.
- A timeout raises a timeout error, and the request is retried.

**Idempotency.** `client_settings.idempotency.header` sends `stainless-retry-{uuid}` on non-GET requests and keeps the value stable across retries. A per-request idempotency-key option: UNCONFIRMED.

**Pagination:**
- Five types: `cursor`, `cursor_id` (the recommended default), `cursor_url`, `offset`, `page_number`.
- Config maps request and response fields through `x-stainless-pagination-property` purposes, and also supports `from_header`, `is_top_level_array` and `param_location: query|body`.
- `list_*` methods are matched automatically; `paginated: true|<scheme>` opts other methods in.
- Every SDK gets an auto-iterator plus manual `hasNextPage`/`getNextPage`.

**SSE streaming:**
- Method-level keys: `streaming.param_discriminator` (e.g. `stream`, or `null` when the endpoint always streams), `stream_event_model`, `params_type_name`.
- Top-level `streaming.on_event` holds ordered handlers that match on `event_type`, `data_starts_with` or `kind: fallthrough`.
- Each handler takes one action: `yield`, `done`, `break`, `error` or `continue`, with an optional `error_property`.
- Python and Go generate separate streaming methods; TypeScript and PHP use a `stream: true` overload.

**WebSockets.** Early access, TypeScript and Python only, declared as a method with `type: websocket` ([docs](https://www.stainless.com/docs/sdks/configure/websockets/)).

**File uploads.** Generated from `multipart/form-data` properties with `format: binary`:
- TypeScript: `toFile`, `toStreamingFile`, `File`, fetch `Response`, `ReadStream`.
- Python: bytes, file-like objects, `PathLike`, or a `(name, content, mime)` tuple.
- Go: `io.Reader`, with a `File()` helper to set name and type.
- Java/Kotlin: `Path`, `InputStream`, `byte[]`, `MultipartField`.
- Ruby: `Pathname`, `StringIO`, `FilePart`.
- `multipart_settings.array_format` controls how arrays are encoded.

**Webhooks** (paid feature):
- A method with `type: webhook_unwrap`, a `discriminator` and `webhook_key_opt`.
- Verification follows the Standard Webhooks spec: HMAC-SHA256 over the `webhook-id`, `webhook-timestamp` and `webhook-signature` headers, with an optional `whsec_` key prefix.
- Leaving out `webhook_key_opt` produces an unverified variant.
- Method names are up to the customer: OpenAI uses `unwrap`/`verify_signature`, Lithic uses `parse`/`parse_unsafe`/`verify_signature`.

**Raw response access:**
- TypeScript: `.asResponse()` and `.withResponse()`.
- Python: `.with_raw_response` and `.with_streaming_response`.
- Go: `option.WithResponseInto`.
- Java/Kotlin: `withRawResponse()`.
- Ruby: `last_response`.
- All of them can read `_request_id` / `request_id` from `x-request-id`.

**Undocumented endpoints and parameters:**
- Generic verb methods: `client.get`/`post` in TypeScript and Python (Python takes `cast_to`), `client.Get` in Go, `client.request` in Ruby and PHP.
- Extra fields per language:
  - Python: `extra_headers`, `extra_query`, `extra_body`
  - Go: `WithJSONSet`, `WithQuerySet`, `SetExtraFields`
  - Java/Kotlin: `putAdditional*`
  - PHP: `extraQueryParams`, `extraBodyParams`, `extraHeaders`
- Unknown response fields are kept: `model_extra` (Python), `ExtraFields` (Go), `_additionalProperties()` (Java/Kotlin).

**Per-call request options:**
- Python: `with_options()`.
- Go: functional `option.*` arguments.
- Java and Kotlin: `RequestOptions`.
- Ruby and PHP: a `request_options` / `requestOptions` argument.
- Every language accepts `max_retries`, `timeout` and headers.

**Logging:**
- A `<PREFIX>_LOG` environment variable (e.g. `LITHIC_LOG`, `OPENAI_LOG`).
- TypeScript also has a `logLevel` option and accepts a custom logger such as pino; auth headers are redacted at debug level.
- Java and Kotlin: `logLevel()`.

**Default headers sent on every request:**
- `X-Stainless-Arch`, `Lang`, `OS`, `Package-Version`, `Runtime`, `Runtime-Version`, `Retry-Count`, `Timeout`, `Read-Timeout`.
- Python adds `X-Stainless-Async`. Java/Kotlin add `X-Stainless-Kotlin-Version` and `X-Stainless-OS-Version`. MCP adds `X-Stainless-MCP`.
- `client_settings.omit_stainless_headers: true` removes them all (changelog, Mar 4 2026).
- TypeScript `defaultHeaders`/`defaultQuery` options: UNCONFIRMED.

**Errors.** Base class `APIError`, split into a connection error (with a timeout subclass) and a status error:

| Status | Class |
|---|---|
| 400 | BadRequest |
| 401 | Authentication / Unauthorized |
| 403 | PermissionDenied |
| 404 | NotFound |
| 409 | Conflict (TypeScript, Ruby, PHP) |
| 422 | UnprocessableEntity |
| 429 | RateLimit |
| ≥500 | InternalServer |
| anything else | Unexpected/APIStatus |

Java, Kotlin and C# add `IoException`, `RetryableException` and `InvalidDataException`. Go returns a single `*Error` with `DumpRequest`/`DumpResponse`.

**Nullable vs. omitted:**
- Python: `None` plus `model_fields_set`.
- Go v2: `param.Opt[T]`, `omitzero`, `param.Null`, and `.JSON.Field.Valid()`/`.Raw()`. Older Lithic-style code uses `F()`/`Null()`/`Raw()`.
- Java/Kotlin: `JsonField`, `JsonValue`, `JsonMissing`.
- Enums are open: Python uses `Literal`, Ruby uses symbols.

**Response validation.** Java and Kotlin validate lazily on property access, with opt-in `validate()` or `responseValidation(true)`. Strict validation in Python: UNCONFIRMED.

**Async clients:**
- Python: `AsyncX`, with an optional `[aiohttp]` extra.
- Java: `.async()`, returning `CompletableFuture`.
- Kotlin: `suspend` functions, with `Flow` for paging.
- TypeScript and C# are async by nature.

**Custom HTTP client and middleware:**
- TypeScript: `fetch` and `fetchOptions` (proxies via undici, Bun or Deno).
- Python: `DefaultHttpxClient`.
- Go: `WithHTTPClient` and `WithMiddleware` (applied left to right).
- Java/Kotlin: a `-core` artifact plus a pluggable `HttpClient` interface, defaulting to OkHttp.
- Ruby: `Net::HTTP` with `connection_pool`.
- PHP: PSR-18 (seen in the anthropic-php README).

**Customer-specific, not generator features:** workload identity, OpenTelemetry (anthropic-php only), OpenAI Realtime, stream accumulators, Bedrock.

## 2. Per-target summary

| Target | Maturity | Registry | `targets.<lang>` keys | Specifics |
|---|---|---|---|---|
| TypeScript | GA ("fully supported"); generator v2 May 6 2025 | npm (OIDC or `NPM_TOKEN`), JSR | `package_name`, `edition`, `package_manager` (pnpm/yarn/npm), `publish.{npm,jsr,github,release}`, `options.{browser.state, enable_treeshaking, node_migration, mcp_server}` | Zero dependencies, native fetch; Node 18–22+ (customer-dependent), Deno 1.28+, Bun 1.0+, Workers, Vercel Edge, Nitro 2.6+; TS ≥4.9; browsers need `dangerouslyAllowBrowser`; ESM + CJS |
| Python | GA | PyPI (OIDC since Feb 3 2026, or `PYPI_TOKEN`) | `package_name`, `project_name`, `edition`, `publish.pypi`, `options.{use_uv, python_version_range, websockets_extra_name, standardwebhooks_extra_name}` | httpx + Pydantic; TypedDict params; observed minimums 3.9–3.10 (generator default UNCONFIRMED); `[aiohttp]` and `[webhooks]` extras |
| Go | GA; generator v2 May 7 2025 | none (Go module proxy via GoReleaser and git tags) | `module_path`/`package_name`, `edition`, `options.{go_language_version, client_name, enable_v2, union_property_getters, path_param_encoding, nullable_map_items, …}` | observed minimums Go 1.22–1.26; struct unions with `AsAny()` |
| Java | GA (May 2025) | Maven Central (`ossrh` or `portal`, GPG signing) | `reverse_domain`, `edition`, `publish.{maven.sonatype_platform, proguard, graalvm_metadata, spring_boot_starter, docs}`, `options.gradle_properties` | Java 8+; implemented in Kotlin; immutable builders; Jackson ≥2.13.4; a staging Maven repo per build (Feb 2026) |
| Kotlin | GA (May 2025) | Maven Central | same as Java | coroutines/Flow; how streaming is exposed is UNCONFIRMED |
| Ruby | GA May 6 2025 (from a changelog search snippet, not a fetched page) | RubyGems (`GEM_HOST_API_KEY`) | `gem_name`, `package_name`, `edition`, `publish.rubygems`, `options.client_name` | Sorbet RBI, RBS and YARD types; `BaseModel` with pattern matching; thread-safe connection pool; observed Ruby 3.3+ |
| PHP | GA Jan 8 2026 | Packagist (repo must be public) | `package_name`, `composer_package_name`, `edition`, `publish.packagist` | PHP 8.1+; named arguments; value objects with `::with()`; `pagingEachItem()`; default timeout UNCONFIRMED |
| C# | GA Jan 13 2026 | NuGet (`NUGET_API_KEY`) | `package_name`, `edition`, `publish.nuget`, `strong_name.{originator_key, public_key}`, `options.{language_version, dotnetStandardTests}` | observed .NET Standard 2.0, net8 and .NET Framework 4.7.2; retries, paging, streaming and raw response UNCONFIRMED |
| Terraform | docs say "experimental", May 7 2025 blog says GA (conflicting) | HashiCorp Registry (GPG with RSA/DSA keys, GoReleaser) | `provider_name`, `production_repo`, `publish.hashicorp_registry`, `options.{infer_all_services, go_sdk_package, generate_docs, timeouts, data_source}` | built on the Go SDK (the `go` target is required); per-resource and per-method `terraform` mapping; `x-stainless-terraform-configurability`; acceptance tests run with `TF_ACC=1`; OpenTofu UNCONFIRMED |
| CLI | GA Jan 29 2026 | Homebrew tap, GitHub release binaries, `go install` | `binary_name`, `default_format`, `default_json_get_format`, `default_error_format`, `publish.{homebrew.*, macos, release_environment}` | wraps the Go SDK; `--format` auto/json/jsonl/yaml/raw/pretty/explore (TUI); `--transform` with GJSON; bash/zsh/fish completion; man pages; `@file` arguments; `--debug`; binary downloads with `--output` |
| MCP | experimental; Stainless-hosted servers deprecated | npm subpackage `<pkg>-mcp`, MCPB bundle, Docker | `targets.typescript.options.mcp_server.{package_name, enable_code_tool, enable_docs_tool, generate_cloudflare_worker, instructions, oauth_resource_metadata, code_exec_permissions, publish}` (there is no `targets.mcp`) | two tools: code execution in a Deno subprocess, and docs search; earlier versions had a per-tool `jq_filter` (Jul 2025); stdio or `--transport=http --port`; `--allow-http-gets`, `--allowed-methods`, `--blocked-methods`; OAuth through a Cloudflare Worker |
| SQL | experimental | PGXN | `extension_name`, `publish.pgxn` | a Postgres extension built on the Python SDK |

Also: `targets.node` is deprecated, and there is an `openapi` target. Keys shared by every target: `readme_title`, `production_repo`, `skip`, `keep_files`, `screencast`, `edition`, `publish.{github,release}`.

Sources: [TS](https://www.stainless.com/docs/sdks/typescript/), [Python](https://www.stainless.com/docs/sdks/python/), [Go](https://www.stainless.com/docs/sdks/go/), [Java](https://www.stainless.com/docs/sdks/java/), [Kotlin](https://www.stainless.com/docs/sdks/kotlin/), [Ruby](https://www.stainless.com/docs/sdks/ruby/), [PHP](https://www.stainless.com/docs/sdks/php/), [C#](https://www.stainless.com/docs/sdks/csharp/), [Terraform](https://www.stainless.com/docs/terraform/), [CLI](https://www.stainless.com/docs/cli/), [MCP](https://www.stainless.com/docs/mcp/), [MCP permissions](https://www.stainless.com/docs/mcp/permissions), [MCP remote](https://www.stainless.com/docs/mcp/remote), [SQL](https://www.stainless.com/docs/sdks/sql/), [GA blog](https://www.stainless.com/blog/ruby-terraform-ga-mcp-updates-plus-major-upgrades-to-ts-go-java), [Go v2](https://www.stainless.com/changelog/go-sdk-generator-v2), [TS v2](https://www.stainless.com/changelog/typescript-sdk-generator-v2/), [Ruby changelog](https://www.stainless.com/changelog/products/ruby), [PHP changelog](https://www.stainless.com/changelog/products/php), [C# GA](https://www.stainless.com/changelog/c-sdk-generator-is-generally-available/), [courier-csharp](https://github.com/trycourier/courier-csharp), [arcade-dotnet](https://github.com/ArcadeAI/arcade-dotnet), [anthropic-sdk-php](https://github.com/anthropics/anthropic-sdk-php), [anthropic-sdk-csharp](https://github.com/anthropics/anthropic-sdk-csharp).

## 3. Tests, mock server, examples, README, api.md, changelog

- **Tests.** Stainless generates unit tests for the client core plus a test per endpoint, covering sync and async calls with only required params and with all params. Per-method `skip_test_reason` excludes a test. ([docs](https://www.stainless.com/docs/sdks/test/generated-tests/))
- **Mock server (no longer Prism):**
  - The current mock server is Steady, run from `@stdy/cli` on port 4010.
  - `settings.mock_server` accepts only `"steady"`.
  - anthropic-sdk-python's [`scripts/mock`](https://github.com/anthropics/anthropic-sdk-python/blob/main/scripts/mock) starts it with the spec from `STAINLESS_OPENAPI_SPEC_URL` or `mock-spec.json.gz`.
  - Earlier it was a Stainless fork of Prism (`@stainless-api/prism-cli`); this comes from a search snippet of the dodopayments-node test script.
  - Mock tests are paid and off by default, controlled by `settings.disable_mock_tests`.
  - `./scripts/mock` and `./scripts/test` run in CI via `.github/workflows/ci.yml`.
- **Examples:**
  - `./examples` is written by the customer; Stainless never touches it.
  - README snippets come from `readme.example_requests` (default, headline, pagination, errors, retries, streaming, file_uploads) plus `readme.example_types`.
  - `openapi.code_samples` exports snippets to ReadMe, Mintlify, Redocly and others through `x-codeSamples`.
- **README.** Generated, then customizable through config (`readme_title`, `readme.*`) or by committing edits with `docs(readme):` on the integrated branch. Removing the Stainless attribution requires a paid plan. ([custom code](https://www.stainless.com/docs/sdks/configure/custom-code/))
- **api.md.** Grouped by resource and sub-resource. Each group has a "Types:" import block and a "Methods:" list; each method line is wrapped in `<code title="post /completions">` and links to its source file. ([raw](https://raw.githubusercontent.com/openai/openai-python/main/api.md))
- **Repo layout** (lithic-node): `.stats.yml`, `api.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, `MIGRATION.md`, `release-please-config.json`, `.release-please-manifest.json`, `scripts/`, `tests/`, `examples/`, `.devcontainer`, `Brewfile`. ([repo](https://github.com/lithic-com/lithic-node))
- **Changelog and releases:**
  - release-please runs on a `next` branch and opens a Release PR; versions are computed from Conventional Commits, starting at `0.1.0-alpha.1`.
  - Commit messages can be written by AI.
  - `codeflow.detect_breaking_changes` is available, along with preview builds per branch.
  - Custom code is kept by cherry-picking each generated commit onto the integrated branch (no rebase). A conflict first gets an AST-based merge, then a conflict PR; branch builds reuse resolutions with `git rerere`.
  - Sources: [publish](https://www.stainless.com/docs/sdks/publish/), [branches](https://www.stainless.com/docs/sdks/test/branches/), [AI commit messages](https://www.stainless.com/docs/sdks/test/ai-commit-messages/).

**Still UNCONFIRMED:**
- query-string API-key auth
- the `environments` schema
- a per-request idempotency-key option
- TypeScript `defaultHeaders`/`defaultQuery`
- strict validation in Python
- how Kotlin exposes streaming
- PHP default timeout and PSR-17
- most C# runtime behaviour
- Terraform import support and OpenTofu
- the generator's default runtime minimum versions
