---
title: Python output observed in public Stainless SDKs (v1, part 3, M5 evidence)
sources:
  - https://github.com/lithic-com/lithic-python/tree/a345491e561d0e7be5878f583d4c73b41ffda101
  - https://github.com/openai/openai-python/tree/5e36cd326fa2ebe00260386e7a27fe1c8c02d4fd
  - https://github.com/openai/openai-python/tree/03b3ec474241fe3a73c4818dc6b886da28faaf91
  - https://github.com/anthropics/anthropic-sdk-python/tree/40155dac9afd9a8ae5d2bb70e1269a2c2671026e
  - https://github.com/OneBusAway/python-sdk/tree/b90fe1f15304f94c8af9ef80c489d118039b48c4
retrieved: 2026-11-13
---

# Python output observed (v1, part 3: M5 evidence)

This page continues [part 1](python-output-observed-v1.md) and [part 2](python-output-observed-v1-2.md). It is the
evidence of M5 task 400 for the Python target ([F22](../02-spec/f22-python.md)). It covers environments, webhooks,
WebSockets and OAuth client credentials, plus the two provenance questions the M5 design leaves to this task. Stainlex
is an open-source SDK generator with the full functionality of Stainless that reads an unchanged `stainless.yml`.

The conventions of part 1 apply:
- behaviour is paraphrased and only short identifiers are quoted;
- a cite is `key path:line@sha7`;
- a path that does not start with `tests/`, `.github/` or a root file name is under `src/<pkg>/`.

Nothing fetched was run.

## Sources

| Key | Repository | Pin | Use |
|---|---|---|---|
| L | lithic-com/lithic-python | `a345491`, v0.130.0, released 2026-08-03 | **New, surface only.** Fixture `test/reference/lithic-python-0.130.0/reference.json`, 91 files, hash-pinned (D97) |
| P | openai/openai-python | `5e36cd3` (v2.53.0) and `03b3ec4` (v2.54.0) | The read of M4 task 311 ([part 2 §15](python-output-observed-v1-2.md)); cited at `5e36cd3` per ON-10 |
| A, I, O | as in part 1 | `40155da`, `12b6674`, `b90fe1f` | Comparison only |

**Why this L pin.** The release list of lithic-com/lithic-python puts v0.130.0 on 2026-08-03 and v0.131.0 on
2026-08-31, so v0.130.0 is the last release before 2026-08-12. The tag `v0.130.0` resolves to `a345491` (a lightweight
tag, so the SHA is the commit). It passes both halves of the rule:
- **Bannered.** Line 1 of `_client.py`, `_exceptions.py`, `__init__.py`, `pagination.py`, `resources/webhooks.py` and
  every `types/*webhook*` file read is the Stainless banner (`L _client.py:1@a345491`).
- **Pre-stlc.** `.stats.yml` still has four lines, including the spec URL and hashes (`L .stats.yml:1-4@a345491`). The
  stlc migration shrinks it to one line ([reference SDKs v1](reference-sdks-v1.md)). The workflows are only `ci`,
  `publish-pypi` and `release-doctor`, with no `stlc-*` workflow. `lib/` holds only `.keep`.

L is the same runtime vintage as O. `_streaming.py` and `_utils/_utils.py` are identical in L and O after the package
name is normalised (0 changed lines).

## 1. Environments (`environment=` and `ENVIRONMENTS`)

P has neither ([part 2 §15.4](python-output-observed-v1-2.md)). A, I and O have neither (topic 3). **L has both**, in
its bannered `_client.py`, so L is the only observed instance.

- **The map.** `ENVIRONMENTS` is a module-level `Dict[str, str]` from environment name to base URL, with two entries,
  `production` then `sandbox` (`L _client.py:129-132@a345491`). It is listed in the module's `__all__` (`:118`) and
  re-exported from the package `__init__` (`L __init__.py:9,79@a345491`). The URLs are literal strings with no `{var}`
  placeholder.
- **The argument.** Both clients take `environment`, typed as a `Literal` of the environment names (or `NotGiven`) and
  defaulting to `not_given`. It comes after `api_key` and `webhook_secret` and before `base_url`, which widens to
  `str | httpx.URL | None | NotGiven` (`L _client.py:145-148@a345491`, async `:581-584`). The client stores the choice
  on a private `_environment` attribute (`:140`, `:185`).
