# Raw evidence 06 — targets, artefacts, workflow and platform (spec research for F20–F46)

> **Immutable record.** Consolidated, paraphrased notes from four web-research agents and the
> orchestrator, **retrieved 2026-10-28**, gathered to fill gaps left by raw 01–04 while writing feature
> pages F20–F46. No source text is copied; every note is our own wording. Do not edit; correct findings
> on the wiki page that uses them and note the discrepancy there.
>
> Archive copies of every source: `https://web.archive.org/web/2026*/<source url>`.

---

## Source key (all retrieved 2026-10-28)

Stainless docs (fetched as HTML and as the `index.md` variant of each page):

| Tag | URL |
|---|---|
| REF | https://www.stainless.com/docs/reference/config/ |
| ED | https://www.stainless.com/docs/reference/editions/ |
| EXT | https://www.stainless.com/docs/openapi/extensions/ |
| TS | https://www.stainless.com/docs/sdks/typescript/ |
| PY | https://www.stainless.com/docs/sdks/python/ |
| GO | https://www.stainless.com/docs/sdks/go/ |
| JV | https://www.stainless.com/docs/sdks/java/ |
| KT | https://www.stainless.com/docs/sdks/kotlin/ |
| RB | https://www.stainless.com/docs/sdks/ruby/ |
| PHP | https://www.stainless.com/docs/sdks/php/ |
| CS | https://www.stainless.com/docs/sdks/csharp/ |
| SQL | https://www.stainless.com/docs/sdks/sql/ |
| TF | https://www.stainless.com/docs/terraform/ |
| CLI | https://www.stainless.com/docs/cli/ |
| MCP | https://www.stainless.com/docs/mcp/ |
| MCPR | https://www.stainless.com/docs/mcp/remote/ |
| MCPP | https://www.stainless.com/docs/mcp/permissions/ |
| MCPD | https://www.stainless.com/docs/mcp/docker/ |
| MCPO | https://www.stainless.com/docs/mcp/oauth/ |
| OAR | https://www.stainless.com/docs/openapi/generate-repo/ |
| DI | https://www.stainless.com/docs/docs-integrations/ (and its readme/mintlify/bumpsh/gitbook sub-pages) |
| DP | https://www.stainless.com/docs/docs-platform/ (plus /quickstart/, /configuration/, /hosting-and-deploys/, /advanced/custom-sdk-json/) |
| PUB | https://www.stainless.com/docs/sdks/publish/ |
| AUTO | https://www.stainless.com/docs/sdks/publish/automate-builds/ |
| CC | https://www.stainless.com/docs/sdks/configure/custom-code/ |
| BR | https://www.stainless.com/docs/sdks/test/branches/ |
| PB | https://www.stainless.com/docs/sdks/test/preview-builds/ |
| GT | https://www.stainless.com/docs/sdks/test/generated-tests/ |
| AIC | https://www.stainless.com/docs/sdks/test/ai-commit-messages/ |
| RM | https://www.stainless.com/docs/sdks/configure/readme/ |
| BCD | https://www.stainless.com/docs/enterprise/breaking-change-detection/ |
| PIN | https://www.stainless.com/docs/enterprise/pin-sdk-versions/ |
| ARM | https://www.stainless.com/docs/enterprise/advanced-release-management/ |
| QCLI | https://www.stainless.com/docs/quickstart-cli/ |
| WS | https://www.stainless.com/docs/reference/workspace/ |
| QS | https://www.stainless.com/docs/quickstart-studio/ |
| LSP | https://www.stainless.com/docs/tools/stainless-language-server/ |
| CDIFF | https://www.stainless.com/changelog/config-diffs-in-the-sdk-studio |
| SEM | https://www.stainless.com/changelog/semantic-custom-code-conflict-resolution |
| CSGA | https://www.stainless.com/changelog/c-sdk-generator-is-generally-available/ |
| GOCL | https://www.stainless.com/changelog/products/go |
| KTCL | https://www.stainless.com/changelog/products/kotlin |
| RBCL | https://www.stainless.com/changelog/products/ruby |
| PHPCL | https://www.stainless.com/changelog/products/php |
| STRCL | https://www.stainless.com/changelog/java-kotlin-supports-query-param-streaming-discriminators |
| MCPCAP | https://www.stainless.com/changelog/mcp-server-supports-client-capabilities |
| PBBLOG | https://www.stainless.com/blog/ship-api-changes-without-breaking-sdks-preview-builds-show-you-exactly-what-will-happen/ |

Generated repositories and packages:

