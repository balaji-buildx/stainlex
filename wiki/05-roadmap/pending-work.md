---
title: Pending work by phase
status: living list, updated 2026-11-07 (M2a close, task 57; M2b close, part 1)
---

# Pending work by phase

**Stainlex** is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. This page lists every piece of work that is known but not yet done, ordered by
the phase that owns it. Phases come from the [build order](build-order.md), and phase 1's milestones come
from the [phase 1 plan](../07-implementation/phase-1-plan-v1.md).

Where an item came from a review ruling, the ruling id is given. Rulings live in the execution ledgers under
`.superpowers/sdd/m1a-*-plan-v1/progress.md`:
- M1–M77 come from the model plan.
- F, T and S rulings come from the config and spec plans.
- M0's rulings are in [M0 rulings](../07-implementation/phase-1/m0-rulings-v1.md).

Tick an item off by deleting it once it lands, and note in its commit where it went.

---

## 0. At the M1b stop (now)

**Dated note, 2026-11-05.** The user settled the [M1b names page](../07-implementation/phase-1/m1b-names-to-confirm-v1.md)
([D56, D57](../06-decisions/decision-log-phase-1.md)), so its items are dropped from the list below: the
names and the UNCONFIRMED register (rows 1, 2, 7 and 9 stay labelled), the F7 acceptance 2 rewrite,
T38-a, the lone-`allOf` form of [Q33](../06-decisions/open-questions.md), the kind splits, the memo
convention, the digest-only refusal and I1's fix shape. Still open from that page: the memory-heavy runs
and the `.superpowers/sdd/` question, below.

**Dated note, 2026-11-06.** The user closed the M1a items above ([D59](../06-decisions/decision-log-phase-1.md)):
the `ISdkModel` review, the M1a names and the M1a rulings. The benchmark test-value fix landed in M1b
([D58](../06-decisions/decision-log-phase-1.md)); its final acceptance run is postponed by the user (run 2 was
stopped by the memory watchdog while other applications held the memory). `m1b-pipeline` is pushed up to
`f237376`; later commits are local. Still open from §0: the benchmark acceptance run, pushing, and deleting
`.superpowers/sdd/`.

**Dated note, 2026-11-06 (later).** M1b is closed and merged:
- the benchmark acceptance run passed at `8a64ded` ([benchmark](../07-implementation/phase-1/m1b-benchmark-v1.md));
- PRs #1 (M1a) and #2 (M1b) are merged into `main` at `e73270d`.

