---
id: F22
title: Python target, conformance gate notes
status: notes
area: target
phase: 2
depends_on: [F22, F20]
stainless_keys: []
---

# Python target: the conformance gate (M5a task 425)

Dated notes of gate task 425 (`f22-acceptance-1`, leg 1), kept out of [Python](f22-python.md) to hold that page
under the 400-line budget. Front matter and `stainless_keys` stay on the main page. Evidence letters: O = OneBusAway
python-sdk `@b90fe1f`, I = isaacus-python `@12b6674`, L = lithic-python `@a345491`, A = anthropic-sdk-python
`@40155da`, P = openai-python 2.53.0 `@5e36cd3`.

**Update 2026-11-15 (task 425).** `stainlex conformance --target python` runs green on CPython 3.14.3 with
Pydantic v2, offline, on both clients (`test/e2e/m5-python-conformance.e2e.spec.ts`).

- **Fixture split (dated ruling of 2026-11-14).** One refused shape refuses a whole fixture, so eight fixtures gained
  a sibling without the refused shapes: `client-core-static`, `client-quiet-static` (no server variable, no option
  default, no `acme_version`), `pagination-cursor` (the three cursor schemes), `serialisation-plain` and
  `serialisation-plain-repeat-dots` (no constant, sent default or header parameter), `streaming-jsonl` (the JSON
  Lines method only), `uploads-files` and `uploads-files-repeat` (no form body). The scenarios that need none of
  the refused shapes moved to the sibling, each keeping its id, routes and expectations.
- **Direction.** The ruling moves the refused-shape scenarios out. The split goes the other way: the original
  fixtures stay byte-identical, because `go.writer.spec.ts` and several Python specs read `client-core` and
  `pagination` directly. The TypeScript conformance e2e and the Go loader specs are unchanged and pass.
- **Re-owned, `notWritten` (ON-65).** 20 scenarios stay on a refused fixture, each with its F22 reason: 2 on
  `client-core`, 1 on `auth-shared-header`, 6 on `pagination`, 3 on `serialisation`, 1 on `streaming-default`, 5 on
  `streaming-handlers` and 2 on `uploads`. With the 11 webhook and 4 WebSocket scenarios, `notWritten` is 35.
- **A new refusal: a sent default.** The writer ignored `x-stainless-useDefault` without a diagnostic (P1). No
  read of O, I, L, A or P cites a sent default either way, so the Python shape is UNCONFIRMED, and a parameter
  with one is now refused, "a default sent by x-stainless-useDefault, which no pinned Python SDK shows", as task
  436 refused the constant. The refusal holds only for a usable default (`isDefaultSent` and a non-null
  `defaultValue`), the predicate the TypeScript writer sends a default on; a flag with no usable default is written
  as a plain parameter (fix round 1). By the controller's ruling `f19-acceptance-3-b` is re-owned under ON-65,
  UNCONFIRMED.
- **`f16-acceptance-4`, sync.** `notApplicable` for `sync` only (`runVariant`, task 401's field, already in
  place), `O _base_client.py:1026-1039`.
- **Driver.** The name map gives `environment` to a client with two or more environments (`L _client.py:140@a345491`)
  and `idempotency_key` to a client with an idempotency header. A `max_retries` request option runs the call on
  `client.with_options(...)` (`O README.md:167`, `O _client.py:437`). A file argument of a `FileContent` body is
  passed as its content alone (`O _types.py:60-77`). Before the first call the driver computes the client's
  platform headers once (`O _base_client.py:711,2058-2059`): `platform.system()` takes about 190 ms on Windows, which
  otherwise fell inside the 100 ms `abortAfterMs` window of `f16-acceptance-4`.
- **Divergences, both Python editions** (on the [F20](f20-target-contract.md) table):
  - `f16-acceptance-2` and `f16-message-forms`: the status message is `Error code: <status> - <body>`, the body
    text, or `Error code: <status>` (`O _base_client.py:413-422`, I and L the same, `P _base_client.py:428-437`). Only
    the message diverges: the runtime's `APIStatusError` carries `request_id` from the `x-request-id` header, as P's
    does (`P _exceptions.py:98,104@5e36cd3`, fix round 1), so `f16-acceptance-2` keeps its request ID.
  - `f18-acceptance-5-a`: `x-stainless-lang` is `python` (`O _base_client.py:2061`).
  - `f12-acceptance-6`: the read timeout is sent as `x-stainless-read-timeout` on every call, the call's own, else
    the client's `60` (`O _base_client.py:452-457`, `_constants.py:9`).
  - `f19-query-null-omitted`: a `None` query value sends no pair (`O _qs.py:115-127`, I, L and A the same).
  - `f15-null-in-form`: a `None` form field sends no part (`O _base_client.py:531,585-591`).
  - `f15-acceptance-4`: the form fields come before the files (`O _base_client.py:518-531`; httpx 0.28.1
    `_multipart.py:244-256`).
