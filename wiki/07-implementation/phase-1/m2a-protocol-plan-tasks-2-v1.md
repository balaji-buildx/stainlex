---
title: M2a protocol plan tasks (v1) — tasks 50–58
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a protocol plan — tasks 50–58

This page continues the [M2a protocol plan](m2a-protocol-plan-v1.md) and its
[first tasks page](m2a-protocol-plan-tasks-v1.md) for **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. The plan page's decisions, cross-plan
assumptions (X1–X14), builder's calls, Global Constraints and Review Focus bind every task below. Tasks
50–52 finish F19 (design §4.2 step 8). Tasks 53–55 are F13 (step 9). Tasks 56–58 close M2a (step 10,
§4.5).

---

### Task 50: The refused-kind rulings and `+json` bodies (M2-Q46; F19; D5 concern 3)

**Files:**
- Modify sdk-model `services/method-binding.service.ts` (a schema-less JSON body gives a whole-body
  parameter typed `unknown`).
- Modify TS `method-shape.service.ts`:
  - `listContentParameterShapes` keeps refusing a path parameter and any media type other than
    `application/json`;
  - `jsonBodyWithoutFields` narrows to ruling R34's case, owner `F19 (phase 2)`.
- Modify TS `path-parameter-shape.service.ts` (foundation task 2): `pathParameterType` gets owner
  `F19 (phase 2)`.
- Modify `request-entry.service.ts` (a JSON-content query value) and `resource-method.service.ts` (the
  body media type), and the owners constant.
- Tests: `request-placement.acceptance.spec.ts` and `parameters-and-envelopes.acceptance.spec.ts`.

**Gate:** M2-Q46.

Pinned:
- **A JSON body with no schema** is the whole-body argument `body: unknown`, optional unless
  `requestBody.required`. It is sent as `{ body, ...options }`, M1b task 40's whole-body form.
- **R34's body** (properties beside `additionalProperties`) stays refused. M2-Q46 does not rule it.
- **A `content: application/json` query parameter** is written as
  `filter: filter === undefined ? undefined : JSON.stringify(filter)` in the query entry (OpenAPI's meaning;
  UNCONFIRMED form).
- **A body whose media type is not `application/json`** (`application/merge-patch+json`) adds
  `'Content-Type': '<type>'` first in the method's `buildHeaders` list. The caller's headers still win.
- **Step 0: count the 12 `jsonBodyWithoutFields` methods** in the benchmark attribution
  (`.superpowers/sdd/m2-recon-b-attrib.py`), split into schema-less and R34. Record the split in the
  commit body. Every R34 method left lowers the chance of the ≤ 159 bound (task 58).

- [ ] **Step 1: Write the failing tests:**
  - `a requestBody with content application/json and no schema writes create(body?: unknown) and sends it whole`;
  - `properties beside additionalProperties stays jsonBodyWithoutFields, owner F19 (phase 2)`;
  - `a content: application/json query parameter sends filter=%7B%22a%22%3A1%7D`;
  - `a content: text/plain query parameter stays refused`;
  - `a merge-patch+json body sends Content-Type: application/merge-patch+json`;
  - `a list path parameter stays pathParameterType, owner F19 (phase 2)`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`.
- [ ] **Step 5:** Commit `feat(sdk-model,target-typescript): honour schema-less JSON bodies, JSON query parameters and +json media types`.

### Task 51: `readOnly` and `writeOnly` in shared models, and `useDefault` on declared and composed types (F19 contracts 6 and 7; M2-Q40)

**Files:**
- Modify sdk-model `interfaces/i-property-model.ts` (`isWriteOnly`), the property reader that sets
  `isReadOnly`, and `services/default-value.service.ts`.
- Modify TS `type-declaration.service.ts` (re-measure: 273), `nested-type-declaration.service.ts` and
  `test-value-omission.service.ts`.
- Tests: `presence.acceptance.spec.ts` and `default-value.service.spec.ts`.

**Gate:** M2-Q40.

Pinned:
- **In a declared model or a normalizer-V2 shared type,** a property with `isReadOnly` or `isWriteOnly`
  is written optional (`?`), as one type for both sides.
  - This is a P2-visible change: a required response field becomes optional there. M2-Q29 (D2-a, M2c)
    revisits it.
  - A generated test leaves an optional `readOnly` property out of a request, as it already does.
- **`x-stainless-useDefault`** checks its default against a declared model's resolved properties and
  against a composed object's merged properties. A default that does not fit raises `OAS/InvalidDefault`
  (Note) and is ignored, as for inline types today.

- [ ] **Step 1: Write the failing tests:**
  - `a declared model with required readOnly id writes id?: string`;
  - `writeOnly password in a declared model writes password?: string`;
  - `inline request types still drop readOnly fields`;
  - `a useDefault {status: 1} on a declared model whose status is a string raises OAS/InvalidDefault`;
  - `a fitting default on a composed object is sent`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`.
