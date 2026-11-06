---
title: M2c TypeScript plan tasks (v1) — tasks 121–134
version: 1
status: draft — approved by controller under the user's overnight delegation (2026-11-06)
milestone: M2c
---

# M2c TypeScript plan tasks (v1): tasks 121–134

These are task bodies 121–134 of the [M2c TypeScript plan v1](m2c-typescript-plan-v1.md): lane 5 (F35,
generated tests) and lane 6 (F34, README and scaffolding). The path shorthand and the per-task steps are
as on [part 1](m2c-typescript-plan-tasks-v1.md). Task 102 (the `test-value.service.ts` split) opens lane 5.

---

## Lane 5: generated tests (F35)

### Task 121: `skip_test_reason`, `disable_mock_tests`, `mock_server`, `upload_spec` (Gate TS-7, TS-12)

**Interfaces.** Produces `IMethodModel.skipTestReason` and `ISdkModel.testSettings: ITestSettingsModel`,
read by tasks 125–127.

**Files.**
- Sdk-model: `IMethodModel.skipTestReason: string | null` (the string, or the `typescript`/`node` entry of
  a per-language map); `ISdkModel.testSettings: ITestSettingsModel { isMockTestDisabled }` (names to
  confirm), from `settings.disable_mock_tests`, with `settings.disable_tests` read as it and raising
  `Config/Deprecated` (Note, TS-7).
- Config: `settings.mock_server: steady` raises `Config/MockServerSubstituted` (Note); honoured keys for
  all six F35 keys (`organization.upload_spec` per TS-12).
- TS `services/endpoint-test-file.service.ts` (split if it passes its cap; the skip rendering moves to
  `endpoint-test-skip.service.ts`, name to confirm): a method with a reason writes both tests as
  `test.skip`, with `// skipped: <reason>` above, the D4a form; `isMockTestDisabled` skips every
  `tests/api-resources/**` test, and never a unit test (TS-8).
- Wiki: F35's `disable_tests` sentence amended (dated note, TS-7).

- [ ] **Step 1: Write the failing tests:** `skip_test_reason: needs fixtures writes test.skip with that
  reason` (both tests); `a per-language map's typescript entry is used`; `disable_mock_tests skips every
  endpoint test`; `disable_tests raises Config/Deprecated (Note)`; `mock_server steady raises
  Config/MockServerSubstituted`.
- [ ] **Steps 2–5.** Commit `feat(sdk-model,target-typescript): honour skip_test_reason, disable_mock_tests and mock_server`.

### Task 122: `required_in_tests` and the P12-c test half (M2-Q17, D79)

