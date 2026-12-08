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

**Design note (2026-11-14, task 473).** This note sets the seam. Names are proposed, for confirmation.

*Moves to writer-kit (language-neutral):*
- **The value model.** The `TestValue` union and its interfaces, `TestValueKind`, and the outcome, omission,
  findings, context and scope interfaces. `IComposedTypeSource` and `IScalarComposition` also move; TS's
  type writers import them from writer-kit.
- **Scalars.**
  - Number bounds, string lengths, `pattern` (`PatternValueService` and `PatternCharacterService`), and the
    formats, including `byte`. That is `ScalarValueService` without `renderLiteral`.
  - Matching a value against a scalar (`ScalarMatchService`, `format-shape-patterns`).
- **Items, objects and unions.**
  - Items (`TestValueListService`).
  - Object fields and object keywords (`TestValueObjectService`, `TestValueEntryService`,
    `FieldSelectionService`, `ObjectVariantService`).
  - Example validation and `oneOf` exclusivity (`TestValueMatchService`, `TestValueCandidateService`,
    `TestValueVariantService`).
- **D4 omission.** `TestValueOmissionService`. The `Test/ValueOmitted` warning (`toOmissionWarning`,
  `testValueOmittedCode`) moves to `TestValueFindingService`, which the endpoint writer already holds.
- **Findings and skips.** `TestValueFindingService` with the operation skips:
  - T16, an operation with no success response or with `101`;
  - T17, `{}`-only security;
  - the stream skip;
  - Prism's unserved media type.
- **The derive half of `TestValueService`.** It becomes `TestValueDeriverService`: the value with its example,
  pruning, the T15 query refusal and the comma-join rule, params-field selection, and composed entries.
- **Target name.** `ScalarValueService` and `TestValueFindingService` take the target name by constructor, for
  their exception text.
- **Owner.** The F35 owner is declared once in writer-kit (`testValueShapeOwner`), and TS's owner table reads
  it from there.

*Stays in the TS target, behind the port `ITestValueTypeReader`:*
- **The port.** A reader is bound to one type position. It offers:
  - `resolveModelName`
  - `findDefinition`
  - `resolveFieldReader`, which returns the reader for a model's fields
  - `isPropertyWritten`
  - `resolveComposedModels`
  - `resolveScalarComposition`

  Each is a one-to-one call to today's `TypePositionService` or `ComposedTypeService` seam, so the lookups run
  in the same order. TS implements the port in `TypeScriptTestValueTypeReader`
  (`typescript.test-value-type-reader.ts`), which wraps an `ITypeScope`. `ITestValueContext.typeScope` becomes
  `typeReader`.
- **Writing values.** TS's `TestValueService` keeps the writing:
  - literals (`LiteralTypeService`), and property keys (`toPropertyKey`), including the composed-entry key
    dedupe;
  - the option placeholder (`toTitleWords`);
  - the TypeScript text of a value.
- **TS runtime skips.** These skips describe the TS runtime's encoding: a renamed multipart part and an empty
  required form. TS passes them to `findOperationSkip` as its `targetReason` (`describeRuntimeSkip`), which is
  checked after writer-kit's skips, in today's order.
- **Skipped-test text.** `EndpointTestSkipService` keeps the skipped-test text, `describeBlockingValue` and the
  configured reason.

*Not in this task:* no Python reader or renderer (task 474). Every TS output stays byte-identical.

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

*Done, 2026-11-14.* Python reads its types through `PythonTestValueTypeReader` and writes the deriver's values
through `PythonTestValueService`; `PythonScalarValueService` and `PythonTestExampleService` are gone. Every
rule above is lifted. What stays refused is only what the deriver omits: a value with no valid derivation leaves its
optional holder out (D4), or leaves the method untested when the plain call holds it; a blocked call with all params
drops only `_with_all_params`; a value the deriver records a finding for counts as one with no derivation, so Python
keeps building where TypeScript refuses the SDK. Each omission is a `Test/ValueOmitted` warning. The deriver is wired
once, by `createTestValueModule` (code-conventions amendment of the same date). The `rules` resource of the
`generated-tests` fixture has one method per rule, the object keywords included (`minProperties` and
`maxProperties` on a body and on an object, a forbidden set, required alternatives, an undeclared required name,
which the deriver blocks), and the Prism proof names each one's passing test. `composedRequired` needs a
composition, which the Python writer refuses for the whole build, so it is covered only by the deriver's own specs.

## Writer gaps from gate 428 (added 2026-11-15, ON-70)

