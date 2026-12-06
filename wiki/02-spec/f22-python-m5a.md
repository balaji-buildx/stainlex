---
id: F22
title: Python target, F22 after the M5a build (task 432) notes
status: notes
area: target
phase: 2
depends_on: [F22, F4, F20, F35]
stainless_keys: []
---

# Python target: F22 after the M5a build (M5 task 432)

Dated corrections of task 432, kept out of [Python](f22-python.md) to hold that page under the 400-line budget. Front
matter and `stainless_keys` stay on the main page. Evidence letters as on the
[observed output](../03-stainless-reference/python-output-observed-v1.md): A = anthropic-sdk-python v0.90.0 `@40155da`,
I = isaacus-python v0.16.0 `@12b6674`, O = OneBusAway python-sdk v1.31.0 `@b90fe1f`, H = honcho-python-core `@9be4f05`, L = lithic-python
v0.130.0 `@a345491`.

## Update, 2026-11-28 (task 432)

### The checklist retargeted (acceptance 2)

Acceptance 2 named lithic-python and anthropic-sdk-python. lithic-python is pinned for its surface only, so the
checklist was retargeted to A, I and O ([M5 design](../07-implementation/phase-2/m5-design-v1.md) §4). The text of
acceptance 2 on the main page is corrected to say so. Every item passes on all three SDKs since task 481, auto-paging
on A alone, as I and O have no paginated method ([structural checklist](f22-python-surface.md),
[part 2](f22-python-surface-2.md)).

### The defaults

- **`requires-python`.** With `options.python_version_range` unset, stainlex writes `>= 3.9`, as A, I and O do
  (`A pyproject.toml:22`, `I :20`, `O :20`; `defaultRequiresPython`). This corrects "Must do": no migrated SDK's own
  bound is read. The classifiers and the pyright and ruff targets follow the range, 3.9 to 3.14 by default
  (`PythonVersionRangeService`).
- **The package files** take the [design appendix](../07-implementation/phase-2/m5-design-appendix-v1.md) §C.1 values:
  hatchling 1.26.3, ruff line length 120, pyright 1.1.399 strict and mypy 1.17. No lock file is written (decision 10).
- **The client constants** are O's: a 60 s timeout, 2 retries, and connection limits of 100 and 20, which
  `client_settings.python.default_http_limits` replaces (task 411 notes above).

### The query default