| Tag | URL | Baseline? |
|---|---|---|
| LN | https://github.com/lithic-com/lithic-node (tag v0.143.0, 2026-06-23) | yes, at that tag; `main` after ~Aug 2026 runs Lithic's own "stlc" pipeline |
| LP | https://github.com/lithic-com/lithic-python | yes (pre-Aug-2026 history) |
| LG | https://github.com/lithic-com/lithic-go | yes |
| LJ | https://github.com/lithic-com/lithic-java | yes |
| LK | https://github.com/lithic-com/lithic-kotlin | yes |
| DK | https://github.com/dedalus-labs/dedalus-kotlin | yes |
| LSK | https://github.com/ogx-ai/llama-stack-client-kotlin | yes |
| INC | https://github.com/Increase/increase-ruby | yes (Ruby baseline) |
| DODO | https://github.com/dodopayments/dodopayments-php | yes (PHP baseline, older generator) |
| COUR | https://github.com/trycourier/courier-csharp | yes (C# baseline) |
| ARC | https://github.com/ArcadeAI/arcade-dotnet | old beta only |
| AN | https://github.com/anthropics/anthropic-sdk-typescript, -python (v0.50.0 for release files), -ruby, -php, -csharp | customised; use with care |
| ON/OP/OG/OJ/OR | https://github.com/openai/openai-node, -python, -go, -java, -ruby | heavily customised (custom httpx, cloud providers); not baseline |
| CFTF | https://github.com/cloudflare/terraform-provider-cloudflare | provider baseline; some files hand-written |
| STLCLI | https://github.com/stainless-api/stainless-api-cli | generated CLI mixed with hand-written commands |
| STLTS | https://github.com/stainless-api/stainless-api-typescript (packages/mcp-server) | MCP baseline |
| ACT | https://github.com/stainless-api/upload-openapi-spec-action (build/, preview/, merge/, checkout-pr-ref/ action.yml, build/gitlab-ci.yml) | — |
| NPMDOCS | https://www.npmjs.com/package/@stainless-api/docs, https://www.npmjs.com/package/@stainless/sdk-json | — |

---

## 1. Cross-target facts

- A target without its own `edition` gets the **oldest** edition for that language, never the
  top-level one. Explains lithic-node still on yarn and lithic-python still on Rye. [ED, LN, LP]
- Per-language editions found: `typescript.2025-10-08` (default), `typescript.2025-10-10` (pnpm
  replaces yarn); `python.2025-10-08`, `python.2025-11-20` (uv replaces Rye); `go.2025-10-08`,
  `go.2026-2-3` (spelled so in REF; looks malformed; changes unknown), `go.2026-03-10` (changes
  unknown), `go.2026-04-15` (`nullable_map_items` defaults true); `java.2025-10-08`; `kotlin.2025-10-08`;
  `ruby.2025-10-08`; `php.2025-10-08`; `csharp.2025-10-08`; `terraform.2025-10-08`; `cli.2025-10-08`;
  `openapi.2025-10-08`; `sql.2025-12-08`; `node.2025-10-08`. [REF, ED, each language page]
- Keys common to every target: `readme_title`, `production_repo` (string or null; `#branch` suffix
  overrides `main`), `screencast` (mp4/webm/mov URL under 10 MB), `skip`, `keep_files`, `edition`,
  `publish.github.release_assets` (string or `{name?, path}`), `publish.release.branch`,
  `publish.release.prerelease`. [REF]
- `SupportedLanguage` enum used by `skip`/`only`: node, typescript, python, go, java, kotlin, ruby,
  terraform, cli, php, csharp, sql, http, openapi. [REF]
- Runtime baseline in every baseline repo: 2 retries, exponential backoff, connection errors plus 408,
  409, 429, 5xx retried. **Exceptions observed:** Ruby does not retry 409 [INC]; older PHP does not
  retry connection errors and inverts the sign when reading an HTTP-date `retry-after` [DODO]; Ruby and
  older PHP compute the first backoff as 0 s (quadratic formula) [INC, DODO]; newer PHP fixes all of
  that and uses `initial * 2^n` capped, with jitter [AN php].
- `X-Stainless-*` request headers sent by Ruby, PHP, C#; `x-should-retry` honoured by all three.
  [INC, DODO, COUR]
- `readme.<lang>` per-language README example overrides exist (seen for ruby, php, csharp, go,
  typescript, java). `streaming.method_name` takes a string or `{go?, ruby?}`. [REF]
- `multipart_settings.array_format` default differs: TS and Python brackets; Ruby and PHP repeat; C#
  inherits `query_settings.array_format`. [REF]

## 2. TypeScript

- Documented runtimes: Node 18+ (20+ recommended), Deno 1.28+, Bun 1.0+, Cloudflare Workers, Vercel Edge,
  Nitro 2.6+, Jest 28+ (node env only); TS compiler target ES2015+, lib ES2018+, moduleResolution bundler
  or NodeNext; React Native only with polyfills. [TS] Observed: TS ≥4.9 and Node 20 (LN); TS ≥5.0 and
  Node 20 (AN); Node ≥22 engines (ON).
- Zero runtime dependencies by default, native fetch; `standardwebhooks` added when webhooks are
  configured. Layout: `src/client.ts`, `src/core/*`, `src/internal/*`, `src/resources/*`, `src/lib/`
  (custom), `api.md`, `MIGRATION.md`, `tsc-multi.json`, `tsconfig.deno.json`; dual ESM `.mjs` / CJS
  `.js` exports map. [LN, TS]
