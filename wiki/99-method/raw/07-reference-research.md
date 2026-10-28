# Raw evidence 07 — reference research for `03-stainless-reference/`

> **Immutable record.** Orchestrator and fork-agent research notes, 2026-10-28. Paraphrased; no source text
> copied. Do not edit; correct findings in the wiki page that uses them and note the discrepancy there.
>
> Archive links for every source: `https://web.archive.org/web/2026*/<source url>`.

**Date:** 2026-10-28. **Retrieval date for every source below:** 2026-10-28.

## Method

- The Stainless docs index `https://www.stainless.com/docs/llms.txt` lists every docs page and its Markdown
  twin at `<page>/index.md`. All 104 pages outside the API reference, comparison and migration sections were
  downloaded as Markdown and then read or grepped locally (listed below). API-reference pages (`/docs/api/...`)
  were read only through the index, for resource and method names.
- **The config JSON schema was recovered.**
  - `https://app.stainless.com/config.schema.json` and `https://app.stainlessapi.com/config.schema.json`
    still return HTTP 522.
  - The Wayback capture `https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json`
    was fetched instead. It was captured on 2026-05-17, the day before the wind-down announcement. It is about
    862 KB of JSON Schema draft 2020-12.
  - A script enumerated every property path, `required` list, `default` and deprecation flag in it.
- Two fork agents wrote the 13 `targets/*.md` pages. Their URL lists and notes are merged below.

## Sources read

