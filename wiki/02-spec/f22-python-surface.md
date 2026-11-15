---
id: F22
title: Python target, the structural checklist (F22 acceptance 2) notes
status: notes
area: target
phase: 2
depends_on: [F22]
stainless_keys: []
---

# Python target: the structural checklist (M5 task 428)

Dated notes of task 428, kept out of [Python](f22-python.md) to hold that page under the 400-line budget. Front matter
and `stainless_keys` stay on the main page.

**Update 2026-11-15 (task 428).** F22 acceptance 2, retargeted from lithic-python (unpinned) to the pinned fixtures
([M5 design](../07-implementation/phase-2/m5-design-v1.md) §4). Evidence letters as in the
[observed output](../03-stainless-reference/python-output-observed-v1.md): A = anthropic-sdk-python v0.90.0 `@40155da`,
I = isaacus-python v0.16.0 `@12b6674`, O = OneBusAway python-sdk v1.31.0 `@b90fe1f`. The spec is
`packages/targets/python/src/services/python-surface.acceptance.spec.ts`. Every cited line is read from the pinned cache
(`pnpm reference:fetch`) and checked to say what the citation says before the output is compared with it.

## What is built

| SDK | Config | Written? |
|---|---|---|
| A | the pinned spec `04225437…`, the derived config `test/parity/anthropic-0.85.0/stainless.yml`, and `targets.python: { package_name: anthropic }` (as task 427 builds it) | No: 18 refusals, and every resource is refused |
| I | `test/fixtures/config/real/isaacus-dev-openapi`, the pinned spec `7055efce` | Only after the reduction below |
| O | `test/fixtures/config/real/OneBusAway-sdk-config`, the pinned spec `c42d3d0a` | No: 32 refusals, and every resource is refused |

One refused shape stops the whole write. An SDK with no method is not built either (`NoHTTPMethodFound`), so A and O
have no reduction that writes anything. The refusals of each full config are an exact ledger in
`test/fixtures/target-python/surface/refusals.json`. When a refusal is lifted, the spec fails until the ledger is
updated.

**The I reduction.** The I reduction drops the three resources with sub-resources: `classifications`, `extractions` and
`ilgs`. It also drops `enrichments`, whose response imports `Document` from the `ilgs.v1` types
(`I types/enrichment_response.py:6`). With `ilgs` gone, stainlex writes those types as nested classes of
`EnrichmentResponse`, which no comparison could fairly pass. The spec and every other config key stay as they are. What
remains, `embeddings` and `rerankings`, is written with no refusal. The pinned modules the reduction removes are listed
one by one in the spec, not filtered by prefix, and each is checked to exist in I.

## Result per item

| Item | A | I (reduced) | O |
|---|---|---|---|
| `src/<pkg>/` module names | not written | pass: I's `.py` modules, less the 33 listed modules of the dropped resources, plus `_utils/_path.py`, which A and O carry and I's older vintage lacks (topic 1) | not written |
| `Client`, `AsyncClient` and the named client | not written | pass (`I _client.py:44,242,588,590`) | not written |
| `<PREFIX>_API_KEY` | not written | pass (`I _client.py:76,274`) | not written |
| Exception class names (topic 9) | not written | pass: the same 14 classes as `I _exceptions.py` | not written |
| Auto-paging iteration | not written: `models.list` (`A resources/models.py:102`) is refused | not exercised: I has no paginated method and no `pagination.py`, and neither does stainlex (topic 8) | not exercised: every O method is `paginated: false` |
| `.with_raw_response` / `.with_streaming_response` | not written | pass, on the client and on both resources (`I _client.py:130-332`, `resources/embeddings.py`, `resources/rerankings.py`) | not written |
| `with_options` | not written | pass (`I _client.py:206,404`) | not written |
| `extra_headers`, `extra_query`, `extra_body` and `timeout` | not written | pass, on every written method, as often as in I (`I resources/embeddings.py:57-60`) | not written |

For A and O, the spec still checks the pinned lines it would compare against: `A _client.py:53,93,143,251,657`,
`O _client.py:114,146,353,437,1590`, `A resources/models.py:98-101` and `O resources/agency.py:49-52`.

## The refusals and their reasons

Each refusal is a writer gap that pinned evidence covers. None of them is re-owned, so each one needs a writer task of
its own, the same treatment ON-65 gave to the gaps task 417 found.

| Reason the writer gives | Met in | F22 reason and pinned evidence |
|---|---|---|
| `sub-resources` | A (`messages`, `beta`), I (3) | Not yet written: a nested `resources/<name>/` package (`I resources/classifications/universal.py:27`) |
| `a model declared by a sub-resource` | A (2), I (17) | Not yet written: a nested `types/<name>/` package (`I types/classifications/universal/universal_classification_response.py:77`) |
| `a name that is no snake_case Python identifier` | O (27 parameters, the `trip-details` resource) | Not yet written: the snake_case rename of a camelCase name. A path parameter is renamed (`O resources/agency.py:45`), and a query parameter keeps its wire name in the query (`O resources/stops_for_location.py:48,94`) |
| `a response that is not a declared model` | O (3) | Not yet written: a generated response model (`O resources/current_time.py:51,58`) |
| `sent beside its scheme` | O (`api_key`) | Not yet written: a key that the query scheme and `send_as_query_param` both name. O sends it once, through `default_query` (`O _client.py:381-386`). The TypeScript writer already treats a transport that repeats its scheme as lossless |
| `sent by the client` | A (4 methods, `anthropic-version`) | Not yet written: leaving out a header parameter that the client already sends by default (`A resources/models.py:89-101`, `A _client.py:180`). A's `anthropic-beta` (`betas`) stays a header-parameter refusal ([responses notes](f22-python-responses.md)) |
| `naming overrides` | A (7) | Not yet written: a model the config renames (`A types/__init__.py:121,143`) |
| `an alias of inline objects` | A (`ContentBlock`) | Not yet written (`A types/content_block.py:22`) |
| `a list param of union items` | A (`ContentBlockSource`) | Not yet written (`A types/content_block_source_param.py:13`) |
| `an object with no properties, or with properties and a map` | A (`Tool`) | Not yet written: a typed-or-map params alias (`A types/tool_param.py:15-30`) |

**Not on the checklist: nested class names.** I names a nested model by its own name (`Embedding`, `Usage`;
`I types/embedding_response.py:10,21`). stainlex concatenates the path (`EmbeddingResponseEmbedding`), following the newer
O vintage that the observed output records (topic 5, file naming). This is a vintage difference, and output parity (M7a)
owns it.

The finder reports the first refusal of each method and does not look inside a refused resource. Lifting one refusal
can therefore show the next one.

**Open (task 432 and the controller).** Only I is written, so the retargeted acceptance 2 is met on one SDK of three.
Auto-paging is not exercised on any pinned SDK: the only pinned paginated Python method, A's `models.list`, stays
refused until both `sent by the client` and the header-parameter refusal are lifted.
