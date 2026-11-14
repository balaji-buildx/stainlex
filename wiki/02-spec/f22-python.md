---
id: F22
title: Python target
status: specified
area: target
phase: 2
depends_on: [F3, F10, F11, F12, F13, F14, F15, F16, F17, F18, F19, F20, F34, F35]
stainless_keys: [targets.python, targets.python.package_name, targets.python.project_name, targets.python.options.use_uv, targets.python.options.python_version_range, targets.python.options.websockets_extra_name, targets.python.options.standardwebhooks_extra_name, client_settings.python.default_http_limits, client_settings.python.default_http_limits.max_connections, client_settings.python.default_http_limits.max_keepalive_connections, client_settings.python.default_http_limits.keepalive_expiry, settings.python.license_classifier, targets.python.options.use_eager_iterables, readme.example_requests.python.raw_streaming_response]
---

# F22 — Python target

**Area: target · Phase 2 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the Python target writer: it turns the SDK model into a typed Python package built on
**httpx** and **Pydantic**, with a synchronous and an asynchronous client
([P4](../01-principles/principles.md)). It is one of the three v1 SDK targets
([D3](../06-decisions/decision-log.md)).

**Must do**
- **Supported Python.** Emit `requires-python` from `options.python_version_range` when set. Stainless
  did not document its default range (**UNCONFIRMED**); baseline repos show `>=3.9` (lithic-python,
  older Rye-based output) and `>=3.10` (openai-python, uv-based). Stainlex defaults to the lower bound
  the migrated SDK already declares, and to `>=3.9` for a new SDK until the Stainless default is
  confirmed.