- **Resolution order** (`L _client.py:187-209@a345491`, async `:623-645`):
  1. A given, non-`None` `base_url` wins.
  2. Otherwise a given `environment` is used. If the `LITHIC_BASE_URL` variable is also set and `base_url` was not
     passed as `None`, construction fails with a `ValueError` that starts "Ambiguous URL" and tells the caller to pass
     `base_url=None` (`:192-195`). An unknown name raises a `ValueError` naming it (`:197-200`).
  3. Otherwise `LITHIC_BASE_URL` is used.
  4. Otherwise the environment becomes `production`, the map's first entry, and is stored (`:203-209`).
- **Copy.** `copy()` takes `environment` and passes both `base_url or self.base_url` and `environment or
  self._environment` to the new client, so the copied base URL wins (`L _client.py:468,504-505@a345491`).
- **README.** The usage example passes `environment="sandbox"`, with a comment that it defaults to `production`
  (`L README.md:38-42@a345491`).

These match the docs. The first `environments` entry is the default
([client and runtime](config-reference-client-and-runtime.md)), and lithic-node's "Ambiguous URL" error is already on
[F10](../02-spec/f10-client-and-environments.md) (S24).

**No evidence** for:
- `{var}` server variables in an environment URL;
- a per-environment variable name;
- whether the `LITHIC_BASE_URL` name is configurable beyond `default_env_prefix`;
- the `Literal` order when the config's order differs from the spec's order.

## 2. Webhooks

Both L and P have a bannered `resources/webhooks.py`. They agree on the outer shape and disagree on how verification
works.

| Construct | L (`resources/webhooks.py@a345491`) | P (`resources/webhooks/webhooks.py@5e36cd3`, part 2 §15.2) |
|---|---|---|
| Classes | `Webhooks(SyncAPIResource)`, `AsyncWebhooks(AsyncAPIResource)` (`:22`, `:88`) | Same |
| Async methods | Plain `def` (`:89-151`) | Same |
| Client property | Cached `webhooks`, imported inside the method (`L _client.py:430-433@a345491`) | Same |
| Secret option | `webhook_secret: str \| None`, read from `LITHIC_WEBHOOK_SECRET` when not given; listed in the constructor docstring; `copy()` carries it (`L _client.py:146,169-171,181-183,467,503@a345491`) | Same pattern with `OPENAI_WEBHOOK_SECRET` |
| `unwrap` | `(payload: str \| bytes, headers: HeadersLike, *, secret: str \| None = None)`. Verifies, then returns `json.loads` of the payload, typed `object` (`:23-32`) | Same signature. Returns the typed event union through `construct_type` |
| `verify_signature` | Same three parameters and no `tolerance` (`:34-59`) | Adds `tolerance=300` |
| No secret | `ValueError` naming the client's `webhook_secret` and the argument (`:47-52`) | `ValueError`, also naming the env var |
| Headers | `webhook-id`, `webhook-timestamp`, `webhook-signature`, each through `get_required_header` (`:54-58`) | Same trio, same helper |
| Check | Delegates to `standardwebhooks.Webhook(secret).verify(...)` (`:59`). The import is lazy. A missing package raises the package's base error, saying to install `lithic[webhooks]` (`:42-45`) | Hand-written HMAC-SHA256 on the standard library |
| Failure type | Whatever the library raises; the pinned files read do not wrap it. `APIWebhookValidationError(APIError)` is declared and exported but not raised there (`L _exceptions.py:57@a345491`, `__init__.py:38,62`) | `InvalidWebhookSignatureError(ValueError)` |
| Extra | `webhooks = ["standardwebhooks >= 1.0.1, < 2"]` (`L pyproject.toml:45@a345491`), also a dev dependency (`:63`) | None; the only extra is `realtime` |
| Typed parse | `parse(payload: str, *, headers: Mapping[str, str], secret: str \| bytes \| None = None)` verifies and builds `ParsedWebhookEvent` with `construct_type`. A bytes secret is decoded as UTF-8 first. `parse_unsafe(payload)` skips verification (`:61-85`) | No such methods |
| Event type | `ParsedWebhookEvent: TypeAlias = Union[...]`, a plain union with no discriminator annotation (`L types/parsed_webhook_event.py:435@a345491`). There is one file per event type, `types/<event>_webhook_event.py` | `Annotated[Union[...], PropertyInfo(discriminator="type")]` |

