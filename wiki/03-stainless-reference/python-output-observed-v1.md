---
title: Python output observed in public Stainless SDKs (v1)
sources:
  - https://github.com/anthropics/anthropic-sdk-python/tree/40155dac9afd9a8ae5d2bb70e1269a2c2671026e
  - https://github.com/isaacus-dev/isaacus-python/tree/12b6674c5e050a83614c4f50fd0a6f848747aa94
  - https://github.com/OneBusAway/python-sdk/tree/b90fe1f15304f94c8af9ef80c489d118039b48c4
retrieved: 2026-11-10
---

# Python output observed in public Stainless SDKs (v1)

Stainlex is an open-source SDK generator with the full functionality of Stainless that reads an unchanged
`stainless.yml`. This page records the shape of the Python SDKs that Stainless generated, as seen in three
public repositories. It is the evidence base for the Python target ([F22](../02-spec/index.md)). Everything is
paraphrased: it describes the code and does not copy it. Short identifiers are quoted.

It is one of two pages. This one holds the sources, the banner rule, the drift table, topics 1 to 5 and the
UNCONFIRMED list. [Part 2](python-output-observed-v1-2.md) holds topics 6 to 14. The method is read-only: the
sources were read from shallow checkouts at pinned SHAs and nothing from them was run.

## Sources and citation form

| Key | Repository | Pinned ref | Generator vintage |
|---|---|---|---|
| A | anthropics/anthropic-sdk-python | `40155da`, v0.90.0, 2026-04-07 | uv, heavily customised. The primary source |
| I | isaacus-dev/isaacus-python | `12b6674`, v0.16.0, 2026-02-05 | Rye, Prism, a small API with no streaming or pagination. Closest to a stock SDK |
| O | OneBusAway/python-sdk | `b90fe1f`, v1.31.0, 2026-08-23 | Rye, Steady, 30 endpoints, no streaming. The newest edition |

A citation is `key path:line@sha7`. A path that starts with `scripts/`, `tests/`, `.github/` or `bin/`, or that is a
root file, is relative to the repository root. Any other path is under `src/<pkg>/`, where `<pkg>` is
`anthropic`, `isaacus` or `onebusaway`. Line numbers were re-read against the pinned SHAs for this page. They
are not copied from the recon draft, which was off in several places (see "Corrections to the recon" below).

Retrieved 2026-11-10.

## What counts as generated: the banner rule

The Stainless banner is a first line saying the file was generated from the OpenAPI spec (the exact line is in
`I _client.py:1@12b6674`). Under the provenance rule
([design §3.4](../07-implementation/phase-2/m4-design-v1.md), D103 item 2) a Python file counts as Stainless
evidence only when it carries the banner. Checking every `.py` file in the three repositories gives three tiers,
not two.

