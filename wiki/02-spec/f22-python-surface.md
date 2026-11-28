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
| A | the pinned spec `04225437…`, the derived config `test/parity/anthropic-0.85.0/stainless.yml`, and `targets.python: { package_name: anthropic }` (as task 427 builds it) | Yes, the whole config, since task 480 (9 refusals before it, since tasks 478 and 479 merged; 16 after task 478 alone, 18 before it; task 475 lifted the four sub-resource rows, and four rows they hid showed) |
| I | `test/fixtures/config/real/isaacus-dev-openapi`, the pinned spec `7055efce` | Yes, the whole config, since task 475 |
| O | `test/fixtures/config/real/OneBusAway-sdk-config`, the pinned spec `c42d3d0a` | Yes, the whole config, since task 478 (1 refusal before it, 29 before task 477, 32 before task 476) |

One refused shape stops the whole write. An SDK with no method is not built either (`NoHTTPMethodFound`), so A and O
have no reduction that writes anything. The refusals of each full config are an exact ledger in
`test/fixtures/target-python/surface/refusals.json`. When a refusal is lifted, the spec fails until the ledger is
updated.

**The I reduction (task 428, retired by task 475).** Task 428 dropped the three resources with sub-resources,
`classifications`, `extractions` and `ilgs`, and `enrichments`, whose response imports `Document` from the `ilgs.v1`
types (`I types/enrichment_response.py:6`). Task 475 writes sub-resources, so the whole config is written and nothing is
dropped; the fixture keeps the field, empty.

## Result per item

| Item | A (whole, task 480) | I (whole, task 475) | O (whole, task 478) |
|---|---|---|---|
| `src/<pkg>/` module names | pass since task 481: each written module is one of A's (the config is trimmed), one naming gap listed ([task 481](f22-python-surface-2.md)) | pass: I's `.py` modules, plus `_utils/_path.py`, which A and O carry and I's older vintage lacks (topic 1); no naming gap since task 481 | pass since task 481: O's modules, less four stale ones ([task 481](f22-python-surface-2.md)) |
| `Client`, `AsyncClient` and the named client | pass (`A _client.py:53,293,657,659`) | pass (`I _client.py:44,242,588,590`) | pass (`O _client.py:114,476,1590,1592`) |
| `<PREFIX>_API_KEY` | pass (`A _client.py:93,333`) | pass (`I _client.py:76,274`) | pass (`O _client.py:146,508`) |
| Exception class names (topic 9) | pass since task 481: A's less its four customer classes (`A _exceptions.py:115-135`) | pass: the same 14 classes as `I _exceptions.py` | pass since task 481: the same 14 classes as `O _exceptions.py` |
| Auto-paging iteration | pass: `models.list` returns `SyncPage[ModelInfo]` (`A resources/models.py:102`), over `SyncPage` (`A pagination.py:13`) and the page base (`A _base_client.py:235,259`) | not exercised: I has no paginated method and no `pagination.py`, and neither does stainlex (topic 8) | not exercised: every O method is `paginated: false`; the page base is written (`O _base_client.py:230,254`) |
| `.with_raw_response` / `.with_streaming_response` | pass, on the client (`A _client.py:143,147,383,387`) | pass, on the client and on both resources (`I _client.py:130-332`, `resources/embeddings.py`, `resources/rerankings.py`) | pass, on the client (`O _client.py:353,357,715,719`) |
| `with_options` | pass (`A _client.py:251,491`) | pass (`I _client.py:206,404`) | pass (`O _client.py:437,799`) |
| `extra_headers`, `extra_query`, `extra_body` and `timeout` | pass (`A resources/models.py:98-101`) | pass, on every written method, as often as in I (`I resources/embeddings.py:57-60`) | pass (`O resources/agency.py:49-52`) |

Since task 480, every cited line of A, as of I and O, is checked in the pinned SDK and then found in the written one
(`python-surface.acceptance.spec.ts`). Task 481's comparisons and rulings: [F22 surface, part 2](f22-python-surface-2.md).

## The refusals and their reasons

Each refusal is a writer gap that pinned evidence covers; those still refused are re-owned in the task sections below.