`api.md` lists all four methods, and `unwrap` and `verify_signature` are shown with `(*args)`
(`L api.md:642-649@a345491`). The README documents `parse`, `parse_unsafe`, `verify_signature` and the `webhooks` extra
(`L README.md:212-252@a345491`). It does not mention `unwrap`.

**Reading.**
- What the two agree on is the class pair, `unwrap` and `verify_signature` with one signature, the secret option and
  its variable, the header trio and the `ValueError` for a missing secret.
- How verification works differs. L's `standardwebhooks` extra matches the documented
  `standardwebhooks_extra_name` option ([targets](config-reference-targets.md)) and lithic-node's delegation
  ([F17](../02-spec/f17-webhooks.md), S27). P's hand-written check matches no documented option.
- `parse`/`parse_unsafe` are the verified and unverified pair that F17 says customers name. L's README calls them the
  primary API.

**UNCONFIRMED:**
- Which config decides between the library delegation and a hand-written check.
- Whether the default extra name is `webhooks`.
- Whether `unwrap` and `verify_signature` are emitted whatever the method config is.
- Why L's `unwrap` is untyped.
- Line-level authorship inside either file. The cache has no history, so it could not be checked.

## 3. WebSockets

L has no WebSocket code, extra or README section. A search of the 91 pinned files for `websocket` finds nothing, and
the extras are only `aiohttp` and `webhooks` (`L pyproject.toml:43-45@a345491`). The only Python evidence is still P's
bannered beta Realtime file, at bot-era lines ([part 2 §15.3](python-output-observed-v1-2.md)). That is **one
instance**.

**No evidence**, from L or P, for:
- the default WebSocket extra name, since P's `realtime` may be a rename through `websockets_extra_name`;
- naming for a method generated from `type: websocket`;
- reconnect, ping or backoff;
- more than one WebSocket endpoint in an SDK.

## 4. OAuth client credentials

- **L.** `auth_headers` sends the API key as the raw `Authorization` value (`L _client.py:450-452@a345491`). There is
  no token endpoint, no client ID or client secret, and no OAuth text in the pinned files.
- **P.** P has OAuth code, but it is not client credentials:
  - `auth/_workload.py` has no banner and exists only in P. It exchanges a workload-identity token using the
    `token-exchange` grant type (`P auth/_workload.py:15-16@5e36cd3`). That makes it tier 3 customer code, which is never
    evidence.
  - The bannered `_exceptions.py` declares `OAuthError(AuthenticationError)`, which reads `error` and
    `error_description` from the body (`P _exceptions.py:125-139@5e36cd3`). That file is Stainless-bannered at
    v2.53.0, so it passes the rule. Whether this class is generated or retained is UNCONFIRMED. It sits beside the
    customer workload-identity code.
- **Verdict.** There is no evidence for the shape of client credentials in Python. Task 414 writes OAuth to the F11
  contract (design decision 1). Nothing here changes that.

## 5. `git log -S` checks on A (`40155da`)

The pinned caches are file trees with no `.git`, and this task allows no network beyond the pinned fetch. No local
clone of anthropic-sdk-python exists in the workspace. **Both checks are UNCONFIRMED**, for that reason. No authorship
is inferred. Part 1 point 4 also warns that the bot re-commits retained human patches, so authorship would only
corroborate.

| Item | What the trees show | Verdict |
|---|---|---|
| `_streaming.py` event dispatch (`A _streaming.py:89-114@40155da`) | The stock loop has no dispatch in I (`:50-62`), O, or L (`L _streaming.py:54-62@a345491`, identical to O). P has its own, different dispatch in the same slot: a `[DONE]` stop, `thread.` events and an `error` check (`P _streaming.py:63-84@5e36cd3`, bannerless). So two customised SDKs each carry an SDK-specific dispatch in this loop | Codegen or hand-written: **UNCONFIRMED**. The `streaming.on_event` config would explain it, but no source ties it to these lines |
| `_decoders/jsonl.py` (`A`, 123 lines, no banner) | Absent from I, O, P and L. A's changelog names JSONL commits but not who wrote them: a `.close()` method and a smaller chunk size in 0.46.0 (`A CHANGELOG.md:1034,1042@40155da`, `137335c`, `38fb720`), and the raw JSONL results method in 0.84.0 (`:139`, `1009d4a`) | **UNCONFIRMED**. These SHAs are leads for a later history read |