- Idioms: `new Client({apiKey, environment})`, key defaults to `<PREFIX>_API_KEY`; per-call options
  object second argument; `client.withOptions()`; `for await` auto-paging and
  `hasNextPage()/getNextPage()`; `stream: true` returns an async-iterable `Stream`; uploads via
  `toFile`, `File`, `fetch` `Response`, `ReadStream`; error classes by status incl. 409
  `ConflictError`, plus connection and connection-timeout errors; `.asResponse()` / `.withResponse()`;
  `client.get/post` for undocumented endpoints; models are types only and keep wire (snake_case) names;
  logging via `<PREFIX>_LOG` or `logLevel` (default warn); `fetch` / `fetchOptions`. [LN, ON, TS]
- `targets.typescript` keys: `package_name` (required); `publish.npm` (bool or `{auth_method:
  access-token|oidc, release_environment}`, default access-token); `publish.jsr` (bool or
  `{package_name, use_access_token, release_environment}`, OIDC by default); `options.mcp_server`;
  `options.browser.{state: allow|disallow|dangerous_allow, message, headers}` (disallow is described
  as default for most SDKs; dangerous_allow needs `dangerouslyAllowBrowser`); `options.node_migration.
  {previous_version, migrated_version}` (writes MIGRATION.md); `options.enable_treeshaking` (adds
  `src/tree-shakable.ts` and per-resource subpath imports); `options.package_manager` (REF enum
  pnpm|yarn, TS page also mentions npm — conflict). `targets.node` deprecated; same shape, `publish.npm`
  bool only. [REF, TS]
- npm: first release manual (package must exist before OIDC trusted publisher); `publish-npm.yml`;
  `NPM_TOKEN` alternative (granular tokens expire after 90 days). `bin/publish-npm` picks dist-tag
  `latest` unless the version is a prerelease and a stable release exists. JSR: OIDC or `JSR_TOKEN`.
  [TS, LN]

## 3. Python

- Generator default minimum Python not documented (`options.python_version_range` exists, default
  UNCONFIRMED). Observed: ≥3.9 with Rye (LP); ≥3.10 with uv (OP). Dependencies: httpx, pydantic
  (v1.9–v2), anyio, distro, sniffio, typing-extensions. Extras `aiohttp` and `webhooks`. [LP, OP]
- Layout: hatchling; `src/<pkg>/{_client,_base_client,_models,_streaming,_types,_exceptions,_files,
  _response,_qs,_utils/,resources/,types/,lib/,pagination.py,py.typed}`. [LP]
- Idioms: `Client()` / `AsyncClient()`; `with_options(...)`; `extra_headers/extra_query/extra_body`;
  TypedDict params, Pydantic responses with `to_dict()/to_json()`; `NotGiven`/`Omit` sentinels;
  `model_fields_set` distinguishes null from missing; iteration auto-pages; `stream=True`;
  `.with_raw_response` and `.with_streaming_response`; uploads as bytes, PathLike, file, or tuple;
  enums as `Literal`. [LP, OP, PY]
- `targets.python` keys: `package_name` (required, import name), `project_name` (dist name, defaults to
  package_name), `publish.pypi` (bool or `{auth_method: api-token|oidc, package_name,
  release_environment}`), `options.{use_uv, python_version_range, websockets_extra_name,
  standardwebhooks_extra_name}`. [REF, PY]
- PyPI OIDC needs uv and edition ≥ `python.2025-11-20`; workflow `publish-pypi.yml`; else `PYPI_TOKEN`.
  [PY]

## 4. Go

- Minimum: not documented on the Go page; observed `go 1.22` (LG) and `go 1.26` under a custom policy
  (OG). `options.go_language_version` sets it. [GO, REF, LG, OG]
- Layout: flat root package (`client.go`, `aliases.go`, `field.go`, one file per resource with
  `_test.go`), `option/`, `internal/`, `packages/pagination`, `shared/`, `lib/`, `examples/`; v2 adds
  `packages/{param,respjson,ssestream}`. Depends on tidwall gjson/sjson. Module path must equal the
  repo URL; `/vN` suffix from v2. [LG, OG, GO]
- Two generations: v1 uses `F()`, `Null[T]()`, `Raw[T]()`, `param.Field[T]`, `JSON.X.IsNull()`; v2
  uses `param.Opt[T]` with `omitzero`, union structs with `OfX` fields and `AsAny()`,
  `JSON.X.Valid()`. Mapping to `options.code_style`/`enable_v2` is inferred, not documented. [LG, OG,
  GOCL]
- Idioms: `NewClient(option.WithAPIKey(...))`; functional request options (`WithHeader`, `WithJSONSet`,
  `WithQuerySet`, `WithMaxRetries`, `WithRequestTimeout` per attempt, `WithResponseInto`,
  `WithMiddleware`, `WithHTTPClient`); **no default timeout** — context deadline; `ListAutoPaging` with
  `Next()/Current()/Err()`; `NewStreaming(...)` same shape; single `*Error` with `DumpRequest` /
  `DumpResponse`; `client.Get/Post` for undocumented calls. [LG, OG]
- `targets.go` keys: `package_name` (required), `options.{go_module_path_override, option_package_name,
  client_name (default Client), go_language_version, code_style (v2|v2_migration|v1|null), enable_v2
  (default false), union_property_getters, subtle_union_naming, remove_params_suffix,
  path_param_encoding, escape_html_in_json (default true), nullable_map_items,
  back_compat_options_field_name}`. The Go page's examples use `module_path`, which REF does not list
  (conflict). [REF, GO]
