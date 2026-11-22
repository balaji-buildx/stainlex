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
| A | the pinned spec `04225437…`, the derived config `test/parity/anthropic-0.85.0/stainless.yml`, and `targets.python: { package_name: anthropic }` (as task 427 builds it) | No: 18 refusals (task 475 lifted the four sub-resource rows, and four rows they hid now show) |
| I | `test/fixtures/config/real/isaacus-dev-openapi`, the pinned spec `7055efce` | Yes, the whole config, since task 475 |
| O | `test/fixtures/config/real/OneBusAway-sdk-config`, the pinned spec `c42d3d0a` | No: 29 refusals (32 before task 476), the client and every resource but the two `report_problem_with_*` ones |

One refused shape stops the whole write. An SDK with no method is not built either (`NoHTTPMethodFound`), so A and O
have no reduction that writes anything. The refusals of each full config are an exact ledger in
`test/fixtures/target-python/surface/refusals.json`. When a refusal is lifted, the spec fails until the ledger is
updated.

**The I reduction (task 428, retired by task 475).** Task 428 dropped the three resources with sub-resources,
`classifications`, `extractions` and `ilgs`, and `enrichments`, whose response imports `Document` from the `ilgs.v1`
types (`I types/enrichment_response.py:6`). Task 475 writes sub-resources, so the whole config is written and nothing is
dropped; the fixture keeps the field, empty.

## Result per item