- **Dependencies:** httpx, pydantic (v1.9 to below v3, both majors supported), anyio, distro, sniffio and
  typing-extensions. Optional extras: `aiohttp` (an aiohttp-backed async transport) and a webhooks extra
  when a `webhook_unwrap` method exists ([lithic-python](https://github.com/lithic-com/lithic-python)).
- **Package layout**, matching lithic-python:
  - `src/<package_name>/` with `_client.py`, `_base_client.py`, `_models.py`, `_types.py`,
    `_exceptions.py`, `_streaming.py`, `_files.py`, `_response.py`, `_qs.py`, `_utils/`, `pagination.py`,
    `py.typed`, `resources/`, `types/`, and `lib/` (custom code, never written by the generator).
  - Hatchling build; wheel contains `src/<package_name>`.
- **Tooling.** `options.use_uv` forces uv on or off. Without it, the edition decides: Rye under
  `python.2025-10-08`, uv from `python.2025-11-20` ([F3](f03-editions.md),
  [Python docs](https://www.stainless.com/docs/sdks/python/)).
- **Idioms.**
  - `Client()` and `AsyncClient()`, with identical method sets; `client.with_options(...)` returns a
    configured copy.
  - Request params are `TypedDict`s; responses are Pydantic models with `to_dict()` and `to_json()`.
  - Enums are `Literal` types, not `Enum` classes, so new server values do not break old clients
    ([Python docs](https://www.stainless.com/docs/sdks/python/)).
  - Omitted arguments use the `NOT_GIVEN` / `omit` sentinels; `None` sends an explicit null.
- **Connection limits.** `client_settings.python.default_http_limits.{max_connections,
  max_keepalive_connections, keepalive_expiry}` set the httpx connection-pool defaults.
- **Licence classifier.** `settings.python.license_classifier` sets the PyPI trove classifier written to
  `pyproject.toml`.
- **README.** `readme.example_requests.raw_streaming_response` is the Python-only README example for
  `.with_streaming_response` ([F34](f34-readme-and-repo-scaffolding.md)).
- **Extras names.** `options.websockets_extra_name` and `options.standardwebhooks_extra_name` name the
  optional extras. The extra's name is public surface (`pip install pkg[name]`).

**Runtime features in Python**

| Feature | How it surfaces |
|---|---|
| [F10](f10-client-and-environments.md) Client and environments | Keyword arguments to `Client(...)`; `environment="sandbox"`; `base_url` and `<PREFIX>_BASE_URL` |
| [F11](f11-authentication.md) Authentication | `api_key=` and friends, read from environment variables; OAuth token cached on the client |
| [F12](f12-retries-timeouts-idempotency.md) Retries, timeouts, idempotency | `max_retries`, `timeout` (float or `httpx.Timeout`) on client, `with_options` or per call |
| [F13](f13-pagination.md) Pagination | Iterating the page auto-paginates (`for x in client.x.list()`, `async for` on async); `has_next_page()`, `get_next_page()` |
| [F14](f14-streaming-and-websockets.md) Streaming and WebSockets | `stream=True` returns `Stream` / `AsyncStream`; separate streaming methods where the endpoint always streams |
| [F15](f15-file-uploads.md) Uploads | `bytes`, `PathLike`, file objects, or `(filename, contents, media_type)` tuples |
| [F16](f16-errors.md) Errors | `APIError` → `APIConnectionError` (`APITimeoutError`) and `APIStatusError` with per-status subclasses incl. `ConflictError` |
| [F17](f17-webhooks.md) Webhooks | `client.webhooks.unwrap(body, headers)` and a verify-only method, names from config |
| [F18](f18-escape-hatches.md) Escape hatches | `.with_raw_response`, `.with_streaming_response`, `client.get/post(..., cast_to=)`, `extra_headers`/`extra_query`/`extra_body`, `http_client=`, `<PREFIX>_LOG` |
| [F19](f19-serialisation-and-presence.md) Serialisation | `model_fields_set` distinguishes null from missing; unknown fields in `model_extra` |

**Stainless behaviour honoured**
- `package_name` (required) is the import name; `project_name` is the distribution name and defaults to
  `package_name` ([config reference](https://www.stainless.com/docs/reference/config/)).
- `options.use_uv`, `options.python_version_range`, `options.websockets_extra_name`,
  `options.standardwebhooks_extra_name` as above ([Python docs](https://www.stainless.com/docs/sdks/python/)).
- `client_settings.python.default_http_limits` and `settings.python.license_classifier` come from the
  [config reference](https://www.stainless.com/docs/reference/config/).
- PyPI publishing (`publish.pypi` and its sub-keys, including the OIDC requirement for uv and
  `python.2025-11-20`) is owned by [F39](f39-publishing.md).
- References: [Python target](../03-stainless-reference/targets/python.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).
- `options.use_eager_iterables` generates an eager iterable type so that Pydantic validates list
  items up front. It appears only in the [machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json), so its exact effect is **UNCONFIRMED**;
  stainlex accepts it and implements that description.

**Known divergences** — none recorded for Python in the [F20 divergence table](f20-target-contract.md).

**Out of scope**
- Customer-specific additions seen in openai-python (a custom HTTP stack, cloud-provider clients).
  They are custom code, not generator features ([raw 06](../99-method/raw/06-spec-targets-workflow-research.md)).
- Strict response validation; whether Stainless offered it in Python is **UNCONFIRMED**.

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/python/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/editions/, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-python, retrieved 2026-10-28.
- https://github.com/anthropics/anthropic-sdk-python, retrieved 2026-10-28.
- https://github.com/openai/openai-python (customised; used only for idioms), retrieved 2026-10-28.
- Notes: [raw 06 §3](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 02 §2](../99-method/raw/02-sdk-runtime-and-targets.md).

**Acceptance**
1. The generated SDK passes the [F20](f20-target-contract.md) conformance suite with both the sync and
   the async client, on the lowest and highest Python version in its declared range, and with Pydantic
   v1 and v2.
2. **Public-surface parity, structural checklist** against lithic-python and anthropic-sdk-python: the
   same `src/<pkg>/` module names; `Client` and `AsyncClient` reading `<PREFIX>_API_KEY`; the same
   exception class names; iteration auto-paging; `.with_raw_response` and `.with_streaming_response`;
   `with_options` and the `extra_*` keyword arguments.
3. The output-parity check ([output parity](../04-migration/output-parity.md)) passes against the last
   Stainless build of a migrated Python SDK.
4. With no `edition` and no `use_uv`, the repo scripts use Rye; with `edition: python.2025-11-20` they
   use uv.
5. `pyright` and `mypy` report no errors on the generated package.

**Note, 2026-11-10 (task 311, open list update).** The [observed-output page, section 15](../03-stainless-reference/python-output-observed-v1-2.md)
reads openai-python (surface only, provenance rule applied). It settles part of what was open here:

- **Webhooks.** `webhooks.unwrap(payload, headers, secret=)` and `verify_signature(..., tolerance=300)` are plain methods on a
  lazily built `webhooks` resource. The failure type derives from `ValueError`, and openai-python has no `standardwebhooks`
  extra. The config keys that name the methods, and the extra's presence in a stock SDK, stay **UNCONFIRMED**.
- **WebSockets.** A `connect(model=..., extra_query=, extra_headers=, websocket_connection_options=)` call returns a context
  manager over a connection with `recv`, `recv_bytes`, `send`, `close` and `parse_event`, backed by the `websockets`
  library in a feature-named extra. No evidence for reconnect behaviour or for a path-parameter WebSocket.
- **Environments.** No evidence for named environments in any of four Python references. The `environment="sandbox"`
  argument in the table above rests on the config docs alone.
## Update, 2026-11-10: settled from the observed output

Source: the observed Python SDKs (A anthropic-sdk-python `40155da`, I isaacus-python `12b6674`, O OneBusAway
python-sdk `b90fe1f`), as recorded in [part 1](../03-stainless-reference/python-output-observed-v1.md) and [part 2](../03-stainless-reference/python-output-observed-v1-2.md), retrieved 2026-11-10. A bannered file
counts directly. A bannerless runtime file counts only where I and O agree
([design §3.4](../07-implementation/phase-2/m4-design-v1.md), controller note of 2026-11-10). The text above is
left as written; this section supersedes it where they differ.

**Settled**
- **Streaming is `stream=True` overloads, not separate methods.** One method carries three `@overload` signatures
  (`stream: Literal[False] | Omit` returning the model, `Literal[True]` returning `Stream[...]`, `bool` returning the
  union) and one implementation, in the sync class and again in the async class, with `AsyncStream` on the async side
  ([part 2](../03-stainless-reference/python-output-observed-v1-2.md), topic 7, `A resources/completions.py:48,154,260,366@40155da`; bannered). The params file splits into
  a base type, `...NonStreaming`, `...Streaming` and their union (`A types/completion_create_params.py:26-136@40155da`).
  The runtime tail of the [F14](f14-streaming-and-websockets.md) row above, "separate streaming methods where the
  endpoint always streams", is withdrawn. A's `messages.stream()` helper is hand-written
  (`A resources/messages/messages.py:1031@40155da`, over tier-3 `lib/`), so it is not generated shape.
  [targets/python.md](../03-stainless-reference/targets/python.md) is corrected to match.
- **`python_version_range` default.** `requires-python` is `>= 3.9` in all three SDKs, with classifiers 3.9 to 3.14
  ([part 1](../03-stainless-reference/python-output-observed-v1.md), topic 2, `A pyproject.toml@40155da`, same in I and O). The documented schema default is `>= 3.9`
  ([targets/python.md](../03-stainless-reference/targets/python.md) line 129, `[SCH]`), and the observed value agrees,
  so the stainlex default for a new SDK is `>=3.9`. Not observed: a pinned config with the key unset.
- **Retry values.** Defaults are 2 retries, a 0.5 s first delay and an 8 s cap
  (`A _constants.py:10,13-14@40155da`, equal in I; bannered). The delay is `min(0.5 * 2**n, 8.0)` times
  `1 - 0.25 * random()`, so jitter only shortens it. `retry-after-ms` is read first, then `retry-after` (seconds or
  an HTTP date), and a value above 0 and up to 60 s is used as is. A request retries on a timeout, a transport error,
  `x-should-retry`, 408, 409, 429 and 5xx. The loop is `max_retries + 1` attempts. I and O have the same logic
  (`I _base_client.py:725,767,771,984@12b6674`, `O _base_client.py:729,771,775,988@b90fe1f`), so this passes the
  I-and-O test ([part 1](../03-stainless-reference/python-output-observed-v1.md), topic 4). It agrees with [F12](f12-retries-timeouts-idempotency.md).
- **Timeout values.** Stock default is 60 s with a 5 s connect timeout, and a pool of 100 connections with 20 kept
  alive (`I _constants.py:6-11@12b6674`; bannered). A's 600 s, 1000 and 100 are customer-tuned
  (`A _constants.py:8-11@40155da`). The README text reads the constant.
- **Idempotency header: generated, never sent.** A key `stainless-python-retry-<uuid>` is generated once per non-GET
  request, and it is sent only when `_idempotency_header` is set. That attribute is `None` in all three SDKs
  (`A _base_client.py:396,456,839@40155da`, `I _base_client.py:391@12b6674`, `O _base_client.py:391@b90fe1f`). So no stock SDK sends an idempotency
  header. How the header name is configured stays UNCONFIRMED.
- **Query default.** The runtime `Querystring` defaults to `array_format="repeat"` and `nested_format="brackets"`
  (`I _qs.py:30-31@12b6674`, `O _qs.py:26-27@b90fe1f`, and `A _qs.py:23-31@40155da`; the three agree, so the bannerless file passes the I-and-O test; [part 2](../03-stainless-reference/python-output-observed-v1-2.md), topic 11). This contradicts the docs' comma default. An API can override
  it in the client: the client's `qs` property sets it: I and A emit `comma`
  (`I _client.py:139-140@12b6674`, `A _client.py:152-153@40155da`; bannered) and O emits `repeat`
  (`O _client.py:362-363@b90fe1f`; bannered). `indices` is implemented in A and O and raises `NotImplementedError` in I
  (`I _qs.py:103-104@12b6674`), so it is a newer-vintage feature and stainlex implements it.

**Checked and unchanged: the Rye or uv edition rule.** The rule above is Rye under `python.2025-10-08` and uv from
`python.2025-11-20`. No fixture names an edition: `.stats.yml` carries no edition key in A and I and only the endpoint
count in O ([part 1](../03-stainless-reference/python-output-observed-v1.md), drift row 8), and the configs are not in the evidence. The observations do not contradict
the rule. I and O (Feb and Aug 2026) use Rye and A uses uv (switched at 0.52.2, `A CHANGELOG.md:829@40155da`). This is
consistent with "no edition and no `use_uv` gives Rye", provided A's config sets an edition or `use_uv`, which is
unknown. The rule is therefore not corrected and not confirmed by a fixture.

**Still UNCONFIRMED**
1. What a fixture's config sets for edition or `use_uv`. Needs the isaacus config (pinned, task 303) read against I's
   Rye output.
2. How the idempotency header name is configured.
3. Webhooks, WebSockets and generated `environments`: no observed SDK has any ([part 2](../03-stainless-reference/python-output-observed-v1-2.md), topic 10).
4. Offset and limit pagination classes, and what triggers the JSONL decoder (A only).
5. What config decides the `Resource` class-name suffix (I and O have it, A does not).


## Update, 2026-11-10: the skeleton's own wording (ruling ON-27)

The Python walking skeleton (M4 task 325) emits a few strings that stainlex wrote itself, because the observed pages
record no generated text for them. Under ruling ON-27 such wording is allowed only as a recorded divergence. These are
the recorded divergences:

| Where | Stainlex's wording | Why it is not the observed text |
|---|---|---|
| `_client.py`, the constructor's docstring | Builds the client. An option not given falls back to its environment variable, else its default. | The observed docstring names the environment variables (topic 3), but its text is not recorded |
| `_client.py`, a missing required credential | The `<option>` client option must be set, by the argument or `<VARIABLE>`. | A missing key raises the package's error at construction (`I _client.py:76-80@12b6674`); its text is not recorded |
| `resources/<name>.py`, an empty path parameter | `<param>` must be a non-empty string, not `<value>` | The guard raises `ValueError` with a fixed message (part 2, topic 6); its text is not recorded |
| `_base_client.py`, `max_retries=None` | max_retries cannot be None; give 0 to turn retries off | `None` raises `TypeError` in the constructor (part 1, topic 4); its text is not recorded |
| `resources/<name>.py`, the comment before the keyword tail | Extra request parameters, for anything the arguments above do not cover. | The observed comment is paraphrased, not recorded (part 2, topic 6) |

`Request timed out.` and `Connection error.` are not on this list: they are observed (part 2, update of 2026-11-10).
M5 replaces each row once the observed text is recorded on an evidence page.


## Update, 2026-11-13: M5 evidence (task 400)

Source: [Python output observed, part 3](../03-stainless-reference/python-output-observed-v1-3.md). lithic-python
v0.130.0 (`a345491`, 2026-08-03, bannered, pre-stlc) is now pinned as a surface-only fixture. This updates
UNCONFIRMED item 3 above. Environments now have one observed instance. Webhooks have two, which disagree on
verification. WebSockets still have one.

**Task 407 builds:**
- `_models.py` and `_response.py` as planned.
- The `_streaming.py` template, made of two parts:
  - The stock loop. L and O are identical here (clause (a)), and neither has an event dispatch.
  - The `on_event` slot, written to the F14 contract.
  Whether A's dispatch is codegen is **UNCONFIRMED**, because the cache has no history. Nothing is recorded as codegen.
- `_decoders/jsonl.py`. Its names are admitted by rule (c), and its body is written fresh to F14.

**Task 411** writes environments from L's shape (part 3 §1):
- a module-level `ENVIRONMENTS` map, exported from the package;
- a `Literal`-typed `environment=` argument before `base_url`;
- the order: `base_url`, then `environment`, then `<PREFIX>_BASE_URL`, then the first entry;
- "Ambiguous URL" and "Unknown environment" `ValueError`s;
- `copy(environment=...)`.

**Task 416 builds:**
- **The webhook surface that L and P share:**
  - `Webhooks` and `AsyncWebhooks`, with plain `def` methods;
  - `unwrap(payload, headers, *, secret=None)` and `verify_signature(...)`;
  - the `webhook_secret` option, read from `<PREFIX>_WEBHOOK_SECRET`;
  - the three `webhook-*` headers through `get_required_header`;
  - a `ValueError` when no secret is set.

  **Open for the controller:** the two instances verify differently.
  - L delegates to `standardwebhooks` behind a `webhooks` extra, with no `tolerance` argument and an untyped `unwrap`.
  - P checks the HMAC by hand with `tolerance=300`, has no extra and returns a typed `unwrap`.

  The plan's line for 416 names P's shape. The documented `standardwebhooks_extra_name` key matches L's.
- **The WebSocket `connect(...)` manager and connection**, from P's single bannered instance (part 2 §15.3). The extra
  name comes from `websockets_extra_name`. Its default when the key is unset is **UNCONFIRMED**.

**Stays "phase 3, re-check on new evidence":**
- the config that chooses library delegation or a hand-written check;
- the default name of the webhooks extra and of the WebSocket extra;
- whether `unwrap`/`verify_signature` are fixed output or come from method config;
- WebSocket reconnect, ping or backoff, and naming for spec-generated or multiple WebSocket methods;
- `{var}` server variables and per-environment variables;
- the shape of OAuth client credentials. Neither L nor P has it, and task 414 writes to the F11 contract;
- who wrote A's `_streaming.py` dispatch and `_decoders/jsonl.py`.

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md),
[F11](f11-authentication.md), [F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md),
[F14](f14-streaming-and-websockets.md), [F15](f15-file-uploads.md), [F16](f16-errors.md),
[F17](f17-webhooks.md), [F18](f18-escape-hatches.md), [F19](f19-serialisation-and-presence.md),
[F20](f20-target-contract.md), [F34](f34-readme-and-repo-scaffolding.md),
[F35](f35-tests-and-mock-server.md)
**Applies:** [P1, P2, P4, P7, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**Update 2026-11-13 (controller).** The "open for the controller" point above is settled by [ON-49](../06-decisions/overnight-decisions-2026-11-11.md): task 416 follows lithic-python 0.130.0 (`standardwebhooks` behind the extra, no `tolerance`, untyped `unwrap`, `parse`/`parse_unsafe`), and an unset `standardwebhooks_extra_name` is an `Unsupported/NotYetWritten` refusal owned by phase 3, per ON-49's 2026-11-14 correction (it was first written as `Config/NotYetHonoured`; WebSockets are refused whole, see [the webhooks notes](f22-python-webhooks.md)).

**Update 2026-11-13 (task 405).** The runtime core now ships `_types`, `_compat`, `_qs`, `_files` and the `_utils`
package, written fresh to O (`b90fe1f`). `Querystring` defaults to `repeat` and `brackets`, and implements all four
array formats. `deepcopy_with_paths` is written to O's shape and wired to no option. Each file's evidence and
admission clause are in `pythonRuntimeProvenance` (`packages/targets/python/src/constants/python-runtime-provenance.constant.ts`),
not in the shipped files (ON-53). The diff table is in
[part 3](../03-stainless-reference/python-output-observed-v1-3.md). The runtime now imports `typing-extensions`, `anyio`
and `sniffio`, so `pyproject.toml` declares O's ranges for them.

**Update 2026-11-13 (task 405, ON-56).** Docstrings and comments in the shipped runtime files are a permitted class
of divergence. stainlex writes them fresh (G20) and adds no provenance to them (ON-53), so none needs its own row in
the table above. Caller-visible text stays as the reference has it, which is what ON-27 keeps verbatim: exception and
error messages, warning text, and the sentinel docstrings already ruled on. Every `timeout` argument also changed. The
runtime's `make_request_options`, the generated resource methods and the generated client constructor now take O's
`float | httpx.Timeout | None | NotGiven` (`O _base_client.py:1957`, `O resources/agencies_with_coverage.py:50`,
`O _client.py:123@b90fe1f`), so `timeout=5.0` type-checks.

**Update 2026-11-13 (task 406).** The runtime core now ships the base client, written fresh to O (`b90fe1f`): the
retries, the platform and retry headers, request building, the page bases and `AsyncPaginator`, the sync and async
httpx clients, `DefaultAioHttpClient`, and the idempotency slot, `None` by default. `_models.py` gains the request
options the base client needs. The stream, raw-response, cast-override and response-class paths need `_response.py`
and `_streaming.py`, so they wait for task 407. Until then a response is parsed as JSON into the model, with no
nested construction. `pyproject.toml` now declares `distro` and the `aiohttp` extra, `_constants.py` declares the
connection limits, and the generated client passes `_strict_response_validation`, `False` by default. The details
read alongside are in [part 3](../03-stainless-reference/python-output-observed-v1-3.md).

**Update 2026-11-13 (task 412).** `pagination.py` is generated output (bannered like the other generated modules, no stainlex
provenance, docstrings and comments written fresh under ON-56) and exists only in an SDK with a scheme. The rules, the refusals and
the evidence are in [F13](f13-pagination.md). The `_resource.py` template gains `self._get_api_list = client.get_api_list`
(`O _resource.py:24@b90fe1f`), which a list method calls. Until task 407 builds a page's items as their model, the
`cursor_id` page cannot read an id from the dict items the 406 interim leaves; its process test stands in for that step.

**2026-11-13 (M5 task 407): runtime 3.** `_models.py` is now O's whole module, written fresh: models are built
from responses without validation, nested values included, and keep unknown fields under Pydantic v1 and v2;
`EagerIterable` ships unwired, as in O. `_response.py` (the parsed, raw and streamed responses and their wrappers)
and `_streaming.py` ship bannerless, as in I and O, and the base client's stream, raw-response, cast-override and
response-class paths are restored, replacing the interim parser. `_streaming.py`'s event loops are written from
`streaming.on_event` to the F14 contract: the default list writes the stock loop byte for byte. The task 400 check on
A's dispatch stays UNCONFIRMED (no history read), so the slot is contract-written and its provenance UNCONFIRMED, not
recorded as codegen. The error class and messages of the `error` action and of `error_property` are UNCONFIRMED: the
stock loop has none, A raises a status error and openai-python an `APIError`; stainlex raises `APIError` with no
status, taking the message from the error's `message` (a recorded ON-27 divergence). `_decoders/jsonl.py` ships only
when a JSON Lines method is written (clause (c), names only), with `_response.py`'s JSON Lines branch; a blank line is
skipped, per contract 6, where A's decoder would fail on it. On-event rules are not applied to a JSON Lines stream in
Python. Details: [part 3](../03-stainless-reference/python-output-observed-v1-3.md).

**2026-11-14 (M5 task 407, fix round 1).** With 407 on top of 412, a `cursor_id` page's items are built as its model
by `construct_type`, so 412's stand-in fixture in `test_pagination.py` is removed. An empty `event_type` list is now
refused by the config schema (see [F14](f14-streaming-and-websockets.md)), so no target writes a handler with no
condition. With task 410 in, its interim seam is gone: resource modules declare the four response wrappers and the
`with_raw_response`/`with_streaming_response` properties, and streaming methods are no longer refused by the scope
check. A JSON Lines method is still refused by the resource writer (`resource-stream-parts.service.ts`), so
`_decoders/jsonl.py` ships in no real build yet.

**Update 2026-11-14 (task 411).** The generated client writes both classes from one renderer: the sync class and
`AsyncX`, each with `copy` and `with_options = copy`, the `X-Stainless-Async` header (`"false"` or `async:<library>`),
`Client` and `AsyncClient` aliases, and the observed missing-credential message (`I _client.py:73-80@12b6674`).
- **Base URL.** `<PREFIX>_BASE_URL` is read when `base_url` is not given, the prefix being the model's
  `environmentVariablePrefix` (`I _client.py:84@12b6674`, `L _client.py:187@a345491`; O's `ONEBUSAWAY_SDK_BASE_URL` is the
  part 1 UNCONFIRMED item 9). One environment writes the observed single-environment shape (the URL as a literal).
  Two or more write lithic-python's: the `ENVIRONMENTS` map, the `environment` literal and the four-step resolution
  (`L _client.py:129-209@a345491`). That one environment writes no map is inferred from I and O having neither, and is
  UNCONFIRMED as a rule. Server variables stay refused.
- **`qs`** writes both `array_format` and `nested_format` from `query_settings` (comma and brackets when unset).
  `I _client.py:140@12b6674` writes only `array_format="comma"`, which is the same behaviour, since the runtime's
  `nested_format` default is `brackets`.
- **Constants.** The timeout is written as `timeout=60` (O), so the read-timeout header says `60`. The three
  `client_settings.python.default_http_limits` keys are now honoured: each limit set replaces its stock value
  (100 and 20), and `keepalive_expiry`, which I and O do not write, appears only when set (its Python spelling is UNCONFIRMED).
- **Package root.** Re-exports `AsyncX`, `AsyncClient`, `Timeout`, `Transport`, `ProxiesTypes`, `RequestOptions`, the
  three constants, the three default httpx clients, `types`, the lazy `resources`, and the `__module__` rewrite
  (`O __init__.py@b90fe1f`, `I __init__.py:81-91@12b6674`); `ENVIRONMENTS` only with two or more environments.
- **Wrappers (rebased on 407).** Each client class has `with_raw_response` and `with_streaming_response`, and the four
  wrapper classes behind them (`<Client>WithRawResponse`, `<Client>WithStreamedResponse`, async twins), each giving a
  resource's wrapper (`I _client.py:128-135,439-583@12b6674`). The package root also re-exports `Stream`, `AsyncStream`,
  `APIResponse`, `AsyncAPIResponse` and `APIResponseValidationError` (`I __init__.py:8,11,27,62-63@12b6674`).
- **Not yet.** `<PREFIX>_CUSTOM_HEADERS` and `<PREFIX>_LOG` (task 415). `_exceptions.py` stays a template: it has
  nothing that varies but the client's name.

**Update 2026-11-14 (task 414).** The generated client writes authentication to the F11 contract. Evidence letters: I =
isaacus-python `@12b6674`, A = anthropic-sdk-python `@40155da`, O = OneBusAway python-sdk `@b90fe1f`.
- **Credentials.** Any credential option of a bearer, basic, header API key, query API key or OAuth2 scheme is written,
  required or `nullable`. A required one raises the package's error at construction (`I _client.py:73-80`); a nullable
  one is `str | None`, read from its variable and left `None` (`A _client.py:55-56,92-98`). One bearer scheme with a
  required token keeps I's two-line `auth_headers` (`I _client.py:143-146`). Otherwise each header scheme is a helper
  property returning `{}` while a credential of it is unset, merged by `auth_headers` (`A _client.py:157-172`). The
  helper is named after its scheme, `_bearer_auth` for `BearerAuth` (agrees with A's two helpers, but A's scheme names are
  not cached: UNCONFIRMED). The scheme keyword replaces `Bearer` and `Basic`.
- **Query key.** The `default_query` override puts the key before the caller's own query (`O _client.py:378-386`), and
  leaves it out while a nullable key is unset. O's `_get_api_key_query_param` hook (`O _client.py:439`) is not written:
  nothing in the runtime calls it.
- **Basic.** `Basic base64(username:password)`, unencoded under `disable_base64`, nothing while either part is unset. No
  Python SDK shows it (UNCONFIRMED); it follows the F11 contract in the helper shape.
- **`_validate_headers`.** Written when every credential is nullable, with no per-endpoint security and at least one
  header-writing scheme, an OAuth2 token's `Authorization` included (the token is added before the check, so a client
  given only `client_id` and `client_secret` passes). A's three conditions fold into two, with its message verbatim,
  including the quotation marks it carries (`A _client.py:185-198`). Its option and header lists generalise A's
  two-credential wording, and a set query key also passes: both UNCONFIRMED.
- **Per-endpoint security (edition 2026-01-30, F11 contract 5).** No admitted Python source shows it, so the shape is
  private (UNCONFIRMED). Each resource method passes its alternatives as the call's `security` option
  (`make_request_options(security=[{...}, ...])`; `{}` alone for an operation with no security), a private field of
  `FinalRequestOptions` and `RequestOptions` that the runtime files carry as a recorded delta. `_prepare_options`, the
  hook the base client runs once per attempt (`I _base_client.py:915,986@12b6674`), leaves out the credentials the first
  satisfiable alternative does not name. `{}` sends none. With no alternative met, the client raises its error before
  sending. A request with no `security` (a custom `client.get`, a next-page URL) sends every credential set, as contract
  4 has it. openai-python 2.54.0 shows a per-request `security` option set by its resource methods, but it is
  Castiron-bannered, so it is a lead only. An earlier version of this task matched the endpoint from the method and URL;
  it was replaced because an id equal to a literal sibling, an absolute URL and an overlap of equal specificity chose the
  wrong endpoint.
- **OAuth2 client credentials (contract 6).** `runtime/oauth/_oauth.py`, shipped with the banner and only with a
  `tokenUrl`, holds `OAuthTokens` and `AsyncOAuthTokens`: lazy fetch, one token per sorted scope set, single-flight,
  replaced 30 s before `expires_in` (a non-numeric `expires_in` means no expiry; 30 or less is always stale), a failed
  fetch forgotten. The token request is a form `POST` through the client's own pipeline (retries included) with `Basic`
  over the form-encoded pair, and omits the client's other credentials. The token is attached in `_prepare_options`
  unless the caller gave an `Authorization` header. A 401 to a call that sent a token discards it and sends the call
  once more, with the call's remaining retries and the retry count of the rejected attempt, keeping its idempotency key
  (as the TypeScript target does); a second 401 is `AuthenticationError`. The backoff of a replay's own retries
  restarts its schedule (UNCONFIRMED). It is in the manifest under the `contract` clause; the `security` option is a
  recorded delta on the three clause (a) files it touches. Specs: `python-auth.process.spec.ts`.
- **Refused.** A digest scheme, an API key in a cookie, two schemes that write one header, and a credential no option
  supplies. The two-schemes-one-header refusal is a Python gap, not TypeScript parity: TypeScript lifted
  `duplicateAuthHeader` under per-endpoint security (F11 note of 2026-11-13, ON-5), and keeps it only without
  per-endpoint security or for an alternative that needs both schemes. The skeleton's former rules (a required bearer
  token only, one option for one scheme, security equal to every credential) are lifted.
- **Not yet.** (The idempotency header is written since task 415: see the F22 task 415 notes.) The tests build the conformance fixtures with two changes: the
  `auth-oauth` model has no idempotency header, and the `list` and `search` methods of `auth`, which answer arrays the
  skeleton does not write, answer the `Record` model like `retrieve`. So the real `auth` and `auth-oauth` fixtures are
  still refused for Python.

**Update 2026-11-14 (task 416): webhooks written, WebSockets refused.** Task 416 writes one verified webhook-unwrap method
from lithic-python 0.130.0 (ON-49) and refuses every WebSocket method and an unset `standardwebhooks_extra_name` as
`Unsupported/NotYetWritten`, owner phase 3. The detail, citations and UNCONFIRMED choices are on
[Python target, webhooks and WebSockets notes](f22-python-webhooks.md).

**Task 415 notes** (headers, idempotency, logging and JSON Lines `on_event`, in their own page): [F22 status notes](f22-python-status.md).
**Task 420 notes** (scripts, the CI file and their open items, in their own page): [F22 scripts notes](f22-python-scripts.md).
**Task 435 notes** (client options, default headers and request defaults, in their own page): [F22 client-core notes](f22-python-client-core.md).