- [ ] **Step 5:** Commit `feat(sdk-model,target-typescript): one optional type for readOnly and writeOnly in shared models; check useDefault on models`.

### Task 52: F19 scenarios, the acceptance 5 amendment and the F19 status note (`f19-acceptance-1..5`)

**Files:**
- Create `packages/conformance/fixtures/serialisation/` (default formats) and
  `fixtures/serialisation-repeat-dots/`.
- Create `packages/conformance/scenarios/serialisation/`:
  - `f19-acceptance-1-a.yml`, `-1-b.yml`, `-2-a.yml`, `-2-b.yml`, `-3-a.yml`, `-3-b.yml`, `-4.yml`, `-5.yml`;
  - `f19-query-boolean-date.yml`, `f19-query-null-omitted.yml`, `f19-header-parameter.yml`,
    `f19-const-filled.yml` and `f19-unknown-fields-kept.yml`.
- Modify wiki [F19](../../02-spec/f19-serialisation-and-presence.md). Add a dated note that acceptance 5's
  strict half does not apply to TypeScript (F20 policy rule 5; M2-Q18; appendix D). Add a dated M2a status
  note covering the formats, header parameters, the M2-Q40 and M2-Q46 rulings, PR-1, and what stays
  refused.
- Modify [pending work](../../05-roadmap/pending-work.md) §2: tick the F19 rows; R34, cookies and
  `pathParameterType` stay, owner phase 2.

**Gate:** M2-Q18. **Consumes:** X7–X9.

Pinned. A query is asserted with `rawQuery`, so order and encoding are exact (X9); a header with a
matcher; a body with `body.json`:

| Scenario | Expected |
|---|---|
| `1-a` (default) | `rawQuery: ids=a%2Cb&filter%5Bstatus%5D=open` |
| `1-b` (repeat + dots) | `rawQuery: ids=a&ids=b&filter.status=open` |
| `2-a` / `2-b` | The body has `nickname` absent / `"nickname": null` exactly |
| `3-a` / `3-b` | `rawQuery: ''` / `rawQuery: limit=10` (`x-stainless-useDefault`) |
| `4` | The response `status: "frozen"` is returned as is |
| `5` | A response missing a required field is the result as sent, with no error |
| `query-boolean-date` | `rawQuery: active=true&since=2026-01-02T03%3A04%3A05Z` |
| `query-null-omitted` | `rawQuery: cursor=` for a `null` cursor and an omitted `limit` (PR-1) |
| `header-parameter` | `x-trace-id: t1`; a second call with `requestOptions.headers` sends `t2` |
| `const-filled` | The `x-stainless-const` field's value is sent with no argument |
| `unknown-fields-kept` | The result keeps an undeclared field |

`indices` and `brackets` are proved by task 48's runtime tests, not by a fixture (X12).

- [ ] **Step 1:** Write the fixtures and scenarios. Run the serialisation row; FAIL only on missing
  behaviour.
- [ ] **Step 2:** Fix within tasks 47–51's scope.
- [ ] **Step 3:** The row passes. Run `pnpm check`, `pnpm test:parity` and `python tools/verify-wiki.py`.
- [ ] **Step 4:** Commit `test(conformance): F19 serialisation scenarios, acceptance 5 amendment and status`.

### Task 53: `Pagination/MissingProperty`, and the spec-schema pagination keys (F13 must-do; M2-Q39)

