---
id: F22
title: Python target, webhooks and WebSockets notes
status: notes
area: target
phase: 2
depends_on: [F22]
stainless_keys: []
---

# Python target: webhooks and WebSockets (M5 task 416)

Dated notes moved out of [Python target](f22-python.md) to keep that page under the 400-line budget, as the F21 status
notes were. Front matter and `stainless_keys` stay on the main page. Evidence letters: L = lithic-python v0.130.0
(`a345491`), P = openai-python (`5e36cd3`); cites are `key path:line@sha7`, from
[Python output observed, part 3](../03-stainless-reference/python-output-observed-v1-3.md).

## Update 2026-11-14 (task 416): webhooks written, WebSockets refused

**The ruling.** [ON-49](../06-decisions/overnight-decisions-2026-11-11.md) makes task 416 follow L, not P:
`standardwebhooks` behind the extra, no `tolerance`, an untyped `unwrap`, and `parse`/`parse_unsafe`. This supersedes the
2026-11-13 controller note on [F22](f22-python.md). ON-49's dated correction says an unset extra name is an
`Unsupported/NotYetWritten` refusal, not `Config/NotYetHonoured`: a target writer's only refusal channel is the
`Unsupported/NotYetWritten` shape (`ITargetInspection`), and the conformance `notWritten` exceptions need that code.

**Written** (a resource with one verified, base64-keyed `webhook_unwrap` method and no HTTP methods):
- **The resource**, `resources/<name>.py`, sync and async classes with plain `def` methods (`L resources/webhooks.py:22,88@a345491`):
  - the config's method name, untyped: it verifies, then returns `json.loads` of the payload (`:23-32`);
  - `verify_signature`: a lazy `from standardwebhooks import Webhook`; a missing package raises the package's base error
    naming the extra (`:34-59`); no `tolerance` argument;
  - `parse` verifies and builds the event union with `construct_type`; `parse_unsafe` builds it without verifying
    (`:61-85`).
- **The client:** a cached `webhooks` property that imports its class in its body, and a `TYPE_CHECKING` import
  (`L _client.py:84,430-433@a345491`); the key as an optional `str | None` option read from its environment variable
  when not given, and kept by `copy` as `x or self.x` (`L _client.py:138,181-183,467,503@a345491`). The option is named
  by `webhook_key_opt`; the raw and streaming wrapper classes list no `webhooks`, as in L.
- **The package files:** the extra under `standardwebhooks_extra_name`, `standardwebhooks >= 1.0.1, < 2`
  (`L pyproject.toml:45@a345491`), and, in the Rye form, `standardwebhooks` last among the dev dependencies
  (`L pyproject.toml:63@a345491`).
- **The events:** `types/parsed_webhook_event.py` with `ParsedWebhookEvent: TypeAlias = Union[...]`
  (`L types/parsed_webhook_event.py:435@a345491`), and one class module per object event, named after the variant. The
  union is `Annotated[Union[...], PropertyInfo(discriminator=...)]` when the method sets `discriminator`, the general
  union writer's form (`P`, [part 2](../03-stainless-reference/python-output-observed-v1-2.md) §15.2); L's is plain.
- **The strings** follow L with the option name and the client's name substituted: both docstrings and the missing-secret
  `ValueError` (`L resources/webhooks.py:30,41,51@a345491`). The base-error text names `<project>[<extra>]`.

**Refused**, owner "phase 3, re-check on new evidence", as `Unsupported/NotYetWritten`:
- an unset `targets.python.options.standardwebhooks_extra_name`, because the default extra name is UNCONFIRMED;
- a second webhook-unwrap method on the resource, an unverified method (no key), and a `utf-8` key: L shows none;
- a webhook method beside HTTP methods, and a second webhooks resource (the event module has one name);
- an event that is neither an object nor a declared model;
- **every WebSocket method.** The one instance, P's Realtime file, is vendor-specific in its URL, headers and event
  helpers, and the generic form is UNCONFIRMED (part 3 §3). `websockets_extra_name` therefore writes nothing yet.

**Conformance.** Python holds `notWritten` exceptions on the 11 `webhooks/*` scenarios and on `f14-acceptance-5`,
`f14-websocket-exchange`, `f14-websocket-no-reconnect-1000` and `f14-websocket-header-key`. Their fixtures set no extra
name, or have a WebSocket method, so they stay refused and the loader's isolation audit holds.

**UNCONFIRMED choices** (recorded, not Stainless behaviour):
- whether `verify_signature`, `parse` and `parse_unsafe` are fixed output or come from method config (part 3 §7.2);
- the class names: L writes `Webhooks` and `AsyncWebhooks`, while the other observed SDKs add a `Resource` suffix, so the
  writer's one resource naming is used;
- the union module's name, and the event modules' names (L names them `<event>_webhook_event`, for example
  `CardCreatedWebhookEvent`; stainlex uses the spec's variant name);
- whether `resources/__init__.py` exports the webhooks classes and whether `types/__init__.py` re-exports
  `ParsedWebhookEvent`: the pin holds neither file. The output exports the event union from `types/` and nothing from
  `resources/`;
- `APIWebhookValidationError` (`L _exceptions.py:57@a345491`, exported at `L __init__.py:38,62`) is declared but never
  raised in the files read, so it is not written;
- the uv form's dev dependency list, which has no webhook instance.

**Tests.** The generated code is run under pytest (Pydantic v1 and v2) against a stand-in for `standardwebhooks`, which
the offline wheelhouse does not hold. The real-signature tests (real `whsec_` keys, a real timestamp window, the library's
own failure type) are skipped until the package is seeded. **Owner: task 404's seed list** (`pnpm seed:python`, run
online by the user): it needs `standardwebhooks >= 1.0.1, < 2` and its transitive wheels, each with the hash the seed
file requires, which cannot be computed offline. The tests need no change once the seed is present.

**Not yet.** The Python language profile still lists no webhook method, so `api.md` and the README omit
`client.webhooks.*` (`L api.md:642-649@a345491`): task 422's, with the profile.