| Tier | Files | Evidence status |
|---|---|---|
| 1. Banner present | Root modules `__init__`, `_client`, `_constants`, `_exceptions`, `_resource`, `_version` (and `pagination` in A). Every file under `resources/` and `types/`. `tests/api_resources/**`. A few `examples/` files | Counts as generator output |
| 2. No banner, fixed runtime | `_base_client`, `_models`, `_types`, `_streaming`, `_response`, `_qs`, `_files`, `_compat`, `_utils/*` (and A's `_legacy_response`, `_decoders/jsonl`). Also the generic `tests/test_*.py` | Fails the literal rule. See below |
| 3. No banner, customer code | A: `lib/**` (apart from banner-bearing `lib/bedrock` and `lib/vertex` files), `tools/`, `types/parsed_message.py`, `types/beta/parsed_beta_message.py`, `helpers.md`, `tools.md`, `tests/lib/**`, `tests/decoders/` | Never evidence |

Four points follow.

1. **The runtime core has no banner, in any repository.** A scan of `src/<pkg>/*.py` in I and O (both stock,
   with an empty `lib/`) shows that `_base_client.py`, `_models.py`, `_streaming.py` and the rest start with no
   banner. The recon draft said the opposite. Taken literally, the §3.4 rule would exclude the most important
   Python evidence (retries, headers, models, streaming).
2. **The Go clause fits tier 2 and should be applied to it.** §3.4 admits Go runtime files that are identical
   across two independent SDKs of the same vintage. The tier-2 files are the same kind of file. After
   normalising the package name, `_utils/_json`, `_sync`, `_proxy` and `_logs` are byte-identical across A, I and O,
   `_utils/_transform` and `_typing` are identical in I and O, and `_path` in A and O. Larger files (`_base_client`,
   `_models`) differ by 4 to 80 lines between I and O, so they are the drift table's subject, not a byte contract.
   This page therefore treats tier 2 as evidence **when I and O agree** and labels any A-only line as customised.
   The rule needs a ruling: see the concerns in the task report.
3. **A banner does not make every line generated.** A's `_constants.py` carries the banner but holds customer
   constants (the two legacy prompt strings and a per-model token map, `A _constants.py:16-29@40155da`). This
   matches the third bullet of §3.4 (a line counts only if a codegen commit introduced it, which this recon
   could not check, so such lines are labelled custom here).
4. **Commit author is not a signal.** Stainless re-commits preserved human patches under the bot's name, so the
   bot dominates even customised files. The banner is the discriminator and authorship is only corroboration.

All three pinned releases come from before any generator switch, so the "release before a switch" clause is met.

## Drift across the three repositories

Ordered oldest to newest by evidence. "Absent" means the grep found nothing in that repository.

| # | Difference | A (Apr 2026) | I (Feb 2026) | O (Aug 2026) |
|---|---|---|---|---|
| 1 | Mock server | Steady `0.20.2` (`A scripts/mock:25@40155da`) | Prism `5.15.0` (`I scripts/mock:24@12b6674`) | Steady `0.22.1` (`O scripts/mock:8@b90fe1f`) |
| 2 | Package manager | uv, switched at 0.52.2 (`A CHANGELOG.md:829@40155da`) | Rye | Rye |
| 3 | `path_template()` percent-encoding helper | present (`A _utils/_path.py`) | absent | present (`O _utils/_path.py:78@b90fe1f`) |
| 4 | `EagerIterable`, `deepcopy_with_paths` | absent | absent | present, emitted though unused (`O _models.py:476`, `O _files.py:128@b90fe1f`) |
| 5 | `<PKG>_CUSTOM_HEADERS` env var | absent | absent | present (`O _client.py:158-166@b90fe1f`) |
| 6 | Query kept from a hard-coded URL | present (`A _base_client.py:558@40155da`) | absent | present (`O _base_client.py:545@b90fe1f`) |
| 7 | TCP keep-alive transport, `x-stainless-timeout` header | present (`A _base_client.py:851`, `:444@40155da`) | absent | absent |
| 8 | `.stats.yml` keys | four | four | one (`configured_endpoints` only, `O .stats.yml:1@b90fe1f`) |
| 9 | Release plumbing | Stainless trigger action | none in repo | own workflow plus staging sync |
| 10 | `Querystring` `indices` array format | implemented, `k[0]=a` (`A _qs.py:103-107@40155da`) | raises `NotImplementedError` (`I _qs.py:103-104@12b6674`) | implemented (`O _qs.py:99-103@b90fe1f`) |
| 11 | `Stream` and `AsyncStream` constructors take `options` | yes (`A _streaming.py:58,177@40155da`) | no (`I _streaming.py:28,91@12b6674`) | yes (`O _streaming.py:35,100@b90fe1f`) |
| 12 | Module holding the raw-response wrapper | `_legacy_response` (A only, `A _legacy_response.py:378@40155da`) | `_response` (`I _response.py:735@12b6674`) | `_response` (`O _response.py:740@b90fe1f`) |

Rows 1 and 2 are the switch points: O's changelog records the move from Prism to Steady (`O CHANGELOG.md:164@b90fe1f`).
Row 4 means a newer generator emits helpers before any resource uses them, so stainlex should emit them with
the runtime, not on demand. Rows 10 to 12 are tier-2 differences: where I differs from A and O, the older vintage lacks a feature, and the newest
vintage (O) is the target. `openapi_dumps` (`_utils/_json.py`) exists in all three, so it is not drift.

Under D103 item 7, stainlex reproduces the newest vintage (O) and lists A-only items as divergences or custom code.

## Corrections to the recon

The R6 recon draft was checked against the pinned sources while writing this page. Four claims did not hold and are
corrected here, and several line references were moved:

- "Every generated file starts with the banner": false for tier 2 (above).
- `src/open_transit/lib/` in O is not custom helper code. It holds only a `.keep` file, as O's `src/onebusaway/lib/`
  does. The name is the SDK's earlier project name (`O .github/workflows/ci.yml:67@b90fe1f` still names an
  `open-transit-python` mirror), so it is most likely a rename leftover. UNCONFIRMED.