| Reason the writer gives | Met in | F22 reason and pinned evidence |
|---|---|---|
| `naming overrides` | A (7) | Lifted by task 479 (see [Model naming overrides](#model-naming-overrides-task-479-2026-11-22)). A's seven models carry only `go` `model_name` entries, which Python carries and ignores; a `python` `type_name` is honoured, any other `python` category is still refused |
| `an alias of inline objects` | A (`ContentBlock`) | Lifted by task 480 (see [Inline-object aliases](#inline-object-aliases-union-list-params-and-map-objects-task-480-2026-11-22)) for a declared model; a method response alias holding an inline object is still refused, as `a method response alias of inline objects` |
| `a list param of union items` | A (`ContentBlockSource`, `messages.create`, `count_tokens`, and `betas` on `models.retrieve`, `models.list`, `beta.files.upload` and `download`) | Lifted by task 480 for a union whose variants are all objects or all scalars and literals; a mixed union keeps the reason |
| `an object with no properties, or with properties and a map` | A (`Tool`) | Lifted by task 480 in a params type; split into `an object with no properties and no map` and `an object with properties and a map, outside a params type`, both still refused |

Since task 480 no full config meets a refusal, so the ledger is empty for A, I and O. **Not on the checklist: nested class names.** I names a nested model by its own name (`Embedding`, `Usage`;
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

**Open (task 432 and the controller), closed by task 481.** Only I is written, so the retargeted acceptance 2 is met on one SDK of three.
Auto-paging is not exercised on any pinned SDK: the only pinned paginated Python method, A's `models.list`, stays
refused until both `sent by the client` and the header-parameter refusal are lifted.
*Update 2026-11-22 (task 478):* both are lifted and O is written whole; `models.list` is now refused only for its
`betas` item, an inline union in the parity config (`a list param of union items`, task 480). Task 480 alone does not
give A's line: the parity config declares no `anthropic_beta` model, so even then it would write
`List[Union[str, Literal[...]]]`, not `List[AnthropicBetaParam]` (`A resources/models.py:48`). Whether the parity config
declares it is a ruling owed at task 481.
*Update 2026-11-22 (task 480):* lifted; `models.list` is written and auto-pages. Its `betas` field is
`List[Union[str, Literal[...]]]`, as foreseen.

## Inline-object aliases, union list params and map objects (task 480, 2026-11-22)

Task 480 lifted the last three reasons A met. A is written whole: no refusal, every resource, and every checklist
line is found in the written SDK. Throwaway check, not committed: the written SDK compiles (`compileall`, CPython
3.12, not the seeded 3.14), imports with pydantic 2.12, validates a `text` and a `tool_use` content block into their
classes, and transforms a `ToolParam` whose schema carries an extra key.

- **A declared model aliasing a union of inline objects** (`ContentBlock`, whose twelve variants the derived config
  leaves inline) declares the inline objects' classes in its own module, then the alias, which keeps the discriminated
  form `Annotated[Union[...], PropertyInfo(discriminator="type")]` (`A types/content_block.py:22-38`). `__all__` lists
  the alias, then the classes. A aliases declared models only; the shape with classes in the module is P's
  (`P types/realtime/realtime_audio_formats.py:9-36@5e36cd3`, and `_param.py:8-35@5e36cd3` for the params twin, both recorded in [observed part 4](../03-stainless-reference/python-output-observed-v1-4.md) and
  newly pinned in `test/reference/openai-python-2.53.0/reference.json`). The classes keep an object model's order
  (children first in a model, parents first in a twin); for a class nested deeper than a variant that order is
  UNCONFIRMED, and in a twin an openai-python 2.54.0 lead (never evidence) shows children first. Class names keep the concatenated path (`ContentBlockResponseTextBlock`), the vintage difference noted
  above.
- **A list param of union items.** The item's variants decide the container, by the rule a model's aliased union
  already followed (`findListParamHead`): all objects or object models give `Iterable[Union[...]]`
  (`A types/content_block_source_param.py:14`, whose item A declares as a model), all scalars or literals give
  `List[Union[...]]` (`A types/model_list_params.py:33` with `types/anthropic_beta_param.py:10`). That the inline union
  is written in place of A's declared one is UNCONFIRMED; no pinned SDK inlines one. A mixed union, or one holding a
  list, keeps `a list param of union items`.
- **An object with properties and a map, in a params type** (`Tool.input_schema`), is three statements before the
  class that holds it: `class <Name>Typed(TypedDict, total=False)`, `set_pydantic_config(<Name>Typed, {"extra":
  "allow"})`, and `<Name>: TypeAlias = Union[<Name>Typed, Dict[str, <value>]]`; the field names the alias and `__all__`
  lists the alias, not the class (`A types/tool_param.py:9,12-34`; the `Typed` class, the alias and `__all__` also in
  `A types/beta/beta_tool_param.py:11-30`). The `set_pydantic_config` line follows `A types/tool_param.py:28` alone:
  A's beta twin of the same schema omits it, so when Stainless writes it is UNCONFIRMED. A map whose values hold an
  inline object of their own is refused, since the alias would name a class declared after it (UNCONFIRMED). A
  model's params twin now puts every inline object's statements before its class, as A's one twin holding one does; a
  method's params module keeps its class first. The `…Typed` name takes the writer's one clash check
  (`toNameClashRefusal`) against the module's other classes.

Still refused, each re-owned here with no pinned instance (UNCONFIRMED):
- `a method response alias of inline objects`: no pinned response alias declares a class.
- `an object with properties and a map, outside a params type`: in a model, or as a method argument; no pinned SDK has
  a `…Typed` model class.
- `an object with no properties and no map`: A's spec has none, and no pinned SDK shows one.
- `an object with properties and a map of inline objects, …`: no pinned SDK shows one (fix round 1).
- `a list param of union items`, for a mixed union.
- A date inside any of these shapes stays `a string of the date format` (task 477).

## Client-sent headers and a key beside its scheme (task 478, 2026-11-22)

Task 478 lifted `sent by the client` (6 A rows), `sent beside its scheme` (O's last row) and the `a header parameter`
rows of A's `anthropic-beta` (controller note of 2026-11-15). O is written whole: no refusal, every resource.

- **A header the client sends is left out of the method.** A header parameter named by a
  `client_settings.default_headers` key, an option's `send_in_header` or a header an auth scheme bound to an option sends
  (`IParameterModel.isClientManaged`) is not in the signature, the params type or the request: A's methods take no
  `anthropic-version`, which its client sends from `default_headers` (`A resources/messages/batches.py:89-99`,
  `A _client.py:180`). `PythonLayoutService.listWrittenParameters` drops it, so the generated tests and the conformance
  driver drop it too. A client-sent header that the SDK fills as an `x-stainless-const` constant is kept, as the method
  itself would send it, and stays refused (`a header parameter`).
- **A key that repeats its scheme's query parameter is sent once.** O binds `api_key` to `ApiKeyAuth` (`in: query`,
  `name: key`) and also names `send_as_query_param: key`. The scheme alone sends it, from `default_query`
  (`O _client.py:378-386`), so the transport is read as the scheme's own (`toSchemeSentOption`), as the TypeScript writer
  reads the same repeat. Still `sent beside its scheme`, no pinned Python SDK showing either: a transport to another
  query name, and any repeat in a header.
- **A header parameter written as A writes `betas`.** An optional list of string items (a string, a string enum, a
  union of those, or a declared model aliasing one), renamed by `x-stainless-param` so its Python name differs from the
  header name (`isJoinedHeaderList`), is:
  - a keyword argument after the query or body ones, `betas: List[AnthropicBetaParam] | Omit = omit`
    (`A resources/models.py:48`; `file` then `betas` on upload, `resources/beta/files.py:287-288`);
  - a params field under its alias, `Annotated[List[...], PropertyInfo(alias="anthropic-beta")]`
    (`A types/model_list_params.py:33`), kept out of the query dict and the upload body (`A resources/models.py:142-149`,
    `resources/beta/files.py:325`);
  - merged into `extra_headers` before the call, `**strip_not_given({"anthropic-beta": ",".join(str(e) for e in betas)
    if is_given(betas) else not_given})`, the caller's headers winning (`A resources/models.py:12,77-80`), in this
    order: a binary response's `Accept` line, a timeout default, the merge, a resource header, then an upload's body
    copy (`A resources/beta/files.py:215-226,312-325`, `resources/completions.py:387-392`). A streaming method merges it
    in its implementation, after the timeout default, as A's streaming `completions.create` does
    (`A resources/completions.py:387-392`; fix round 1, C1).
  - no params module of its own: a method whose every params field is a header list writes none, re-exports none and
    links none in `api.md` (`PythonLayoutService.findParamsTypeName`; A has no `model_retrieve_params.py` or
    `file_download_params.py`, `A api.md:244,541`; fix round 1, I1).

  The spec is `python-client-sent-headers.spec.ts`, against A's model with `AnthropicBeta` declared, as A's generated
  output shows it declared (`AnthropicBetaParam`, `A types/anthropic_beta_param.py:10`).

Still refused or left, each labelled:
- `a header parameter`, re-owned on F22 (task 436): a scalar header, a required one, one its name does not rename, a
  list of other items, and a client-sent constant. `two header parameters, which no pinned SDK shows`: a method with
  more than one written header parameter.
- A's `beta.files` add a fixed `files-api-2025-04-14` beta to the joined list and the default header
  (`A resources/beta/files.py:105-115,216-226`). Neither the parity config nor the pinned spec carries that value
  (`test/parity/anthropic-0.85.0/derivation-log.md:141`; the spec's `x-stainless-extend-default: true` alone does not
  name it), so it is not written; the plain `models.py` form is. This differs from A; neither input carries the
  value.
- The parity config leaves `AnthropicBeta` inline, so `betas` is a list of an inline union, `a list param of union items`
  (task 480) on `models.retrieve`, `models.list` and both `beta.files` methods; `messages.create` and `count_tokens` show
  the same reason for their own params. A header list of plain strings, typed `SequenceNotStr[str]`, follows from the
  cited forms but has no pinned instance (UNCONFIRMED).

## Responses that are not declared models, and date params (task 477, 2026-11-21)

Task 477 lifted `a response that is not a declared model` (26 O rows) and `a string of the date format` (2 O rows),
ruling ON-70. O now has one refusal, `sent beside its scheme` (task 478); every O resource is written.

- **An inline-object response is a class module.** A plain JSON response, not streamed, paginated or enveloped, whose
  type is a non-nullable object of properties with no map of other properties, no part an object cannot merge and at
  most one composed model (`findResponseClassName`), is the class `<responseTypeName>` in
  `types/<snake name>.py`, re-exported from `types/__init__.py`. It extends the model it composes, imported from its
  module (`O types/current_time_retrieve_response.py:9,26`, `ResponseWrapper` from `.shared.response_wrapper`), or
  `BaseModel` when it composes none (`H types/workspaces/peer_chat_response.py:8@9be4f05`, an inline object of the
  pinned honcho spec `d0fe5dad`: the non-streaming branch of `peers.chat`, `cast_to=PeerChatResponse` at
  `H resources/workspaces/peers/peers.py:282`, linked at `H api.md:44`; `A types/beta/skill_create_response.py:10@40155da`,
  an inferred `<Resource><Method>Response` name, corroborates; task 477 review m1). Its inline objects are classes before it and `__all__` lists them after it, as
  in a declared model's module, with no `from __future__` line. The method returns it and passes it as `cast_to`
  (`O resources/current_time.py:17,51,58`); `api.md` links it to its module (`O api.md:65`). A declared model whose
  module a response class takes is refused (`a module name a method response has`, the reason the response aliases of
  task 436 now share). The spec is `python-object-responses.spec.ts`: all 28 O inline-object responses (the 26
  refused rows and the two date-format methods') are compared with the pinned modules class by class, each class's
  lines as a multiset (task 477 review m2).
- **Date params.** A `date` string is `Annotated[Union[str, datetime.date], PropertyInfo(format="iso8601")]` in a
  params module, which imports the `datetime` module whole (`O types/schedule_for_stop_retrieve_params.py:5,15`), and
  `Union[str, date]` in the method's signature, `date` imported from `datetime` (`O resources/schedule_for_stop.py:6,51`).
  Both pinned instances are a field named `date`, not nullable; that another field name, or a nullable date
  (`Optional[...]` of the same form), takes the same form is UNCONFIRMED (task 477 review round 2, N1). The
  spec is `python-date-params.spec.ts`. The generated tests send a date as a string (`"2024-01-01"`, the writer-kit
  deriver's value), where O's tests call `parse_date` (`O tests/api_resources/test_schedule_for_stop.py:32`); both
  reach the same wire value.

Re-owned on F22 (no pinned Python SDK shows them), each a refusal:
- an inline-object response composing two or more models (still `a response that is not a declared model`), or a
  model that is no object model (`a response composing <Model>, which is no written object model`);
- an inline-object response of no properties, or with a map of other properties, or nullable (still `a response that
  is not a declared model`);
- a date in a declared model, on both its sides, its params twin included, in a response class, and inside an inline
  object, a map or a union of a param or an argument (still `a string of the date format`; the objects and maps added
  by the task 477 review, I1, the union by its round 2, U1);
- a module that would import both the `datetime` module and the name `datetime` from it, as a date param beside a
  date-time param would (`the datetime module beside the name datetime imported from datetime, which no pinned SDK
  shows`).

**Gaps left.**
- Field order: 12 of the 28 response modules order a class's fields (and so its nested classes) differently from O
  (O sorts within each required/optional group, with `id` first); two more differ only by acronym spelling. This is
  the standing decision of [python output observed v1-3](../03-stainless-reference/python-output-observed-v1-3.md),
  task 409 update item 7: the field order conflicts across the SDKs, so the writer keeps spec order (UNCONFIRMED).
  The spec compares each class's lines as a multiset (task 477 review m3).
- Acronyms in type names: O writes `StopIDsForAgencyListResponse`, `RouteIDsForAgencyListResponse` and
  `…NearbyStopID` where stainlex writes `StopIds…`, `RouteIds…` and `…NearbyStopId`; the module names agree. This is
  the type-name side of the acronym gap task 481 owns for module names.
- `api.md` still writes `None` as the return type of a task 436 response alias; only the response classes are linked.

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