### Stainless docs (Markdown twins of these HTML URLs)
- https://www.stainless.com/docs/archive/faq/
- https://www.stainless.com/docs/cli/
- https://www.stainless.com/docs/design/
- https://www.stainless.com/docs/design/kotlin-and-java/
- https://www.stainless.com/docs/design/runtime-request-validation/
- https://www.stainless.com/docs/docs-integrations/
- https://www.stainless.com/docs/docs-integrations/bumpsh/
- https://www.stainless.com/docs/docs-integrations/gitbook/
- https://www.stainless.com/docs/docs-integrations/mintlify/
- https://www.stainless.com/docs/docs-integrations/readme/
- https://www.stainless.com/docs/docs-platform/
- https://www.stainless.com/docs/docs-platform/advanced/custom-sdk-json/
- https://www.stainless.com/docs/docs-platform/advanced/markdown-partials/
- https://www.stainless.com/docs/docs-platform/advanced/stainless-authentication/
- https://www.stainless.com/docs/docs-platform/api-and-sdk-reference/configuring-pages/
- https://www.stainless.com/docs/docs-platform/api-and-sdk-reference/local-development/
- https://www.stainless.com/docs/docs-platform/api-and-sdk-reference/overview/
- https://www.stainless.com/docs/docs-platform/components/
- https://www.stainless.com/docs/docs-platform/configuration/
- https://www.stainless.com/docs/docs-platform/customization/ai-chat/
- https://www.stainless.com/docs/docs-platform/customization/analytics/
- https://www.stainless.com/docs/docs-platform/customization/custom-domain/
- https://www.stainless.com/docs/docs-platform/customization/integrations-and-plugins/
- https://www.stainless.com/docs/docs-platform/customization/logo-and-branding/
- https://www.stainless.com/docs/docs-platform/customization/opengraph-images/
- https://www.stainless.com/docs/docs-platform/customization/styles-and-fonts/
- https://www.stainless.com/docs/docs-platform/hosting-and-deploys/
- https://www.stainless.com/docs/docs-platform/images/
- https://www.stainless.com/docs/docs-platform/navigation/
- https://www.stainless.com/docs/docs-platform/project-structure/
- https://www.stainless.com/docs/docs-platform/quickstart/
- https://www.stainless.com/docs/docs-platform/routing/
- https://www.stainless.com/docs/docs-platform/variables/
- https://www.stainless.com/docs/enterprise/
- https://www.stainless.com/docs/enterprise/account-manager-and-slas/
- https://www.stainless.com/docs/enterprise/advanced-release-management/
- https://www.stainless.com/docs/enterprise/ai-helpers/
- https://www.stainless.com/docs/enterprise/audit-logs/
- https://www.stainless.com/docs/enterprise/breaking-change-detection/
- https://www.stainless.com/docs/enterprise/codeowners/
- https://www.stainless.com/docs/enterprise/github-team-sync/
- https://www.stainless.com/docs/enterprise/issue-triage/
- https://www.stainless.com/docs/enterprise/migration-support/
- https://www.stainless.com/docs/enterprise/pin-sdk-versions/
- https://www.stainless.com/docs/enterprise/premium-support/
- https://www.stainless.com/docs/enterprise/sso-and-scim/
- https://www.stainless.com/docs/enterprise/white-glove-onboarding/
- https://www.stainless.com/docs/
- https://www.stainless.com/docs/mcp/
- https://www.stainless.com/docs/mcp/docker/
- https://www.stainless.com/docs/mcp/oauth/
- https://www.stainless.com/docs/mcp/permissions/
- https://www.stainless.com/docs/mcp/remote/
- https://www.stainless.com/docs/openapi/
- https://www.stainless.com/docs/openapi/create/
- https://www.stainless.com/docs/openapi/extensions/
- https://www.stainless.com/docs/openapi/generate-repo/
- https://www.stainless.com/docs/openapi/multiple/
- https://www.stainless.com/docs/openapi/requirements/
- https://www.stainless.com/docs/openapi/transforms/
- https://www.stainless.com/docs/openapi/transforms/reference/
- https://www.stainless.com/docs/openapi/upgrade/
- https://www.stainless.com/docs/quickstart-cli/
- https://www.stainless.com/docs/quickstart-studio/
- https://www.stainless.com/docs/reference/
- https://www.stainless.com/docs/reference/config/
- https://www.stainless.com/docs/reference/diagnostics/
- https://www.stainless.com/docs/reference/editions/
- https://www.stainless.com/docs/reference/workspace/
- https://www.stainless.com/docs/sdks/
- https://www.stainless.com/docs/sdks/configure/
- https://www.stainless.com/docs/sdks/configure/client/
- https://www.stainless.com/docs/sdks/configure/custom-code/
- https://www.stainless.com/docs/sdks/configure/migrate-endpoints/
- https://www.stainless.com/docs/sdks/configure/pagination/
- https://www.stainless.com/docs/sdks/configure/readme/
- https://www.stainless.com/docs/sdks/configure/streaming/
- https://www.stainless.com/docs/sdks/configure/unstable-or-undocumented-endpoints/
- https://www.stainless.com/docs/sdks/configure/webhooks/
- https://www.stainless.com/docs/sdks/configure/websockets/
- https://www.stainless.com/docs/sdks/csharp/
- https://www.stainless.com/docs/sdks/go/
- https://www.stainless.com/docs/sdks/java/
- https://www.stainless.com/docs/sdks/kotlin/
- https://www.stainless.com/docs/sdks/php/
- https://www.stainless.com/docs/sdks/publish/
- https://www.stainless.com/docs/sdks/publish/automate-builds/
- https://www.stainless.com/docs/sdks/python/
- https://www.stainless.com/docs/sdks/ruby/
- https://www.stainless.com/docs/sdks/sql/
- https://www.stainless.com/docs/sdks/test/
- https://www.stainless.com/docs/sdks/test/ai-commit-messages/
- https://www.stainless.com/docs/sdks/test/branches/
- https://www.stainless.com/docs/sdks/test/generated-tests/
- https://www.stainless.com/docs/sdks/test/preview-builds/
- https://www.stainless.com/docs/sdks/typescript/
- https://www.stainless.com/docs/security/
- https://www.stainless.com/docs/terraform/
- https://www.stainless.com/docs/tools/
- https://www.stainless.com/docs/tools/community/
- https://www.stainless.com/docs/tools/github-member-sync/
- https://www.stainless.com/docs/tools/stainless-cli/
- https://www.stainless.com/docs/tools/stainless-language-server/
- https://www.stainless.com/docs/tools/stainless-studio/
- https://www.stainless.com/docs/llms.txt