- "I has an f-string bug in `_files.py` that O fixed": false. Both have the `f` prefix (`I _files.py:58@12b6674`,
  `O _files.py:60@b90fe1f`). The row is dropped.
- The async list method's signature was UNCONFIRMED in the recon. It is now read (topic 8, in part 2).

---

## 1. Repo layout

Top level in A: `.devcontainer .github .inline-snapshot .vscode bin examples scripts src tests`, then
`.python-version`, `.release-please-manifest.json`, `.stats.yml`, `Brewfile`, `CHANGELOG.md`, `CONTRIBUTING.md`,
`api.md`, `pyproject.toml`, `release-please-config.json`, the lock files, and the docs `README.md`, `SECURITY.md`,
`helpers.md`, `tools.md`. The Rye repos (I, O) have `noxfile.py`, `requirements.lock` and `requirements-dev.lock`
instead of `uv.lock`. `helpers.md`, `tools.md` and `.inline-snapshot/` exist only in A and are customer files.

`src/<pkg>/` modules common to all three: `__init__ _base_client _client _compat _constants _exceptions _files _models
_qs _resource _response _streaming _types _version`, `py.typed`, and the directories `_utils`, `lib`, `resources`,
`types`.

- A only: `_legacy_response.py`, `_decoders/jsonl.py`, `pagination.py`, `tools/`, `_utils/_httpx.py`. These appear
  only when the API needs them (pagination and JSONL) or when the customer wrote them.
- `_utils/` holds `_compat _datetime_parse _json _logs _proxy _reflection _resources_proxy _streams _sync _transform
  _typing _utils` everywhere, plus `_path` in A and O.
- `lib/` is an empty directory with a `.keep` file on a stock SDK (`I lib/.keep@12b6674`).
- `_version.py` is two lines: the package title, and a version string with a release-please marker comment
  (`I _version.py:3-4@12b6674`).
- None of the three has a module-level singleton client or a `_module_client.py`.

`types/` holds one file per model or params type, in snake case. `types/__init__.py` re-exports every public name
with the `X as X` form. Models shared across resources go in `types/shared/`. Namespaced resources get nested
directories. `resources/` holds one module per resource, a directory per resource that has sub-resources, and
`resources/__init__.py` re-exports six names per resource (sync, async and four wrapper classes).

`tests/`: `api_resources/` mirrors `resources/`, then `conftest.py`, `utils.py` and one test file per core module
(`test_client test_models test_qs test_files test_response test_streaming test_transform test_utils/` and others).
A adds `lib/` and `decoders/`. I and O lack `test_legacy_response.py`.

`scripts/`: `bootstrap format lint mock test` and `utils/ruffen-docs.py`. A adds `detect-breaking-changes` and
`utils/upload-artifact.sh`. `bin/` holds `check-release-environment` and `publish-pypi`.

`.github/workflows/`:

| Repo | Workflows |
|---|---|
| A | `ci claude create-releases detect-breaking-changes publish-pypi release-doctor` |
| I | `ci publish-pypi release-doctor` |
| O | `ci publish-pypi release-doctor release-please stlc-promote stlc-sync` |

O's last three belong to a staging and production repository pair. They are gated on the `-python-staging` repo
name (`O .github/workflows/stlc-sync.yml:91@b90fe1f`) and keep the two trunks in step. They are plumbing for the
hosted workflow, not SDK output.

`release-please-config.json` is the same in all three except the `extra-files` path and the schema host (A and I use
`stainless-api/release-please`, O uses `googleapis/release-please`, `A release-please-config.json:5@40155da`).
Settings: release type `python`, a `v` tag prefix, no component in the tag, `prerelease` versioning,
`bump-minor-pre-major`, and the PR title `release: ${version}` (lines 6 to 13 and 62). Changelog sections
feat, fix, perf, revert, chore, docs, style, refactor and build are visible, and test and ci are hidden.

`.stats.yml` (A, I): `configured_endpoints`, `openapi_spec_url`, `openapi_spec_hash`, `config_hash`
(`A .stats.yml:1-4@40155da`). O has only the endpoint count. `scripts/mock` reads the spec URL from this file.

## 2. pyproject.toml

Build backend: `hatchling==1.26.3` plus `hatch-fancy-pypi-readme` (`A pyproject.toml:96-97@40155da`, same in I, O).
The readme is dynamic: fragments rewrite relative links to absolute GitHub links. The wheel packages
`src/<pkg>`, and the sdist adds config files, `bin`, `examples`, `src` and `tests`.

| Dependency | A | I | O |
|---|---|---|---|
| httpx | `>=0.25.0, <1` | `>=0.23.0, <1` | `>=0.23.0, <1` |
| pydantic | `>=1.9.0, <3` | same | same |
| typing-extensions | `>=4.14, <5` | `>=4.10, <5` | `>=4.14, <5` |
| anyio, distro | `>=3.5.0, <5`, `>=1.7.0, <2` | same | same |
| sniffio | unpinned | unpinned | unpinned |

A adds `jiter` and `docstring-parser` for its helpers (`A pyproject.toml:18-19@40155da`). `requires-python` is `>= 3.9`
in all three, classifiers run 3.9 to 3.14, and the package is marked `Typing :: Typed`. The licence differs per
customer. Extras: `aiohttp = ["aiohttp", "httpx_aiohttp>=0.1.9"]` is generated everywhere (`A pyproject.toml:42@40155da`).
A also has customer extras (`vertex`, `aws`, `bedrock`, `mcp`). No `websockets` or `standardwebhooks` extra
exists in any repo.

Tool settings are the same text in all three apart from the package name:

- pytest: `testpaths=["tests"]`, `--tb=short -n auto`, `xfail_strict`, `asyncio_mode="auto"`, a session-scoped loop,
  and `filterwarnings=["error"]` (`A pyproject.toml:136-139@40155da`).
- pyright: `strict`, Python 3.9, `reportImplicitOverride`, with private-usage and import-cycle checks off. Pinned to
  `1.1.399`. mypy is pinned to `1.17` with strict-style flags, and it skips `_files.py`, `_dev` and `tests`.
- ruff: line length 120, `target-version="py38"` although the package needs 3.9 (`A pyproject.toml:227-229@40155da`),
  grouped output, docstring code formatting. It lints `I, B, F401, FA102, E722, ARG, T201, T203, TC004, TID251`,
  ignores `B006`, bans `functools.lru_cache` (use `_utils.lru_cache`, `A _utils/_utils.py:398@40155da`), and sorts
  imports by length (`length-sort`, lines 272-273), with three more isort keys on lines 274-275 (see the
  2026-11-13 update in [part 3](python-output-observed-v1-3.md)).