Neither verdict changes a build. The design writes the `_streaming.py` slot to the F14 contract either way, and it
admits the JSONL names by rule (c).

## 6. Provenance per file

The banner rule is D103 item 2: a Stainless banner plus a release before the switch. Clauses (a), (b) and (c) are from
design §3.0.2 and apply only to bannerless runtime files.

| File | Admitted by | Admits |
|---|---|---|
| `L _client.py`, `__init__.py`, `_exceptions.py` | Banner rule (bannered, release 2026-08-03, pre-stlc) | §1 entirely; the `webhook_secret` option; the exception names |
| `L resources/webhooks.py`, `types/parsed_webhook_event.py`, `types/*_webhook_event.py` | Banner rule | §2's L column. Line-level authorship UNCONFIRMED |
| `L _utils/_utils.py` (`get_required_header`, `:384-400`) | **(a)**: identical in L and O, and also identical to I and P (part 2 §15.2). **(c)**: called from bannered `resources/webhooks.py` | The helper's name, signature and behaviour |
| `L _streaming.py` | **(a)**: identical in L and O | The stock loop (no dispatch) |
| `L pyproject.toml` (the `webhooks` extra) | None of the four. A package file seen in L only; P has no extra | Single-source. Corroborated by the documented `standardwebhooks_extra_name` key, but the default name is UNCONFIRMED |
| `L README.md`, `api.md` | Not runtime; corroboration only | — |
| `P resources/webhooks/webhooks.py`, `_client.py` at `5e36cd3` | Banner rule (part 2 §15.1, ON-10) | §2's P column |
| `P resources/beta/realtime/realtime.py` at `5e36cd3` | Banner rule plus the bot-era line check (part 2 §15.3) | §3, one instance |
| `P _exceptions.py` at `5e36cd3` | Banner rule (Stainless-bannered, release 2026-08-03) | The `OAuthError` name only. Line-level authorship UNCONFIRMED |
| `P auth/_workload.py` | Nothing: bannerless and P-only (tier 3) | No evidence |
| `A _streaming.py:89-114`, `A _decoders/jsonl.py` | Dispatch: nothing (A-only). JSONL: **(c)** from `A resources/beta/messages/batches.py:363@40155da`, names only | See §5 |

## 7. UNCONFIRMED (new on this page)

1. Which config selects `standardwebhooks` delegation (L) over a hand-written HMAC check (P), and the default
   webhooks extra name.
2. Whether `unwrap`/`verify_signature` are fixed output or come from method config, and why L's `unwrap` is untyped.
3. The default WebSocket extra name, and the naming of a WebSocket method generated from the spec.
4. Named-environment details beyond L's literal map, listed under "No evidence" in §1.
5. The shape of OAuth client credentials in Python.
6. Who wrote A's `_streaming.py` dispatch and `_decoders/jsonl.py`. Settling it needs a clone with history.

## Update, 2026-11-13: the runtime 1 files compared across A, I and O (task 405)

Each file was compared after the package name (`anthropic`, `isaacus`, `onebusaway`) and the environment variable
prefix (`ANTHROPIC`, `ISAACUS`, `ONEBUSAWAY_SDK`) were normalised. The table gives changed lines, counting
removed and added.