**Dated note, 2026-11-06 (M2a step 0).** Three rows are removed as closed: the benchmark's final numbers (done at
`8a64ded`), "decide whether to push or merge `m1-pipeline`" (stale, merged in PRs #1 and #2), and "watch the line
caps", superseded by the M2a line-cap splits (foundation tasks 2-4) and the measured table in the
[M2a foundation plan](../07-implementation/phase-1/m2a-foundation-plan-v1.md). "Enum output beyond M0's primitive" is
stale after M1b and is struck from the F10-F19 row in §2.

M2 is planned in the approved [M2 design](../07-implementation/phase-1/m2-design-v1.md)
([D60–D78](../06-decisions/decision-log-phase-1-m2.md)), as three milestones, M2a, M2b and M2c. **M2a starts
now on `m2a-runtime`, branched off `main`.** The §2 items move into the design's milestones. They are
ticked off here as they land.

### Waiting on the user
- [x] Review the [`ISdkModel` review](../07-implementation/phase-1/sdk-model-review-v1.md) and its open
  questions.
- [x] Confirm or rename everything on [M1a names to confirm](../07-implementation/phase-1/m1a-names-to-confirm-v1.md).
- [x] Accept or overturn the M1a rulings. The ones that cost most if wrong:
  - M43: models under sub-resources are refused.
  - M39: a method under `$shared` is an Error.
  - M46/M74: the status rule.
  - M59/M63: the scope of the relative-path rewrite.
  - M66: `workspace status` prints its findings.
  - M75/M76: the shipped fallbacks.
- [ ] The M1b names page is now confirmed (2026-11-05): decide whether to delete `.superpowers/sdd/`.

### Engineering
- [ ] The Linux leg, carried from M0 and still open:
  - `pnpm check` and the e2e suite on Linux;
  - the POSIX process-group kill;
  - the real `NodeFileWatcher` on Linux and macOS;
  - the no-hard-link fallback of `workspace init` on a real FAT/exFAT volume.
- [ ] D51 hardening: a committed junction or symlink inside the repository that points at a UNC share is
  still realpath'd, so it reaches the network. Follow links one hop at a time with a lexical check per hop
  (M1a fix wave, residual concern 1). Not reachable by a spec edit alone.
- [ ] `child-process.service.spec.ts` failed once under full-suite load during M1b Task 30 and passed alone and on rerun. Capture the cause if it recurs.
- [ ] Regenerate `wiki/_exports/`. It has not been regenerated since before M1a.

---

## 1. Phase 1 · M1b — real APIs build

M1b's items landed in tasks 25–48 on `m1-pipeline` (2026-11-02 to 2026-11-04); the M1b close commit
records where each one went. Its whole-branch final review ran on 2026-11-04 and its fix wave
followed (§0 lists what waits on the user). What M1b left for
later is in §2 and on each feature page's **M1b status** note.

---

## 2. Phase 1 · M2 — runtime contract and the TypeScript target

- [x] F19 (moved from M1b): `readOnly`/`writeOnly` are left out of inline request and response types
  (ruling F-d), but not inside a declared model used in a request, nor consistently inside a
  normalizer-V2 shared type used on both sides of the wire (M1a fix wave, I4); and sent defaults
  (`x-stainless-useDefault`) on declared-model and composed types are not checked against the model,
  so an enum model's default is sent unchecked. **Done 2026-11-07 (M2a task 51, M2-Q40; F19 dated note).**
- [ ] F19 (M2, ruling P10-a): a path parameter that is a list, an object, a list or object model, or a
  union with such a variant, refused as `pathParameterType`.
- [ ] F19 (M2, D5 concern 3, 2026-11-06): a `+json` request body such as `application/scim+json` is sent
  with `Content-Type: application/json`, not its own media type (Prism accepts it).
- [x] F21: no resource type reaches the root `src/index.ts` (ruling T31-c, Task 31); the reference
  SDK's root exports are F21's public surface. **Done 2026-11-07 (M2c task 118):** every top-level
  resource is a static of the client and every type `src/resources/index.ts` exports is in the
  client's namespace (`Acme.Account`), and the six root re-export modules AN publishes are written
  (AN-M2c 11 and 13). Executable parity coverage of the root and namespace exports is assigned to
  `surface.check-2-diff` (M3, ruling OD-56); no parity case covers them yet.
- [ ] F11 (task 42): a non-Latin-1 basic credential under `disable_base64` has no generate-time
  diagnostic (the UNCONFIRMED label stays on F11, not in the shipped runtime comment); and
  `disable_base64` on a bearer or API-key scheme is refused without a cited source (labelled
  UNCONFIRMED in code and on F11 since the M1b final fix wave).
- [ ] F13: the `<pkg>/pagination` consumer test resolves the package through tsconfig `paths`, because
  the writer emits no `package.json` for that fixture (Task 43).
- [ ] F21 (moved from M1b): the SDK model carries no parameter descriptions, so a params field's doc
  comment is its `Path param:`, `Query param:` or `Body param:` prefix alone, where the reference SDK
  writes the description after it; and a rename rule for params fields whose local name is reserved
  or taken (refused as `unsafeLocalName`).
- [x] F11 (moved from M1b; task 42 built bearer, basic and header API-key auth): OAuth2 client
  credentials, refused as `oauth2ClientCredentials`; F11 acceptance 1–5. Per-endpoint security and an
  API key in the query are written since M2a protocol tasks 42 and 43, and `multipleSecuritySchemes` is
  gone. **Done 2026-11-07 (M2a protocol tasks 44–46):** the refusal is retired, and the `f11-*`
  conformance scenarios pass (F11 dated note).
- [ ] F11 (owner phase 2): an API key in a cookie is refused as `unsupportedSecurityScheme`.
- [ ] F11 (M2, ruling P12-b): a config that binds no option to a scheme some configured operation requires
  (its own `security`, else the root list, unless `{}` is an alternative) is refused as
  `missingCredentialOption`, because the client would send no credential. A bound digest option does not
  count (decision M10, 2026-11-05). Stainless may build it as a credential-less SDK
  (UNCONFIRMED, D38). Reading the `security` lists in full (choosing an option set per operation,
  `ClientOpt/UnnecessarilyRequired`) stays here.
- [x] F11, F20 (M2, ruling P12-c; done in M2c task 122, 2026-11-07: tests set `testCredentialOptionNames` and `required_in_tests` options, and E2E case 4b now fails for a `multipleOf` its test value breaks): generated test clients set only required options, so a client whose
  credential options are all `nullable: true` sends nothing in its tests and every authenticated operation
  fails against the mock. Either fill one satisfiable alternative's options in the tests, as Stainless
  appears to (UNCONFIRMED), or refuse an all-nullable credential set.
  E2E case 4b (`test/e2e/m0-walking-skeleton.e2e.spec.ts`, a build whose test step fails) relies on this gap
  (it binds a nullable key so that lint passes and the tests send no credential): when this is fixed it needs
  a new trigger, such as a spec constraint Prism rejects (for example a `pattern` the placeholder test
  value cannot meet, once checked to lint clean).
- [ ] F6 (moved from M1b): a parameter's own OpenAPI `deprecated`, on a Parameter Object or its schema,
  is not read (`IParameterModel.deprecation` is `null` for path, query and header parameters). The
  TypeScript form is F21's; how Stainless marks a deprecated query or header parameter is UNCONFIRMED.
- [ ] F6: the response-kind check for a followed `$ref` is a heuristic, so a schema holding only
  `description` with `enum`, `format`, `additionalProperties` or `not` passes as a response (Task 41
  re-review).
- [ ] F13 (moved from M1b; task 43 paginates TypeScript): `x-stainless-pagination-property` keys other
  than `purpose` on a spec schema (`Config/NotYetHonoured`, Note); a method a scheme would page but
  whose response is unwrapped (`Config/NotYetHonoured`, ruling T43-a); the per-item `<Items>Page`
  alias; and `continue_on_empty_items` on an `offset` or `page_number` scheme with no stop field,
  refused with `Config/NotYetHonoured` (Error) at the key since the M1b final fix wave (I1): honouring
  it needs a stop rule Stainless documents.
  **Dated note, 2026-11-07 (M2a tasks 53–55):** the `<Items>Page` alias is done (task 54), and the F13
  `pagination` conformance row passes (task 55, F13 dated note). The spec-schema keys moved to an M3 row
  (OD-7). T43-a (M2-Q39) and the `continue_on_empty_items` stop-field refusal stay open here, owner F13.
- [ ] F7 (moved from M1b): the TypeScript naming overrides other than a declared model's `type_name`
  (`namingOverride`); a union all of whose variants TypeScript omits (`emptyUnion`); `param_model`'s
  conversion helpers ([Q29](../06-decisions/open-questions.md)); and a params form for
  `force_params_generation`, which is read but writes nothing (36-R1).
- [ ] F35: a scalar composition that only a request body composes is not recorded by the test-value
  render (P5 fix, round 3).
- [x] F19 (formats): the `query_settings` formats `repeat`, `indices` and `dots` were refused with
  `Config/NotYetHonoured` since M1b task 38. **Done 2026-11-07 (M2a tasks 47 and 48, 52):** every format is honoured,
  the runtime's encoder sends each one (F19 dated note), and the `f19-*` conformance scenarios pass. A `content`-serialised
  query parameter is sent JSON-stringified since M2a task 50 (M2-Q46).
- [ ] F19 (still open): a header or path parameter serialised with `content` is still refused as
  `contentSerialisedParameter`; a JSON body with properties or composed models beside `additionalProperties`
  (ruling R34) is refused as `jsonBodyWithoutFields`, owner phase 2; cookie parameters, owner phase 2; and a list or
  object path parameter is refused as `pathParameterType`, owner M2. The whole-body and positional forms of M1b
  task 40 stay UNCONFIRMED (ruling M48).
- [ ] F8/F15 (M2): `x-stainless-param: false`, `Config/NotYetHonoured`; a request or success response media
  type `x-stainless-only` keeps from TypeScript, refused as `excludedMediaType` or `excludedResponseMediaType`.
  **Dated note, 2026-11-07 (M2b task 86):** not ticked. Both refusals still stand, now owned by `F15 (phase 2)`
  in the TypeScript writer's owner table.
- [ ] F10–F19 runtime contract, F20 conformance suite, and F21 complete. That includes the `targets.node`
  alias (R17). **Dated note, 2026-11-06:** "enum output beyond M0's primitive" is stale and ticked off; M1b
  wrote enum output.
  **Dated note, 2026-11-07 (M2b task 86):** not ticked. M2b built F14, F15, F17 and the F20 command and matrix runner,
  but F20's acceptance 1, 2 and 5 and F21's close are open. Each item is on the
  [M2b close page](pending-work-m2b-close.md).
- [ ] F18: the real `APIPromise` with `.asResponse()`/`.withResponse()`, and `_thenUnwrap` given the
  published body (task 19).
  **Dated note, 2026-11-07 (M2a close, task 56):** `.withResponse()` is proven against the reference SDK by
  parity case `wire.models.retrieve.raw-response` (client task 23). `.asResponse()` and `_thenUnwrap` have no
  recorded proof in this task, so the row stays open. Owner: F18, M2b with F14's streaming responses.
- [ ] F34: an `api.md`/snippet writer that honours `IMethodModel.isDocumented` (M42).
- [ ] F35 completed. Make generated test values type-derived from examples, enums and formats.
- [x] G47-I6, process control. **Done 2026-11-06 (M2a foundation task 6):** Prism is launched through
  `IProcessLauncher`, which is bound to `ChildProcessService`, so `stop` and `kill` tree-kill it.
- [ ] `lint --watch --format jsonl`. Today `--watch --format json` is a usage error.
- [ ] `Unsupported/ConstantNotEmitted` is reserved. Raise it once a target lacks `constants.package`.
- [ ] F7 (M1b final review, row 16): a union normalizer V1 merges in one place may carry its overrides
  at a direct use elsewhere, so the merge's report says nothing carries them; for a `go`-only entry
  that is a harmless false Note (Task 33 re-review).
- [ ] F11 (row 21): the refusal of a misplaced `x-stainless-auth` key gives one generic message for
  `scheme_keyword` and `disable_base64`; name the key that is misplaced (Task 42).
- [ ] F6/F7 (row 25): a parameter's own `x-stainless-skip` is reported `Config/NotYetHonoured` rather
  than honoured; reported, not silent (Task 35).
  **Correction, 2026-11-06** (M2a foundation plan, Cross-plan assumption 1): none of the 60 lint Errors sits on a
  parameter. They are 37 skips on component-schema roots (36 `["terraform"]`, 1 `true`), 3 skips `true` on
  `allOf` entries, 1 skip `["terraform"]` on a request-body schema, and 19 deprecation messages on
  component-schema roots (56 component-root sites, 54 schemas). A parameter's own schema is still honoured by
  Task 9; the 11 `OAS/ExtensionMisplaced` Warnings are the parameter and operation placements.
- [ ] F21 (row 44): the client methods `open`, `ping` and `close` are checked by text assertions only;
  add type-level or wire tests in a test-hardening pass (Task 40).
- [ ] Composition root (M1b final review M17, predates M1b): `TransformTargetService` is built twice in
  `openapi.module.ts`, and `typescript.module.ts` and `artefacts.module.ts` each build a
  `ModelNamingService` apart from `sdk-model.module.ts`'s. Share one instance each.

- [x] F18, F21 (added 2026-11-07 by M2a task 57, from the client task 34 review, concern 3): the generated
  `index.ts` does not re-export `Logger` and `LogLevel`, as the reference SDK's `client.ts` does. The fix is
  `type Logger` and `type LogLevel` beside `type ClientOptions` in `ClientFileService.buildIndexFile`, plus a
  parity row. Owner: the M2c F21 surface-parity pass. **Closed 2026-11-07 (M2c task 118 fix round 1,
  ruling OD-56):** the premise was wrong. AN re-exports `Logger` and `LogLevel` from `client.ts` only; its
  `index.ts` does not (reference row AN-M2c 12). The generated client file re-exports both, as AN's does,
  and `index.ts` does not. No parity case was added: executable coverage of the root exports is assigned
  to `surface.check-2-diff` (M3).

### Deferred minors carried from M1a, by owner

Moved here from §0 at the M1b final review (row 58). Each names its owner.

- F4: multi-owner diagnostic categories take their first owner, so `Transform/*` is filed under F2
  instead of F5; `Config/NotYetHonoured` is raised once per occurrence, where one finding per
  extension with a count would be less noisy.
- F2: a JSON parse error with no V8 position falls back to 1:1; one misspelt `deprecated`-map key
  under a method gives up to four `Config/SchemaViolation` findings.
- F6: a repeated `unspecified_endpoints` entry for a configured endpoint warns once per entry;
  `listWrittenResources` does an O(n²) path-claim scan.
- F42: the remaining `workspace init` faults (`ENOSPC`, `EISDIR`, `ENAMETOOLONG` and `EBUSY` still
  exit 3, and the `rmSync` after a successful write is unguarded, review M3); a `.stainless/`
  directory created after `lint --watch` starts is not watched (M69); a workspace file's
  `stainless_config` outside the start directory goes unwatched when discovery refuses; mixed-separator
  and drive-letter-case Windows roots are not matched; the CLI reporter could name the actual cause of
  a failed target instead of hedging.
- F1: placed components are dropped when the root `components` section is not an object; odd
  component file names are not checked; the mapping-reference heuristic is UNCONFIRMED; Swagger roots
  lose YAML source key order; the remote-fetch timeout test covers only a stall before the response
  headers arrive; the `$ref` scan descends into example and default data.
- F8: extensions on security schemes, path items and webhooks are always reported as Notes;
  `x-stainless-naming` categories that are well-formed but unknown are carried unvalidated.
- F7: `ICustomCasingModel.snake` is unused by `toFileName`; for the 3.1 `type: [object, 'null']` plus
  `x-stainless-empty-object`, confirm the reader sets `isEmptyObject`; an empty-object parameter
  `$ref` that reaches a declared model through an undeclared alias loses its model name; `$client`
  methods are ignored for `Model/Recommended`.
- F21: the unmodelled-kind mapper is a two-way ternary.

---

## 3. Phase 1 · M3 — close the phase

- [ ] The first public-surface parity check. Its reference is Anthropic (D27).
- [ ] The same build byte-identical on Windows and on Linux CI.
- [ ] CI green on both operating systems. Make the phase gate pass, with each built feature at `status: built`.
- [ ] F4's machine-applicable `fix` patch. It is the only thing holding F4 at `in-progress` (M74).
- [ ] Mark F3, F6, F7, F8 and F42 `built` once their remaining criteria pass. Each page says what is left.
- [ ] F13 (OD-7, added 2026-11-07 by M2a task 55): honour `x-stainless-pagination-property` keys other
  than `purpose` (`from_header`, `is_top_level_array`, `required`) on a spec schema. They raise
  `Config/NotYetHonoured` (Note) until then; the design needs a per-method schema overlay and a rule for an
  ambiguous wire-name match.
- [x] Parity gate, M2 widening (added 2026-11-07 by M2a task 55 review): parity case `page-result` stays an
  expected failure because the derived parity `stainless.yml` has no `pagination` block, so the generated
  `models.list` returns the plain body where the reference SDK returns a `Page`. Once a scheme is derived,
  two more differences are expected to surface: the reference fills an absent `has_more` with `false`
  where the generated page keeps `null`, and the page's `options` object may not match key for key. Owner:
  the parity gate's M2 widening, not F13.
  - **Done, 2026-11-08 (M2c task 137, OD-75).** The parity `stainless.yml` now derives a `cursor` scheme `page`
    from the reference SDK's `Page` (`src/core/pagination.ts`), and `models.list` is `paginated: page`.
    `page-result` passes at `M2`, `options` included. Prism's example sets `has_more`, so the absent-`has_more`
    difference is not exercised. The parity tally is 49 passed and 3 skipped
    ([parity gate plan](../07-implementation/phase-1/parity-gate-plan-v1.md) §15).
- [ ] F6, F21 (added 2026-11-07 by M2a task 56, from M1b Task 40 review minor 4): a renamed path field is
  untested in `request-entry.service.ts`'s
  `renderPath` value map. A positional path rename in the existing fixture would cover it. Not re-checked
  since the M1b review. Owner: the M3 test-hardening pass, with the F21 `open`, `ping` and `close` row.
- [ ] Parity gate (added 2026-11-07 by M2a task 56, OD-9): the M2a plan pages said the final tally was
  42 / 3. The run shows 43 passed and 3 skipped, and the pages now carry a dated note
  ([parity gate plan §13](../07-implementation/phase-1/parity-gate-plan-v1.md#13-amendments-during-m2a-2026-11-07)).
  The tally for the M2a to M2b integration is M2b task 86's (§14). Owner: M2b.
- [ ] F18 (added 2026-11-07 by M2a task 57, from the client task 34 re-review): log redaction is shallow.
  A redacted name nested inside a body object is not walked, and a query value in message text is caught only
  after a literal `?` or `&` (an encoded name is missed). Accepted as low risk. Owner: F18, the M3
  test-hardening pass.
- [ ] F20 (added 2026-11-07 by M2a task 57, from M2b task 85 concern 2): an enabled target with no writer
  (for example `python`) raises `Config/NotYetHonoured` for its block and skips it, so a typo inside it
  (`targets.python.optoins`) is not reported (P1). Owner: M3, under F20.

---

## 4. Phase 2 — Python, Go and migration (v1.0 part 2)

- [ ] F22 Python and F23 Go. The Go fields are carried model-only today (D31), and the per-target naming hook
  from M1b must exist first.
- [ ] F37 repo model and custom-code preservation:
  - `custom: true` becomes `keep_files` (F6 is held at `in-progress` for this);
  - the output-folder rule is relaxed (D37);
  - G53, the output-path edge cases.
- [ ] F9, F38–F41 and F46 (migration).

## 5. Phase 3 — Studio (v1.0 part 3)

- [ ] F43 Studio (Postgres, with git winning on import).
- [ ] F44 language server. The F2 items owned by F44 are still open on F2's page.

## 6. Phase 4 — more SDK languages

- [ ] F24–F28 and F32.
- [ ] F36: code samples and docs integrations. It consumes the model's `snippets` and `examples` fields,
  which are carried with no reader today.

## 7. Phase 5 — non-SDK targets and docs

- [ ] F29 Terraform. It consumes the carried `terraform` fields. Terraform extensions on request-body
  properties raise `Config/NotYetHonoured` until then (M52).
- [ ] F30, F31, F33 and F45.

---

## 8. Project housekeeping (any time)

- [ ] The README and header licence wording.
- [ ] A trademark search for the name "stainlex", which is still a working title (D9–D18).
- [ ] Whether to keep or delete `.superpowers/sdd/` after each plan's final review.

## Related

- [Build order](build-order.md) — what each phase contains.
- [Phase 1 plan](../07-implementation/phase-1-plan-v1.md) — milestones M0–M3.
- [Open questions](../06-decisions/open-questions.md) — Q11–Q15.
- [M2b close: pending work](pending-work-m2b-close.md) — the items carried out of M2b, dated 2026-11-07.