- Publishing: no registry; release-PR merge creates a `vX.Y.Z` tag; module proxy picks it up. [GO]

## 5. Java and Kotlin

- Observed minimum Java 8 (`release=8`, JDK 21 toolchain); Jackson default 2.18.2, compatible ≥2.13.4
  with a runtime version check. Java SDK sources are written in Kotlin. Kotlin: jvmTarget 1.8, Kotlin
  language/api 1.8, coroutines 1.8. Generator minimums not documented. [LJ, LK, OJ]
- Modules: `<n>-java` (umbrella), `-core` (no OkHttp; ProGuard rules, GraalVM metadata),
  `-client-okhttp`, `-example`, `-lib`, `-proguard-test`; optional `-spring-boot-starter`. Same set
  with `-kotlin`. [LJ, LK]
- Java idioms: `XOkHttpClient.fromEnv()` or builder; `withOptions`; `client.async()` returning
  `CompletableFuture`; immutable params builders; `putAdditional*`; `JsonField`/`JsonMissing`/
  `JsonValue`; Optional getters; lazy validation with `validate()` / `responseValidation(true)`;
  `autoPager()` Iterable/stream; `xStreaming()` returns closeable `StreamResponse<T>`, async
  `AsyncStreamResponse<T>` with `subscribe`; dual-mode endpoints produce `create` and
  `createStreaming`; `withRawResponse()` returns `HttpResponseFor<T>`; unchecked exception tree
  `XServiceException` → BadRequest/Unauthorized/PermissionDenied/NotFound/UnprocessableEntity/
  RateLimit/InternalServer/UnexpectedStatusCode plus `XIoException`, `XRetryableException`,
  `XInvalidDataException`; default timeout 1 minute. [LJ, OJ, STRCL]
- Kotlin idioms: same builders; nullable types instead of Optional; async methods are `suspend`;
  async `autoPager()` returns `Flow`, sync returns `Sequence`. **Streaming (source read):** sync
  `xStreaming(...)` returns `StreamResponse<T>` (`AutoCloseable`, `asSequence()`), annotated
  `@MustBeClosed`. **Observed:** the Kotlin async client generates no streaming methods in three repos;
  no Flow-based stream type. No doc states this. [LK, DK, LSK]
- `targets.java` / `targets.kotlin` keys (identical): `reverse_domain` (required),
  `publish.maven.{group_id (default reverse_domain), artifact_id (default <org>-java/-kotlin),
  sonatype_platform: portal|ossrh, sonatype_host}`, `publish.docs`, `publish.proguard`,
  `publish.graalvm_metadata`, `publish.spring_boot_starter`, `options.gradle_properties.
  {jvm_min_memory (2g), jvm_max_memory (8g)}`. SDK pages say `sonatype_platform` defaults to ossrh; REF
  states none. [REF, JV, KT, KTCL]
- Maven Central secrets: `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_SIGNING_KEY`,
  `GPG_SIGNING_PASSWORD`; namespace verified by DNS TXT. [JV]

## 6. Ruby

- Minimum not documented. Observed `>= 3.3.0` (INC since 2026-06; OR) and `>= 3.2.0` (older AN). [INC]
- Layout: `lib/<gem>/{client,errors,file_part,request_options,version,models}.rb`, `models/`,
  `resources/`, `internal/{transport,type}/`; `rbi/` (Sorbet) and `sig/` (RBS) mirror `lib`;
  `bin/publish-gem`. Deps `connection_pool`, `cgi`, optional `standardwebhooks`; stdlib `net/http`.
- Idioms: `Client.new(api_key:, environment:, base_url:, max_retries: 2, timeout: 60.0,
  initial_retry_delay: 0.5, max_retry_delay: 8.0)`; `request_options:` hash incl. `idempotency_key`
  and `extra_*`; retries on connection errors, timeouts, 408, 429, ≥500 (not 409); idempotency key
  `<gem>-ruby-retry-<uuid>`; pool of max(nprocs, 99); `page.auto_paging_each`; streams are Enumerators
  closed on GC, method name configurable via `streaming.method_name.ruby`; uploads via `Pathname`,
  `StringIO`, IO, `FilePart`; error tree `Errors::Error` → `APIError` → `APIConnectionError`
  (`APITimeoutError`) / `APIStatusError` with 400–429 subclasses incl. 409 `ConflictError`;
  `client.request(...)` for undocumented calls; models are `BaseModel` with pattern matching; enums are
  tagged symbols; webhook `unwrap(body, headers:)`. Raw-response mechanism UNCONFIRMED (`last_response`
  seen only in OR). [INC, RBCL]
- `targets.ruby` keys: `gem_name` (required), `package_name` (root module), `publish.rubygems`,
  `options.client_name`. Publishing via `GEM_HOST_API_KEY`; INC uses RubyGems OIDC trusted publishing
  (generic or custom UNCONFIRMED). [REF, RB, INC]

## 7. PHP