| File | A–I | I–O | A–O | What differs |
|---|---|---|---|---|
| `_types.py` | 2 | 3 | 5 | O declares `ArrayFormat`/`NestedFormat` here; A and I declare them in `_qs.py`. A adds `HttpxBinaryResponseContent` |
| `_compat.py` | 17 | 11 | 6 | I lacks the `by_alias` pass-through; A adds `model_parse_json` |
| `_qs.py` | 5 | 13 | 8 | where `ArrayFormat` lives; I raises `NotImplementedError` for `indices` |
| `_files.py` | 2 | 58 | 60 | O adds `deepcopy_with_paths` (`O _files.py:128-173@b90fe1f`) and the missing `f` at `:102`; A's error names its repository |
| `_utils/__init__.py` | 2 | 2 | 2 | `path_template` (A, O); `deepcopy_minimal` (A, I); A's `assert_overloads_in_sync` |
| `_utils/_utils.py` | 0 | 62 | 62 | O only: `extract_files(array_format=...)` (`O _utils/_utils.py:37-153@b90fe1f`) and no `deepcopy_minimal` |
| `_utils/_reflection.py` | 38 | 0 | 38 | A adds `assert_overloads_in_sync` |
| `_utils/_transform.py` | 4 | 0 | 4 | A also passes `__api_exclude__` to `model_dump` |
| `_utils/_typing.py`, `_utils/_compat.py` | 2 | 0–2 | 0–2 | one type-ignore comment |
| `_utils/_path.py` | — | — | 0 | I has none |
| `_datetime_parse`, `_json`, `_logs`, `_proxy`, `_resources_proxy`, `_streams`, `_sync` | 0 | 0 | 0 | identical |

The log variable is `<prefix>_LOG` in all three (`O _utils/_logs.py:17@b90fe1f`), so it follows the environment
variable prefix.

Three behaviours were found that a reader would not expect. Each is the same in A, I and O. The first two are kept, and the third changes nothing a caller sees:
- `_transform_file` passes a tuple on unread. `is_file_content` counts a tuple as file content
  (`O _files.py:29-32,66-71@b90fe1f`), so the tuple branch after it never runs.
- `removesuffix(s, "")` returns `""` (`O _utils/_utils.py:368-375@b90fe1f`).
- The async transform walks a `dict[str, T]` value with the sync transform (`O _utils/_transform.py:348-350@b90fe1f`).
  stainlex walks it with the async transform. The output is the same.

Importing `_files` before `_utils` fails, because each imports the other. O's package `__init__.py` imports
`_utils` first (`O __init__.py:7@b90fe1f`).

---

## Update, 2026-11-13: models and params read for the writer (task 409)

Read while building the `types/` writer (M5a task 409). Each item is new evidence for topic 2 or topic 5 of
[part 1](python-output-observed-v1.md); citations use part 1's form.

1. **isort keys (topic 2).** Besides `length-sort`, all three SDKs set `length-sort-straight = true`,
   `combine-as-imports = true` and `extra-standard-library = ["typing_extensions"]` (`A pyproject.toml:272-275@40155da`,
   `I pyproject.toml:259-262@12b6674`, `O pyproject.toml:259-262@b90fe1f`, the same four lines). That is why
   `typing_extensions` sorts with `typing`, and why `X as X, Y as Y` imports of one module stay on one line
   (`I __init__.py:9@12b6674`, `O types/__init__.py:5@b90fe1f`).
2. **A dot or a hyphen in a wire name becomes `_`** in the Python field name, with the wire name kept as the alias
   (`git_commit_id_describe_short … alias="git.commit.id.describe-short"`,
   `O types/config_retrieve_response.py:20,42@b90fe1f`).
3. **The params twin follows which side of the wire uses a model.** A model a request sends gets
   `<name>_param.py` with `<Name>Param` (`A types/text_block_param.py:14@40155da`); a model only requests use has the
   twin alone (`A types/metadata_param.py@40155da`, with no `metadata.py`); a model only responses use has no twin. A
   model that is not an object has a `TypeAlias` twin (`A types/model_param.py:10@40155da`). No pinned SDK has a
   shared request model, so where a `$shared` model's twin goes is UNCONFIRMED.
4. **The streaming union is left out of `__all__`.** `<Name> = Union[<Name>NonStreaming, <Name>Streaming]` closes the
   params module, but `__all__` lists only the base, the nested names and the two variants
   (`A types/completion_create_params.py:14-23,136@40155da`, `A types/message_create_params.py:22-31,333@40155da`).
   `types/__init__.py` still re-exports the union (`A types/__init__.py:90,112@40155da`).
5. **A nullable model field defaults to `None` even when it is required** (`A types/message.py:24,78,81,99@40155da`
   against `Message.required` in A's spec; `I types/ilgs/v1/segment.py:137@12b6674` against I's hash-matched spec).
   A params field that is required and nullable is `Required[Optional[T]]` (A `*_param.py`).