- Dev dependencies: pyright, mypy, respx, pytest, pytest-asyncio, ruff, time-machine, dirty-equals, rich,
  pytest-xdist, importlib-metadata. Rye adds `nox`. A adds `boto3-stubs`, `inline-snapshot`, `griffe` and
  `http-snapshot` for its custom tests.

**Rye form (I, O).** A `[tool.rye]` table with `managed=true` and a `dev-dependencies` list (`I pyproject.toml:46@12b6674`),
a `[tool.rye.scripts]` table (line 64), and `requirements.lock` plus `requirements-dev.lock`. The Pydantic v1 run is a
nox session that installs `pydantic<2` (`I noxfile.py:1-9@12b6674`).

**uv form (A).** `[tool.uv]` with `managed=true` and `required-version=">=0.9"` (`A pyproject.toml:54@40155da`), a
`conflicts` block between the `pydantic-v1` and `pydantic-v2` groups and the `mcp` extra (line 57), dependency groups for
dev and the two Pydantic majors, a committed `uv.lock`, and a `requirements-dev.lock` exported by `scripts/bootstrap`.

What picks Rye or uv is not decidable from the pins: A moved in mid-2025 and O, the newest edition, is still on Rye.
For stainlex the safe reading is that uv is the current direction and Rye is legacy that is still emitted.
UNCONFIRMED whether it is a config option.

## 3. Client (`_client.py`)

**Classes.** A sync class and an async class (`Anthropic(SyncAPIClient)`, `AsyncAnthropic(AsyncAPIClient)`), then the
aliases `Client` and `AsyncClient` at the end of the file (`A _client.py:657-659@40155da`, `I _client.py:588-590@12b6674`).
The names come from the customer's configured client name (`Isaacus`, `OnebusawaySDK`).

**Resources.** Each resource is a `@cached_property` that imports its class inside the property body, with
`TYPE_CHECKING` imports at the top. The client also has `with_raw_response` and `with_streaming_response` properties
(`A _client.py:143@40155da`) that return aggregate wrapper classes (`:533` and `:595`), which build each resource's wrappers.

**Constructor.** All arguments are keyword-only: the auth option or options (A has two schemes, so it has `api_key` and
`auth_token`), `base_url`, `timeout` (default `not_given`), `max_retries` (default `DEFAULT_MAX_RETRIES`),
`default_headers`, `default_query`, `http_client`, and `_strict_response_validation` (`A _client.py:62@40155da`). The
docstring says which environment variables are read.

**Environment variables.** The key variable is `<PKG>_API_KEY` and the URL variable is `<PKG>_BASE_URL`. O differs:
`ONEBUSAWAY_API_KEY` for the key (`O _client.py:146@b90fe1f`) but `ONEBUSAWAY_SDK_*` for the URL and the custom headers
(`:158`), so the key variable is configured separately. The log level is `<PKG>_LOG` (`I _utils/_logs.py:17@12b6674`).

**Missing credentials.** A required key raises the package's own error at construction (`I _client.py:76-80@12b6674`,
`O _client.py:146-150@b90fe1f`). When credentials are optional (A has two optional schemes), `_validate_headers` raises a
`TypeError` unless a credential or an explicit `Omit()` for that header is present (`A _client.py:185@40155da`).

**Base URL.** A hard-coded fallback string in the constructor (`A _client.py:103@40155da`, `I _client.py:86@12b6674`,
`O _client.py:156@b90fe1f`). No `environments` mapping appears in any repo. A trailing slash is always enforced
(`A _base_client.py:404@40155da`).

**Auth headers.** The `auth_headers` property merges one dict per scheme (`A _client.py:157-168@40155da`). A bearer
scheme gives `Authorization: Bearer <key>` (`I _client.py:146@12b6674`) and an API-key header scheme gives `X-Api-Key`
(A). O sends its key as a query parameter by overriding `default_query` (`O _client.py:378-386@b90fe1f`), with a
`_get_api_key_query_param` hook (`:439`).

