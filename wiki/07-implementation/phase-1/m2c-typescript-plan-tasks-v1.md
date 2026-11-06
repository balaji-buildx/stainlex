---
title: M2c TypeScript plan tasks (v1) — tasks 100–110
version: 1
status: draft — approved by controller under the user's overnight delegation (2026-11-06)
milestone: M2c
---

# M2c TypeScript plan tasks (v1): tasks 100–110

These are task bodies 100–110 of the [M2c TypeScript plan v1](m2c-typescript-plan-v1.md): step 0, lane 1
(config and package) and lane 2 (D2-a). Tasks 111–120 are on [part 2](m2c-typescript-plan-tasks-2-v1.md),
121–134 on [part 3](m2c-typescript-plan-tasks-3-v1.md), and 135–140 on [part 4](m2c-typescript-plan-tasks-4-v1.md).

**Conventions on these pages.**
- **Paths.** "TS" is `packages/targets/typescript/src/`, "runtime" is `packages/targets/typescript/runtime/src/`,
  "artefacts" is `packages/artefacts/src/`, "sdk-model" is `packages/sdk-model/src/`, "config" is
  `packages/config/src/`, and "conformance" is `packages/conformance/`. A path not in the tree at
  `m2a-runtime` names the M2a task or M2b step that creates it.