6. **Lists in params.** A list of a model that aliases scalars or literals is `List[…]`
   (`A types/completion_create_params.py:100@40155da` with `A types/anthropic_beta_param.py:10@40155da`); a list of
   object models, or of a union of object models, is `Iterable[…]` (`A types/message_create_params.py:45,200@40155da`).
7. **Field order conflicts across the SDKs.** Required fields come first in all three
   (`O types/agency_retrieve_response.py:15-33@b90fe1f` against its spec's alphabetical `Agency`;
   `A types/completion_create_params.py:26-101@40155da`). Within each group, I keeps spec order
   (`I types/reranking_create_params.py:13-60@12b6674`, `I types/ilgs/v1/segment.py@12b6674`; I's spec md5 matches its
   `.stats.yml` `openapi_spec_hash`), while A and O read alphabetical, with `id` first in A (`A types/message.py`,
   `A types/model_info.py@40155da`), against specs that cannot be tied to their SHAs. Which is Stainless's rule is
   UNCONFIRMED; the writer keeps spec order and labels it.

## Update, 2026-11-13: the base client compared across I and O (task 406)

After the package name is normalised, `_base_client.py` differs between I (`12b6674`, 2127 lines) and O (`b90fe1f`,
2131 lines) in one place. O alone moves a query written into the call's URL into the request's params, where the
call's own params win (`O _base_client.py:543-546@b90fe1f`). `GenericModel`, `FinalRequestOptionsInput` and
`FinalRequestOptions` in `_models.py` are identical in both (`I _models.py:748-756,794-872@12b6674`,
`O _models.py:828-836,874-952@b90fe1f`). Topic 4 of [part 1](python-output-observed-v1.md) holds for both. These
details were read alongside it:
- The backoff exponent is the number of retries already taken, measured against the call's own `max_retries` when it
  set one, and capped at 1000 (`O _base_client.py:757-765@b90fe1f`). The result is never negative (`:773`).
- An unreadable `retry-after-ms` falls through to `retry-after` (`:728-741`), and a wait of exactly 60 s is honoured
  (`:761`).
- Any exception from `send` is retried, not only httpx's transport errors. A timeout becomes `APITimeoutError` and
  anything else `APIConnectionError` (`:1012-1039`).
- `x-stainless-retry-count` and `x-stainless-read-timeout` are skipped only when the call's own headers name them,
  case-insensitively and `Omit` included. A client's default headers do not suppress them (`:447-457`).
- The read-timeout header is `str()` of the read timeout. O's `_constants.py` writes `timeout=60`, so O sends `60`
  (`O _constants.py:9@b90fe1f`); a constant written `60.0` sends `60.0`.
- The idempotency key is made once per non-GET call, before the first attempt, and reused on every retry (`:979-982`).
- `DEFAULT_CONNECTION_LIMITS` is 100 connections with 20 kept alive in both (`I _constants.py:11@12b6674`,
  `O _constants.py:11@b90fe1f`). Both declare `distro>=1.7.0, <2` and an `aiohttp` extra of `aiohttp` and
  `httpx_aiohttp>=0.1.9` (`I pyproject.toml:16,43-44@12b6674`, `O pyproject.toml:16,43-44@b90fe1f`).

## Update, 2026-11-13: pagination.py across A and L (task 412)

Of the three SDKs the task named, only A has a `pagination.py`; O and I have none (their `src/<pkg>/` has no such file), so the
cursor and id pages come from A and L. Both are bannered, and both extend the base client's pages with the same four members:
`data`, `_get_page_items` (returns `[]` when empty), `has_next_page` and `next_page_info` (`A pagination.py:13-47@40155da`,
`L pagination.py:18-55@a345491`). They differ in two places that stainlex maps to the config:
- **Where the cursor is read.** A's id page reads `last_id` and `first_id` from the page, sending `after_id` and, when the request
  sent `before_id`, `before_id` (`A pagination.py:35-47@40155da`): the `cursor` kind with a previous pair. L's page reads the last
  or first item's `token` through a `runtime_checkable` Protocol, sending `starting_after` or, when the request sent
  `ending_before`, `ending_before` (`L pagination.py:14-16,38-55@a345491`): the `cursor_id` kind.