With no `query_settings`, arrays are comma-joined and nested objects use brackets
([M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.3). I writes only `array_format="comma"`
(`I _client.py:140`); brackets is the runtime's own `nested_format` default (`O _qs.py:27`). The generated client
always passes both formats to `Querystring`, so the runtime's `array_format` default of `repeat` (`O _qs.py:26`) never
applies (task 411).

### The `Resource` suffix

Every resource class is `<Name>Resource`, with `Async<Name>Resource` and its wrappers (`I resources/embeddings.py:27,120`;
O the same). A's classes have no suffix (`A resources/models.py:24,155`). Which config chooses is UNCONFIRMED ([notes](f22-python-notes.md), item 5), so
the suffix-less form is not written and stays "phase 3, re-check on new evidence". The checklist compares module names,
not class names, so A's item still passes.

### Steady in `scripts/mock`

`scripts/mock` and `scripts/test` start Steady through npm at the pinned `@stdy/cli@0.22.1` (`O scripts/mock:33`;
D103 item 8; `steadyPackage`). Stainlex never runs Steady: its own e2e serves the spec from its Prism through
`TEST_API_BASE_URL` (task 431). The three omissions from O's script are on the [scripts page](f22-python-scripts.md).

### mypy required

Acceptance 5 names pyright and mypy, so both gate the generated package. The optional wording of
[stack decisions v3](../07-implementation/stack-decisions-v3.md) S11 is superseded by its note of 2026-11-14.
- **Status on this tip: not met yet.** Task 427 merged the pyright toolchain (seeded offline from npm). Its gate e2e,
  `test/e2e/m5-python-typecheck.e2e.spec.ts`, is not on `p2-integration`: it waits for the pyright and nox seeds.
- Task 427's run, before those seeds: mypy 1.17.1 on CPython 3.9.25 reports 2 errors on each of 16 fixtures, both in
  `noxfile.py` (`import nox` is not installed), and none elsewhere. pyright strict has never run.

### The `Python/*` codes

| Code | Raised? | Where, or what stainlex does instead |
|---|---|---|
| `Python/RequestParamShadowsDefault` | Yes, Error | The unwritable-shape finder, beside a refusal (task 417) |
| `Python/NameNotAllowed` | Yes, Note | A model named like a Python keyword, beside its refusal (task 417) |
| `Python/PublishingWithoutOIDC` | Yes, Warning | The SDK model's PyPI publishing findings (task 580, F39) |
| `Python/PyPiPackageNameDeprecated` | Yes, by `stainlex migrate` | The rename of `publish.pypi.package_name` to `project_name` |
| `Python/PackageNameNotAllowed` | Yes, Error (432-C, 2026-11-28) | A package name that is no snake_case identifier, beside its `Unsupported/NotYetWritten` refusal |
| `Python/DuplicateDeclaration` | Yes, Warning (432-C, 2026-11-28), named in its refusal's reason, see below | A model whose module another model, a method response or a method's params takes, beside that refusal (tasks 436, 477-479, 481) |

The catalogue documents a trigger for both ([diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md)).
Follow-up 432-C raises each beside its refusal (see [432-C](#432-c-the-two-codes-raised-2026-11-28) below).

### The model and params docstrings

Written since this task, retiring the writer's last `Unsupported/BehaviourNotWritten` Warning (task 409). The layout
is recorded in [observed output, part 4](../03-stainless-reference/python-output-observed-v1-4.md#the-model-and-params-docstring-layout-task-432-2026-11-28)
and laid out by `renderFieldDocstring` and `renderClassDocstring` (`python-docstring.constant.ts`).
- **Where.** A model's, inline object's and params field's description is its docstring. A model's or inline
  object's description is its class docstring, a model's params twin included. A method's params class, a page and a
  `TypeAlias` model have none.
- **The SDK model** now carries an inline object's own description (`IObjectTypeReference.description`), from its
  schema or the undeclared schema a `$ref` names. The TypeScript writer does not read it, and its output is
  byte-identical.
- **The check.** `python-docstrings.acceptance.spec.ts` builds I and O whole and compares every class and field
  docstring of each written `types/` module with the pinned one. Every docstring of O's written modules matches, 472 of its 476 (the other 4 are in its
  stale modules, which no config writes); all 178 of I's are compared. The spec asserts both counts. I matches too (its ledger,
  `test/fixtures/target-python/surface/docstring-differences.json`, has been empty since follow-up 432-D, 2026-12-06; it held 21 pairs of a description the SDK model read from elsewhere). A is laid out by the same rules, but its derived, trimmed config files its classes in other
  modules, so its layouts are pinned in the unit spec instead.
- **A nullable field documented by its variant (follow-up 432-D, done 2026-12-06).** For `oneOf: [X, null]` beside a
  description of its own, I writes X's description, in Python and TypeScript alike
  (`I types/reranking_create_params.py:72-73`; `isaacus-typescript src/resources/rerankings.ts:140-143@3c85fd30`),
  as Anthropic 0.85.0 does for a nullable `$ref` (`genericMetadataWins`). `NormalizerService.resolvePropertyDescription`
  now applies that rule to an inline variant under normalizer V1, with the same `Schema/NormalizerV1Difference` Warning.
  **Moves TypeScript output**: a V1 TypeScript build documents such a property with its variant's description. Only I's
  spec has the form (a scan of the pinned anthropic, hypeman, grid, honcho, lumaai, onebusaway specs finds none), and I's TypeScript
  parity row is refused by phase 3, so no parity count moves (hypeman-ts stays `[0, 80, 1]`). UNCONFIRMED: V2 keeping the property's
  own (no V2 pin has the form), and a variant's description over a property with none of its own (no pin has it, so
  the property stays undocumented).
- **UNCONFIRMED:** the cases listed at the foot of the layout record, among them a fence's code, which A reformats and
  stainlex keeps as written, and the escapes, made in one left-to-right pass: a backslash that starts a Python escape
  is kept, any other backslash (and `\N` always) is doubled, a `"` that another `"` follows is escaped, and on the
  one-line form so is a `"` that ends the text. So a module always parses (Python rejects `\x` without two hex digits
  and an unknown `\N{…}`, and the generated pytest settings turn the warning for `\d` into an error), which
  `python-docstring-escapes.process.spec.ts` checks with the seeded CPython (task 432, fix round 1).
- **Loaded, not only compared (2026-11-28, throwaway, not committed).** A, I and O written whole and run through
  `RuffFormatter`: formatting is idempotent and changes no docstring line, and the formatted I and O docstrings compare
  as before (O and I exact). CPython 3.14.3 `-I -W error -m compileall` passes on all three, and every
  `types` module of each imports with httpx and pydantic 2 under `PYTHONWARNINGS=error`. No conformance or
  determinism fixture holds a model description, so those runs do not exercise the docstrings.

### Re-owned and refused, with owners

Design §5's Python items, and what the M5a tasks left refused or unwritten, each with its owner.

| Item | State | Owner |
|---|---|---|
| `use_eager_iterables` | `Config/NotYetHonoured`; the type ships unwired (task 430) | Phase 3, re-check on new evidence (§5) |
| The idempotency-header configuration shape | The behaviour is written to the contract (task 415) | Phase 3 (§5) |
| Page names beyond the configured scheme | `page_number` written from H (task 434); `offset`, `cursor_url`, a `page_number` with no current-page field, a top-level array page and `continue_on_empty_items` refused | Phase 3 (§5); the F35 coverage gap waits on them |
| Webhooks | Written from L (ON-49, task 416); an unset `standardwebhooks_extra_name` refused | Phase 3 (ON-49) |
| WebSockets | Refused whole (task 416) | Phase 3 (§5) |
| Server variables and option default values | Refused (task 435), so `client-core` is written from its reduction | Phase 3, re-check on new evidence |
| The five reasons of task 480 and the date shapes of task 477 | Refused; no checklist config meets them | Phase 3 ([surface](f22-python-surface.md)) |
| Acronym type names | Written since 2026-12-06: an `id` word after another word is `ID`, its plural `IDs` ([F22 surface notes](f22-python-surface-2.md)) | Done (follow-up 481-T) |
| The `$shared` group of `api.md` (`# Shared Types`) | Written since 2026-12-06 | Done (follow-up 481-S) |
| TS `# ILGS` placement in `api.md` | Written in resource order since 2026-12-06 | Done (follow-up 481-U) |
| The method docstrings and the wrappers' property docstrings | Written since 2026-11-28 ([432-M](#432-m-the-method-and-wrapper-property-docstrings-2026-11-28)) | Done (follow-up 432-M) |
| `README.md` beside: organisation files, `MIGRATION.md`, `scripts/mock-spec.json` | Core raises `Unsupported/BehaviourNotWritten` for each, owner "phase 3, re-check on new evidence" (re-owned by task 433: A, I and O pin no content for them) | Phase 3 ([M5a proof](../07-implementation/phase-2/m5a-proof-v1.md)) |
| A nullable field documented by its variant | Written with the variant's description under normalizer V1 (2026-12-06) | Done (follow-up 432-D) |

### 432-M: the method and wrapper-property docstrings (2026-11-28)

Built. Read from the pinned caches only (A, I, O; P = openai-python v2.53.0 `@5e36cd3`), laid out by
`renderMethodDocstring` and `renderWrapperPropertyDocstring` (`python-method-docstring.constant.ts`), with the field
docstring's `readFieldBlocks` and its one-pass `escapeLine` reused.
- **Text.** The operation's `description`, else its `summary` (`O resources/agency.py:54-55`, where both are set and
  the description is written; `O resources/block.py:54-55`, summary only). The SDK model now carries both
  (`IMethodModel.summary`, `.description`); the TypeScript writer does not read them.