**Default headers.** The base defaults, then `X-Stainless-Async` (`"false"` for sync, `async:<library>` from sniffio
for async, `A _client.py:179,419@40155da`), then fixed customer headers (A adds `anthropic-version`, line 180), then
the custom headers.

**`copy` and `with_options`.** `with_options = copy` (`A _client.py:251@40155da`). The signature repeats the
constructor options plus `set_default_headers` and `set_default_query`. The `set_*` forms are mutually exclusive with
their `default_*` partners and raise `ValueError`. Values fall back with `x or self.x`, and the `http_client` is reused
so copies share one pool.

**Query format.** The base client returns a default `Querystring()`. A overrides it with `array_format="comma"`
(`A _client.py:152-153,392-393@40155da`). The choice is per API, see topic 11 in part 2.

**Status errors.** `_make_status_error` maps a code to a class, ending in `APIStatusError` (see topic 9). The stock mapper
is at `I _client.py:209-237@12b6674`.

A-only on the class: the legacy prompt constants (`A _client.py:59@40155da`), which are customer config.

## 4. The base client (`_base_client.py`, tier 2)

**Structure (A).** `PageInfo` (123), `BasePage` (174), `BaseSyncPage` (235), `AsyncPaginator` (284), `BaseAsyncPage` (323),
`BaseClient` (368), `_DefaultHttpxClient` (842), `SyncAPIClient` (914), `AsyncAPIClient` (1552), `make_request_options`
(2090), `ForceMultipartDict` (2127) and `get_platform` (2156). All `@40155da`. The file is not bannered, so these are
quoted as the shared runtime, with I and O as corroboration.

**Constants** (`_constants.py`, bannered): the raw-response header name, the cast-override header name, 2 retries, a
0.5 s first delay and an 8 s cap. The timeout and pool size are customer-tunable. Stock output has a 60 s timeout
with a 5 s connect, and 100 connections with 20 kept alive (`I _constants.py:6-11@12b6674`). A has 600 s and 1000 with
100 (`A _constants.py:8-11@40155da`). The retry constants (2 retries, 0.5 s, 8 s) are the same in A and I (`A _constants.py:10,13-14@40155da`). The README template reads the same constant, so its "1 minute" text follows it.

**Retries** (`A _base_client.py:745-840@40155da`). I and O have the same logic at `_should_retry` (`I _base_client.py:771@12b6674`, `O _base_client.py:775@b90fe1f`), the `retry-after-ms` read (`I :725`, `O :729`), the jitter line (`I :767`, `O :771`) and the loop (`I :984`, `O :988`).

- A request is retried on a timeout, on any other transport error, and when `_should_retry` (`:803`) says so. An
  `x-should-retry` header forces the answer. Otherwise 408, 409, 429 and any status of 500 or more retry.
- The delay reads `retry-after-ms` first (`:757`), then `retry-after` in seconds, then an HTTP date. A value in the range
  above 0 and up to 60 is used as is. Otherwise the delay is `min(0.5 * 2**n, 8.0)` times a jitter of `1 - 0.25 * random()`
  (`:799`), so jitter only shortens it, and the code comment about plus or minus does not match the code.
- The loop is `range(max_retries + 1)` (`:1057` sync, `:1697` async). A `None` for `max_retries` raises `TypeError` in the
  constructor (`:399`). On exhaustion the error is `APITimeoutError`, `APIConnectionError` or the status error.

**Request building.** `_build_request` (`:490`) merges `extra_json` into a mapping body (anything else raises
`RuntimeError`), merges default and per-call query, drops `Content-Type` for GET, and serialises JSON with
`openapi_dumps` (`:578`). It supports a raw `content=` body that excludes `json_data` and `files`. For multipart it drops
the JSON content type so httpx writes the boundary, and `ForceMultipartDict` forces multipart when there are no
files. Underscores in a host name are replaced for SNI (`:562`).

**Headers** (`_build_headers`, `:440`).