- **Counts, per variant.** `sync`: 70 pass, 11 divergence, 5 notApplicable, 35 notWritten, 0 fail. `async`: 71
  pass, 11 divergence, 4 notApplicable, 35 notWritten, 0 fail. `exceptedRows` is `webhooks`.
- **The floor (controller ruling).** The gate's `pass + divergence ≥ 101` assumed 15 `notWritten`. ON-65 raises
  that by the 20 listed rows, and the scenario set is fixed, so the controller reads the floor as every written
  scenario covered: `121 − 35 − 5 = 81` on `sync` and `121 − 35 − 4 = 82` on `async`. The e2e asserts those counts
  exactly, with 121 results per variant.

**Update 2026-11-15 (task 426, `f22-acceptance-1 (matrix)`).** `pnpm check:matrix` runs the conformance gate
(`test/e2e/m5-python-conformance.e2e.spec.ts`) on each Python leg, offline. The leg reaches the conformance driver's
prepare commands in `STAINLEX_PYTHON_VERSION` and `STAINLEX_PYDANTIC_MAJOR` (proposed names), which core reads; the
driver creates the venv on that Python and installs `./sdk` with `pydantic<2` or `pydantic>=2` from the wheelhouse,
whose cp39 and cp314 wheels hold both majors. The SDK accepts both (`pydantic>=1.9.0, <3`, `O pyproject.toml:13`).
Pydantic v1 on 3.14 is skipped, as before (task 327).

| Leg | pass (sync / async) | divergence | notApplicable | notWritten | fail | minutes |
|---|---|---|---|---|---|---|
| CPython 3.14.3 × Pydantic 2.12.5 | 70 / 71 | 11 / 11 | 5 / 4 | 35 / 35 | 0 | 3.5 |
| CPython 3.9.25 × Pydantic 2.12.5 | 70 / 71 | 11 / 11 | 5 / 4 | 35 / 35 | 0 | 2.7 |
| CPython 3.9.25 × Pydantic 1.10.26 | 70 / 71 | 11 / 11 | 5 / 4 | 35 / 35 | 0 | 1.9 |
| CPython 3.14 × Pydantic v1 | skipped: Pydantic v1 does not support 3.14 | | | | | |

- **The same exception list on every leg.** The ids of every result that is not `pass` (its divergences,
  `notApplicable` and `notWritten` rows) are the same on all three legs as on gate 425, and `exceptedRows` is
  `webhooks`. Minutes are one `stainlex conformance --target python --isolated` run each, on a shared machine.
- **A load-sensitive scenario.** In the full `pnpm check:matrix` run of 2026-11-15, the 3.14 × v2 leg failed
  `f16-acceptance-4` on `async` once ("expected 1 requests, recorded 0"): the 100 ms abort fired before the first
  request reached the server, whose first byte took 22 to 106 ms on the loaded machine. Five lone runs gave 4 pass
  and 1 fail, and the leg's rerun passed. No exception was added. Fix round 1 widens the scenario's abort to 1000 ms ([F16](f16-errors.md), dated note).
- **Each leg runs what it names.** A fixture venv built on each leg reports `3.9.25 1.10.26`, `3.9.25 2.12.5` and
  `3.14.3 2.12.5` (`sys.version`, `pydantic.VERSION`).
- **3.9: the timeout annotation test.** The runtime's `tests/test_timeout_annotations.py` evaluated each `timeout`
  annotation with `get_type_hints`, and 3.9 cannot evaluate `float | httpx.Timeout | None | NotGiven`. O writes that
  spelling under `from __future__ import annotations` (`O _client.py:123`, `resources/agencies_with_coverage.py:50`)
  and declares `>= 3.9`, because nothing evaluates a signature's annotations at run time; its model files, which
  Pydantic evaluates, use `Optional[...]` (`O types/agency_retrieve_response.py:23`). O's own signature test reads
  `inspect.signature` without evaluating (`O tests/test_client.py:235-239`). The test now reads the annotation as
  written and looks each member up on its own, so it passes on 3.9 and 3.14 with the same four members; the written
  signatures do not change. `STAINLEX_PYTHON_VERSION=3.9` runs the target-python process specs on 3.9.