- **Whether `has_more` is required.** A declares `Optional[bool] = None` and stops only on `False`
  (`A pagination.py:26-31@40155da`); L declares `bool` and returns `has_more and super().has_next_page()`
  (`L pagination.py:34-36@a345491`). Mapping the choice to a field's `required` flag is UNCONFIRMED.

L also has `SyncSinglePage`, whose `next_page_info` returns `None` with a docstring (`L pagination.py:98-120@a345491`), the page for
`fake_page`. No observed page serves `offset`, `page_number` or `cursor_url`.
---

## Update, 2026-11-13: resource modules read for the writer (task 410)

Read while building the `resources/` writer (M5a task 410). Each item is new evidence for topic 6 or topic 7 of
[part 2](python-output-observed-v1-2.md); citations use part 1's form.

1. **The path guard's message** is the same in A and O and is asserted by the generated tests:
   ``Expected a non-empty value for `<arg>` but received {<arg>!r}`` (`O resources/agency.py:66-67@b90fe1f`,
   `A resources/models.py:76@40155da`, `O tests/api_resources/test_agency.py:52-56@b90fe1f`). It is caller-visible,
   so it is kept verbatim (ON-27). This settles part 2's "a fixed message", which the skeleton had worded itself.
2. **The keyword tail** is typed `Headers | None = None` (and `Query`, `Body`), not `Optional[...]`
   (`O resources/agency.py:49-52@b90fe1f`, `I resources/embeddings.py:57-60@12b6674`).
3. **An argument is typed as its params field**, the required ones first (`I resources/rerankings.py:50-56@12b6674`),
   with two differences: a date-time argument is `Union[str, datetime]` with no `PropertyInfo`
   (`O resources/arrival_and_departure.py:105@b90fe1f`), and an inline object is its params module's class, the
   module imported by name (`Optional[reranking_create_params.ChunkingOptions]`, `I resources/rerankings.py:10,56@12b6674`).
4. **The params dict** sent through `maybe_transform` is keyed by the Python names in argument order, and the
   formatter collapses it when it fits (`A resources/beta/messages/batches.py:98@40155da`); a method with no path
   parameters passes its path as a plain string (`I resources/embeddings.py:102@12b6674`).
5. **A wrapper's argument list ends with a comma**, which keeps `resource.method,` on its own line
   (`O resources/agency.py:135-137@b90fe1f`).
6. **`resources/__init__.py`** imports the six classes of each module without `as` and lists them in `__all__` in
   resource order; the import statements are sorted by the formatter (`I resources/__init__.py:3-75@12b6674`).
7. **The streaming overloads** carry docstrings in A, so how an overload without one is laid out is not observed.
   The writer leaves its body `...`, which the formatter puts on the signature's last line (UNCONFIRMED).


## Update, 2026-11-13: models, responses and streams compared across A, I and O (task 407)

After the package and client names are normalised, I and O differ in these files only by vintage:
- `_models.py` (I 872 lines, O 952): O alone has `EagerIterable` (`O _models.py:409-476@b90fe1f`), 80 lines that
  nothing in O calls.
- `_response.py` (7 lines) and `_streaming.py` (11 lines): O passes the call's options to a stream
  (`O _response.py:155,166,180@b90fe1f`, `O _streaming.py:26,35,40@b90fe1f`); I does not.

These details were read alongside topic 5 of [part 1](python-output-observed-v1.md) and topic 7 of
[part 2](python-output-observed-v1-2.md):
- `construct` keys each field by its alias, else its name, and stores every key the model does not declare as
  an extra field. An aliased key is therefore also kept as an extra, so `to_dict(use_api_names=False)` still
  holds it (`O _models.py:224-246@b90fe1f`).
- A `None` value takes the field's default (`:480-481`). A union is validated first, then built as the variant
  its discriminator names, then as the first variant that builds (`:593-628`). An int read as a float stays an
  int when the float would change it (`:658-665`).
- The non-JSON body path: a model `cast_to` still tries the body as JSON; under strict validation a non-JSON body
  raises `APIResponseValidationError` naming the content type; otherwise the text is returned
  (`O _response.py:240-264@b90fe1f`).