- **Scenarios** follow the [harness format](m2a-harness-plan-v1.md#the-scenario-format) and run through
  the M2a conformance e2e entry (CP2).
- **Every task:** step 2 runs the new specs and sees them fail; step 3 implements; step 4 passes them and
  runs the per-task gates (plan Global Constraints); step 5 is one commit with no attribution trailer.

---

## Step 0

### Task 100: M2c evidence (wiki only; design §6 M2c row, D75)

**Files.** Modify [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md):
a dated section "M2c evidence (date)", rows cited as **AN-M2c row *n*** and **CF-M2c row *n***. Nothing
else; no code.

**What is read and recorded** (paraphrased, with path and version; AN tag files are read at
`sdk-v0.85.0`, CF at `6dbe1fc45b41f102e5edcd3630d6fd3e803552ce`):
- **AN tests.** The layout of `tests/` (client-core files `index.test.ts`, `buildHeaders.test.ts`,
  `stringifyQuery.test.ts`, `responses.test.ts`, `base64.test.ts`, `path.test.ts`, `form.test.ts`,
  `uploads.test.ts`, `streaming.test.ts`, `internal/decoders/line.test.ts`); what `index.test.ts` covers
  (construction, env reads, default headers and query, `withOptions`, retries with an injected `fetch`,
  timeouts); the shape of an `api-resources` test (`asResponse`/`withResponse` checks, a
  `{ path: '/_stainless_unknown_path' }` request option expecting `NotFoundError`); `tests/lib/mock-fetch.ts`
  importing `<pkg>/internal/builtin-types`.
- **AN build.** `scripts/` (`bootstrap`, `build`, `format`, `lint`, `mock`, `test`, `utils/*`),
  `tsc-multi.json` (a `.js` CommonJS and a `.mjs` ESNext target), `tsconfig.build.json`,
  `tsconfig.dist-src.json`, `tsconfig.deno.json`, `.github/workflows/ci.yml`, and the installed `package.json` `exports` map (52 keys:
  `.` with `require`/`import` conditions, per-file and per-directory wildcard entries). `tsc-multi` is
  fetched from a Stainless GitHub release, the reason for TS-5.
- **AN pairs.** `TextBlock` against `TextBlockParam` and `ToolUseBlock` against `ToolUseBlockParam`
  (`resources/messages/messages.ts:1378-1404, 2067-2100`): the request form adds request-only members,
  makes response-required ones optional, and refers to `…Param` unions. AN's pairs come from separate spec
  components, so they show the form, not the rule.
- **CF forms.** A whole array body beside a path parameter: params field `body`, destructured with the path
  field and sent as the body (`src/resources/zero-trust/devices/policies/custom/excludes.ts:32-85`). A
  `oneOf` body: a union of `<Params>.<Variant>` interfaces, each repeating the path fields
  (`…/access/applications/applications.ts:151-156, 35727-35790`). Duplicate names: `query_devices` and
  `body_devices`, the query sent as `{ devices: query_devices }` and the body spread unrenamed
  (`…/zero-trust/organizations/organizations.ts:145-172, 1195-1235`). A params field with no description:
  the bare prefix `Path param` / `Body param`, no colon (`excludes.ts:76-84`). `XParam` from one schema:
  `ApplicationTypeParam`, `SplitTunnelExcludeParam`, `AllowedIdPsParam`.
- **To find, or mark UNCONFIRMED:** one CF instance each of an `anyOf`, `allOf` and `object` whole body
  beside params (the 66 split 23 array, 19 `oneOf`, 14 `anyOf`, 7 `allOf`, 3 `object`); the `tag_category`
  types (task 113); a TypeScript `x-stainless-naming` category other than `type_name`, and a union all of
  whose variants are skipped for TypeScript (TS-10); lithic-node v0.143.0's `CONTRIBUTING.md` and
  `SECURITY.md` section headings (task 131).

- [ ] **Step 1:** Read each source; write the rows with locations. Record a class found nowhere as UNCONFIRMED.
- [ ] **Step 2:** `python tools/verify-wiki.py` PASS.
- [ ] **Step 3:** Commit `docs(wiki): record the M2c evidence from Anthropic 0.85.0 and Cloudflare`.

### Task 101: The compile case: fetch, pin, runner, first measurement (parity §5; D76; Gate TS-1)

**Gate:** the network, run by the **controller** (reconciled 2026-11-06, R6), from the one source the M1
parity gate already pins: `anthropics/anthropic-sdk-typescript` at tag `sdk-v0.85.0` (the `api.md` source).
Once, the controller lists `tests/api-resources/**` and `tests/lib/mock-fetch.ts` from that repo at that tag
(a shallow clone or GitHub's tree API) and writes each path and SHA-256 into `reference.json`, as the M1
pins were first set. From then on `pnpm parity:fetch` fetches only those pinned
`raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/sdk-v0.85.0/<path>` URLs and refuses any
hash mismatch. Any other source goes back to the user. Lane 2 and task 135 wait on this task.

**Files.**
- Modify `test/parity/anthropic-0.85.0/reference.json`: `testsCommit`, and one `{ path, sha256 }` per test
  file in TS-1's scope; `test/parity/fetch-spec.ts` fetches them into `.cache/anthropic-0.85.0-tests/`
  with the `api.md` refusals (wrong hash, missing copy names the command).
- Create `test/parity/compile-runner.ts`, `interfaces/i-compile-case.ts`, `interfaces/i-compile-outcome.ts`;
  create `test/parity/anthropic-0.85.0/compile.stainless.yml` (the full derivation, every `api.md`
  heading) and a dated "Compile config" section in `derivation-log.md`.
- Modify `cases.ts`: `compile.real-api-resources-tests` leaves `plannedCases` and becomes an
  `ICompileCase` (`dueAt: Milestone.m2`, still an expected failure), and `parity.spec.ts`,
  `parity-case-runner.ts`; `parity-workspace.spec.ts` pins the new refusals.
- Wiki: [parity gate plan](parity-gate-plan-v1.md), a dated "§13. Amendments during M2c" with the scope
  (TS-1) and the first measurement.

**Interfaces.**
```ts
// ICompileCase extends IParityCaseBase { config: string; excludedFiles: readonly string[] }
// ICompileOutcome { errorCount: number; errorsByCode: Readonly<Record<string, number>>;
//                   errorsByFile: Readonly<Record<string, number>>; excludedFiles: readonly string[] }
```

**Pinned.**
- The SDK is built from `compile.stainless.yml` through the real CLI. The tests are copied into a
  directory of their own beside the SDK (never over its generated `tests/`), and compiled with `tsc
  --noEmit` under the SDK's own compiler options plus `paths` for `@anthropic-ai/sdk` and
  `@anthropic-ai/sdk/*`, with `@types/jest` and `@types/node` from the workspace (the `buildCheckConfigFiles`
  form).
- The case passes only at zero errors. Its output names the excluded files.
- A build that refuses (an unwritable shape) is part of the measurement: the outcome lists the refusals
  with owners, then no compile runs.
- **The measurement** (§13 append) groups every error and refusal by owner: an M2c task number, an M2b
  step (a gap the controller routes back), or "new". Task 108 starts from it.

- [ ] **Step 1: Write the failing tests:** `the compile case reads 12 test files, compiles 10 and excludes 2 by name`;
  `a test file whose hash differs refuses the run naming pnpm parity:fetch`; `a missing test-file copy
  refuses the run naming pnpm parity:fetch`; `an outcome with 0 errors
  passes`; `an outcome with errors reports them by TypeScript code and file`.
- [ ] **Steps 2–4.** Then run `pnpm parity:fetch` (controller-run) and `pnpm test:parity`: the case still
  runs as an expected failure; record the measurement. The step-1 tests live in `test/parity/`
  (the two refusals in `parity-workspace.spec.ts`, the other three in `compile-runner.spec.ts`), which the
  parity project counts. Tally delta from the M2b close (39 passed, 3 skipped): **+5 passed → 44 passed,
  3 skipped** (the planned compile case becoming an `ICompileCase` moves nothing).
- [ ] **Step 5:** Commit `test(parity): compile Anthropic's tests/api-resources against the generated SDK`.

### Task 102: Split `test-value.service.ts` (R33; appendix §F)

**Files.** Re-measure; split TS `services/test-value.service.ts` so that it and the new file are each
under 250 counted lines: move the list and union derivation (`deriveArrayValue`, `deriveListItems`,
`refuseValuelessItems`, `deriveUnionValue`, `deriveVariantValue`) into `services/test-value-list.service.ts`
(name to confirm), built in `typescript-type.module.ts`. Update the specs that construct the service.

**Pinned.** Behaviour unchanged: every test-value spec and the acme e2e snapshots are identical.

- [ ] **Step 1:** Run the test-value specs and `pnpm test:e2e`; record green.
- [ ] **Steps 2–4.** Split; the same specs green; counted lines recorded in the commit body.
- [ ] **Step 5:** Commit `refactor(target-typescript): split list and union test values out of TestValueService`.

---

## Lane 1: config and package (F21, F34)

### Task 103: `targets.node` read as `targets.typescript` (F21 acceptance 5)

**Files.**
- Config: a `targets.node` read step in `services/config-validation.service.ts` (or a new
  `services/target-alias.service.ts` if that file passes its cap): after validation, `targets.node` becomes
  `targets.typescript` in the loaded config, with `Migration/DeprecatedTarget` (Warning) at `targets.node`;
  both present is `Migration/DeprecatedTarget` (Fatal) at `targets.node`.
- `constants/honoured-keys.constant.ts`: `targets.node`, `targets.node.package_name`,
  `targets.node.options.browser.state`.
- Specs: a config spec, and an e2e case in `test/e2e/m2-typescript-target.e2e.spec.ts` (created here;
  name to confirm, design §4.5).

**Pinned.** `node`'s other keys (`publish.npm`, `options.mcp_server`) keep their owners' reporting (F39,
F31). `skip: [node]` already means TypeScript (`nodeTargetSynonyms`).

- [ ] **Step 1: Write the failing tests:** `targets.node alone raises Migration/DeprecatedTarget (Warning)`;
  `targets.node and targets.typescript together are Fatal`; `f21-acceptance-5: a targets.node config builds
  byte-identical output to its targets.typescript twin` (e2e, the acme M1 fixture rewritten both ways).
- [ ] **Steps 2–5.** Commit `feat(config): read targets.node as targets.typescript with Migration/DeprecatedTarget`.

### Task 104: `noPackageName` becomes a config error (Gate M2-Q34)

**Files.** Config `schemas/targets-config.schema.ts`: `nodeTarget` gets the `typescript` target's
`if skip … else required: ['package_name']`. TS `services/unwritable-shape-finder.service.ts`: the
`noPackageName` listing is removed. Writer-kit `enums/unwritable-shape-kind.enum.ts` and TS
`constants/unwritable-shape-owners.constant.ts`: the member goes. Artefacts'
`MissingPackageNameException` stays an internal fault (no user input reaches it).

- [ ] **Step 0:** Find every path that reaches `noPackageName` and `MissingPackageNameException` today
  (at `m2a-runtime`: `typescript.writer.spec.ts:585` and two artefacts specs, each built from a model with
  no `targetPackages`). Check that no config without `targets.typescript` or `targets.node` writes
  TypeScript; if one does, it gets a user-facing diagnostic instead of the deletion.
- [ ] **Step 1: Write the failing tests:** `targets.node without package_name is Config/SchemaViolation
  (Error) at targets.node`; `UnwritableShapeKind has no noPackageName`.
- [ ] **Steps 2–5.** Commit `refactor(config,target-typescript): report a missing package_name as a schema violation`.

### Task 105: Dual ESM/CJS output, `exports` map, Deno tsconfig (Gate M2-Q27, TS-5; F21 acceptance 2)

**Files.**
- Artefacts `services/typescript-package-files.service.ts` (split `package-json.service.ts`, name to
  confirm, if it passes its cap): `package.json` gains `exports` in AN's shape (`.` with
  `require: {types, default}`, `types` and `default`; per-file entries for the root files and
  per-directory wildcards `./core/*`, `./internal/*`, `./resources/*`), with `main` and `types` kept;
  `scripts.build` runs `scripts/build`.
- New constants in artefacts: `sdk-build-script.constant.ts` (`scripts/build`), `sdk-postprocess-script.constant.ts`
  (`scripts/utils/postprocess-files.cjs`), and `tsconfig.dist-src.json`, `tsconfig.deno.json` builders.
- The `./resources/*` wildcard also serves M2b's `resources/<resource>/ws` and
  `resources/<resource>/websocket` subpaths (M2b assumption 5, MB-8); a test imports both from the
  `websocket` fixture's build under `nodenext`.
- Remove the F13 consumer test's tsconfig `paths` workaround (pending §2 row) in the pagination
  acceptance spec: the test resolves the package through `exports`.
- e2e: `f21-acceptance-2` in `test/e2e/m2-typescript-target.e2e.spec.ts`.

**Pinned.**
- `scripts/build` (bash, as AN): `tsc -p tsconfig.build.json` to `dist/` as CommonJS; a second `tsc` with
  `module: esnext` into a scratch directory, whose `.js`/`.d.ts` become `.mjs`/`.d.mts` in `dist/`;
  `postprocess-files.cjs` rewrites each relative specifier in the `.mjs` and `.d.mts` files to the file
  it resolves to. Then `node -e "require('<pkg>')"` and an `import()` from `dist/`.
- No new devDependency (TS-5). `ws` and `standardwebhooks` keep F21's conditional placement (D23, F17).
- `npm ls --prod` lists nothing without a webhook method (acceptance 2). With one, `package.json`
  `dependencies` holds exactly `standardwebhooks` (asserted on the file: offline, `npm ls` would report
  it unmet).
- `moduleResolution: node` ignores `exports`, so the map is checked by a consumer compiled under
  `bundler` and under `nodenext` (F21 Must do); the F13 consumer test moves to `nodenext`.

- [ ] **Step 1: Write the failing tests:** `package.json exports '.' with require and import conditions`;
  `a consumer importing <pkg>/pagination compiles under bundler and nodenext`;
  `postprocess rewrites './core/error' to './core/error.mjs' in an .mjs file`; `f21-acceptance-2: npm ls
  --prod is empty for the acme fixture` (e2e, offline: `npm ls` reads `package.json` and `node_modules`
  only); `the built SDK loads by require and by import` (e2e, Review Focus 5).
- [ ] **Steps 2–5.** Commit `feat(artefacts): build TypeScript SDKs as ESM and CommonJS with an exports map`.

### Task 106: `MIGRATION.md` from `node_migration` (Gate TS-11)

**Files.** Artefacts: `services/migration-file.service.ts` (name to confirm; or a method on the
organisation-documents service of task 131 if that lands first), built in `artefacts.module.ts`; core
`services/target-build.service.ts` adds it to the artefact files. Honoured keys:
`targets.typescript.options.node_migration`, `.previous_version`, `.migrated_version`.

**Pinned.** Written when `node_migration` holds a version. The schema allows either version alone, so
the file names only what is given. The text is TS-11's.

- [ ] **Step 1: Write the failing tests:** `node_migration writes MIGRATION.md naming both versions and
  the package`; `no node_migration writes no MIGRATION.md`; `the text holds no stainless-sdks or
  pkg.stainless.com`.
- [ ] **Steps 2–5.** Commit `feat(artefacts): write MIGRATION.md from node_migration`.

### Task 107: Scripts `bootstrap`, `format`, `lint`, `build`, and `.github/workflows/ci.yml` (F34)

**Files.** Artefacts: new script constants beside `sdk-test-script.constant.ts` and
`sdk-mock-script.constant.ts`; `typescript-package-files.service.ts` writes `scripts/bootstrap`,
`scripts/format`, `scripts/lint` (and task 105's `scripts/build`) and `.github/workflows/ci.yml`.

**Pinned.**
- Scripts are bash, as AN's, and use `options.package_manager` (`pnpm`, `yarn`, or `npm`).
- `ci.yml` runs lint, build and test on `ubuntu-latest` with `actions/setup-node` (the workflow shape
  task 100 records from AN's `.github/workflows/`, else UNCONFIRMED); it names no `stainless-sdks`, `pkg.stainless.com` or `STAINLESS_API_KEY` (P8). Publish, release-doctor
  and breaking-change workflows stay F39's and F41's.

- [ ] **Step 1: Write the failing tests:** `scripts/bootstrap runs pnpm install for package_manager pnpm`;
  `ci.yml has lint, build and test jobs`; `check-no-hosted-stainless passes on the written files`.
- [ ] **Steps 2–5.** Commit `feat(artefacts): write the bootstrap, format, lint and build scripts and the CI workflow`.

---

## Lane 2: D2-a request and response variants (D76; Gate TS-2)

Lane 2 starts after task 101's measurement; its tasks re-run the compile case and record the delta.

### Task 108: The model records request and response use

**Interfaces.** Produces `IModelDefinition.wireUse: ModelWireUse` (`request`, `response`, `both`), read by
tasks 109 and 110.

**Files.** Sdk-model `interfaces/i-model-definition.ts`: `wireUse: ModelWireUse` (name to confirm) with
`enums/model-wire-use.enum.ts` (`request`, `response`, `both`); computed after the method models are built,
by a pass over every params field, body, response and nested reference (in
`services/model-definition.service.ts`, or `component-use.service.ts` if it holds the walk). Test
`model-definition.service.spec.ts`.

**Pinned.** A model reached from a union variant, a composed model or another model takes the use of every
path that reaches it. A model reached from nothing written is `response`. Only `both` changes output
(TS-2).

- [ ] **Step 1: Write the failing tests:** `a model in a body only is request`; `in a response only is
  response`; `in both is both`; `a model nested in a request model is request`; `an unreached model is response`.
- [ ] **Steps 2–5.** Commit `feat(sdk-model): record whether each declared model is used in requests, responses or both`.

### Task 109: `<Name>Param` declarations and request-position names (Gate TS-2, M2-Q40; Review Focus 1)

**Files.** TS `services/type-declaration.service.ts` (split before it passes 300: the params
declarations move to `params-declaration.service.ts`, name to confirm), `type-position.service.ts`
(`resolveModelName` in `TypePosition.request` gives the `Param` name), `typescript-naming.service.ts`
(`toParamVariantName`), `resource-type-declaration.service.ts`. Specs: `type-declaration.service.spec.ts`,
`type-position.service.spec.ts`, `presence.acceptance.spec.ts` (protocol task 51's cases rewritten).

**Pinned.**
- `both`: `X` and `XParam`, in that order, in one file. `request` and `response`: one type, `X`, unchanged.
- For `both`, `XParam` leaves out `readOnly` members and `X` leaves out `writeOnly` ones, replacing protocol
  task 51's "written optional" form for such models. This is a **change to decided M2-Q40 (D79)**, logged
  by the controller as OD-6 (plan page, "Decided entries"). One-sided models keep task 51's form.
- A `<Name>Param` another type already claims goes through the writer's existing type-name collision
  refusal; no new kind.

- [ ] **Step 1: Write the failing tests:** `a model in body and response writes EveryoneRule and
  EveryoneRuleParam`; `a request-only model is unchanged byte for byte`; `XParam refers to YParam for a
  nested both-sided model`; `readOnly id is absent from XParam and required in X`; `a response-only model
  is unchanged byte for byte`.
- [ ] **Steps 2–5.** Also run `pnpm test:parity`: `surface.api-md-type-names` and `surface.acronym-casing`
  stay green (`Base64PDFSource`, `JSONOutputFormat` unchanged). Commit
  `feat(target-typescript): write a Param variant for each declared model used in requests`.

### Task 110: Shared types, nested namespaces, exports and the re-measure

**Files.** TS `nested-type-declaration.service.ts`, `resource-index-file.service.ts` (re-exports of
`XParam`), `resource-file.service.ts` (imports), and the normalizer-V2 shared-type path in
`type-position.service.ts` (`buildSharedTypeScope`). Wiki: a dated line in the parity plan §13 with the
compile case's new error count.

**Pinned.** A shared type (normalizer V2) used on both sides follows TS-2 like a declared model. Nested
namespace members of an `XParam` are declared under `XParam`. Every `XParam` is re-exported wherever `X`
would be.

- [ ] **Step 1: Write the failing tests:** `a V2 shared type used on both sides writes both forms`;
  `XParam's inline item is XParam.Item`; `the resource index re-exports XParam`.
- [ ] **Steps 2–4.** Then rerun the compile case; record the delta. **Step 5:** Commit
  `feat(target-typescript): Param variants for shared types and nested declarations`.
