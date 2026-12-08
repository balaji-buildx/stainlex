---
id: F22
title: Python target, the structural checklist on all three SDKs (task 481) notes
status: notes
area: target
phase: 2
depends_on: [F22, F34]
stainless_keys: []
---

# Python target: the structural checklist on all three SDKs (M5 task 481)

Dated notes of task 481, kept out of the [structural checklist](f22-python-surface.md) page, which is at its 400-line
budget. Evidence letters as there: A = anthropic-sdk-python v0.90.0 `@40155da`, I = isaacus-python v0.16.0 `@12b6674`,
O = OneBusAway python-sdk v1.31.0 `@b90fe1f`. The spec is
`packages/targets/python/src/services/python-surface.acceptance.spec.ts`.

## Result (2026-11-28)

Every checklist item passes on each SDK, and each comparison names what it sets aside.

| Item | A (derived config, trimmed) | I (whole) | O (whole) |
|---|---|---|---|
| `src/<pkg>/` module names | pass: every module stainlex writes is one A has; one naming gap listed (below) | pass: equal to I's, plus `_utils/_path.py` (topic 1); no naming gap since this task | pass: equal to O's, less four stale modules (below) |
| Exception class names (topic 9) | pass: A's 18 less its four customer classes `RequestTooLargeError`, `ServiceUnavailableError`, `OverloadedError`, `DeadlineExceededError` (`A _exceptions.py:115-135`; [observed part 2](../03-stainless-reference/python-output-observed-v1-2.md), topic 9) | pass: the same 14 classes | pass: the same 14 classes |
| Auto-paging | pass on `models.list` (task 480) | not exercised (topic 8) | not exercised: every method `paginated: false` |
| The other five items | pass (task 480) | pass | pass |

A's config is trimmed to some of A's resources, so A's module check is one way: each written module must be one of
A's (`isTrimmedConfig`). I's and O's configs are their SDKs' whole configs, so theirs is equality.