Gate 428 wrote the F22 structural checklist on one pinned SDK of three: the writer refuses anthropic v0.90.0 and
OneBusAway v1.31.0 whole (18 and 32 refusals; ledger `test/fixtures/target-python/surface/refusals.json`, reasons on
`wiki/02-spec/f22-python-surface.md`). Each task writes its shapes only from pinned Python evidence (O, I, L, A, P;
Castiron never counts) and lifts the matching refusal; a shape with no evidence is re-owned on F22 with a reason, never
guessed. Every task keeps TS output byte-identical, and the 425 conformance counts may only improve.

### Task 475: sub-resources and the models they declare (L)
*Depends on:* 428.
Write nested resource classes and the types a sub-resource declares in its own module (`I resources/classifications/
universal.py:27`, `I types/classifications/universal/universal_classification_response.py:77`; A's 2 sub-resources).
Lifts `sub-resources` and `a model declared by a sub-resource`. Commit: `feat(target-python): sub-resources and their
models`.

### Task 476: names that are not snake_case identifiers (M)
*Depends on:* 428.
Map camelCase and hyphenated wire names to Python identifiers the way O does, keeping the wire name on the request
(`O resources/agency.py:45`, `stops_for_location.py:48,94`; the `trip-details` resource). Lifts `a name that is no
snake_case Python identifier`. Commit: `feat(target-python): wire names mapped to Python identifiers`.

*Done, 2026-11-15.* A path or query parameter and a resource name are cased by `toPythonName`; the params field keeps
the wire name as a `PropertyInfo` alias, as O does. O's 28 name rows are gone from the ledger. Lifting them exposed 23
more `a response that is not a declared model` rows (477) and two `a string of the date format` rows, which pinned O
evidence covers and no task owns yet (`f22-python-surface.md`). Still refused, no pinned SDK showing them renamed: a
keyword argument, a camelCase body field, option or method name, and two parameters of one Python name.

*Fix round, 2026-11-16 (combined with task 475 on `p2-lane-a`).* `IWrittenResource.names` stays the config names; only
the client, module, file and `types/` paths are cased, segment by segment, so hyphenated sub-resources are written
with Python names. Newly refused: a webhooks resource name that is no identifier, and two sibling resources of one
Python name (`f22-python-surface.md`, fix round note). Fix round 2 closes the open review items: one source for a
parameter's Python name, every O signature compared, and two more refusals (a resource named like a client member, a
method named like a sub-resource).
Fix round 3 (2026-11-21) adds one identifier-clash check over every resource, method and parameter name: refused are
a name a resource-class or client member has, a leading underscore on a resource or method, a resource or parameter
named `self`, and a `types/` module named like the package beside it (`f22-python-surface.md`, fix round 3 note).
Follow-up 476-S (2026-11-22) refuses a method, resource or parameter named like a name the generated module binds (an imported helper, a class-scope default or decorator, `extracted_files`), and a
parameter named like its method's params module (`f22-python-surface.md`, 2026-11-22 update).

### Task 477: responses that are not declared models (S)
- **Dated 2026-11-15 (controller, from the 476 report).** Lifting names showed every OneBusAway response is an inline object: 477 owns all 26 OneBusAway response rows, not 3, plus the two `a string of the date format` rows (`O types/schedule_for_stop_retrieve_params.py:15`).
*Depends on:* 428.
The remaining O cases (`O resources/current_time.py:51,58`), beyond what 436 wrote. Lifts `a response that is not a
declared model`. Commit: `feat(target-python): the remaining non-model responses`.

*Done, 2026-11-21.* An inline-object response of properties composing at most one model is the class
`<responseTypeName>` in its own `types/` module, extending the composed model (`O types/current_time_retrieve_response.py:26`)
or `BaseModel` (`H types/workspaces/peer_chat_response.py:8@9be4f05`, task 477 review); the method returns it and `api.md` links it. A date param is
`Annotated[Union[str, datetime.date], PropertyInfo(format="iso8601")]`, the `datetime` module imported whole, and
`Union[str, date]` in the signature (`O types/schedule_for_stop_retrieve_params.py:5,15`, `resources/schedule_for_stop.py:6,51`).
O's 26 response rows and 2 date rows are gone from the ledger; O keeps only `sent beside its scheme` (task 478).
Re-owned and gaps left (field order, acronym type names, alias links in `api.md`): `f22-python-surface.md`, task 477.