**Files:**
- Modify sdk-model `services/pagination-purpose-check.service.ts`, `services/pagination-scheme.service.ts`
  (re-measure: 254), `services/pagination-match.service.ts`, and `services/extension-scan.service.ts`
  (drop the Note for `from_header`, `is_top_level_array` and `required` on a spec schema).
- Tests: `pagination.service.spec.ts` (573 lines: add a sibling `pagination-purpose-check.service.spec.ts`
  rather than pass 800).

**Gate:** M2-Q39 (no code change: T43-a's refusal stays, and task 55 records it).

Pinned:
- **`Pagination/MissingProperty`** (Error) is raised at `pagination[<i>].response` (or `.request`) when no
  fragment property carries `items`, or a purpose the kind needs to fetch its next page. The message names
  the missing purpose. It replaces today's `Config/NotYetHonoured` in exactly that case (UNCONFIRMED
  trigger: S9 says "ambiguous property").
- **A spec schema property's** `x-stainless-pagination-property.{from_header, is_top_level_array,
  required}` applies with the same meaning as in a config fragment. A config fragment property of the
  same name that carries a block wins whole, as `x-stainless-auth` does (UNCONFIRMED: the extensions page
  places the block in config only).

- [ ] **Step 1: Write the failing tests:**
  - `a cursor scheme with no next_cursor_param property raises Pagination/MissingProperty (Error) at pagination[0].request naming next_cursor_param`;
  - `a scheme with no items raises Pagination/MissingProperty`;
  - `a spec schema's from_header: Link is read when the fragment has no block`;
  - `a fragment block wins whole over the spec schema's`;
  - `a spec-schema from_header raises no Config/NotYetHonoured`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`.
- [ ] **Step 5:** Commit `feat(sdk-model): raise Pagination/MissingProperty and read pagination keys on spec schemas`.

### Task 54: The `<Items>Page` alias and `max_per_page` in docs (F13; raw 09 §15)

**Files:**
- Modify TS `typescript-naming.service.ts` (`toPageAliasName`), `resource-method.service.ts` (the return
  type), `resource-file.service.ts` (the alias after the class, and the namespace export), the root and
  resource index writers (`type <Alias>` exported beside the models, as AN's `resources/index.ts`), and
  `pagination-file.service.ts` (the `max_per_page` doc).
- Step 0: append a dated row to
  [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md), paraphrased.
  Each list method's resource declares `export type <Items>Page = <Scheme><<Item>>`, and the method
  returns `PagePromise<<Items>Page, <Item>>`. Cite AN `resources/models.ts:42,55`
  (`ModelInfosPage`), `messages/batches.ts:172` (`MessageBatchesPage`) and `beta/files.ts:153`
  (`FileMetadataPage`).
- Tests: `pagination.acceptance.spec.ts` (writer tests) and `typescript-naming.service.spec.ts`.

**Interfaces:** Produces `TypeScriptNamingService.toPageAliasName(itemModelName: string, casing:
ICasingModel): string`.

Pinned:
- **The plural** applies to the item model name's last PascalCase word:
  - a `custom_casings` `{singular, plural}` pair that names the word wins;
  - `Metadata` is unchanged (observed);
  - a word ending in `s`, `x`, `z`, `ch` or `sh` takes `es` (`MessageBatch`, observed);
  - a consonant and `y` becomes `ies` (UNCONFIRMED);
  - anything else takes `s` (`ModelInfo`, observed).

  Then `Page` is appended.
- **An item that is not a declared model** gets no alias, and the return type stays as M1b writes it
  (UNCONFIRMED).
- **One alias per name per file.** An alias name equal to a declared model or another export raises
  `Model/GeneratedNameClash` (Error), and the alias is not written (UNCONFIRMED trigger).
- **`max_per_page`.** The page class field with that purpose gets the doc line `The most items one page
  can hold.` before its description. Its runtime effect stays UNCONFIRMED (F13).

- [ ] **Step 1: Write the failing tests:**
  - `toPageAliasName('ModelInfo') is ModelInfosPage`, `('MessageBatch') is MessageBatchesPage`, `('FileMetadata') is FileMetadataPage`, and `('Policy') is PoliciesPage`;
  - `a casing override {singular: person, plural: people} gives PeoplePage`;
  - `models.list returns PagePromise<ModelInfosPage, ModelInfo> and the file declares export type ModelInfosPage = Page<ModelInfo>`;
  - `two list methods of one item write the alias once`;
  - `the alias is exported from the resource namespace and the index`;
  - `an inline item type writes no alias`;
  - `a clash raises Model/GeneratedNameClash`;
  - `a max_per_page field's doc starts with "The most items one page can hold."`;
  - `the generated pagination SDK type-checks`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`.
- [ ] **Step 5:** Commit `feat(target-typescript): declare the <Items>Page alias and document max_per_page`.

### Task 55: F13 scenarios, the vitest rename, `page-result` and the F13 status note (`f13-acceptance-1..5`)

**Files:**
- Create `packages/conformance/fixtures/pagination/`. It holds a `cursor_id`, `cursor`, `cursor_url`
  (`from_header: Link`), `offset`, `page_number` and `fake_page` scheme, a body-placed scheme and a
  `continue_on_empty_items` scheme, each pinned to methods with `paginated: <name>`.
- Create `packages/conformance/fixtures/pagination-single/`: one `cursor_id` scheme and `list_cards` with
  no `paginated` key.
- Create in `packages/conformance/scenarios/pagination/`:
  - `f13-acceptance-1.yml`, `-2.yml`, `-3.yml`, `-4-a.yml`, `-4-b.yml`, `-5.yml`;
  - `f13-offset.yml`, `f13-page-number.yml`, `f13-fake-page.yml`, `f13-body-location.yml`,
    `f13-backward.yml`, `f13-page-error-retried.yml`,
    `f13-auto-equals-manual.yml` and `f13-cursor-url-query-authoritative.yml`.
- Modify `pagination.acceptance.spec.ts`: rename `f13-acceptance-1..5` to descriptive writer-test names
  (D66).
- Modify wiki [F13](../../02-spec/f13-pagination.md): add a dated M2a status note covering
  `MissingProperty`, the spec-schema keys, the alias rule, and T43-a kept (M2-Q39).
- Modify [pending work](../../05-roadmap/pending-work.md) §2: tick the F13 rows. T43-a and the
  `continue_on_empty_items` stop-field refusal stay.

**After:** client task 29 (`page-error-retried` checks `x-stainless-retry-count`). **Consumes:** X6–X9,
and the driver modes `iterateAll` and `pages` (§5.2).

Pinned:

| Scenario | Expected |
|---|---|
| `1` | 25 items over 3 requests; the second and third queries carry `starting_after=<id 10>` and `<id 20>` |
| `2` | `has_more: false` with 10 items makes 1 request |
| `3` | Follows the `Link` `rel="next"` URL, and stops when it is absent |
| `4-a` / `4-b` | An empty first page makes 1 request / with `continue_on_empty_items`, 2 |
| `5` | `cards.list_cards` iterates over 2 pages (`pagination-single`) |
| `page-error-retried` | Page 2 answers 500, then 200. Every item arrives. The page-2 fetches carry `x-stainless-retry-count` 0, then 1, and no `idempotency-key` (GET) |
| `auto-equals-manual` | `iterateAll` and `pages` give the same items in the same order |
| `cursor-url-query-authoritative` | The call sends `limit=10`. The next URL `?cursor=c2&limit=5` is requested with exactly `cursor=c2` and `limit=5` |

The others (`offset`, `page-number`, `fake-page`, `body-location`, `backward`) assert the next-page
request each scheme forms, as F13 contract 2 states. Contract 4 (`getNextPage()` on the last page throws)
needs a call shape `pages` mode does not have, so the renamed writer test keeps proving it; it is not an
acceptance criterion.

- [ ] **Step 1:** Write the fixtures and scenarios. Run the pagination row; FAIL only on missing
  behaviour.
- [ ] **Step 2:** Fix within F13's scope.
- [ ] **Step 3:** If `wire.models.list.page-result` still fails, find the difference: run that case
  alone, and compare the serialised page. Align the field that differs with AN's `core/pagination.ts`,
  then promote the case (X6). If the difference lies outside F13, record it with its owner instead.
- [ ] **Step 4:** The row passes. Run `pnpm check`, `pnpm test:parity` and `python tools/verify-wiki.py`.
- [ ] **Step 5:** Commit `test(conformance): F13 pagination scenarios and status`.

### Task 56: Close M2a: the trackers and records (design §4.2 step 10)

**Files:**
- Modify wiki [spec index](../../02-spec/index.md): the tracker rows for F10–F13, F16, F18 and F19. Check
  that each M2a F-page carries its M2a status note; the client plan writes F10, F12, F16 and F18's.
- Modify [pending work](../../05-roadmap/pending-work.md) §2: confirm that tasks 46, 52 and 55 ticked
  their rows and that each row left names an owner outside M2a. Foundation task 1 ticks rows 18, 36
  and 37 (X14).
- Modify [parity gate plan](parity-gate-plan-v1.md): append a dated "§12. Amendments during M2a".
  `stripHeaderParameters` is removed (task 49), so no adaptation is left. List the cases promoted to
  `M2a` (X6), with the final tally.

- [ ] **Step 1:** Make each edit as a dated append or tracker change. Never rewrite a versioned page.
- [ ] **Step 2:** `python tools/verify-wiki.py` PASS.
- [ ] **Step 3:** Commit `docs(wiki): close M2a trackers, pending work and parity amendments`.

### Task 57: Close M2a: the proof (design §4.5, M2a row)

**Files:**
- Modify the harness's M2a e2e entry (X11). Add `every M2a acceptance criterion has a passing scenario`.
  It lists `f10-acceptance-1..5`, `f11-acceptance-1..5`, `f12-acceptance-1..6`, `f13-acceptance-1..5`,
  `f16-acceptance-1..4`, `f18-acceptance-1..5` and `f19-acceptance-1..5`, and counts a split criterion
  once, when every `-a` and `-b` part passes (X7). It fails naming each id it misses.

Pinned:
- **Proof.** The assertion passes on Node 24.
- **Parity (the final M2a tally, R6).** `pnpm test:parity` gives 42 passed and 3 skipped; the third skip
  is client task 23's `needsRealConfig` `wire.models.retrieve.request-id`. `wire.models.retrieve.stainless-headers`,
  `.user-agent`, `wire.models.list.page-result` and `wire.models.retrieve.raw-response` are due at `M2a`
  and pass. `adaptations` is empty.
- **Housekeeping.** `stripHeaderParameters` no longer appears in `packages/` or `test/` (grep). The M1 e2e
  is green.

- [ ] **Step 1: Write the failing test** (it fails until every plan's scenarios exist).
- [ ] **Step 2:** Run `pnpm test:e2e`. Fix only a missing id's scenario wiring. A failing behaviour goes
  back to its owning task's plan.
- [ ] **Step 3:** Run `pnpm check` (exit 0), `pnpm test:parity` (42 passed, 3 skipped) and
  `python tools/verify-wiki.py` (PASS).
- [ ] **Step 4:** Commit `test(e2e): assert every M2a acceptance passes as a scenario`.

### Task 58: Close M2a: the benchmark re-run (design §4.4 bound; user-gated)

**Gate:** the user's go-ahead. The run needs about 9 GB free, and the user postponed it before.

**Files:** Modify [M1b benchmark](m1b-benchmark-v1.md): a dated "M2a re-run" section.

Pinned:
- The run is `pnpm benchmark`, serial, under the 6 GiB heap cap.
- **The bound** is ≤ 159 pruned of 3,645, with the build passing its generated tests against Prism.
- **The record** is the pruned count by remaining kind and owner, the median build time and the peak
  RSS. It also gives task 50's split of `jsonBodyWithoutFields`.
- **Above the bound,** list each cause with its owner and milestone. This task changes no code.

- [ ] **Step 1:** Run the benchmark and record the result.
- [ ] **Step 2:** `python tools/verify-wiki.py` PASS.
- [ ] **Step 3:** Commit `docs(wiki): record the M2a benchmark re-run`.

---

## Names to confirm

Names are suggest-and-confirm; none is used until confirmed.

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| Service (sdk-model) | `SecuritySchemeSourceService` | 40 | `SecuritySchemeOverrideService` |
| Service (sdk-model) | `SecurityRequirementService` | 41 | fold into `ClientModelService` |
| Interface | `ISecurityRequirementModel { schemeName, scopes }` | 40 | `ISecurityRequirement` |
| Model fields | `ISecuritySchemeModel.tokenUrl`, `IClientModel.testCredentialOptionNames`, `IPropertyModel.isWriteOnly`, `ISdkModel.querySettings` | 40, 41, 51, 47 | — |
| Interface and enums | `IQuerySettingsModel`, `ArrayFormat`, `NestedFormat` | 47 | `QueryArrayFormat` |
| Service (TS) | grow `ClientAuthHeaderService` (foundation task 2) into the auth-members unit (X2) | 43, 45 | rename to `ClientAuthMemberService` |
| Runtime | `internal/oauth.ts`, `ClientCredentialsTokenManager`, `ClientCredentials` | 44 | `OAuthTokenCache`; protected members |
| Runtime | `authQuery`, `SecurityRequirement`, `QueryFormat` | 42, 48 | `authQueryParams` |
| Template slots | `queryArrayFormat`, `queryNestedFormat` (value slots) | 48 | one block slot `queryFormat` |
| Naming | `TypeScriptNamingService.toPageAliasName` | 54 | `toItemsPageName` |
| Scenario field | `waitMs` (X10) | 46 | `delayBeforeMs` |
| Fixtures | `auth-legacy`, `auth`, `serialisation`, `serialisation-repeat-dots`, `pagination`, `pagination-single` | 46, 52, 55 | — |
| Owner string | `F11 (phase 2)`, `F19 (phase 2)` | 43, 49, 50 | `(M3)` |
| Milestone member | `Milestone.m2a = 'M2a'` (X6; client CP6) | 49, 57 | — |

## Self-review

**Coverage.**
- Design step 6 (F11): overrides (40), the OAuth2 model and token manager (40, 44, 45), per-endpoint
  selection (41–43), and the API key in the query (42, 43). `f11-acceptance-1..5` are covered in task 46.
- Step 8 (F19): query formats (47, 48), header parameters (49), the six `Parameter/*` codes (47, 49), and
  the refused-kind rulings (50). `f19-acceptance-1..5` are covered in task 52, the fifth leniently only.
- Step 9 (F13): scenarios (55), `<Items>Page` (54), `max_per_page` (54) and `MissingProperty` (53).
- Step 10: status notes (46, 52, 55, 56), promotions (49, 55, 57), the benchmark (58), and the §4.5 proof
  (57). Task number 59 is unused.
- Appendix C items left out:
  - the multipart key field (M2-Q44: F15 adds it in M2b);
  - redaction (X5: F18's);
  - P12-c's test half (F35, M2c);
  - the `disable_base64` non-Latin-1 Warning. It needs a new stainlex-only code, not proposed here, so it
    stays in pending work.

**Type consistency.**
- `securityAlternatives` changes type in task 40, and every consumer (two TS services, one sdk-model
  service and the specs) changes with it.
- `ClientAuthHeaderService` (foundation task 2) is grown in task 43 and again in task 45.
- `query.ts` takes `QueryFormat` in task 48, and the two value slots fill its two members.
- `ArrayFormat` (task 47) is the one vocabulary that F15 reuses for multipart in M2b.

**Dated note, 2026-11-07 (OD-9, protocol task 56).** The final M2a parity tally is 43 passed and 3 skipped, not
42 / 3: `adaptations.spec.ts` (task 49) added one passed test. The case-by-case account is
[parity gate plan §13](parity-gate-plan-v1.md#13-amendments-during-m2a-2026-11-07).

**Dated note, 2026-11-07 (protocol task 57, the M2a close).** Task 57 is done on branch `m2a-lane-b-57`:
`test/e2e/m2a-conformance.e2e.spec.ts` asserts `every M2a acceptance criterion has a passing scenario` (35
criteria; a split id counts once when every part passes), and it fails naming each missing id. The parts of
`pnpm check` ran green, one at a time with `--maxWorkers=2`, after a driver-compile fix (client task 34
regression). Parity is 43 passed and 3 skipped (§13's dated note); `page-result` stays an expected failure,
so this task's pin that it passes at M2a is not met. Task 58 is not run here: OD-48 folds the M2a benchmark
into one combined run in M2c. The `unknownScenarioIds` assertion stays until M2b retires it (OD-15). The full
record is the task 57 report.