**The refusal ledger** (`test/fixtures/target-python/surface/refusals.json`) has no row for A, I or O. The refusals
that remain in the writer are each re-owned with its reason and no pinned instance (UNCONFIRMED): the five task 480
lists in [its section](f22-python-surface.md#inline-object-aliases-union-list-params-and-map-objects-task-480-2026-11-22),
the date shapes of task 477, and the per-task guards above them on that page. None is met by a checklist config.

## Module names of a run of initialisms

A type's module is its name in snake_case, with a run of capitals split into the casing's initialisms, longest first,
where a capital starts what follows (`toSnakeCaseByInitialisms`, through `PythonNamingService.toModuleName`, which now
takes the SDK model's casing):

- `IDNumber` in `id_number.py` (`I types/ilgs/v1/id_number.py:11`), `QACreateParams` in `qa_create_params.py`
  (`I types/extractions/qa/qa_create_params.py:13`; I's config adds `qa` and `ilgs` as initialisms);
- `Base64PDFSource` in `base64_pdf_source.py`, `URLPDFSourceParam` in `url_pdf_source_param.py`,
  `URLImageSourceParam` in `url_image_source_param.py`, `JSONOutputFormatParam` in `json_output_format_param.py`
  (`A types/base64_pdf_source.py:10`, `url_pdf_source_param.py:10`, `url_image_source_param.py:10`,
  `json_output_format_param.py:11`; the derived config adds `pdf` and `json`).

A plural initialism stays one word: O writes `StopIDsForAgencyListResponse` in `stop_ids_for_agency_list_response.py`
(`O types/stop_ids_for_agency_list_response.py:22`). A capital run that is no run of initialisms stays one word
(`ABCThing` is `abcthing`): no pinned SDK shows one (UNCONFIRMED). Member names (`toPythonName`) are unchanged. Every
module clash check reads the same `toModuleName`, so a renamed module meets the existing refusals.

## A closed enum both sides use has no params twin

A writes a closed enum that responses and requests both use once, as a `Literal` alias with no `_param` module, and a
params module imports the alias itself (`A types/web_search_tool_result_error_code.py:7`,
`types/web_search_tool_request_error_param.py:7,13`; A's six `…_error_code.py` modules have no twin). An open enum
keeps its twin (`A types/model_param.py:10`). `PythonLayoutService.hasParamTwin` is the one place this is decided:
the model writer, the annotation writer and the shape finder read it. A closed enum only requests use keeps its twin:
no pinned SDK shows one (UNCONFIRMED).

## I's ILGS group in `api.md`

I lists a models-only sub-resource where its resource stands in the config, after `# Enrichments`, with a heading
alone for its parent, which has no group of its own: `# ILGS`, then `## v1` with its types
(`I api.md:65-88`). The models are listed by name: I lists `Document` third, where its config declares `document`
last (`I api.md:73-86`); O's two `$shared` models agree (`O api.md:4`). The order of names alike but for case is
UNCONFIRMED. The written `api.md` of I is now byte-identical to I's (`python-api-md-model-only.spec.ts`).

The ordering is gated by a new port member, `ILanguageProfile.listsModelOnlyGroupsInResourceOrder`, true for Python
and, since follow-up 481-U (2026-12-06), for TypeScript: TS I places `# ILGS` the same way
(`isaacus-typescript api.md:55-57@3c85fd30`). Go lists no models-only group, so its `api.md` is unchanged. No other
pinned TypeScript SDK has a models-only group beside its resources (anthropic, hypeman, believe, finch, grid, chunkify
and keycard `api.md` each list `Shared` first or none), so no TypeScript parity count moves.
Python lists a `$shared` group since follow-up 481-S (2026-12-06): O titles it `# Shared Types` with no `Types:` label
and one fenced import from the package's `types` (`O api.md:1-5`; A, L and the OpenAI SDKs show the same, `A api.md:1`,
`L api.md:1`, `openai-python api.md:1`). A new port member, `ILanguageProfile.apiMdSharedGroupHeading` (`Shared Types`
for Python, `null` for TypeScript and Go), carries the heading and drops the label. The names are listed in the same
order as every Python group (by name), which the pinned lists follow. Only O's group is compared (`python-api-md-model-only.spec.ts`):
A's derived config declares no `$shared` model, and the order of a longer list is the one point no stainlex build checks.

## The `anthropic_beta` ruling (controller, owed since task 478)

The derived parity config may declare `anthropic_beta`, and similar models, as declared models, where A's generated
SDK writes a standalone module for them, labelled derived and not taken from a public config. The surface fixture
declares three, each line carrying its evidence as a YAML comment (`configInsertions`):

| Model | Declared under | A's module and listing |
|---|---|---|
| `anthropic_beta: AnthropicBeta` | `beta` | `A types/anthropic_beta_param.py`, `api.md:253` |
| `message_tokens_count: CountMessageTokensResponse` | `messages` | `A types/message_tokens_count.py`, `api.md:86` |
| `file_metadata: FileMetadataSchema` | `beta.files` | `A types/beta/file_metadata.py`, `api.md:534` |

With them, `betas` is `Annotated[List[AnthropicBetaParam], PropertyInfo(alias="anthropic-beta")]`, as
`A types/model_list_params.py:33` writes it, and no written module lacks a counterpart in A.

**Where the declaration lives, a departure from the ruling's wording.** The three lines are inserted by the Python
surface fixture into the derived config as it builds it, not committed to
`test/parity/anthropic-0.85.0/stainless.yml`. That file is the TypeScript parity suite's derived config
(`derivation-log.md`, `surface-classification`), and committing them would move the TypeScript parity output. The
controller can overrule this and move them into the file.

## Gaps the comparisons list

- **A's `ThinkingConfigParam`.** The derived config names the model `thinking_config_param`, so its twin is
  `thinking_config_param_param.py`, where A writes `ThinkingConfigParam` in `thinking_config_param.py` and has no
  `thinking_config.py`. It is a derivation artefact of the parity config, listed as a naming gap
  (`moduleNameGaps`). The ruling covers declaring models, not renaming one, so it is left for the controller.
- **O's stale modules.** O carries `types/search_for_route_retrieve_params.py`, `…_retrieve_response.py` and the
  two `search_for_stop` twins, which nothing in O imports or lists: its `api.md` and resources show only `list`
  (`O api.md:306,318`, `resources/search_for_route.py:44`). They are left from a config whose method was `retrieve`,
  and are listed as `staleModules`.
- **Acronym type names (follow-up 481-T).** O writes `StopIDsForAgencyListResponse`, `RouteIDs…` and `…NearbyStopID`, and the
  `# StopIDsForAgency` heading; stainlex writes `StopIds…`, `RouteIds…`, `…NearbyStopId` (task 477 report). The module
  names agree. The names come from the SDK model's shared `toPascalCase`, which has no plural initialism; changing it
  there moves the TypeScript output, so it needs a ruling on where a plural initialism is cased.

**Note, 2026-12-05 (M7 task 636, parity round 1, Python).** Read from the pinned caches; each shape is written only
as far as a pin shows it.
- **Request order.** A method's keyword arguments (so its `body=`/`query=` dict, its docstring's `Args:` and its
  `@required_args`) and a params `TypedDict`'s fields, nested classes too, are written required first, then optional,
  each group by Python name in code-point order (`orderRequestFields`). lumaai, whose spec's md5 matches its
  `.stats.yml` `openapi_spec_hash`, writes its spec's `generation_type, prompt, aspect_ratio, …` as `model` then the rest
  alphabetically (`L resources/generations/generations.py`, `L types/generation_create_params.py:22-53@6360134`); O
  and A do the same. I keeps spec order, and its config alone sets `settings.sort_schema_properties: false`
  (`isaacus-dev-openapi/stainless.yml:108`). That key is not in the catalogue (`Config/UndocumentedKey`) and its effect
  is UNCONFIRMED, so it is not read: I's Python is now written alphabetically where I keeps spec order (I is phase 3,
  D107; the key needs a ruling). A model's fields keep spec order within each group (UNCONFIRMED). This closes the
  ordering gap of the fix round 2 note in [part 1](f22-python-surface.md), and lumaai's 85 wire reorders with it.
- **A keyword path parameter.** A string path parameter that is not positional is a required keyword argument, guarded
  and filled into `path_template` in path order, and never sent in the query or the body
  (`A resources/beta/skills/versions.py:131-136,166-169,180@40155da`). A method whose only params fields are such
  parameters and joined header lists has no params module (A has none for `retrieve`/`delete`). Beside a sent keyword argument it is a required
  field of the params type and is sent in no body, as H writes `workspace_id`
  (`H resources/workspaces/peers/peers.py:71-76,102-105,108-111`, `types/workspaces/peer_update_params.py:12@9be4f05`;
  fix round 1, controller ruling: D107 re-owns fixtures, not shapes). `api.md` lists it after `\*` (`A api.md:581,583`).
- **An inline page item** is written as its own class, named by the SDK model's item name, in its own `types/` module,
  and paged as such (`A types/beta/skill_list_response.py`, `A resources/beta/skills/skills.py:211`, `A api.md:562@40155da`).
- **A pagination request field of no purpose** (A's `limit`) is a plain parameter of each paginated method; no page reads
  it (`A pagination.py:13-47`, `A resources/models.py:89-94@40155da`).
- **An error's `body`** is `object | None` in `APIError` and in the `APIError` and `APIStatusError` constructors, as all
  five pins write it (`O _exceptions.py:29,40,63@b90fe1f`).

**Note, 2026-12-05 (M7 task 637, parity round 2, Python).** Read from the pinned caches.
- **The package root lists `NoneType`, and not `APIResponse` or `AsyncAPIResponse`, in `__all__`.** It imports
  `NoneType` from `_types`. `APIResponse` and `AsyncAPIResponse` stay re-exported by `X as X` alone
  (`L __init__.py:6,11,33-74@6360134`). I, O, A, H and lithic write the same.
- **Open for round 3: nested class names.** These are lumaai's 16 check 2 rows.
  - Under a component root, a nested class name starts at the property. O does this in `types/shared/references.py`
    (`Agency`, `SituationActiveWindow`), H in `SessionContext`'s `PeerRepresentation…`, and L in `Generation`'s
    `Assets` and in `GenerationRequest`'s params `Concept`.
  - Under an inline root, the root's name comes first: O's `TripDetailRetrieveResponseDataEntry…`.
  - A union variant takes the property's path as well as the variant's name, for example L's
    `RequestGenerationRequest` and `KeyframesFrame0GenerationReference`.
  - Stainlex always puts the root's name first, and names a variant without the property.
  - Fixing this changes the nested names of every Python SDK, O's and A's among them. It is a stainlex bug, owned by
    round 3.
- **Open for round 3: `RequestOptions.security`.** Stainlex writes it in every SDK. Only P has it. It belongs only
  with per-endpoint security, so it needs slots in `_types.py` and `_base_client.py`.
- **`request_id` on `APIStatusError` needs a ruling.** O, I, L, H and lithic have none, among them the two newest
  pins (lithic 2026-08-03, O 2026-08-23). A reads its own API's `request-id` (`A _exceptions.py:66,73@40155da`) and P
  reads `x-request-id` (`P _exceptions.py:98,104@5e36cd3`). The header differs by SDK, so whether the attribute is
  customer code or a setting is UNCONFIRMED. Go's `f16-acceptance-2` divergence already treats A's `RequestID` that
  way. Dropping it would clear lumaai's 9 rows, but it would add rows to anthropic's check 2. It is not dropped
  this round.
- **A runtime vintage, not a bug.** lumaai's older runtime has no `content` argument on the client's
  `post`/`put`/`patch`/`delete` (8 rows), and no `options` on the `Stream` constructors (2 rows). O has both.

**Note, 2026-12-05 (M7 task 638, parity round 3, Python; controller rulings).** Read from the pinned caches.
- **Nested class names.** Fixed in every Python SDK, so A's and O's nested names move too.
  - Under a component root the name starts at the property. A component root is a declared model, or a params or
    response type whose schema is a `$ref`. Examples: O `types/shared/references.py` `Agency`, H `SessionContext`'s
    `PeerRepresentation…` (a `$ref` response named after its method), L `Generation`'s `Assets`, and the params
    `Concept` of L's `GenerationRequest` body. P's params agree (`WebSearchOptionsUserLocation`).
  - Under an inline root the root's name comes first: O's `TripDetailRetrieveResponseDataEntry…`.
  - A union variant carries the path of the property that holds the union: L's `RequestGenerationRequest` and
    `KeyframesFrame0GenerationReference`.
  - A union that a property holds, with an inline object variant, is a `TypeAlias` under the property's path name:
    L's `Request` and `KeyframesFrame0`, and A's `Content` (`A types/tool_result_block_param.py:17,30`). Every pin
    does this; none writes such a union inline.
  - A union that is the named type itself names its variants from themselves under a component root: P's
    `AudioPCM` (`P types/realtime/realtime_audio_formats.py@5e36cd3`). A's `ToolParam` now writes A's own
    `InputSchemaTyped` and `InputSchema` (`A types/tool_param.py@40155da`), where stainlex wrote `ToolInputSchema`.
  - Each declaration follows what it holds, in a params module as in a model (L
    `types/generation_create_params.py:56-110`, P's `completion_create_params.py`), since an alias must follow the
    classes it names.
  - The SDK model carries the facts (`INestedTypeNameModel.pathNames` and `isComponentRoot`). TypeScript and Go
    ignore them, so their output does not move.
  - UNCONFIRMED: an inline request body's params type is named like an inline response, root first. No pin has one
    with a nested object.
  - Two nested types with one Python name are refused, not written over each other.
  - Left: the order of nested declarations among a class's fields. L follows the written field order, and stainlex
    follows spec order. Check 2 does not compare order.
  - Parity: lumaai check 2 36 → 10 (the 16 nested-name rows, the nine `request_id` rows and `security`); O 52 → 36
    (`types.References`, `request_id`, `security`), none added; A, tier B, 1100 → 1102 (seven fixed, nine
    `request_id was removed` rows added because A has it).
- **`request_id` is dropped from `APIStatusError`.** This follows O, lithic, I, L and H. A reads `request-id` and P
  reads `x-request-id`, so whether theirs is customer code is UNCONFIRMED. `f16-acceptance-2`'s Python divergence
  compares no request ID.
- **`RequestOptions.security` is written only with per-endpoint security.** P alone has it. L, O, I, A, H and
  lithic have none, and none of their configs reaches the `2026-01-30` edition that switches per-endpoint security
  on. The option is a slot in `_types.py`, `_models.py` and `_base_client.py`; these three moved to
  `runtime/templates/`.
- **481-T, plural initialisms, is left, UNCONFIRMED.**
  - Only O shows it: `RouteIDs…` and `StopIDs…` for `route_ids_for_agency` and `stop_ids_for_agency`. One word,
    `ids`, appears in one SDK. No pin has a counterexample (`Ids`, `Urls` or `Apis` in a class name).
  - Go took a one-word override from one constant (`pdfs`). Python has no seam to do the same: the names in
    question are the SDK model's inferred names (`responseTypeName`, `paramsTypeName`, the resource prefix). A
    Python-local fix would need a model-wide rename pass. The shared `toPascalCase` is not changed.

**Note, 2026-12-06 (M7 follow-up 481-T, Python).** Read from the pinned caches; the observations are recorded in
[Python output observed, part 5](../03-stainless-reference/python-output-observed-v1-5.md). Supersedes the 481-T item
of the round 3 note above.
- **Python writes an `id` word after another word of a type name as `ID`, and its plural as `IDs`.** The SDK model's
  shared casing gives `Id` and `Ids` there; Python respells them.
  - The plural, in O: `RouteIDsForAgencyResource` (`O resources/route_ids_for_agency.py:23@b90fe1f`),
    `RouteIDsForAgencyListResponse` and its `RouteIDsForAgencyListResponseData`
    (`O types/route_ids_for_agency_list_response.py:11,14,22@b90fe1f`), `StopIDsForAgencyResource`
    (`O resources/stop_ids_for_agency.py:23@b90fe1f`), the `types/__init__` exports (`O types/__init__.py:36,38`),
    the `# StopIDsForAgency` and `# RouteIDsForAgency` headings (`O api.md:115,151`), the client's imports
    (`O _client.py:90,92`) and the test classes `TestRouteIDsForAgency` and `TestAsyncRouteIDsForAgency`
    (`O tests/api_resources/test_route_ids_for_agency.py:17,59`).
  - The singular inside a camelCase wire word: O names the item of `nearbyStopIds`
    `ArrivalsAndDeparturesForLocationListResponseDataEntryNearbyStopID`
    (`O types/arrivals_and_departures_for_location_list_response.py:277@b90fe1f`). The shared casing splits words
    at underscores only, so it gave `NearbyStopId`.
  - No Python pin has a class name with an `Id` or `Ids` word after another word: A (`@40155da`), I (`@12b6674`),
    O, lithic (`@a345491`), lumaai (`@6360134`) and H (`@9be4f056`), their whole `src/` trees. openai-python
    2.54.0 writes `…ID` too, but it is a lead, not evidence (ON-66), so it is not cited.
  - The module names do not move. `route_ids_for_agency_list_response.py` keeps `ids` as one word
    (`toSnakeCaseByInitialisms`), so a name that differs only by this respelling is a module clash, refused
    (`Python/DuplicateDeclaration`), never merged.
- **Where it is done.** The writer's `applyNamingOverrides` (`PythonNamingOverrideService`), which `inspect`, `write`
  and `api.md` all read, first applies the `python` `type_name` renames, then respells every type name the SDK model
  holds through writer-kit's `ModelRenameService.respellTypeNames`:
  - declared models;
  - each method's params, params base and response type names;
  - each part of a nested name.

  `PythonNamingService.toTypeName` respells the names Python cases itself: resource classes, page classes, test
  classes and `type_name` overrides. TypeScript and Go never call `respellTypeNames`, and `renameModels` still leaves
  every inferred name as it is. TypeScript writes `RouteIdsForAgencyListResponse` as before. The shared
  `toPascalCase` is not changed.
- **As wide as the pins, no wider.**
  - A config that takes `id` out of its initialisms, or spells `id` or `ids` in PascalCase itself (`custom_casings`),
    keeps its own spelling (P1).
  - UNCONFIRMED and not written:
    - a leading or bare `Ids` (no pin; it stays `Ids`, as Go's plural rule leaves it);
    - any other plural initialism (`URLs`, `APIs`; no pin either way).
  - A's `JSON`, `MCP` and `PDF` come from its config's `custom_casings`, not from a Python rule.
- **Parity.** onebusaway-python `[4, 36, 0]` → `[0, 0, 0]`: checks 1 and 2 pass, and check 3 is not run (tier C).
  - All 40 rows were this respelling: the 4 compile rows of `RouteIDs…`/`StopIDs…ListResponse`, 28 rows on the two
    response types, and 8 client property and method rows.
  - anthropic-py (`[48, 1102, 0]`) and lumaai-python (`[0, 10, 0]`) do not move. None of their rows is a type-name
    casing difference: A's are the trimmed config's absent models, lumaai's the runtime vintage.
  - The TypeScript and Go rows match their recorded counts. The 33 fixtures `tools/hash-build-output.mjs` builds,
    `readme` among them, hash byte-identical before and after the change.
