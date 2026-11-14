---
id: F22
title: Python target, non-model responses, header parameters and constants notes
status: notes
area: target
phase: 2
depends_on: [F22, F7, F19]
stainless_keys: []
---

# Python target: non-model responses, header parameters and constants (M5 task 436)

Dated notes of task 436 ([ON-65](../06-decisions/overnight-decisions-2026-11-13.md)), kept out of
[Python](f22-python.md) to hold that page under the 400-line budget. Front matter and `stainless_keys` stay on the main
page.

**Update 2026-11-14 (task 436).** The shapes the `auth`, `client-core` and `serialisation` fixtures refused as "a response
that is not a declared model", "a header parameter" and "an x-stainless-const value". Evidence letter: H = honcho-python-core
`@9be4f05` (Stainless-generated, pinned as `test/reference/honcho-python-core-9be4f056`, its cache filled by
`pnpm reference:fetch`). openai-python 2.54.0 `@03b3ec4` is Castiron output and only a lead (ON-66).

**Written.**
- **A list response.** The method's inferred name (`responseTypeName`, such as `RecordListResponse`) is a `TypeAlias`
  in its own module `types/<snake name>.py`: `__all__`, then `RecordListResponse: TypeAlias = List[Record]`, with no
  `from __future__` line (`H types/workspace_search_response.py:1-10`). `types/__init__.py` re-exports it
  (`H types/__init__.py:11`); the method returns it and passes it as `cast_to`
  (`H resources/workspaces/workspaces.py:54,298,334`). The item is typed as a model field is.
- **A map response** (an object with no properties and additional properties): the same alias form,
  `Dict[str, object]` for a map of anything (`H types/workspaces/peer_working_representation_response.py:8`).
- **A schema-less response** (`{}`): `-> object` and `cast_to=object`, with no module
  (`H resources/workspaces/webhooks.py:108,135`).

**Still refused, re-owned on F22 (no pinned Python SDK shows them).** Each stays `Unsupported/NotYetWritten`, owner
F22 (M5):
- **Any other response that is not a declared model** (`a response that is not a declared model`): a scalar, a union, an
  inline object, a nullable or enveloped one. Only openai-python 2.54.0 shows `cast_to=str` and a union response alias,
  and it is a lead. A list of inline objects is refused as `an alias of inline objects`. lumaai-python's
  `ConceptListResponse: TypeAlias = List[str]` (`@6360134`) is a candidate for a list of scalars once lumaai is adopted as
  evidence; a list of scalars is written today through the same alias form, its item typed as a model field.
- **A header parameter** (`a header parameter`): the one pinned instance is A's `betas`, a list renamed by
  `x-stainless-param` and joined with commas (anthropic spec `@0422543`, `A resources/models.py:77-80@40155da`). No
  pinned SDK sends a scalar header parameter or renames a hyphenated header name to snake case, so the `serialisation`
  fixture's `x-trace-id` stays refused.
- **An `x-stainless-const` value** (`an x-stainless-const value`): no pinned spec of a Python SDK (anthropic, honcho,
  isaacus, lumaai, OneBusAway) marks one, so how Python fills it in is unobserved.

So `auth` is written for Python, and `client-core` and `client-quiet` keep only task 435's refusals. `serialisation` and
`serialisation-repeat-dots` stay refused on the header parameter and the constant. These rows move to gate 425 as
`notWritten` exceptions with the reasons above ([plan, tasks 2](../07-implementation/phase-2/m5-python-plan-tasks-2-v1.md),
task 425).

Specs: `model-file.service.spec.ts`, `resource-file.service.spec.ts`, the finder spec's `refusalsByFixture`, and
`python-responses.process.spec.ts` (on the wire, both Pydantic majors).