### Other Stainless pages
- https://www.stainless.com/pricing. Only the Free column renders in the static HTML; the rest needs JavaScript.
- https://www.stainless.com/blog/stainless-is-joining-anthropic
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json
- https://www.stainless.com/changelog/, plus:
  - product changelogs `/changelog/products/typescript`, `/python`, `/go`, `/ruby`, `/php`
  - `/changelog/typescript-sdk-generator-v2`, `/changelog/go-sdk-generator-v2`
  - `/changelog/java-kotlin-general-availability`, `/changelog/ruby-general-availability`
  - `/changelog/php-generator-general-availability`, `/changelog/c-sdk-generator-is-generally-available`
  - `/changelog/staging-maven-repos-for-java-builds`
  - `/changelog/terraform-provider-general-availability`, `/changelog/cli-generator-general-availability`
- https://releases.sh/stainless/stainless-com-changelog, a third-party mirror of the changelog.

### Generated SDK repositories and customer docs
These are observations of particular SDKs, not guarantees about the generator.
- https://github.com/lithic-com/lithic-python, https://github.com/lithic-com/lithic-go
- https://github.com/anthropics/anthropic-sdk-go, https://github.com/anthropics/anthropic-sdk-ruby,
  https://github.com/anthropics/anthropic-sdk-php, https://github.com/anthropics/anthropic-sdk-csharp
- https://github.com/trycourier/courier-csharp, https://platform.claude.com/docs/en/api/sdks/csharp

### Search
- Web search "Stainless SDK generator pricing Starter Pro per SDK per month". Only the result summaries were read.

## Key findings

### Config schema (resolves gaps in raw 01)
- **Required keys.** The schema's top-level `required` list is `organization`, `environments`, `resources`
  and `readme`. Inside `readme`, `example_requests` is required, and within it `default` and `headline`.
- **Keys only in the schema.** These are absent from the HTML config reference:
  - `targets.typescript.options.mcp_server.enable_get_agentic_help_tool`. Deprecated; the tool was removed.
  - `targets.typescript.options.mcp_server.host.stainless`. Deprecated; hosting moved to a dashboard toggle.
  - `targets.python.options.use_eager_iterables`. Opts into an eager iterable type for Pydantic.
  - `targets.php.composer_repository_url`.
  - `settings.disable_tests`. Deprecated alias of `disable_mock_tests`.
  - `openapi.transformations` is flagged deprecated and renamed to `openapi.transforms`.
- **Schema defaults** (absent from raw 01):
  - Organization: `github_org` = `stainless-sdks`; `upload_spec` = true.
  - All targets: `targets.*.publish.release.branch` = `main`; `targets.*.publish.release.prerelease` = true.
  - TypeScript:
    - npm `auth_method` = `access-token`
    - `browser.state` = `allow`; `package_manager` = `yarn`
    - MCP code and docs tools = true; MCP Docker registry = `docker.io`
  - Python: pypi `auth_method` = `api-token`; `python_version_range` = `>= 3.9`.
  - Java and Kotlin (Maven):
    - `sonatype_platform` = `ossrh`; `sonatype_host` = `s01.oss.sonatype.org`
    - `publish.docs` and `publish.proguard` = true
  - Go:
    - `option_package_name` = `option`; `client_name` = `Client`
    - `union_property_getters` = true; `back_compat_options_field_name` = true
  - Ruby: `client_name` = `Client`.
  - Terraform:
    - `generate_docs` = true; timeouts `name` = `timeouts`
    - `find_one_by_property_name` = `find_one_by`; `collection_property_name` = `items`
    - `default_max_rows` = 1000; `max_rows_property_name` = `max_items`
  - PHP: `composer_package_name` has a placeholder value.
  - C#: `language_version` = 12; `dotnetStandardTests` = true.
  - Resources:
    - method `type` = `http`; method `cli.enabled` = true; `webhook_key_opt.encoding` = `base64`
    - model `type` = `model`
  - Readme and settings: `readme.include_stainless_attribution` = true; `settings.license` = Apache-2.0;
    `settings.mock_server` = `steady`.
  - Client and transport:
    - `query_settings` = brackets (nested) and comma (arrays); `security_schemes.*.in` = `header`
    - `client_settings.default_timeout` = `PT60S`; retries 2, 0.5 s initial, 8 s max
    - pagination `param_location` = `query`; `codeflow.publish_packages` = true