**Files.** Sdk-model `interfaces/i-client-option-model.ts`: `isRequiredInTests: boolean`, from
`client_settings.opts.*.required_in_tests`. TS `services/endpoint-test-file.service.ts`
(`buildClientConstant`) and `services/test-value.service.ts` (`renderOptionValue`): the test client sets
every required option, every `isRequiredInTests` option, and the options named by
`IClientModel.testCredentialOptionNames` (protocol task 41). E2E: case 4b of
`test/e2e/m0-walking-skeleton.e2e.spec.ts` gets a new trigger (a spec `pattern` the test value cannot meet
that lint passes: a `multipleOf` the test value breaks, which F35 records as unmodelled and Prism
rejects; a `pattern` could become satisfiable through task 123's examples), checked to fail at the test
step only. Benchmark (OD-4, scheduled here): `test/benchmark/derive-benchmark-config.ts` makes
`api_token`, `api_key` and `api_email` nullable, which clears the three `ClientOpt/UnnecessarilyRequired`
Warnings now that generated tests fill one satisfiable alternative; its spec pins it.

- [ ] **Step 1: Write the failing tests:** `an all-nullable bearer credential is set in the test client`;
  `required_in_tests on a nullable option sets it`; `case 4b still fails at the test step, for its new cause`.
- [ ] **Steps 2–5.** Tick the P12-c row in pending §2. Commit `feat(target-typescript): set the test credential options and required_in_tests options in generated tests`.

### Task 123: Test values from spec examples first (Gate M2-Q43)

**Files.** Sdk-model: `example: JsonValue | null` on `IParameterModel` and `IPropertyModel` (the
Parameter Object's or schema's `example`, else 3.1 `examples[0]`), read where `description` is read. TS
`services/test-value.service.ts` or its task 102 split, `services/test-value-match.service.ts`
(the check), `services/test-value-entry.service.ts`; spec `test-values.acceptance.spec.ts`.

**Pinned.**
- An example is used when the exclusive-match check (D3) accepts it for the type, with bounds, lengths,
  format and pattern; else the derived value, as today.
- For a `oneOf`, an example that matches more than one variant is not used.
- Examples never reach the mock spec or the generated SDK's types.
- Generated test files change for every spec with examples; the acme e2e snapshots are updated.

- [ ] **Step 1: Write the failing tests:** `a bucket-name example my-data-bucket is the test value`;
  `an example outside maxLength falls back to the derived value`; `a 3.1 examples[0] is used`;
  `an object property's example is used inside the object value`.
- [ ] **Steps 2–5.** Commit `feat(sdk-model,target-typescript): take test values from valid spec examples first`.

### Task 124: `unsatisfiableComposition` and the two left-over value cases (pending §2 F35 rows)

**Files.** TS `services/test-value-finding.service.ts`, `services/scalar-composition.service.ts`,
`services/test-value-omission.service.ts`; spec `test-value-omissions.acceptance.spec.ts`.

**Pinned** (each stainlex's own rule, UNCONFIRMED, as D4a's):
- A scalar composed with an object, array, union or model part has no valid derivation. It is left out or
  skips the test with `Test/ValueOmitted`, by D4a's mechanism, instead of blocking the target. That frees
  CF's 6 `saved_queries`/`shared` methods.
- A required property that refers back to a model being filled has no valid derivation (it no longer
  vanishes silently).
- A scalar composition only a request body composes is recorded by the render like any other.
- `unsatisfiableComposition` keeps only what still blocks; if nothing does, the kind is deleted and its
  owner row goes.

- [ ] **Step 1: Write the failing tests:** `a string allOf an object part omits the value with
  Test/ValueOmitted`; `a required self-reference warns`; `a body-only scalar composition is recorded`.
- [ ] **Steps 2–5.** Commit `feat(target-typescript): treat unsatisfiable compositions as values with no derivation`.

### Task 125: Client-core unit tests I: template, construction, headers, errors (Gate TS-8; Review Focus 6)

**Files.**
- Runtime: `runtime/tests/index.test.ts` and `runtime/tests/buildHeaders.test.ts` (AN's file names, task
  100), typed templates with a test slot set: `testClientImport`, `testClientOptions` (the options of
  task 122's test client), `testEnvironmentVariables`. They type-check in the runtime tree with stand-ins.
- TS: `enums/client-core-test-slot.enum.ts`, and `services/client-core-test-file.service.ts` (names to
  confirm) reading the templates and filling them through
  `ClientBaseTemplateService.fillTemplate<ClientCoreTestSlot>(template, slots, fills)` (client task 21);
  `typescript.writer.ts` adds the files; `runtime-files.service.ts` skips `runtime/tests/` in the copy.

**Pinned.** Covered, by paraphrase of AN's coverage: construction from options and from env, the
required-option error, `baseURL` and environments, default headers and query, `withOptions`, header merge
and `null` removal, error mapping by status. Every request goes to an injected `fetch`; no test reads
`TEST_API_BASE_URL` or needs Prism.

- [ ] **Step 0:** Add `runtime/tests/` to the runtime tsconfig, the runtime ESLint block and
  `tools/check-file-placement.mjs` (with a placement spec case), so `pnpm harness` accepts it.
- [ ] **Step 1: Write the failing tests:** `the acme SDK has tests/index.test.ts`; `it passes with no mock
  running` (e2e); `a filled template holds no @stainlex-slot marker`; `two builds give identical bytes`.
- [ ] **Steps 2–5.** Commit `feat(target-typescript): generate client-core unit tests for construction, headers and errors`.

### Task 126: Client-core unit tests II: retries, timeouts, idempotency, pages, logging (Gate TS-8)

**Files.** Runtime `runtime/tests/` gains the retry, timeout, idempotency, `stringifyQuery`, pagination
helper and logging cases (in `index.test.ts`, or `stringifyQuery.test.ts` and `responses.test.ts` as AN
splits them); the pagination helper file only when the SDK is paginated.

**Pinned.** Delays use `Math.random` stubbed and a `fetch` that answers in order, never real time beyond
the backoff floor (D68). The idempotency check runs only when the SDK has an idempotency header.

- [ ] **Step 1: Write the failing tests:** `a 503 then 200 is retried once with X-Stainless-Retry-Count 1`;
  `a timeout raises APIConnectionTimeoutError`; `a logged request redacts the auth header`; `an
  unpaginated SDK has no pagination unit test`.
- [ ] **Steps 2–5.** Commit `feat(target-typescript): generate client-core unit tests for retries, timeouts and logging`.

### Task 127: The 30-endpoint fixture and `f35-acceptance-1..5`

**Files.** `test/fixtures/endpoints-30/` (beside `test/fixtures/acme/`, which the e2e support reads): 30
operations across several resources, one paginated, one with `skip_test_reason`. E2E
`test/e2e/m2-typescript-target.e2e.spec.ts`: `f35-acceptance-1` (60 endpoint tests, `scripts/test` passes
offline), `-2` (the reason shown), `-3` (`disable_mock_tests`: every endpoint test skipped, unit tests run),
`-4` (`TEST_API_BASE_URL` set: no Prism process starts), `-5` (a deliberately failing test: `stainlex
build` reports `TestCommandError` naming `typescript`). Acceptance 1 and 4 run the repo's own
`scripts/test` in the offline clone of M2-Q33 (task 134 reuses the helper, which lands here first).

- [ ] **Step 1: Write the five failing tests.** **Steps 2–4.** Fix only wiring; a behaviour gap goes back
  to its task. **Step 5:** Commit `test(e2e): F35 acceptance on a 30-endpoint fixture`.

---

## Lane 6: README, `api.md` and scaffolding (F34)

### Task 128: The README model and the attribution default (Gate M2-Q31)

**Interfaces.** Produces `ISdkModel.readme: IReadmeModel` and the widened `IReadmeExampleModel`, read by
tasks 129, 132 and 133.

**Files.** Sdk-model: `ISdkModel.readme: IReadmeModel` (name to confirm) holding `title`
(`targets.typescript.readme_title`), `screencastUrl`, `clientVariableName`
(`client_settings.default_client_example_name`, default `client`), `includeAttribution`, `exampleTypes`
and the examples by slot; `IReadmeExampleModel` gains `slot`, `responseProperty`, `assignTo`,
`fileParam`, `filePath`, `exampleProperties`. `services/readme-example.service.ts` reads every
`readme.example_requests.*` slot (`default` inherited). Honoured keys for each. Wiki: F34 amended in place,
`include_stainless_attribution` defaults to `true` (appendix §D row), dated note.

- [ ] **Step 1: Write the failing tests:** `the errors slot inherits default's endpoint`; `assign_to names
  the result variable`; `default_client_example_name renames the client`; `attribution defaults to true`.
- [ ] **Steps 2–5.** Commit `feat(sdk-model): read every README example slot and the README settings`.

### Task 129: `api.md`

**Files.** Artefacts `services/api-md-file.service.ts` (name to confirm), built in `artefacts.module.ts`,
added by core `target-build.service.ts`. Evidence: AN's `api.md`, pinned in the parity cache (§11).

**Pinned.** Grouped by resource and sub-resource heading (`# Models`, `## Batches` as AN nests them), each
group listing `Types:` then `Methods:`, one line per method with its signature, the verb and path, and a
link to its source file. `isDocumented: false` and `resources.*.document: false` remove entries;
`docs.response_property` shows the property's type as the return. The format is AN's; a line AN shows no
example of is UNCONFIRMED.

- [ ] **Step 1: Write the failing tests:** `models lists retrieve with get /v1/models/{model_id}`; `a
  document: false method is absent`; `the type list precedes the method list`.
- [ ] **Steps 2–5.** Commit `feat(artefacts): write api.md`.

### Task 130: `LICENSE` and `settings.file_header` (Gate M2-Q32; acceptance 3)

**Files.** Artefacts: licence texts (`Apache-2.0`, `MIT`) as constants; `LICENSE` from `settings.license`
(a custom `{name, contents, extension}` writes `contents` to `LICENSE<extension>`); `package.json`'s
`license` follows it. TS `typescript.writer.ts`: `file_header` above the generated-file line; artefacts
writes it at the top of every generated source file it writes (`scripts/*` after the shebang). Honoured
keys `settings.license*`, `settings.file_header`.

- [ ] **Step 1: Write the failing tests:** `license MIT writes the MIT text`; `file_header is the first
  comment of src/client.ts`; `README.md, LICENSE and package.json carry no file_header`.
- [ ] **Steps 2–5.** Commit `feat(artefacts,target-typescript): write LICENSE and the configured file header`.

### Task 131: `CONTRIBUTING.md`, `SECURITY.md`, `CODEOWNERS`

**Files.** Artefacts `services/organisation-files.service.ts` (name to confirm): `CONTRIBUTING.md` (set-up,
scripts, `src/lib` for custom code), `SECURITY.md` from `organization.security_contact` (else `contact`),
`security_policy_url`, `security_policy_terms`, `CODEOWNERS` from `codeflow.code_owners`. Section headings
follow task 100's lithic-node record; prose is stainlex's own. Honoured keys for each.

- [ ] **Step 1: Write the failing tests:** `SECURITY.md falls back to organization.contact`; `CODEOWNERS
  maps /src/lib to @acme/sdk`; `no code_owners writes no CODEOWNERS`.
- [ ] **Steps 2–5.** Commit `feat(artefacts): write CONTRIBUTING, SECURITY and CODEOWNERS`.

### Task 132: README sections I: the core runtime slots (after lanes 1–5; design §12)

**Files.** Artefacts `services/readme-file.service.ts`, split into `readme-file.service.ts` (assembly) and
`readme-section.service.ts` (one builder per section; names to confirm). Fixture `readme` (CP5).

**Pinned.** Sections, each only when the SDK has the feature: title and screencast, installation, usage
(`headline`), requirements, errors (`example_properties`), retries, timeouts, pagination, raw responses,
`default_headers`, `nested_params`, `http_agent` (`fetchOptions`), logging, undocumented requests,
browser support (task 117's state), versioning, and the attribution line per task 128.

- [ ] **Step 1: Write the failing tests:** `the retries section calls the retries slot's endpoint`; `an
  unpaginated SDK has no pagination section`; `include_stainless_attribution false writes no attribution`.
- [ ] **Steps 2–5.** Commit `feat(artefacts): write the README's runtime sections from example_requests`.

### Task 133: README sections II: streaming, uploads, types; checked blocks (Gate TS-6; Review Focus 7)

**Files.** Artefacts `readme-section.service.ts` (streaming, `file_uploads` with `file_param` and
`file_path`, `example_types` sections); `readme-file.service.ts` writes one compile unit per block
(`tests/readme/<n>.ts`, replacing today's single `tests/readme-usage.ts`). Diagnostics:
`Readme/MissingPaginationExample` retired from `stainlex-diagnostics.constant.ts` and
[F4](../../02-spec/f04-diagnostics.md); the sdk-model or artefacts check raises `Readme/MissingPaginationSnippet`
and `Readme/MissingStreamingSnippet`.

- [ ] **Step 1: Write the failing tests:** `pagination without readme.example_requests.pagination raises
  Readme/MissingPaginationSnippet`; `a streaming example type-checks`; `a block calling an unknown
  property raises ReadmeExample/TypeCheckFailed and the README still builds`.
- [ ] **Step 1b:** Lint the acme `m0` and `m1` fixtures, the parity derived configs and the benchmark config
  with the new Warnings; list each new finding in the commit body and update each e2e or lint expectation
  it changes, in this task.
- [ ] **Steps 2–5.** Commit `feat(artefacts): README streaming, uploads and types, each block type-checked`.

### Task 134: `f34-acceptance-1..6` (Gate M2-Q33)

**Files.** E2E `test/e2e/m2-typescript-target.e2e.spec.ts`: `-1` (every README block compiles), `-2`
(the snippet Warning), `-3` (MIT and `file_header`), `-4` (two builds byte-identical, `.stats.yml`
included), `-5` (fresh clone, offline store, M2-Q33), `-6` (`tools/check-no-hosted-stainless.mjs
--sdk-output` passes on every build output the e2e makes).

- [ ] **Step 1: Write the six failing tests.** **Steps 2–4.** Fix only wiring. **Step 5:** Commit
  `test(e2e): F34 acceptance`.