| Item | A | I (whole, task 475) | O |
|---|---|---|---|
| `src/<pkg>/` module names | not written | pass: I's `.py` modules, the two naming gaps below under stainlex's names, plus `_utils/_path.py`, which A and O carry and I's older vintage lacks (topic 1) | not written |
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
| `a response that is not a declared model` | O (26) | Not yet written: a generated response model (`O resources/current_time.py:51,58`) |
| `a string of the date format` | O (`schedule_for_stop`, `schedule_for_route`) | Not yet written: a date param sent in ISO 8601 (`O types/schedule_for_stop_retrieve_params.py:15`, `resources/schedule_for_stop.py:51`). Found by task 476; task 477 owns it (ruling 2026-11-15) |
| `sent beside its scheme` | O (`api_key`) | Not yet written: a key that the query scheme and `send_as_query_param` both name. O sends it once, through `default_query` (`O _client.py:381-386`). The TypeScript writer already treats a transport that repeats its scheme as lossless |
| `sent by the client` | A (6 methods, `anthropic-version`, `messages.batches`' two since task 475) | Not yet written: leaving out a header parameter that the client already sends by default (`A resources/models.py:89-101`, `A _client.py:180`). A's `anthropic-beta` (`betas`) stays a header-parameter refusal ([responses notes](f22-python-responses.md)) |
| `a header parameter` | A (`beta.files.upload`, `beta.files.download`, `anthropic-beta`, shown since task 475) | Re-owned by task 436: the one pinned instance, A's `betas`, is a list renamed by `x-stainless-param` ([responses notes](f22-python-responses.md); `A resources/models.py:77-80`) |
| `naming overrides` | A (7) | Lifted by task 479 (see [Model naming overrides](#model-naming-overrides-task-479-2026-11-22)). A's seven models carry only `go` `model_name` entries, which Python carries and ignores; a `python` `type_name` is honoured, any other `python` category is still refused |
| `an alias of inline objects` | A (`ContentBlock`) | Not yet written (`A types/content_block.py:22`) |
| `a list param of union items` | A (`ContentBlockSource`) | Not yet written (`A types/content_block_source_param.py:13`) |
| `an object with no properties, or with properties and a map` | A (`Tool`) | Not yet written: a typed-or-map params alias (`A types/tool_param.py:15-30`) |

**Not on the checklist: nested class names.** I names a nested model by its own name (`Embedding`, `Usage`;
`I types/embedding_response.py:10,21`). stainlex concatenates the path (`EmbeddingResponseEmbedding`), following the newer
O vintage that the observed output records (topic 5, file naming). This is a vintage difference, and output parity (M7a)
owns it.

The finder reports the first refusal of each method and does not look inside a refused resource. Lifting one refusal
can therefore show the next one.

**Update 2026-11-15 (task 476).** `a name that is no snake_case Python identifier` is lifted for O. A camelCase path or
query parameter takes its snake_case Python name (`toPythonName`): a path parameter is renamed in the signature, its
guard and the path template (`O resources/agency.py:45,66-67,69`); a query parameter is passed under its Python name,
and its params field keeps the wire name as a `PropertyInfo` alias (`O resources/stops_for_location.py:48,94`,
`types/stops_for_location_list_params.py:16`). The `trip-details` resource is `resources/trip_details.py`,
`TripDetailsResource` and `client.trip_details` (`O resources/trip_details.py:24,195`, `_client.py:299,971`). The
spec is `packages/targets/python/src/services/python-wire-names.spec.ts`, which compares the cited lines. Lifting it
showed 23 more `a response that is not a declared model` rows (every O response is an inline object, task 477) and two
`a string of the date format` rows. The reason still refuses what no pinned SDK shows renamed (UNCONFIRMED): a keyword
argument, a camelCase body field, a client option or a method; two parameters of one Python name are refused too.

**Fix round 2026-11-16 (tasks 475 and 476 combined, ruling ON-70).**
- `IWrittenResource.names` stays the config names, as the port contract and the TypeScript writer have it: the finder's
  config key path, the conformance `neutral` name, the `types/` package and the parent-name rule read them, and `api.md`
  lists a resource's models by them, so a hyphenated resource that declares models keeps them in `api.md`. Only the
  client properties (`propertyPath`), the module path and the file path are cased, one segment at a time, and every
  segment of a `types/` package with them. A hyphenated sub-resource is cased by the same rule as O's top-level
  `trip-details`; no pinned SDK shows a hyphenated sub-resource, so that extension is UNCONFIRMED. The wrapper classes,
  the sub-resource properties, the package `__init__.py` and the test paths take the cased last segment. The spec is
  `python-hyphenated-resources.process.spec.ts`.
- A webhooks resource whose name is no snake_case identifier is refused (`a webhooks resource name that is no snake_case
  Python identifier, which no pinned SDK shows renamed`), with the other webhook shapes (owner phase 3), instead of
  being cased: the one pinned webhooks resource, L's `webhooks`, is already snake_case (`L resources/webhooks.py@a345491`).
- Two resources of one Python name under one parent (`trip-details` beside `trip_details`, or a webhooks resource beside
  an HTTP one) would share a module, a file and a client property, so the later one is refused, naming the other
  (`the Python name trip_details of resource trip-details`). No pinned SDK shows how Stainless tells them apart.

**Fix round 2 (2026-11-16).**
- A parameter's Python name is given in one place, `PythonLayoutService.listWrittenParameters` (a path or query
  parameter cased, a body field as it is); the method, its refusals, the generated tests and the conformance driver
  read it. A spec compares the argument names of every written O method (28) with the pinned signatures; the two
  date-format resources (task 477) are left out. The pinned keyword order differs from the spec's order (O lists
  them alphabetically within each group), which the spec does not compare: an ordering gap with no owner yet.
- A declared model's `isStandaloneApi` is read in one place, `ModelDeclarationService`, for a config entry and for
  `x-stainless-model` alike.
- Newly refused, no pinned SDK showing either: a top-level resource whose client property a client member already
  names (`the name of the client member with_options`; the members of the runtime's `BaseClient`,
  `SyncAPIClient` and `AsyncAPIClient` in `runtime/src/_base_client.py`, the client's `copy`, `with_options`,
  `with_raw_response` and `with_streaming_response`, and the client's options), and a method named like one of its
  resource's sub-resources (`a method named like one of its sub-resources, which no pinned Python SDK shows`).
- A webhooks resource takes its own scope rules (`webhookResourceScopeRules`), so a keyword name gives one shape.

**Fix round 3 (2026-11-21).** One Python identifier-clash check (`toNameClashRefusal`,
`constants/unwritable-shape-rules.constant.ts`) runs on every name the writer emits at every resource level: each
resource's property name (top-level, sub-resource, webhooks), each method's name and each parameter's name. Newly
refused, no pinned SDK showing any of them renamed:
- a name the class it lands on already has as a member (`the name of the resource class member with_raw_response`):
  every resource class has `with_raw_response` and `with_streaming_response` (`O resources/agency.py:24-41@b90fe1f`),
  which would silently replace a sub-resource's property or a method of that name;
- a leading underscore on a resource or method name (`a leading underscore, which the client's private members take`,
  or the resource class's): the resource base's `_client`, `_get`, `_post`, `_patch`, `_put`, `_delete`,
  `_get_api_list` and `_sleep` (`runtime/templates/_resource.py:12-41`), a wrapper class's `_<resource>`, and the
  client's private attributes (`runtime/src/_base_client.py:321-356` and its private methods, the written
  `_environment`, `_select_security` and each scheme's `_<scheme>_auth`, which no fixed list holds) all take one;
- a resource or parameter whose Python name is `self` (`the name self, which a generated method's first parameter
  already has`): a resource's name is its wrapper classes' `__init__` parameter, so `self` would write
  `def __init__(self, self: ...)`, which does not parse; a cased `Self` is refused the same way.
- a model, params twin, method params module or response alias whose module is named like a `types/` package beside
  it (`a module named like the types package beside it, which no pinned Python SDK shows`), such as `types/beta.py`
  beside a sub-resource's `types/beta/`, which shadows the module so `types/__init__.py` fails at import. None of A,
  I, O, L or P has a module beside a package of its name in its whole `types/` tree at its pin, so it is refused rather
  than laid out another way. Only a package a module is written in counts.

The client's resource properties and their wrapper properties name a resource by its last Python segment and import it
from its per-segment package path, and `api.md`'s positional arguments read `listWrittenParameters`.

**Update, 2026-11-22 (task 476-S).** The same check refuses a name that would shadow an identifier a generated body
calls, so the body would call the parameter. No pinned SDK shows either renamed (UNCONFIRMED), so both are refused:
- a method, resource or parameter named like a name the generated module binds (`the name maybe_transform, which the
  generated code already binds for an imported helper or local`): the names are read from `pythonImports`
  (`constants/body-bound-names.constant.ts`), every runtime name written as a snake_case identifier plus `cast` and
  `overload`, and the multipart local `extracted_files`, so they follow the writer's imports (`maybe_transform`,
  `make_request_options`, `path_template`, `to_raw_response_wrapper` and its siblings; `O resources/agency.py:11-21@b90fe1f`).
  A parameter shadows the helper its body calls; a resource is a wrapper `__init__` parameter; a method is a class
  attribute that the class body's eagerly evaluated names resolve to, even under `from __future__ import annotations`:
  the defaults `not_given` and `omit` and the decorators `cached_property`, `required_args` and `overload`. A method
  named like another helper would be harmless but is refused with them (over-inclusive, the safe side);
- a parameter named like its method's own params module (`the name card_create_params, which the generated method
  body already uses for its params module`), which the body reads as `card_create_params.CardCreateParams`.
`httpx`, bound by `import httpx` but read only in a signature's lazy annotation, is not refused.

**Open (task 432 and the controller).** Only I is written, so the retargeted acceptance 2 is met on one SDK of three.
Auto-paging is not exercised on any pinned SDK: the only pinned paginated Python method, A's `models.list`, stays
refused until both `sent by the client` and the header-parameter refusal are lifted.

## Sub-resources and the models they declare (task 475, 2026-11-15)

Task 475 lifted `sub-resources` and `a model declared by a sub-resource` (ruling ON-70). The writer now writes:

- **Resources.** A resource with written sub-resources is a package, `resources/<name>/`: its classes in `<name>.py`,
  one module per sub-resource beside it, and an `__init__.py` that exports the six classes of each sub-resource that is
  not standalone, then the resource's own six (`A resources/messages/__init__.py:3-34`, `resources/beta/__init__.py`).
  A standalone sub-resource's classes are not re-exported (`I resources/classifications/__init__.py:3-19`,
  `classifications.py`, `universal.py`). This is keyed on `standalone_api`, the same **UNCONFIRMED** cause as the types
  layout below (fix round 2026-11-16). Each of the six classes reaches
  a sub-resource through a cached property: the resource classes build it from the client, before the wrapper
  properties (`I resources/classifications/classifications.py:20-22,45-47`; `A resources/messages/messages.py:79-81`);
  the wrapper classes wrap the resource's sub-resource, after the method assignments (`I classifications.py:73-75`;
  `A messages.py:2975-2984`). `resources/__init__.py` and the client list only the top-level resources; the client's
  type-checking import names the package's module (`I _client.py:38-39`).
- **Types.** A sub-resource's params, response aliases and models are in a `types/` package: its whole path when it sets
  `standalone_api: true` (`I types/classifications/universal/`, `types/ilgs/v1/`; every I sub-resource is standalone),
  and its path without its own name otherwise (`A types/messages/message_batch.py`, `types/beta/file_metadata.py`; no A
  sub-resource is standalone). Keying the I/A split on `standalone_api`, here and in the resource package's
  `__init__.py` above, is **UNCONFIRMED**: no pinned SDK has both kinds. The SDK model carries the flag on the resource and on each model it
  declares (`isStandaloneApi`). Each such package re-exports its own modules, a package above it that holds none has
  only `from __future__ import annotations`, and `types/__init__.py` re-exports none of them
  (`I types/classifications/universal/__init__.py:3-6`, `types/classifications/__init__.py:3`, `types/__init__.py:3-10`;
  `A types/messages/__init__.py:3-15`). The tests follow, `tests/api_resources/<parent>/test_<name>.py`
  (`I tests/api_resources/classifications/test_universal.py`).
- **A resource whose tree only declares models is not written.** I's `ilgs`, whose `v1` declares fourteen models and no
  method, has no resource module and no client property (`I _client.py:34`); its models are still written to
  `types/ilgs/v1/`.

Re-owned on F22 (no pinned Python SDK shows them), each a refusal with this reason: webhook-unwrap methods in a
sub-resource, a WebSocket method in a sub-resource, and a sub-resource named like its parent, whose module would be the
parent's own `resources/<name>/<name>.py`. Sub-resources of a webhooks resource are refused with the other webhook
shapes, owned by phase 3 (`sub-resources in a webhooks resource`; L's webhooks resource has none).

**Gaps left, outside sub-resources.**
- I's `api.md` has an `ILGS` group of types with no method (`I api.md:65-72`). Python lists no models-only resource
  path, so stainlex's `api.md` has no such group. This is an `api.md` (F34) gap, not a layout one.
- Two I modules keep the name `toSnakeCase` gives an acronym: stainlex writes `types/ilgs/v1/idnumber.py` and
  `types/extractions/qa/qacreate_params.py` where I writes `id_number.py` and `qa_create_params.py`. The checklist lists
  both as naming gaps (`moduleNameGaps`), so the module-name item still passes on everything else.
- Lifting the refusals showed four A rows the finder had not reached: `messages.batches.retrieve` and `.results` send
  `anthropic-version` (`sent by the client`, task 478), and `beta.files.upload` and `.download` take `anthropic-beta`
  (`a header parameter`, re-owned by task 436).

## Model naming overrides (task 479, 2026-11-22)

Task 479 lifted `naming overrides`. A declared model's `python` `type_name` (`x-stainless-naming`) now renames the model
at every use: the class, its module, its params twin, its `types/__init__.py` export and every reference to it. The
rename is the one the TypeScript writer applies (`ModelRenameService`, shared in the writer kit), given the Python name
(`PythonNamingOverrideService`), applied before the shapes are listed and before anything is written.

**Pinned (A, anthropic 0.90.0 @40155da).** One name is the class, the module and the export:
`types/raw_content_block_start_event.py:42` (`class RawContentBlockStartEvent(BaseModel)`), `types/__init__.py:143`
(`from .raw_content_block_start_event import RawContentBlockStartEvent as RawContentBlockStartEvent`). The unrenamed name
is a module of its own that aliases the renamed class: `types/content_block_start_event.py:7-8`
(`ContentBlockStartEvent = RawContentBlockStartEvent`), exported at `types/__init__.py:121`.

**Honoured.** A `python` `type_name` is PascalCased with the SDK's casing (ruling M76, "config wins", UNCONFIRMED as for
TypeScript). It then takes the model checks the writer already has: a Python keyword, a module another model or a
response alias has (checked over every written model, so a rename onto another model's name, or two renames onto one
name, is refused, not dropped), a module a method's params are written in (task 479-P: `a module name a method's params
has`, for a rename onto `<Resource><Method>Params` and for a spec schema of that name, compared as module paths so only a
model in the method's own `types/` package clashes), and a module named like a types package. It also takes the one
identifier-clash check (`toNameClashRefusal`, scope `types package`), which refuses a name the generated modules import
(`BaseModel`, `List`, `TypedDict`, from `pythonImports`; `the name BaseModel, which the generated modules import`), and a
class-identifier check. Another language's entries are carried and change nothing (D31).

**Still refused (UNCONFIRMED, no pinned instance).** A `python` override of any other category (`model_name`,
`variant_constructor`, `method_argument`) on a model: `a python naming override of category <category>`.

**UNCONFIRMED, and open for output parity (M7a).**

- *What gives A its `Raw` names.* A's spec has no `python` `type_name` on any declared model: the seven models carry
  `go` `model_name` entries only (`test/reference/.cache/anthropic-04225437-openapi.yml:10261,10344`), and the spec has no
  schema named `RawContentBlockStartEvent`. The rename is therefore made by A's `stainless.yml`, which is not in the
  cache. stainlex writes those seven models under their spec names, so for them its output differs from A's: no
  `Raw` class and no alias module. The refusal that hid this is gone because it was about a key Python never reads.
- *The alias module* `content_block_start_event.py:7-8`, its docstring and `__all__`: no config key is known to cause it.
- *Overrides on non-model types* (a `python` `type_name` on an array or a union variant, A's `Content`,
  `anthropic-04225437-openapi.yml:7259,12722`) are carried by their type, not honoured, as before this task.
- *`api.md`.* Fixed by task 479-A, for Python and TypeScript. `ApiMdFileService.build` applies the target's own rename
  first (`ILanguageProfile.applyNamingOverrides`, the writer's `applyTypeNameOverrides`), so `api.md` lists a renamed
  model by its new name, as A's does (`A api.md:93@40155da` lists `RawContentBlockStartEvent`, the class its
  `types/raw_content_block_start_event.py` writes). A's `api.md` is alphabetical and stainlex's follows model order, which
  is unchanged and UNCONFIRMED.