- Observed PHP `^8.1` (AN php, DODO). GA 2026-01-08. [PHPCL]
- Layout: `src/{Client,RequestOptions,Version,Core}.php`, `src/<Resource>/`, `src/Services/*Service.php`
  plus `*RawService.php`, `src/ServiceContracts/`, `src/Core/{BaseClient,FileParam,Conversion/,
  Concerns/,Contracts/,Exceptions/,Implementation/}`; PSR-4; Pest/PHPUnit, PHPStan, php-cs-fixer.
  [DODO]
- HTTP: PSR-18 client and PSR-17 factories auto-discovered via `php-http/discovery`; overridable per
  client and per request; the user installs a PSR-18 implementation (Guzzle suggested). [DODO]
- Timeout: declared (60 s in DODO; 600 s advisory in AN) but **not enforced** by generated code — the
  PSR-18 transport owns it. [DODO, AN php]
- Idioms: named-argument constructor; `requestOptions:` (timeout, maxRetries, initialRetryDelay,
  maxRetryDelay, extraHeaders, extraQueryParams, extraBodyParams); pages are `IteratorAggregate` with
  `pagingEachItem()`; stream methods suffixed `Stream` return iterable `BaseStream`; `FileParam::
  fromResource/fromString`; exception tree root `<Name>Exception` → `APIException` →
  `APIConnectionException` (`APITimeoutException`) / `APIStatusException` with 400–429 incl. 409 and
  `InternalServerException`; raw via `$client->x->raw->create()`; `$client->request(...)`;
  `webhooks->unwrap()` / `unsafeUnwrap()`; omitted properties are unset; `X::with(...)` value objects;
  async none observed. [DODO, AN php]
- `targets.php` keys: `package_name` (root namespace), `composer_package_name`, `publish.packagist`;
  options empty. Repo must be public; secrets `PACKAGIST_USERNAME`, `PACKAGIST_SAFE_KEY`. [REF, PHP]

## 8. C#

- Targets .NET Standard 2.0 (GA 2026-01-13) [CSGA]. Observed `net8.0;netstandard2.0` (COUR) and
  `net8.0;net9.0;netstandard2.0` (AN cs), LangVersion 12, nullable enabled. `options.language_version`
  is "10" or "12" (default UNCONFIRMED); `options.dotnetStandardTests` runs tests on .NET Framework
  4.6.2. [REF, COUR]
- Layout: `<Pkg>.sln`, `src/Directory.Build.props`, `src/<Pkg>/{<Name>Client.cs, I<Name>Client.cs,
  Core/, Exceptions/, Models/, Services/}`, `src/<Pkg>.Tests/` (xUnit). Deps: System.Text.Json,
  System.Net.ServerSentEvents, netstandard backports. [COUR, AN cs]
- Idioms: `new XClient()` reads `X_API_KEY`/`X_BASE_URL`, or object initialiser; `ClientOptions`
  record; `client.WithOptions(o => o with {...})`; retries 2 on IOException, 408, 409, 429, ≥500 with
  `Retry-After(-Ms)` 0–60 s else `min(0.5·2^(n-1), 8)` × jitter 0.75–1; default timeout 1 minute per
  attempt (COUR does not retry a timeout; AN does); `IPage<T>` with `Paginate()` → `IAsyncEnumerable<T>`;
  streaming methods suffixed `Streaming` return `IAsyncEnumerable<T>`; `client.WithRawResponse.…`
  returns `HttpResponse<T>`; `BinaryContent` uploads; exception tree `<X>Exception` →
  `<X>ApiException` → `<X>4xxException` (BadRequest/Unauthorized/Forbidden/NotFound/
  UnprocessableEntity/RateLimit), `<X>5xxException`, `<X>UnexpectedStatusCodeException`, plus
  `<X>IOException`, `<X>InvalidDataException`, `<X>SseException`; **no 409 subclass**; lazy
  validation; Task + CancellationToken everywhere. Undocumented-request mechanism and webhook unwrap
  UNCONFIRMED. [COUR, AN cs, ARC]
- `targets.csharp` keys: `package_name` (namespace and NuGet id), `publish.nuget`, `strong_name.
  {originator_key, public_key}`, `options.{language_version, dotnetStandardTests}`. Secret
  `NUGET_API_KEY`. [REF, CS]

## 9. Terraform

- Experimental per docs. Go provider built on the Go SDK (`targets.go` required); repo must be named
  `terraform-provider-<name>`; tfplugindocs docs; goreleaser. [TF]
- `targets.terraform` keys: `provider_name`, `publish.hashicorp_registry`, `options.
  {go_module_path_override, go_sdk_package, go_sdk_version, go_language_version, infer_all_services,
  generate_docs, timeouts (bool or {name, default}), data_source.filtering.find_one_by_property_name,
  data_source.response_items.{collection_property_name (default items), default_max_rows,
  max_rows_property_name}}`. TF guide shows `package_name` instead of `provider_name` (conflict). [REF, TF]
- `resources.*.terraform` (bool or `{name, timeouts, resource, data_source, unsupported_delete_behavior:
  warning|no_warning, skip_tests_reason, version}`); `methods.*.terraform.{method: create|read|list|
  update|delete|upsert|skip, id_path_param, id_property, update_behavior: put|json_merge_patch,
  default_timeout}`. [REF]
