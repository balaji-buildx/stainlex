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
| `Python/PackageNameNotAllowed` | No | A package name that is no snake_case identifier is refused as `Unsupported/NotYetWritten` |
| `Python/DuplicateDeclaration` | No | Two Python names that clash are refused by the one clash check (`toNameClashRefusal`, tasks 476, 479) |

The catalogue documents a trigger for the two unraised codes
([diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md)). Raising the documented code beside the
refusal is owned by follow-up 432-C.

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
  stale modules, which no config writes); all 178 of I's are compared. The spec asserts both counts. I matches but for 21 pairs in a
  ledger (`test/fixtures/target-python/surface/docstring-differences.json`), each a description the SDK model reads
  from elsewhere (below). A is laid out by the same rules, but its derived, trimmed config files its classes in other
  modules, so its layouts are pinned in the unit spec instead.
- **A nullable field documented by its variant (follow-up 432-D).** For `oneOf: [X, null]` beside a
  description of its own, I writes X's description, in Python and TypeScript alike
  (`I types/reranking_create_params.py:72-73`; `isaacus-typescript src/resources/rerankings.ts:140-143@3c85fd30`).
  The SDK model reads the field's own. Changing that moves the TypeScript output, so it needs its own task.
- **UNCONFIRMED:** the cases listed at the foot of the layout record, among them a fence's code, which A reformats and
  stainlex keeps as written, and the escapes, made in one left-to-right pass: a backslash that starts a Python escape
  is kept, any other backslash (and `\N` always) is doubled, a `"` that another `"` follows is escaped, and on the
  one-line form so is a `"` that ends the text. So a module always parses (Python rejects `\x` without two hex digits
  and an unknown `\N{…}`, and the generated pytest settings turn the warning for `\d` into an error), which
  `python-docstring-escapes.process.spec.ts` checks with the seeded CPython (task 432, fix round 1).
- **Loaded, not only compared (2026-11-28, throwaway, not committed).** A, I and O written whole and run through
  `RuffFormatter`: formatting is idempotent and changes no docstring line, and the formatted I and O docstrings compare
  as before (O exact, I the 21 ledger pairs). CPython 3.14.3 `-I -W error -m compileall` passes on all three, and every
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
| Acronym type names, the `$shared` group of `api.md`, TS `# ILGS` placement | Open | Follow-ups 481-T, 481-S, 481-U |
| The method docstrings and the wrappers' property docstrings | Not written, with no Warning | Follow-up 432-M |
| `README.md` beside: organisation files, `MIGRATION.md`, `scripts/mock-spec.json` | Core raises `Unsupported/BehaviourNotWritten` for each, owner "phase 3, re-check on new evidence" (re-owned by task 433: A, I and O pin no content for them) | Phase 3 ([M5a proof](../07-implementation/phase-2/m5a-proof-v1.md)) |
| A nullable field documented by its variant | Writes the field's own description | Follow-up 432-D |

### The floor

Met, as the controller's ruling reads it (task 425; [conformance gate](f22-python-conformance.md)): every written
scenario is covered, `121 − 35 − 5 = 81` on `sync` and `121 − 35 − 4 = 82` on `async`, with 0 `fail`. Rerun on this tip
(2026-11-28, CPython 3.14.3 × Pydantic 2.12.5): `test/e2e/m5-python-conformance.e2e.spec.ts`, which asserts those counts
exactly, passes, as do `m5-python-generated-tests` (68 and 108 tests, none skipped) and `m4-python-skeleton`. The
design's literal floor of 101 is not met: ON-65's listed `notWritten` rows stand between, so the ruling is what
the gate checks.

### F4

Task 432 adds no diagnostic code, so F4 gains no row. The Python writer no longer raises
`Unsupported/BehaviourNotWritten` from its inspection. Core still raises it for the three artefacts above.