- **One line.** A method with no argument besides the request options and a text of one line is `"""config"""`
  (`O resources/config.py:52`). The limit is the field docstring's 79 characters (UNCONFIRMED for a method).
- **Opening.** The opening `"""` stands alone (`O resources/agencies_with_coverage.py:52-55`, `O resources/agency.py:54`),
  unless a line of the first paragraph, wrapped at 80, holds a sentence end that more text follows on the same line:
  the paragraph is cut there, the part before going on the opening line and the rest keeping its wrapped lines after a
  blank one (`A resources/messages/batches.py:100-108,143-149`; P `@5e36cd3` `resources/files.py:73-77` and
  `resources/images.py:66-68`). A sentence that ends at the end of a wrapped line is not cut
  (`P resources/images.py:619-621`, repeated at `:745`, `:871`, `:1624`, `:1750`, `:1876`, where "Creates an image given
  a prompt." ends line one and its link fills line two). Narrowed in fix round 1 (2026-11-28): this one rule fits every
  pinned case, but A's spec cannot be tied to its SHA and P's is not pinned, and no I or O method has such a paragraph,
  so it is UNCONFIRMED.
- **`Args:`.** Written when the signature has any argument besides the request options, even with none documented
  (`O resources/agency.py:57-64`), never otherwise (`O resources/agencies_with_coverage.py:52-55`). An entry per
  documented argument, in the signature's order, so each stream overload in its own (`A resources/completions.py:111,209`),
  a header argument after the keyword ones (`A resources/models.py:62-65`), an undocumented one left out
  (`O resources/routes_for_location.py:60-75`). An entry's description wraps at 80 columns not counting `name: `, its
  later lines and paragraphs 4 deeper (`I resources/embeddings.py:65-91`), with no summary split
  (`O resources/arrivals_and_departures_for_location.py:80-81` against the field's
  `O types/arrivals_and_departures_for_location_list_params.py:29-32`). The four request-option entries close it, fixed
  (`O resources/agency.py:58-64`, `I resources/embeddings.py:93-99`).
- **Overloads.** Each stream overload carries the docstring before its `...`; the `@required_args` implementation has
  none (`A resources/completions.py:69-152,367-386`).
- **Wrapper properties.** `with_raw_response` and `with_streaming_response` carry the fixed text and
  `For more information, see https://www.github.com/<production_repo>#<anchor>`, the repository without its
  `#branch` (`I resources/embeddings.py:30-35,40-44` and I's `isaacus-dev/isaacus-python`; `O resources/agency.py:26-31,36-40`
  and O's `OneBusAway/python-sdk`). The client's properties and the sub-resource accessors have none
  (`I _client.py:128-134`, `I resources/classifications/classifications.py:20-22,73-75`). `production_repo` is now on
  the SDK model (`IPythonTargetModel.productionRepo`).
- **UNCONFIRMED, not written.** A path argument's entry: A writes one (`A resources/models.py:63`, its spec giving the
  description on the parameter and its schema), O writes none (`O resources/agency.py:57-64`, its spec on the parameter
  only), and neither spec can be tied to its SHA. An `idempotency_key` entry: no pinned method takes one. A
  deprecation line: A's deprecated `count_tokens` has none in its docstring. The docstring of a method with neither
  description nor summary (none pinned), and the wrapper docstrings without `production_repo`. A's and P's
  other opening-line forms (`A resources/beta/files.py:80`, `P resources/files.py:205`), which no rule here explains.
- **The check.** `python-docstrings.acceptance.spec.ts` builds I and O whole and compares every method and
  wrapper-property docstring of each written `resources/` module with the pinned one: I's 38 and O's 176, async twins
  included, member by member (class lower-cased, as follow-up 481-T leaves acronym casing apart). The text is compared
  as written, the spacing of the entries exactly, and the `Args:` entries as a set, each entry's whole text, since
  stainlex's keyword order is not O's in nine methods (the ordering gap task 634 owns). All match; the ledger
  (`test/fixtures/target-python/surface/method-docstring-differences.json`) held I's `dimensions` and `top_n` entries
  (follow-up 432-D, the field documented by its variant) until 2026-12-06 and is empty.

### 432-C: the two codes raised (2026-11-28)

- **`Python/PackageNameNotAllowed` (Error).** Raised by the finder beside the refusal of a package name that is set and
  no snake_case identifier Python imports as it is (`listPackageNameErrors`); stainlex's reading of the catalogue's
  "invalid" (UNCONFIRMED). It has no spec node, so core locates it at `targets.python`, not `targets.python.package_name`.
  An unset package name raises nothing.
- **`Python/DuplicateDeclaration` (Warning).** Raised at the model beside each refusal of a model whose module another
  type of the same Python name takes (`PythonModelShapeFinder.findModuleClashes`): an earlier model (`a module name
  another model has`; by a `python` `type_name` or by initialisms), a method response's alias or class (`a module name a
  method response has`), or a method's params (`a module name a method's params has`), each two types of one name
  (fix round 1 added the last two). A clash with `self`, a member or an import is not two types, and a `…Typed` class
  clash is a writer refusal with no model to place it on, so neither raises it.
- **Named in the refusal (fix round 1, 2026-11-28).** Core reports a Warning only for a target with no refused shape
  (`TargetBuildService.reportUnwritableShapes`, `packages/core/src/services/target-build.service.ts:108-111`, ruled to
  stay), so each of those refusals' reasons ends `(Python/DuplicateDeclaration)`, which a user does see.

### The floor

Met, as the controller's ruling reads it (task 425; [conformance gate](f22-python-conformance.md)): every written
scenario is covered, `121 − 35 − 5 = 81` on `sync` and `121 − 35 − 4 = 82` on `async`, with 0 `fail`. Rerun on this tip
(2026-11-28, CPython 3.14.3 × Pydantic 2.12.5): `test/e2e/m5-python-conformance.e2e.spec.ts`, which asserts those counts
exactly, passes, as do `m5-python-generated-tests` (68 and 108 tests, none skipped) and `m4-python-skeleton`. The
design's literal floor of 101 is not met: ON-65's listed `notWritten` rows stand between, so the ruling is what
the gate checks.

### F4

Task 432 adds no diagnostic code, so F4 gains no row. Follow-up 432-C raises two catalogued codes and adds none.
The Python writer no longer raises `Unsupported/BehaviourNotWritten` from its inspection. Core still raises it for the three artefacts above.
