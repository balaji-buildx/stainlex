---
id: F22
title: Python target, client options, default headers and request defaults notes
status: notes
area: target
phase: 2
depends_on: [F22, F10, F12]
stainless_keys: []
---

# Python target: client options, default headers and request defaults (M5 task 435)

Dated notes of task 435 ([ON-65](../06-decisions/overnight-decisions-2026-11-13.md)), kept out of
[Python](f22-python.md) to hold that page under the 400-line budget. Front matter and `stainless_keys` stay on the main
page.

**Update 2026-11-14 (task 435).** The client-core shapes the `client-core` and `client-quiet` fixtures refused. Evidence
letters: A = anthropic-sdk-python `@40155da`, P = openai-python v2.53.0 `@5e36cd3` (pinned as
`test/reference/openai-python-2.53.0` by this task, ON-66; its two cited files differ from 2.54.0 `@03b3ec4` only in
line 1, the Castiron banner, so 2.54.0 is a lead only), I = isaacus-python `@12b6674`.

**Written.**
- **An option of no security scheme.** It is written like a credential (task 414): the attribute, the keyword argument,
  the read from its `read_env` variable, the constructor docstring line and `copy` (`P _client.py:113-114,134-135,
  164-165,235-241,661-662`). P's own `provider_runtime` condition is P's code and is not written. A required one
  raises the credential's "must be set" error; no pinned SDK has a required option of no scheme (UNCONFIRMED).
- **`send_in_header`.** An option of no scheme is sent in its header from `default_headers`, an optional one only while
  set: `"H": self.x if self.x is not None else Omit()` (`P _client.py:537-544`). A required one writes `self.x`
  (UNCONFIRMED).
- **`client_settings.default_headers`.** Each entry is a fixed value in `default_headers` after `X-Stainless-Async`
  (`A _client.py:176-182`, whose `anthropic-version` is the one pinned instance; that it comes from this key is
  UNCONFIRMED). The entries come before the option headers; no pinned SDK has both, so the order is UNCONFIRMED. Under
  `omit_stainless_headers` both stay and only `X-Stainless-Async` goes.
- **A resource's `default_request_options.headers`.** Each method of the resource writes
  `extra_headers = {"X-Cards": "1", **(extra_headers or {})}` before its call, after the path guards and after its own
  `Accept` line, so the method's and the caller's headers win (`P resources/beta/assistants.py:158,213`; the chain
  after an `Accept` line is `A resources/beta/files.py:215-226`). After an upload's `Content-Type` line the placement
  is UNCONFIRMED: A's uploads in a resource with a default header write it before the body copy
  (`A resources/beta/files.py:322` then `:325,329`), an order its mutating `extra_headers["Content-Type"] = ...` form
  forces; the merge form written here sends the same headers for distinct names. A streaming method writes it in its
  implementation. Several headers share one line (UNCONFIRMED). A webhooks resource's headers are accepted and never
  sent, as its unwrap method sends no request.
- **A method's `default_request_options.timeout`.** In seconds, taken only while neither the call nor the client sets
  a timeout: `if not is_given(timeout) and self._client.timeout == DEFAULT_TIMEOUT: timeout = 2`
  (`A resources/completions.py:387-388`, imports `:13,17`). **Divergence from [F12](f12-retries-timeouts-idempotency.md)
  contract 2:** a client constructed (or copied) with its own timeout keeps it over the method's, where the contract has
  the method win. The pinned shape is kept verbatim rather than adjusted. Scenario `f12-acceptance-6` builds its client
  with the default timeout, so it is not affected. The divergence is on the [F20](f20-target-contract.md) table and
  on F12 contract 2. Its placement after the path guards and any `Accept` or upload line is UNCONFIRMED (A's one
  plain instance has neither), and a fractional second is written as a decimal (UNCONFIRMED).

**Still refused, re-owned on F22 (no pinned Python SDK shows them).** Each stays `Unsupported/NotYetWritten`, owner
F22 (M5):
- **Server variables** (`the client: server variables`, and an option's `a server variable`): no pinned environment URL
  has a `{var}` (python-output-observed part 3, topic 1). A's `lib/bedrock` region URL is hand-written, not evidence.
- **An option's default value** (`a default value`): no pinned generated client falls back to a literal for an option.
- **A credential also sent beside its scheme** (`sent beside its scheme`; *update 2026-11-22, task 478:* a
  `send_as_query_param` that repeats its API key scheme's own query parameter is the scheme's placement and is written,
  sent once, `O _client.py:378-386@b90fe1f`, [surface notes](f22-python-surface.md)), and an option sent as a query, body or path
  parameter (`sent outside a header`): no pinned SDK sends an option anywhere but a header.
- **A method's `max_retries` request default** (`a max_retries request default`): no pinned method sets one, and
  `make_request_options` takes no `max_retries`.

So `client-core` and `client-quiet` stay refused for Python on the server variable and the two default values; task 436
writes the `cards.list` response ([F22 responses](f22-python-responses.md)). The `notWritten` rows for these reasons move explicitly to gate 425 (controller
ruling on task 435's fix round): a dated note on 425 lets it split a shared fixture along shape lines, which decides
the final rows ([plan, tasks 2](../07-implementation/phase-2/m5-python-plan-tasks-2-v1.md), task 425).

Specs: `client-headers.service.spec.ts`, `resource-file.service.spec.ts`, the finder spec's `refusalsByFixture`, and
`python-client-core.process.spec.ts` (on the wire, both Pydantic majors).
