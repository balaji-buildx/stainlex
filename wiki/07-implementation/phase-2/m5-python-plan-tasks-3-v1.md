---
title: M5 Python plan, tasks 3 (v1) — tasks 434–438, the writer gaps before gate 425
version: 1
status: written 2026-11-14 by ON-65
milestone: M5
---

# M5a Python plan, tasks 3 (v1)

Added 2026-11-14 by [ON-65](../../06-decisions/overnight-decisions-2026-11-13.md): the writer gaps task 417's
unwritable-shape finder listed (its report's per-fixture table). Same rules as the [plan](m5-python-plan-v1.md): cite
pinned Python evidence for every written shape; a shape with none is re-owned on F22 with a reason and listed as a
`notWritten` exception, never guessed. Each task removes its refusals from `PythonUnwritableShapeFinder` and from
`refusalsByFixture`.

### Task 434: pagination methods and schemes (L)
*Depends on:* 412, 417.
The resource writer reads `method.pagination`: list methods return `SyncPage[...]`/`AsyncPage[...]` through
`_get_api_list` (task 412's `pagination.py`). Schemes `link_page`, `offset_page`, `numbered_page`, `single_page`,
`continuing_page`: write each one a pinned Python SDK shows, refuse the rest. Fixtures: `basic`, `pagination`,
`pagination-single`. Commit: `feat(target-python): paginated methods`.

### Task 435: client-core shapes (M)
*Depends on:* 411, 417.
Server variables, non-credential client options and their defaults, resource default headers and method request
defaults (`default_request_options`, client `default_headers`, carried from task 415). Fixtures: `client-core`,
`client-quiet`. Commit: `feat(target-python): client options, server variables and request defaults`.

### Task 436: non-model responses, header params and constants (M)
*Depends on:* 410, 417.
A response that is not a declared model (primitive, array, union), a header parameter, `x-stainless-const`. Fixtures:
`auth`, `client-core`, `serialisation`. Commit: `feat(target-python): non-model responses, header params and constants`.

### Task 437: JSON Lines and switch-less streams (M)
*Depends on:* 407, 417.
A JSON Lines method (runtime `_decoders/jsonl.py` from task 407; `on_event` from 415) and a stream with no switch
param. Fixture: `streaming`. Commit: `feat(target-python): JSON Lines and always-streaming methods`.

### Task 438: form bodies and a shared auth header (S)
*Depends on:* 413, 414, 417.
`application/x-www-form-urlencoded` bodies (fixture `uploads`); two schemes writing one header (fixture
`auth-shared-header`) under per-endpoint security as TS lifted it (task 508, ON-5). Commit:
`feat(target-python): form bodies and a shared auth header`.

### Task 439: the OA citation sweep (S)
*Depends on:* 435 (which pins openai-python v2.53.0 `@5e36cd3`).
Per [ON-66](../../06-decisions/overnight-decisions-2026-11-13.md): every citation of `openai-python-2.54.0@03b3ec4`
in `packages/targets/python/src` and the wiki is re-cited at `@5e36cd3` when the lines match there. Otherwise it is
relabelled a lead, and its shape is refused or marked UNCONFIRMED. Covers tasks 413, 415, 419 and 424. Test: no
`03b3ec4` citation is offered as evidence (a spec greps the provenance constant and the Python sources). Commit:
`fix(target-python): cite the Stainless-generated openai-python, not the Castiron build`.

### Task 473: the writer-kit test-value deriver (L)
*Depends on:* 421 (ON-67).
Lift F35's language-neutral value rules out of the TS target into writer-kit, behind an `ITestValueTypeReader` port
(name proposed). The rules are bounds, lengths, `pattern`, the `byte` format, items, example validation, `oneOf`
exclusivity, D4 omission with `Test/ValueOmitted`, and the T15–T17 skips. The TS type-position, composition and
literal seams become port implementations. Test: every TS writer, e2e and conformance snapshot stays byte-identical.
Commit: `refactor(writer-kit): the test-value deriver behind a type-reader port`.

### Task 474: Python test values through the deriver (M)
*Depends on:* 473.
The Python renderer for the deriver replaces `PythonScalarValueService`'s partial port, and lifts 421's fail-safe
omissions for the rules the deriver now covers. Test: the Prism-backed pytest proof over a fixture that uses each
rule. Commit: `feat(target-python): test values through the writer-kit deriver`.
Carried from 421's re-review 1 (rulings under ON-67):
- the `objectConstraints` refusal: undeclared required names, required alternatives, `minProperties` and
  `maxProperties`, forbidden sets and composed required names;
- the T15, T16 and T17 skips: query lists of objects, no success response, and `security: [{}]`;
- format-shape checks on examples. Today a `date-time` example such as `"soon"` is taken as it is, if it passes
  the other checks;
- an optional parameter or property with no value refuses the whole method, its plain test included. A model with
  an optional self-reference therefore loses all its tests. Leave the optional holder out instead, as D4 does.