- Extensions: `x-stainless-terraform-configurability` (required|optional|computed|computed_optional;
  inferred when absent), `x-stainless-collection-type` (list|set, default list),
  `x-stainless-terraform-always-send`. [EXT, TF]
- Provider layout (CFTF): `internal/services/<svc>/{resource,schema,model,data_source*,
  list_data_source*,migrations}.go`; singular data source plus plural list data source with
  `max_items`; import via composite ID; acceptance tests with sweepers, `TF_ACC=1`. Secrets
  `GPG_SIGNING_KEY`, `GPG_SIGNING_PASSWORD` (RSA/DSA only). [CFTF, TF]

## 10. CLI target

- Go CLI wrapping the Go SDK (`targets.go` required, public repo); `tool resource method --kebab-flags`;
  `$client` methods top-level; `cmd/<binary>`, `man/man1/`, `.goreleaser.yml`; stdin JSON/YAML; `@file`,
  `@file://`, `@data://`; `--format` auto/json/jsonl/raw/yaml/pretty/explore; `--transform` GJSON;
  completion bash/zsh/fish; man pages; lazy pagination. [CLI]
- `targets.cli` keys: `binary_name` (default repo name), `default_format`, `default_json_get_format`,
  `default_error_format`, `options.{go_module_path_override, go_sdk_package, go_sdk_version,
  go_language_version}`, `publish.{release_environment, macos, homebrew.{tap_repo, homepage,
  description}}`. Method-level `cli.{enabled, filter, format}`. [REF]
- Secrets: `HOMEBREW_TAP_GITHUB_TOKEN`; notarization `MACOS_SIGN_P12`, `MACOS_SIGN_PASSWORD`,
  `MACOS_NOTARY_KEY`, `MACOS_NOTARY_KEY_ID`, `MACOS_NOTARY_ISSUER_ID`. STLCLI's goreleaser uses
  Homebrew casks (REF says formula). [CLI, STLCLI]

## 11. MCP server

- Experimental. `packages/mcp-server` in the TS SDK; npm `<pkg>-mcp` at SDK version; MCPB bundle per
  release; install deeplinks. Two tools: code execution (`execute`) and docs search (`search_docs`).
  [MCP, STLTS]
- `options.mcp_server` keys in REF: `package_name`, `enable_code_tool`, `enable_docs_tool`,
  `generate_cloudflare_worker`, `instructions`, `oauth_resource_metadata.{authorization_servers,
  scopes_supported}`, `publish.docker` (false | image name | `{image_name, registry,
  release_environment}`), `publish.github`, `publish.release`. Guide-only keys:
  `code_exec_permissions.{allow_http_gets, allowed_methods, blocked_methods}` [MCPP] and
  `oauth_authorization_flow.{token_url, authorization_url, scopes}` [MCPO].
- Resource/method `mcp` keys: `resources.*.mcp` (bool or `{tags}`), `methods.*.mcp` (bool or `{tags,
  tool_name, description}`); effect under code mode UNCONFIRMED. [REF]
- **Hosted dependencies in generated code:** code tool defaults to `stainless-sandbox`, POSTing to
  `api.stainless.com/api/ai/code-tool` (env `CODE_MODE_ENDPOINT_URL`); the docs say that sandbox is
  deprecated and returns 410 and users should run `local` (Deno via `@valtown/deno-http-worker`, read
  limited to SDK dirs, net limited to the API host). Docs search defaults to
  `api.stainless.com/api/projects/<p>/docs/search` (env `DOCS_SEARCH_URL`). [MCP, STLTS]
- Server flags: `--transport stdio|http`, `--port` (3000), `--socket`, `--tools`/`--no-tools`,
  `--code-allow-http-gets`, `--code-allowed-methods`, `--code-blocked-methods`,
  `--code-execution-mode`, `--debug`. Docker: `DOCKERHUB_TOKEN` secret and `DOCKERHUB_USERNAME`
  variable; tags version/latest/prerelease word. Cloudflare Worker variant is its own OAuth server and
  has no code execution. Hosted `*.stlmcp.com` deprecated. Legacy per-endpoint tools and client
  capability rewriting are historical. [MCPR, MCPD, MCPCAP]

## 12. OpenAPI target and code samples

- `targets.openapi.options.files.<name>.with: [code-samples | transforms]`; default outputs
  `openapi.with-transforms.yml` and `openapi.with-code-samples.yml`; no publish secrets. [OAR, REF]
- `openapi.code_samples`: string or per-provider bool map (readme, redocly, mintlify, bump.sh, gitbook,
  x-codeSamples, stainless). `stainless` → `x-stainless-snippets`; `readme` →
  `x-readme.samples-languages`; others → `x-codeSamples` `{lang, source}` (provider sub-pages say
  `x-code-samples` — conflict). `openapi.code_sample_languages`: map lang→bool, default all targets on,
  curl and powershell off. Hand-written `x-stainless-snippets` overrides generated samples. [DI, REF, EXT]