- **Editions in the schema.**
  - The schema's edition enum includes `2026-05-06`, described as switching the default normalizer to v2. The
    HTML config reference's enum omits it.
  - Neither the schema nor the config reference contains `settings.normalizer` or
    `prefer_title_over_refnames`. Both appear only on the editions page.
- **Per-target edition enums in the reference:**
  - typescript: 2025-10-10, 2025-10-08
  - node: 2025-10-08
  - python: 2025-11-20, 2025-10-08
  - go: 2026-04-15, 2026-03-10, 2026-2-3, 2025-10-08
  - java, kotlin, ruby, php, csharp, cli, terraform, openapi: 2025-10-08
  - sql: 2025-12-08

### Config reference (https://www.stainless.com/docs/reference/config/)
- **Keys not in raw 01:**
  - pagination purpose `previous_cursor_field`
  - TypeScript:
    - `browser.message`, `browser.headers`
    - `publish.jsr.{package_name, use_access_token, release_environment}`
    - `publish.npm.release_environment`
    - `mcp_server.publish.{docker, github, release}`
  - Python: `pypi.{package_name, release_environment}`
  - Java and Kotlin: `publish.maven.sonatype_host`; `options.gradle_properties.{jvm_min_memory, jvm_max_memory}`,
    with defaults 2g and 8g
  - Go: `options.code_style`
  - CLI: `options.go_*`, `default_json_get_format`, `default_error_format`,
    `publish.{release_environment, macos, homebrew.*}`
  - Terraform: `options.go_*`, `timeouts.{name, default}`, `data_source.*`, and the `terraform.*` sub-keys on
    resources
  - Entries in `diagnostics.ignored` may also be plain strings.
- **Documented defaults and values:**
  - `openapi.code_sample_languages` defaults to every configured target, with curl and powershell off.
  - The built-in initialism list for `custom_casings` is documented: 39 terms, including api, id, url and sdk.
  - `settings.positional_params` accepts only `false`.
- **Placement and doc slips:**
  - `prefer_title_over_refnames` is a TOP-LEVEL key according to the editions page. This resolves the
    placement gap in raw 01.
  - The editions example writes `settings.client_opts`, a slip for `client_settings.opts`.
- **Named in prose or diagnostics but never defined as keys:**
  - `no_params_suffix`, from `Model/ParamsSuffixNameClash`
  - `run_check_in_path`, from `ReadmeExample/CustomConfigNotValid`
  - a method-level `cli.error_format`, and a `--format-error` flag
  - `streaming.param_type_name`, from diagnostic text; the real key is `params_type_name`
  - `targets.go.module_path`, from the Go docs page; the reference has `go_module_path_override`
- `fake_page` is still not described in the reference, the guide or the schema.

### OpenAPI extensions (https://www.stainless.com/docs/openapi/extensions/)
- **The page lists 26 extensions:**
  - On operations: `x-stainless-method`, `-snippets`, `-deprecation-message`, `-examples`
  - On schemas: `-model`, `-skip`, `-model-skip`, `-model-only`, `-override-schema`, `-param`, `-empty-object`,
    `-any`, `-deprecation-message`
  - Naming and enums: `-naming`, `-variantName`, `-renameMap`, `-const`, `-nominal` (Go only),
    `-enum-deprecations`
  - Pagination: `-pagination-property`
  - Request behaviour: `-useDefault`, `-soft-required`
  - TypeScript: `-typescript-use-array-suffix`
  - Terraform: `-terraform-configurability`, `-collection-type`, `-terraform-always-send`
  - Media type: `-only`