### Task 478: client-sent headers and a key sent beside its scheme (M)
- **Dated 2026-11-15 (controller, from the 475 report).** 478 also lifts the `a header parameter` refusal (436 re-owned it) for anthropic's `anthropic-beta` header on `beta.files.upload`/`download`, and the `sent by the client` rows on `messages.batches.retrieve`/`results`, from A's pinned evidence; without them anthropic cannot be written whole at 481.
*Depends on:* 428.
A header parameter the client already sends (`anthropic-version`: `A resources/models.py:89-101`, `_client.py:180`)
and an API key sent once beside its scheme (`O _client.py:381-386`; TS already treats the repeat as lossless). Lifts
`sent by the client` and `sent beside its scheme`; with the header-param work this unblocks A's `models.list`
auto-paging. Commit: `feat(target-python): client-sent headers and a key beside its scheme`.

*Done, 2026-11-22.* A header the client sends (`isClientManaged`) is left out of the method unless the SDK fills it as a
constant (`A resources/messages/batches.py:89-99`, `_client.py:180`). A key whose `send_as_query_param` repeats its
scheme's query parameter is sent by the scheme alone (`O _client.py:378-386`), so O is written whole. A header list
renamed by `x-stainless-param` is written as A's `betas`: a keyword argument after the others, a params field under its
alias, merged into `extra_headers` with `strip_not_given` (`A resources/models.py:12,48,77-80`). A's six
`sent by the client` rows and two `a header parameter` rows are gone; `models.retrieve`, `models.list` and both
`beta.files` methods now show `a list param of union items` (task 480), as do `messages.create` and `count_tokens`.
Not written: `beta.files`' fixed `files-api-2025-04-14` beta, which neither input carries (`f22-python-surface.md`,
task 478). Task 480 alone will not give A's `List[AnthropicBetaParam]`: the parity config declares no `anthropic_beta`,
so a ruling on declaring it is owed at task 481. *Fix round 1:* a streaming method merges the header list after its
timeout default (`A resources/completions.py:387-392`); a method whose only params field is a header list writes no
params module; the upload order is A's (merge, resource header, body; `A resources/beta/files.py:312-325`).

### Task 479: naming overrides (M)
*Depends on:* 428.
Honour the config's model naming overrides in Python type names and exports (`A types/__init__.py:121,143`). Lifts
`naming overrides`. Commit: `feat(target-python): model naming overrides`.

### Task 480: inline-object aliases, union list params, empty and map objects (M)
*Depends on:* 428.
`A types/content_block.py:22` (an alias of inline objects), `A types/content_block_source_param.py:13` (a list param
of union items), `A types/tool_param.py:15-30` (an object with no properties, or properties and a map). Lifts the three
matching refusals. Commit: `feat(target-python): inline aliases, union list params and map objects`.

*Done, 2026-11-22.* A declared model aliasing inline objects declares their classes before the alias
(`P types/realtime/realtime_audio_formats.py:9-36@5e36cd3`, newly pinned; the alias line as `A types/content_block.py:22-38`).
A list param of a union takes the container its variants agree on (`A types/content_block_source_param.py:14`,
`types/model_list_params.py:33`). An object with properties and a map in a params type is A's `…Typed` class,
`set_pydantic_config` and alias, before the twin's class (`A types/tool_param.py:9,12-34`). A is written whole: its
ledger is empty, and every checklist line, auto-paging on `models.list` included, is found in the written SDK. Still
refused and re-owned on F22: a method response alias of inline objects, the map shape outside a params type, an object
with no properties and no map, and a mixed union list.

### Task 481: F22 acceptance 2 on all three SDKs (S)
- **Dated 2026-11-15 (controller, from the 475 report).** 481 also closes two gaps with no other owner: acronym module names (`id_number.py`, `qa_create_params.py` where stainlex writes `idnumber.py`, `qacreate_params.py`; `I` evidence) and isaacus's ILGS group in `api.md` (`I api.md:65-72`).
*Depends on:* 475–480.
Re-run `python-surface.acceptance.spec.ts` with anthropic and OneBusAway written: every checklist item passes on each,
auto-paging exercised on A's `models.list`; the refusal ledger shrinks to rows re-owned with a reason. Update
`f22-python-surface.md`. Commit: `test(target-python): the F22 structural checklist on all three SDKs`.

*Done, 2026-11-28.* Every checklist item passes on A, I and O, module names and exception classes included, and the
ledger has no row. A run of initialisms is split in a module name (`id_number.py`, `qa_create_params.py`,
`url_pdf_source_param.py`); a closed enum both sides use has no params twin; I's ILGS group is listed in resource
order, so I's `api.md` is written byte-identical; the surface fixture declares `anthropic_beta` and two similar models,
labelled derived (controller ruling). Details and the gaps left: [F22 surface, part 2](../../02-spec/f22-python-surface-2.md).