- Delivery: Action `documented_spec_path` output, a hosted documented-spec URL on app.stainless.com, or
  the openapi target repo. [DI]

## 13. SQL target

- Experimental; edition `sql.2025-12-08`. Postgres 14+ extension on PL/Python wrapping the Python SDK
  (`targets.python` required). Resource → schema, object → composite type, operation → function,
  pagination → set-returning function; API key via `ALTER DATABASE ... SET <ext>.api_key`; no HTTP
  timeout (use `statement_timeout`). Keys: `extension_name` (required), `publish.pgxn`. PGXN secrets
  undocumented. [SQL, REF]

## 14. README, scaffolding, tests, mock server

- `readme.example_requests.{default, headline, pagination, errors (+example_properties), retries,
  nested_params, http_agent, raw_response, timeouts, default_headers, streaming, file_uploads
  (file_param, file_path, response_property, assign_to)}`; per-language overrides; `readme.example_types`;
  `readme.include_stainless_attribution` (turning off required a paid plan; default UNCONFIRMED). [RM, REF]
- Repo root (LN v0.143.0): `.devcontainer/`, `Brewfile`, `CHANGELOG.md`, `CONTRIBUTING.md`, `LICENSE`,
  `SECURITY.md`, `README.md`, `api.md`, `.stats.yml`, `release-please-config.json`,
  `.release-please-manifest.json`, `bin/`, `scripts/`, `examples/`, `tests/`.
- `settings.license`: Apache-2.0 (default), MIT, or `{name, contents, extension}`;
  `settings.file_header`. [REF]
- Tests: client unit tests plus per-endpoint tests (required params only, and all params; sync and
  async). `settings.disable_mock_tests` skips mock tests; `settings.mock_server` accepts only `steady`;
  `organization.upload_spec` publishes the spec for CI mock tests. [GT, REF]
- `scripts/mock` (Steady): `@stdy/cli` on 127.0.0.1:4010; spec from argument, then
  `STAINLESS_OPENAPI_SPEC_URL`, then bundled `scripts/mock-spec.json.gz`; daemon mode polls a health
  path. Legacy: `@stainless-api/prism-cli` with `STAINLESS_MOCK_PORT` (default 4010). `scripts/test`
  starts the mock unless `TEST_API_BASE_URL` is set. [AN py, LN]
- CI (LN v0.143.0): jobs lint, build, test, examples (production only); push ignores `generated`,
  `codegen/**`, `integrated/**`, `stl-preview-head/**`, `stl-preview-base/**`; lint/build skip commits
  titled "codegen metadata". Staging-only upload of build artefacts to `pkg.stainless.com/s` via
  GitHub OIDC. [LN, AN]
- `.stats.yml`: older files carry `configured_endpoints`, `openapi_spec_url`, `openapi_spec_hash`,
  `config_hash`; current files of several customers carry only `configured_endpoints` (cause
  UNCONFIRMED). [LN, AN]

## 15. Custom code, branches, release

- Branches: `main`, `next`, `generated`, `codegen/{B}`, `integrated/{B}`, `{B}`, `preview/*`,
  `generated--merge-conflict`, `integrated--merge-conflict`, `release-please--*`. Never commit to
  `generated`, `codegen/**`, `integrated/**`. [CC, PUB]
- Merge chain: commit to `generated` → cherry-pick to integrated → syntax-aware merge (Feb 2025;
  "repetitive, low-risk" conflicts; languages unlisted) → two conflict branches and a conflict PR →
  after merge, resolution cherry-picked. Config branches replay resolutions via a rerere-based library.
  While a conflict PR is open, integrated-branch and release-PR updates stop. No manual pause toggle
  documented. `keep_files` paths are never deleted; `./examples` never modified. [CC, SEM, GT]
- Release: release-please PR `next` → `main`, title `release: X.Y.Z`; first version `0.1.0-alpha.1`;
  feat→minor, fix→patch, breaking→major only ≥1.0.0; edit the PR title to override; maturity ladder
  alpha while errors, 0.0.x while warnings, 0.x while unacknowledged notes, 1.0 when clean.
  `release-please-config.json` (LN): `include-v-in-tag`, `versioning: prerelease`,
  `bump-minor-pre-major`, `release-type: node`, `extra-files`, changelog sections with test and ci
  hidden. [PUB, LN]
- `codeflow.{release_environment, publish_packages, reviewers, code_owners, detect_breaking_changes}`;
  `publish.<registry>.release_environment` overrides `codeflow.release_environment`. Defaults not
  stated. Advanced release management was Enterprise and has no keys. [REF, ARM]
- release-doctor: workflow runs `bin/check-release-environment`, which fails listing each missing
  registry secret (none for OIDC registries). [AN v0.50.0, LN]

## 16. Preview builds, Action, CI

- Preview: a PR touching the spec builds head on `preview/<ref>` and base on `preview/base/<ref>`;
  comment shows editable commit message, per-target results, install instructions, new diagnostics,
  diffs. Workflow `.github/workflows/stainless.yml` with `pull-requests: write`, `id-token: write`;
  concurrency cancel-in-progress. [PB, PBBLOG]