- The page's "Webhooks" section is empty.
- **Extensions documented elsewhere:**
  - `x-stainless-auth` (`scheme_keyword`, `disable_base64`), placed on security schemes. Source: config
    reference and client guide.
  - `x-stainless-go-rename-response-model`. Source: the diagnostics page only.

### Diagnostics (https://www.stainless.com/docs/reference/diagnostics/)
- **Counts.** 218 codes in 38 sections: 7 Fatal, 70 Error, 79 Warning, 62 Note.
- **Correction to raw 03.** Misc codes have **no** `Misc/` prefix: the code is `FormatterCommandError`, not
  `Misc/FormatterCommandError`.
- `Endpoint/NotSpecified` (Error) and `Endpoint/IsIgnored` (Note) share the same message.
- **Release guidance.** Clear errors before 0.0.1; clear warnings and notes before 1.0.0.

### Runtime, workflow, release
- **Client guide:**
  - Retries cover connection errors, 408, 409, 429 and ≥500.
  - 2 retries, 0.5 s initial delay, 8 s cap, 25 % jitter.
  - `Retry-After` and `Retry-After-Ms` are honoured when the value is positive and under one minute.
  - `X-Should-Retry` overrides the retry decision.
  - The idempotency header carries `stainless-retry-<uuid>` on non-GET requests, and each SDK lets the caller
    override it.
  - Labelled as paid features: OAuth client credentials (and OAuth in general), webhooks, SSE, and mock-server
    tests.
  - The authorization-code flow is not generated.
- **Headers.**
  - The `X-Stainless-*` list is documented.
  - `Read-Timeout` and `Timeout` are sent only when a timeout is set.
  - MCP servers send `X-Stainless-MCP: true`.
  - `omit_stainless_headers` drops all of them.
- **Generated tests:**
  - Core unit tests plus per-endpoint tests.
  - Mock tests are off by default.
  - `./scripts/mock` and `./scripts/test`.
  - `./examples` is never modified.
- **Custom code:**
  - Custom code is kept by a semantic three-way merge.
  - An open merge-conflict PR pauses the integrated branch.
  - Never edit `generated`, `codegen/**` or `integrated/**`.
  - Custom code on a branch is copied to the parent branch, and its conflict resolutions are replayed.
- **Publishing:**
  - The first release is `0.1.0-alpha.1`.
  - Version guidance:
    - stay alpha or beta while there are errors;
    - 0.0.x while there are warnings;
    - 0.x.y while notes are unacknowledged;
    - 1.0.0 once diagnostics are clean.
  - Branches: `main`, `next`, `generated`, `release-please--*`.
- **Language server and workspace:**
  - The language server package is `@stainless-api/stainless-language-server`. The unscoped name in raw 03 does
    not exist.
  - Editors:
    - VS Code, from the marketplace
    - Cursor, from Open VSX
    - Neovim
    - Zed, through an unpublished extension
  - The workspace file can also be the legacy `stainless-workspace.json`; discovery walks up the directory tree.
- **CLI and AI commit messages:**
  - The docs call the `stl` CLI experimental and not for automated scripts.
  - AI commit messages are an org setting; the CLI flag is `--enable-ai-commit-messages`.
- **Enterprise pages:**
  - account manager and SLAs; advanced release management; AI helpers; audit logs
  - breaking-change detection; code owners; GitHub team sync; issue triage; migration support
  - SDK version pinning; premium support; white-glove onboarding
  - SSO through WorkOS; SCIM is still in development
- **GitHub sync.** Member sync of the full org is paid; team sync is Enterprise.

### Docs platform
- **Site and status.** An Astro project the customer owns. Public beta.
- **Reference.** Built from SDKJSON. Generation can be overridden with `generateSDKJSON` or
  `fileSystemSDKJSONLoader`.
