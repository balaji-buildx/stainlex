# Raw evidence 08 — migration research (export, repo adoption, publishing handover)

> **Immutable record.** Notes taken by the migration-folder research agent on **2026-10-28**, from
> direct fetches of Stainless docs and from read-only GitHub API calls (`gh api`) against public
> Stainless-generated repositories. Paraphrased; no source text copied. Do not edit; correct findings in
> the wiki page that uses them and note the discrepancy there.
>
> Archive links for every web source: `https://web.archive.org/web/2026*/<source url>`.

---

## 1. Sources and retrieval dates

| # | Source | Retrieved | Result |
|---|---|---|---|
| S1 | https://www.stainless.com/docs/openapi/extensions/ (and its `index.md` variant) | 2026-10-28 | OK |
| S2 | https://www.stainless.com/docs/sdks/configure/custom-code/ | 2026-10-28 | OK |
| S3 | https://www.stainless.com/docs/sdks/publish/ | 2026-10-28 | OK |
| S4 | https://www.stainless.com/docs/sdks/typescript/ | 2026-10-28 | OK |
| S5 | https://www.stainless.com/docs/sdks/python/ | 2026-10-28 | OK |
| S6 | https://www.stainless.com/docs/sdks/test/branches/ | 2026-10-28 | OK |
| S7 | https://www.stainless.com/docs/sdks/publish/automate-builds/ | 2026-10-28 | OK |
| S8 | https://www.stainless.com/docs/reference/workspace/ | 2026-10-28 | OK |
| S9 | https://www.stainless.com/docs/mcp/remote/ | 2026-10-28 | OK |
| S10 | https://scalar.com/resources/stainless-wind-down (competitor-authored; page says it was re-checked 2026-09-26) | 2026-10-28 | OK |
| S11 | https://app.stainless.com/transition | 2026-10-28 | **HTTP 522** again; contents unknown |
| G1 | GitHub `lithic-com/lithic-node` (branches, `.stats.yml`, release-please files, workflows, `bin/`, commits, open PRs) | 2026-10-28 | OK |
| G2 | GitHub `openai/openai-python` (branches, root files, release-please files, workflows, `scripts/`) | 2026-10-28 | OK |
| G3 | GitHub `.stats.yml` of `lithic-com/lithic-python`, `lithic-com/lithic-go`, `anthropics/anthropic-sdk-typescript`, `stainless-api/stainless-api-cli` | 2026-10-28 | OK |

---

## 2. OpenAPI extensions (S1)

The extensions page documents 26 distinct `x-stainless-*` names in 27 placements
(`x-stainless-deprecation-message` is listed for both operations and schemas). No other `x-` extensions
are documented on it; its "Webhooks" heading has no content.