- Action inputs (build): `stainless_api_key`, `org`, `project`, `oas_path`, `config_path`,
  `commit_message`, `guess_config`, `fail_on` (never|note|warning|error|fatal; default error),
  `make_comment`, `multiple_commit_messages`, `github_token`, `branch`, `merge_branch`, `base_revision`,
  `base_branch`, `default_branch`, `output_dir`, `documented_spec_path`, `log_level`. Outputs
  `outcomes`, `base_outcomes`, `documented_spec_path` (format not a public API). GitLab template via
  `node build.js`; no OIDC on GitLab; `checkout-pr-ref` unsupported there. Telemetry opt-out
  `STAINLESS_DISABLE_TELEMETRY`. [ACT]
- Push builds: `stainless-push.yml`, default commit message `feat(api): update api`. Spec URL polling
  hourly from the dashboard. [AUTO]
- Breaking-change detection: Enterprise, CI-only, GitHub-only, Studio "planned". Observed mechanism:
  `scripts/detect-breaking-changes <base>` checks out the old public-API tests from the
  `breaking-change-baseline` tag (else `origin/main`) and runs the type-check lint; failure means a
  probable break. [BCD, AN py]
- Generator pinning: Enterprise, dashboard-only (no config key). [PIN]
- AI commit messages: org setting, per-SDK, prefilled in Studio and editable in the PR comment;
  fallback `feat(api): api update`. [AIC]

## 17. `stl` CLI, workspace, Studio, language server

- `stl` commands: `auth login/logout/status`, `init` (writes `.stainless/workspace.json`, default output
  `sdks/<slug>-<target>`), `workspace init/status`, `preview` (alias `dev`, `--watch`, `--base`),
  `lint` (`--watch`; exits 1 on fatal/error/warning), `builds create/retrieve/list/compare`
  (`--wait all|commit|none`, `--pull`, `--target lang[:path]`), `builds:diagnostics list`,
  `builds:target-outputs retrieve`, `projects`, `projects:branches`, `projects:configs retrieve/guess`,
  `orgs`, `user`, `mcp`, `skills`, `suggest`. Global flags `--format`, `--transform`, `--debug`.
  [QCLI, STLCLI]
- Workspace: `.stainless/workspace.json` (legacy `stainless-workspace.json`) with optional `project`,
  `openapi_spec`, `stainless_config`, `targets.<lang>.output_path`; discovered by walking up;
  fallback `openapi.yml|json` plus `*.stainless.yml`. [WS]
- Studio: three panes; no autosave; config diff before save [CDIFF]; diagnostics with fix guides; LLM
  first draft; branches (create, switch, rebase, reset, squash-merge with conventional commit, copy
  URL); branch tarball installs from `pkg.stainless.com`. [QS, BR]
- Language server: npm `@stainless-api/stainless-language-server` (`--stdio`); activates on
  `.stainless/workspace.json`; diagnostics, config→spec go-to-definition and references, completion of
  options/endpoints/schemas, autofix and ignore code actions, code lenses on configured spec items,
  live transformed spec. Hover and rename not mentioned. [LSP]

## 18. Docs platform

- Astro + Starlight via `@stainless-api/docs` (MIT, public beta); reference from SDKJSON for each
  language plus HTTP; MDX/Markdoc guides; Pagefind for prose, optional Algolia for reference; `.md`
  per page; `llms.txt` user-added (auto-generation UNCONFIRMED); hosted on `*.stldocs.app` or
  self-hosted static. `stainlessDocs({... apiReference: {basePath (/api), defaultLanguage,
  excludeLanguages, versions, ...}})`. [DP, NPMDOCS]
- **Licensing risk:** `@stainless/sdk-json` declares no licence and bundles a compiled closed Stainless
  codegen worker; the offline SDKJSON loader depends on it. SDKJSON shape (from its `.d.ts`): a `Spec`
  with resources, diagnostics, per-language metadata, readme, decls and snippets; `Resource`,
  `Method` (`http_method`), `Model` kinds. [NPMDOCS]

## 19. Hosted Stainless dependencies (no stainlex equivalent; P8)

`pkg.stainless.com` (preview artefacts), `*.stlmcp.com` (hosted MCP), `api.stainless.com/api/ai/
code-tool` (MCP sandbox), `api.stainless.com/api/projects/<p>/docs/search` (MCP docs search),
`*.stldocs.app` (docs hosting), `app.stainless.com/api/spec/documented/...` (decorated spec URL),
`app.stainless.com/config.schema.json` (editor schema), `vscode.stainless.com` (install deeplinks),
the `stainless-sdks` org (staging repos), `stainless-app[bot]` (GitHub App), the Studio, and spec-URL
polling. [MCP, MCPR, DP, DI, REF, PB, AUTO, STLTS]

## 20. Prior art observed after the wind-down (not Stainless behaviour)

Lithic's "stlc" pipeline on lithic-node `main` (~Aug 2026): staging→production fast-forward with an
ancestry check, back-sync after release, a `Stainless-Generated-From` commit trailer as a loop guard,
LLM-assisted conflict resolution with mandatory human review and a merge commit (not squash),
release-please run with a GitHub App token because default-token releases do not trigger publish
workflows. [LN main]