- A raw or streamed wrapper marks the call with `X-Stainless-Raw-Response` (`raw` or `stream`) and, for a custom
  response class, `____stainless_override_cast_to` (`O _response.py:650-817@b90fe1f`, `O _constants.py:5-6@b90fe1f`).
  The next page of a raw call drops the marker (`O _models.py:920-926@b90fe1f`, `O _base_client.py:201@b90fe1f`).
- A JSON Lines body is read 64 bytes at a time, one value per line, and the last line need not end in a line
  break (`A _response.py:142-161@40155da`, `A _decoders/jsonl.py:43-60@40155da`). A blank line fails `json.loads`
  in A.
- openai-python's dispatch raises `APIError(message, request, body=error)`, the message being the error's
  `message` or `An error occurred during streaming` (`P _streaming.py:63-84@5e36cd3`); A's raises
  `_make_status_error` with the event data (`A _streaming.py:105-114@40155da`). Both are customised; neither is the
  stock loop.

## Update, 2026-11-14: repository tooling files (task 419)

Read from the pinned cache (`pnpm reference:fetch`, which now includes these three paths for I, O, A and openai-python).
- `Brewfile` is one formula and a blank line: `brew "rye"` in I and O (`I Brewfile:1@12b6674`, `O Brewfile:1@b90fe1f`),
  `brew "uv"` in A (`A Brewfile:1@40155da`).
- `.python-version` is one line: `3.9.18` in I, O and A (`:1` of each), `3.10.16` in openai-python 2.53.0
  (`P .python-version:1@5e36cd3`), whose `requires-python` is `>= 3.10` (`P pyproject.toml:22@5e36cd3`). The pin tracks the lowest
  supported minor in both cases seen; the pin for any other minor is UNCONFIRMED.
- `noxfile.py` exists only in the Rye repos (I, O, openai-python), 9 lines and identical: one session,
  `test-pydantic-v1`, that installs from `requirements-dev.lock`, then `pydantic<2`, and runs pytest with
  `--showlocals` and `--ignore=tests/functional` (`I noxfile.py:1-9@12b6674`). A has none.
- openai-python narrows the classifiers, pyright `pythonVersion` and ruff `target-version` to its floor
  (`P pyproject.toml:26-30,173,257@5e36cd3`: 3.10 to 3.14, `"3.10"`, `py310`); I, O and A write `py38` under a 3.9 floor.

## Update, 2026-11-14: paginated methods and a page_number page (task 434)

- **H, honcho-python-core** (`9be4f05`, tier A with a fetch-only config pin, ON-26) has a bannered `pagination.py`, and its
  `.stats.yml` is the four-line pre-stlc form.
- Its one scheme, `page` (`page_number`), is paired with the config at `honcho-stainless-config@d0fe5dad`. The
  `SyncPage`/`AsyncPage` fields are `total`, `items`, `page`, `size` and `pages`, in config order and each `Optional` except
  the items (`H pagination.py:13-18@9be4f05`).
- H has no `has_next_page` override. Its `next_page_info` reads `self.page`, treats `None` as 1, returns `None` once
  `self.pages` is reached, and otherwise asks for `PageInfo(params={"page": current_page + 1})` (`:27-37`). Its list methods
  POST with `body=` and `query=` both, then `method="post"` (`H resources/workspaces/peers/peers.py:154-173@9be4f05`).
- P has a `pagination.py` (`P pagination.py@5e36cd3`, Stainless-bannered, identical at 2.54.0) with four
  schemes:
  - `SyncPage`, a page with no next page and an extra `object` field;
  - `SyncCursorPage`, which reads the last item's `id` into `after`;
  - `SyncConversationCursorPage`, which reads `last_id`;
  - `SyncNextCursorPage`, which reads `next`.

  None of them is an offset, `cursor_url`, top-level-array or `continue_on_empty_items` page.
- The paginated method shape is the same in A and H: the async twin is a plain `def` that returns an `AsyncPaginator` and
  calls the sync `maybe_transform` (`A resources/models.py:220-283@40155da`; `H resources/workspaces/peers/peers.py:524,537,570-576@9be4f05`).
  A POST passes `model=` and then `method="post"` (`H peers.py:171-172`).