- Platform headers, cached: `X-Stainless-Lang: python`, package version, OS, architecture, runtime, runtime version
  (`A :724,2199@40155da`; I and O build the same six headers, `I _base_client.py:2055-2062@12b6674`, `O _base_client.py:2059-2066@b90fe1f`). The async client resolves them off the event loop because it can do blocking IO.
- `User-Agent` is `<Client>/Python <version>`.
- `x-stainless-retry-count` is the retry number, unless the caller set or omitted it (`A :463-464@40155da`, `I :450-451@12b6674`, `O :450-451@b90fe1f`), and
  `x-stainless-read-timeout` is the effective read timeout when it is not None (`A :465-470`, `I :452-457`, `O :452-457`). `x-stainless-timeout` is A only.
- A key `stainless-python-retry-<uuid>` is generated once per non-GET request (`:839`) but is sent only when
  `_idempotency_header` is set (`:456`), and in all three repos it is `None` (`:396`, `I _base_client.py:391@12b6674`).
  So no idempotency header is ever sent. How the header name is configured is UNCONFIRMED.

**Timeouts.** The constructor takes a float, an `httpx.Timeout` or `None`. When none is given and a custom
`http_client` carries a non-default timeout, that one is adopted.

**HTTP clients.** `DefaultHttpxClient` and `DefaultAsyncHttpxClient` (`:842`, `:1457`) set timeout, limits and
`follow_redirects=True`. A also builds a transport with TCP keep-alive options (`:851-860`) and proxy mounts from the
environment. `DefaultAioHttpClient` wraps `httpx_aiohttp` and raises `RuntimeError` naming the `aiohttp` extra when it is
missing. The sync wrapper closes the client in `__del__`, and the async wrapper schedules `aclose`.

## 5. Models and params

**Models** (`_models.py`, tier 2, 918 lines in A). `BaseModel` has `extra="allow"` and `defer_build` driven by the
`DEFER_PYDANTIC_BUILD` env var, default true (`A _models.py:97-110@40155da`, `I _models.py:97-110@12b6674`, `O _models.py:107-120@b90fe1f`). `scripts/test` sets it false. The Pydantic
v1 and v2 split is `PYDANTIC_V1 = pydantic.VERSION.startswith("1.")` (line 20 of `_compat.py` in all three) with shims for
`model_copy`, `model_dump` and `model_parse` (`A _compat.py:122-175@40155da`, `I _compat.py:122-162@12b6674`, `O _compat.py:122-169@b90fe1f`). `construct()` (`A :211`, `I :195`, `O :205`) builds nested models
without validation, and that is the default response path. `validate_type` runs only under strict validation. Public
helpers are `to_dict` (`A :129`, `I :113`, `O :123`) and `to_json` (`A :167`, `I :151`, `O :161`), whose flags default to `use_api_names` and `exclude_unset`.
Aliased fields read as `snake_case: T = FieldInfo(alias="camelCase", default=None)`
(`O types/agency_retrieve_response.py:27@b90fe1f`). Discriminated unions use `Annotated[Union[...],
PropertyInfo(discriminator="...")]` built through `DiscriminatorDetails` (`A _models.py:626@40155da`, `I :610`, `O :690`). `_request_id` on
top-level models is A's own addition (A-only, custom).

`FinalRequestOptions` is a Pydantic model with the fields `method url params headers max_retries timeout files
idempotency_key post_parser follow_redirects content json_data extra_json` (`A _models.py:856@40155da`). I and O have the matching input type (`I :794`, `O :874`), but the field list was read in A only. The public
per-call subset is the `RequestOptions` TypedDict (`A _types.py:117`, `I _types.py:116`, `O _types.py:119`).