| Group | Extension | Placement | Shape (paraphrased) |
|---|---|---|---|
| Operation | `x-stainless-method` | operation | string `resource.method`, or object with `path` plus method-config options (e.g. `deprecated`); `$client` prefix puts it on the client |
| Operation | `x-stainless-snippets` | operation | per-language hand-written snippets for docs (keys seen: `python`, `node`; prose also names typescript, go, java, kotlin) |
| Operation / Schema | `x-stainless-deprecation-message` | operation or schema with `deprecated: true` | string message |
| Operation | `x-stainless-examples` | operation | object or array; sub-keys `title`, `request` (per language), `response` |
| Schema | `x-stainless-model` | schema | string `resource.model`, or object with `path`; `$shared` prefix for cross-resource models; prevents inlining |
| Schema | `x-stainless-skip` | schema | boolean or list of languages |
| Schema | `x-stainless-model-skip` | schema | boolean or list; stays inline, never a named model |
| Schema | `x-stainless-model-only` | schema | list of languages that get the named model |
| Schema | `x-stainless-override-schema` | schema | replacement schema used only for SDK generation |
| Schema | `x-stainless-param` | top-level request body schema | `false` = no named params type; string = params type name |
| Schema / Parameter | `x-stainless-empty-object` | schema or parameter | boolean; empty object rather than unknown |
| Schema | `x-stainless-any` | schema | `true`; accepts any JSON, silences the warning |
| Naming | `x-stainless-naming` | schema | per-language map of name overrides (inner key seen: `type_name`; languages seen: go, python) |
| Naming | `x-stainless-variantName` | schema inside `oneOf`/`anyOf` | string variant name |
| Naming | `x-stainless-renameMap` | enum schema | map new-name → original value |
| Naming | `x-stainless-const` | single-value enum | boolean; enum will never grow |
| Naming | `x-stainless-nominal` | enum | boolean; distinct type, Go only |
| Naming | `x-stainless-enum-deprecations` | enum | list parallel to `enum`, `true` or message |
| Pagination | `x-stainless-pagination-property` | properties inside a `pagination` scheme's `request`/`response` | object with `purpose`; 13 purposes listed on S1 (see raw 01 for `from_header`, `is_top_level_array`, `required`, `has_next_page`, `max_per_page`, `previous_cursor_param`) |
| Request | `x-stainless-useDefault` | parameter; top-level schema | boolean; send the schema default when omitted |
| Request | `x-stainless-soft-required` | parameter only | boolean; required in signature, not enforced on the wire |
| Language | `x-stainless-typescript-use-array-suffix` | schema | `true`; legacy back-compat naming (`Item` suffix in arrays) |
| Terraform | `x-stainless-terraform-configurability` | property | `required` / `computed` / `optional` / `computed_optional` |
| Terraform | `x-stainless-collection-type` | array property | `list` (default) / `set` |
| Terraform | `x-stainless-terraform-always-send` | property | boolean; always send on update |
| Media type | `x-stainless-only` | media type object | list of languages |