- **Authoring.** MDX and Markdoc guides, with Starlight compatibility.
- **Hosting.** Default host `*.stldocs.app` on Cloudflare; it can also be self-hosted on any static host.
- **Search.** Faceted and driven by metadata; Algolia is optional.
- **Chat.** A RAG chat widget that needs the customer's own backend.
- **Markdown twins.** Every page has a `.md` twin.
- **Analytics.** GA4, GTM, Plausible, Fathom, Clicky, Matomo.
- **llms.txt.** No `llms.txt` for customer docs sites was found on the docs-platform pages (UNCONFIRMED).

### Pricing and company
- **Free plan, from the static render of the pricing page:**
  - $0, up to 5 generators; each SDK, docs site or MCP server counts as one
  - 5 seats; at most 25 endpoints
  - 100 CI preview builds a month, at most 25 a day
  - custom code in "limited files only"; email support
- **Paid prices.** Starter and Pro prices do not render without JavaScript.
  - A search summary of the live page reports $79 and $499 per generator per month (UNCONFIRMED).
  - Third-party sites give different figures: $250, $99 and $800.
- **Pricing FAQ:**
  - a "Business" plan exists;
  - FOSS projects get Starter free;
  - a SOC2 report is available on Business and Enterprise;
  - customers who cancel keep their SDK code under Apache-2.0.
- **Customers.** The footer lists Cloudflare, Letta, Lithic, Modern Treasury, MUX, OpenAI, Replicate,
  Turbopuffer and Weights & Biases.
- **Wind-down blog (2026-05-18).** It confirms raw 04. It also estimates that about a quarter of professional
  developers have used an SDK or docs site made with Stainless.

### Fork notes — SDK targets (summary)
- **GA dates:**
  - TypeScript v2: 2025-05-06
  - Go v2: 2025-05-07
  - Java and Kotlin GA: 2025-03-07 (corrects "May 2025" in raw 02)
  - Ruby GA: 2025-05-06 (now confirmed)
  - PHP GA: 2026-01-08
  - C# GA: 2026-01-13
  - CLI GA: 2026-01-29
  - Terraform GA: 2025-05-06 per the changelog, although the docs banner still says experimental
- **TypeScript:**
  - Runtimes: Node 18+ (20+ recommended), Deno 1.28+, Bun 1.0+, Workers, Vercel Edge, Nitro 2.6+, and React
    Native with polyfills.
  - Tree shaking works through `createClient`.
  - `typescript.2025-10-10` switches the package manager from yarn to pnpm.
- **Python:**
  - `python.2025-11-20` switches from Rye to uv.
  - PyPI OIDC needs uv.
  - Enums are `Literal` types.
- **C#:**
  - 2 retries
  - `Paginate()` as an async enumerable
  - `WithRawResponse`, `Validate()`, `WithOptions`, and `*Streaming` methods
- **Go:**
  - No Stainless page describes `go.2026-2-3`, `go.2026-03-10` or `go.2026-04-15`. The one known effect is
    that `nullable_map_items` defaults to true from `go.2026-04-15`.
  - Nothing describes the "Go V3" that the reference mentions.

### Fork notes — non-SDK targets (summary)
- **MCP:**
  - Two blocks appear only on the docs pages, not in the config schema:
    - `code_exec_permissions.{allow_http_gets, allowed_methods, blocked_methods}`
    - `oauth_authorization_flow.{token_url, authorization_url, scopes}`
  - Code execution runs locally in Deno. The `stainless-sandbox` mode now returns HTTP 410.
  - Hosting on `*.stlmcp.com` is deprecated.
- **SQL:** needs PostgreSQL 14+ with PL/Python; built on the Python SDK; publishes to PGXN.
- **OpenAPI target:**
  - The staging repo is `stainless-sdks/<project>-openapi`.
  - The default files are the base spec, `openapi.with-transforms.yml` and `openapi.with-code-samples.yml`.
- **CLI:**
  - `@file` arguments, with `@data://` to control encoding.
  - Formats: auto, json, jsonl, raw, yaml, pretty, explore.
  - GJSON through `--transform` and `--transform-error`.
  - Man pages; bash, zsh and fish completion.
  - Publishing secrets for the Homebrew tap and macOS notarisation.