**Types** (`_types.py`). `NotGiven` with the `not_given` instance and the legacy `NOT_GIVEN` alias (`A _types.py:128,158@40155da`, `I :127,157`, `O :130,160`),
`Omit` with `omit` (`A :161`, `I :160`, `O :163`), both falsy. `Headers = Mapping[str, str | Omit]` (`A :196`, `I :195`, `O :198`). File types are `FileTypes`, a
content value or a tuple of name, content, type and headers (`A :69`, `I :68`, `O :71`). Raw uploads use `BinaryTypes` (`A :66`, `I :65`, `O :68`). `NoneType`
is exposed for `cast_to=NoneType` (`I _types.py:104-105@12b6674`). `SequenceNotStr` stops a bare `str` being accepted where
a list of strings is wanted.

**Params.** `TypedDict(total=False)` with `Required[...]` for required keys. A wire name that differs is expressed
as `Annotated[T, PropertyInfo(alias="wireName")]` (`O types/arrival_and_departure_retrieve_params.py:13@b90fe1f`).
`PropertyInfo` takes `alias`, `format`, `format_template` and `discriminator`, and `PropertyFormat` is `iso8601`,
`base64` or `custom` (`A _utils/_transform.py:41-44@40155da`). `maybe_transform` (`:78`) and `async_maybe_transform` (`:284`)
walk the TypedDict to rename keys and format dates and base64. A header can be declared as a param and sent as a
header: A's `betas` param is joined by commas into `anthropic-beta` (`A resources/models.py:48,78@40155da`).

**Enums.** An inline `Literal[...]`. A named enum is a `TypeAlias` module (`A types/model.py:8@40155da`), and an
extensible one is `Union[Literal[...], str]`. A nullable optional field is `Optional[T] = None`, and an open object is
`Dict[str, object]`.

**File naming under `types/`.**

| Kind | File | Class |
|---|---|---|
| Response model | `<snake>.py` | `<Pascal>` (`A types/text_block.py:12@40155da`) |
| Per-endpoint response | `<resource>_<method>_response.py` | `<Resource><Method>Response` (`O types/agency_retrieve_response.py`) |
| Nested inline object | same file | the path concatenated (`...ResponseData`, `...ResponseDataEntry`), all in `__all__` |
| Method params | `<resource>_<method>_params.py` | `<Resource><Method>Params` |
| Reused schema as request body | `<name>_param.py` | `<Name>Param` (`A types/text_block_param.py:14@40155da`), beside the response model |
| Streaming split | the params file | `...Base`, `...NonStreaming`, `...Streaming`, and a `Union` of the last two (`A types/completion_create_params.py:26-136@40155da`) |
| Shared across resources | `types/shared/` | for example `References`, `ResponseWrapper` in O |

Method names in file names come from the Stainless method name (`create`, `retrieve`, `list`), not the HTTP verb.
Deprecated aliases stay as `TypeAlias` lines with a docstring string (`A types/completion_create_params.py:104-133@40155da`).

---

## UNCONFIRMED list

Each item says what is unknown and where it came from. Topics 6 to 14 are in [part 2](python-output-observed-v1-2.md).

1. What decides Rye over uv for a new SDK (topic 2). A 2026-created SDK would settle it.
2. How the idempotency header name is set (topic 4). `_idempotency_header` is `None` in all three.
3. Whether A's SSE event dispatch is generator output or a retained patch, and whether the JSONL decoder is emitted
   automatically (topics 7 and 14). The banner is not conclusive for a file that was edited afterwards.
4. The shape of generated `environments`, webhooks and websockets (topics 3 and 10). No pinned repo has any of them.
5. Offset and limit page classes (topic 8). Only A has pagination, and only token, cursor and id-based pages.
6. Why O has `src/open_transit/` and why its `.stats.yml` lacks a spec URL (topic 1). A rename leftover is likely.
7. Which config option controls the `Resource` class suffix (topic 6). I and O have it and A does not.
8. Whether A's unmapped 503 and 504 error classes are intended (topic 9).
9. Where the environment variable prefix comes from (topic 3). O mixes `ONEBUSAWAY_API_KEY` and `ONEBUSAWAY_SDK_*`.
10. Whether the tier-2 runtime files, which have no banner, may count as evidence. This is a rule question for the
    user, not an observation. See "What counts as generated" above.