Not on S1 but documented elsewhere: `x-stainless-auth` (`scheme_keyword`, `disable_base64`) inside
config `security_schemes` (raw 01 §2, from https://www.stainless.com/docs/reference/config/).
`x-stainless-snippets` is also an *output* of `openapi.code_samples: stainless` (raw 03 §6).

## 3. Custom code and branches (S2, S6)

- Integrated branch is `main` before a production repo is linked and `next` after. `generated` holds only
  generator output. `codegen/**`, `integrated/**` and `generated` are reserved for the Stainless backend.
- Merge order: commit to `generated`, cherry-pick onto the integrated branch, AST semantic merge on
  conflict, then a merge-conflict PR built from `generated--merge-conflict` and `integrated--merge-conflict`
  **opened in the staging repo**. Cherry-picks pause while it is open.
- Production and staging `main`/`next` are kept rebased on each other; custom code may be committed to
  any of `production#main`, `production#next`, `staging#main`, `staging#next`. **Consequence for
  migration: staging repos can hold custom code and the only copy of an open conflict PR.**
- `git diff generated..next` shows custom code, with two caveats on S2: it is unreliable while a conflict
  is open, and it includes release-process edits to `CHANGELOG.md`, which are not custom code.
- A "Custom code patches" gist is linked from the dashboard project overview.
- S2 does not mention `keep_files` or any procedure for leaving Stainless.
- Branch builds upload a tarball to "Stainless storage" with an install command on a `pkg.stainless.com`
  URL (S6). Merge to main squashes with a Conventional Commit message (S6).

## 4. Publishing (S3, S4, S5, S7)

- Production repos are linked by installing the Stainless GitHub App (dashboard Release → Production
  repos). Staging repos live in the `stainless-sdks` org. Terraform repos must be `terraform-provider-<name>`.
- Release PR collects commits on `next` against `main`; first version `0.1.0-alpha.1`; Conventional
  Commits drive bumps; editing the PR title overrides the version. Temporary `release-please--*`
  branches are created by the Stainless GitHub App.
- **npm OIDC (S4):** package must already exist; on npmjs.com package access settings add a GitHub
  Actions trusted publisher with the repo owner, repo name, workflow file `publish-npm.yml`, and optionally
  an environment matching `codeflow.release_environment`. Config `publish.npm.auth_method: oidc`.
  Token alternative: `NPM_TOKEN` secret (`publish.npm: true`).
- **JSR (S4):** `publish.jsr.package_name` (`@scope/name`); OIDC by linking the repo on jsr.io, or
  `JSR_TOKEN` with `publish.jsr.use_access_token: true`.
- **PyPI OIDC (S5):** trusted publisher with owner, repo, workflow `publish-pypi.yml`, optional environment
  matching `codeflow.release_environment`; requires uv and edition `python.2025-11-20`+. Token alternative:
  `PYPI_TOKEN` (`publish.pypi: true`).
- **Spec sync (S7):** dashboard Release → OpenAPI spec sync polls a spec URL hourly. Push alternative:
  `stainless-api/upload-openapi-spec-action/build@v1` in `.github/workflows/stainless-push.yml`, with
  `STAINLESS_PROJECT`, `OAS_PATH`, optional `CONFIG_PATH`, `COMMIT_MESSAGE`, `FAIL_ON`; auth by the GitHub
  App's OIDC or a `STAINLESS_API_KEY` secret.

## 5. Workspace file (S8)

`.stainless/workspace.json` (recommended) or legacy `stainless-workspace.json`. All keys optional:
`project`, `openapi_spec`, `stainless_config`, `targets.<name>.output_path` (paths relative to the file).
Tools walk up the directory tree to find it; without one they look in the current directory for
`openapi.yml`/`openapi.json` and `*.stainless.yml`.

## 6. Hosted MCP (S9)

`*.stlmcp.com` hosting is paid and marked deprecated; it is switched on by a Studio toggle ("Host with
Stainless"), **not a config key**. Self-host alternatives: the Docker image (`--transport=http`, `--port`,
the only remote option with the code-execution tool) or the generated Cloudflare Worker
(`generate_cloudflare_worker`, output `packages/mcp-server/cloudflare-worker`), with OAuth via
`oauth_resource_metadata.authorization_servers`.

## 7. Scalar wind-down page (S10; competitor-authored)

- Still no end date for existing projects as of its 2026-09-26 re-check; it argues the practical deadline
  is the customer's next API change.
- Advises, before access ends: snapshot the public surface (`api.md` or a signature dump), export the
  **transformed** OpenAPI document, locate hand-written code inside generated files, check pagination,
  retries, timeouts and error classes, decide on Terraform early.
- Migration steps it lists: uninstall the Stainless GitHub App, own `.github/workflows`, re-point registry
  tokens. Docs Platform repos live in `stainless-sdks` and must be forked.
- Its own `stainless.yml` import has no equivalent for `openapi.transforms`, terraform, sql, `edition`,
  `readme`; it suggests diffing generated `api.md` to confirm the surface survived.

## 8. Real repositories (G1–G3)

**lithic-com/lithic-node (G1)**
- Branches include `generated`, `next`, `main` and an open release branch named
  `release-please--branches--main--components--lithic` (differs from the pattern recorded in raw 03 §3).
- `.stats.yml` contains only `configured_endpoints: 225`.
- `release-please-config.json`: single package `"."`, `include-v-in-tag: true`,
  `include-component-in-tag: false`, `versioning: prerelease`, `prerelease: true`,
  `bump-minor-pre-major: true`, `bump-patch-for-minor-pre-major: false`,
  `pull-request-header: Automated Release PR`, `pull-request-title-pattern: release: ${version}`,
  changelog sections by type (test and ci hidden), `release-type: node`,
  `extra-files: [src/version.ts, README.md]`. Manifest `".": "0.148.0"`.
- Workflows: `ci.yml`, `publish-npm.yml` (on release published or manual; `id-token: write`; runs
  `bin/publish-npm`), `release-doctor.yml` (runs `bin/check-release-environment` on PRs to main from
  `release-please*` or `next`), `release-please.yml` (upstream `googleapis/release-please-action`, token
  minted from a customer-owned GitHub App "lithic-sdk-release", marked as a custom change), and
  customer-authored `stlc-promote.yml`, `stlc-resolve-conflict.yml`, `stlc-sync.yml` (the latter keeps a
  customer-owned staging repo `privacy-com/lithic-typescript-staging` and production trunks in sync).
- `scripts/`: bootstrap, build, fast-format, format, lint, mock, test, utils. `bin/`:
  check-release-environment, cli, migration-config.json, publish-npm.
- Last five commits on `generated` and `next` are authored by `stainless-app[bot]`, the latest dated
  2026-09-18 (`chore(internal): version bump` on `generated`; `release: 0.147.0` on `next`). So the hosted
  generator was still committing four months after the announcement.
- The open release PR (#729, `release: 0.149.0`, 2026-10-16) is authored by `lithic-sdk-release[bot]`,
  not `stainless-app[bot]`. **This is a partially migrated customer**: release automation already moved to
  a customer-owned bot while codegen still came from Stainless.

**openai/openai-python (G2)**
- Has **no** `.stats.yml`. Has `.castiron.stats.yml` with keys `schema_version`, `generation_id`,
  `openapi_spec_hash`, `openapi_transformed_spec_hash`, `config_hash`, `codegen_sha`, `codegen_hash`, plus
  many `castiron/promotions/*`, `codegen/castiron/*` and `codegen/codex/*` branches alongside `generated`.
  What "castiron" is (successor tool, internal fork) is **UNCONFIRMED**; the evidence shows the repo is
  no longer on the plain Stainless layout. The `openapi_transformed_spec_hash` key suggests the
  transformed spec is hashed separately from the input spec.
- `release-please-config.json` matches lithic-node's shape (`release-type: python`,
  `extra-files: [src/openai/_version.py, uv.lock]`). Manifest `".": "3.40.0"`.
- Workflows: `ci.yml`, `codeql.yml`, `create-releases.yml`, `detect-breaking-changes.yml`,
  `publish-pypi.yml`, `python-version-review.yml`.
- `scripts/detect-breaking-changes` (customer repo; whether Stainless-generated is UNCONFIRMED): checks
  out the previous commit's `tests/api_resources`, `tests/test_client.py`, `tests/test_response.py`,
  `tests/test_legacy_response.py` over the current SDK and runs the linter (pyright, with a dedicated
  `pyrightconfig.breaking-changes.json`) instead of executing tests. A second step,
  `scripts/detect-breaking-changes.py`, checks for removed symbols.
- `scripts/` also contains `mock`, `run-steady`, `steady`, `castiron`.

**`.stats.yml` variants (G3)**
- `lithic-python` (224), `lithic-go` (225), `anthropic-sdk-typescript` (349): `configured_endpoints` only.
- `stainless-api-cli`: `configured_endpoints: 22`, `openapi_spec_url` (pointing at
  `storage.googleapis.com/stainless-sdk-openapi-specs/...`, i.e. Stainless-hosted storage),
  `openapi_spec_hash` (32 hex chars), `config_hash` (32 hex chars).
- **Consequence:** the hash keys cannot be relied on for adoption; most production repos carry only the
  endpoint count. Exactly what bytes are hashed is **UNCONFIRMED** (32 hex is consistent with MD5).

## 9. Gaps (UNCONFIRMED)

- Contents of `app.stainless.com/transition` (522).
- Whether Stainless offers any bulk export (config history, build history) beyond the config repo.
- Input to `openapi_spec_hash` / `config_hash` (raw vs normalised bytes; algorithm).
- Whether staging repos in `stainless-sdks` remain readable after the service stops.
- What "castiron" is.
