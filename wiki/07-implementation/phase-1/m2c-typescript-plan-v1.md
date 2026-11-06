---
title: M2c TypeScript plan (v1) — tasks 100–140
version: 1
status: draft — approved by controller under the user's overnight delegation (2026-11-06)
milestone: M2c
---

# M2c TypeScript Target Complete — Implementation Plan (tasks 100–140)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one local commit on its lane branch, integrated onto `m2c-typescript`
> (stacked on `m2b-capabilities`, D74). Never push, never `--no-verify`.
>
> **Task bodies** are on four pages: [tasks 100–110](m2c-typescript-plan-tasks-v1.md),
> [111–120](m2c-typescript-plan-tasks-2-v1.md), [121–134](m2c-typescript-plan-tasks-3-v1.md) and
> [135–140, names and self-review](m2c-typescript-plan-tasks-4-v1.md). This page holds the constraints,
> the decisions, the cross-plan assumptions, the execution order and the task index.

**Goal:** Complete the TypeScript target of **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration, and close M2. That is
[M2 design](m2-design-v1.md) §4.4 steps 1–5:
- **F21**: the `targets.node` alias, the browser guard (`browserGuard` slot), root exports, the refused
  kinds, parameter descriptions, dual ESM/CJS output with an `exports` map and a Deno tsconfig (B13,
  M2-Q27), the runtime matrix, `MIGRATION.md`, the `open`/`ping`/`close` tests, the Anthropic 0.85.0
  compile case (run first) and the D2-a request and response variants (D76);
- **F35**: client-core unit tests, the six keys, test values from spec examples first (M2-Q43), the P12-c
  test half through `IClientModel.testCredentialOptionNames` (M2-Q17), `unsatisfiableComposition`, the
  30-endpoint fixture;
- **F34**: `api.md`, `LICENSE`, `file_header`, scripts, the CI file, the organisation documents, and the
  README for every runtime slot, last;
- the M2 close: the whole-M2 proof run (D64), status notes and the sign-off records.

**Architecture:** No new package. The TypeScript writer (`packages/targets/typescript`) gains the
`browserGuard` slot in the client-base template (client task 22's engine), a client namespace for root
exports, a `Param` variant per declared model used in requests, and the whole-body and duplicate-field
forms. `@stainlex/artefacts` writes every non-code file: `api.md`, `LICENSE`, the organisation documents,
the scripts, the CI file, `MIGRATION.md` and the README. The client-core unit tests ship as typed test
templates under `runtime/tests/`, filled by the same slot engine with their own slot set (appendix §E,
amendment of 2026-11-06). The compile case is a new parity case kind's runner under `test/parity/`.

**Tech Stack:** Node 24 (Node 22 and Bun where M2b task 84 recorded them, D72), TypeScript strict,
pnpm 11, Vitest; the F20 harness from M2a, and the `stainlex conformance` CLI and its runtime-matrix runner
from M2b. No new dependency of
stainlex. The generated SDK gains no runtime dependency (P4) and no new devDependency (TS-5).

**Spec:** [M2 design v1](m2-design-v1.md) §3, §4.4, §4.5, §5.1, §6 (M2c evidence row), §9; the
[appendix](m2-design-appendix-v1.md) §A (M2-Q17, Q26–Q34, Q40, Q43), §C (F21, F34, F35 rows), §D (F34 row),
§E and §F (`test-value.service.ts`). Decisions D60–D84 in the
[phase 1 decision log, M2](../../06-decisions/decision-log-phase-1-m2.md). Feature pages:
[F21](../../02-spec/f21-typescript.md), [F34](../../02-spec/f34-readme-and-repo-scaffolding.md),
[F35](../../02-spec/f35-tests-and-mock-server.md); [F20](../../02-spec/f20-target-contract.md) acceptance 1
for the proof. Evidence: recon B §F21, §F34, §F35, §3 (`.superpowers/sdd/m2-recon-b.md`). The
[parity gate plan](parity-gate-plan-v1.md) §5 and §11 for the compile case. Reference: Anthropic TS SDK
0.85.0 (**AN**) at `node_modules/@anthropic-ai/sdk/src/` and its `sdk-v0.85.0` tag (tests, scripts and
config files are not in npm); Cloudflare `cloudflare-typescript@6dbe1fc4` (**CF**) where AN has nothing.

## Global Constraints

The [M2a client plan's Global Constraints](m2a-client-plan-v1.md#global-constraints) bind this plan, with
these changes and additions:
- **TDD and commits.** Every step 1 is a failing test with its exact assertion named. One local commit per
  task, conventional message, no `Co-Authored-By` or tool attribution. Never push, never `--no-verify`.
- **Budgets.** Production: 300 counted lines a file, 60 a function, complexity 8, 4 parameters; tests ≤ 800
  lines. No `any`, no inline types, `I`-prefixed interfaces in `interfaces/`, detailed JSDoc on everything
  new, services built in a `*.module.ts`. No `eslint-disable`.
- **Counted lines are re-measured at the M2b tip** with the foundation plan's ESLint command
  ([M2a foundation plan](m2a-foundation-plan-v1.md#global-constraints)). Figures measured approximately
  at `m2a-runtime` on 2026-11-06, to be replaced: `test-value.service.ts` ~291 (split first, task 102,
  appendix §F), `unwritable-shape-finder.service.ts` ~273, `type-declaration.service.ts` ~273,
  `endpoint-test-file.service.ts` ~254, `resource-method.service.ts` ~231, `readme-file.service.ts` ~188.
  A task that would take a file past 300 splits it in that task and names the new file.
- **Evidence before code (D75).** Every AN, CF or lithic-node read a task relies on is a dated,
  paraphrased append to [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md),
  made by task 100 (one owner for that page in M2c). Paraphrase; never copy. `wiki/99-method/raw/` is not
  touched. A behaviour with no source is labelled UNCONFIRMED with a D38 ruling (TS-*n* below).
- **Never invent a Stainless key, default or diagnostic.** A diagnostic is a catalogued code, Stainless's
  first (TS-6).
- **Localhost only (P8, D70).** No test fetches anything. The only network step is task 101's, run by the
  controller: listing and pinning the test files once from `anthropics/anthropic-sdk-typescript` at tag
  `sdk-v0.85.0` (the source the M1 parity gate pins for `api.md`), then `pnpm parity:fetch`, which fetches
  only SHA-256-pinned files (`raw.githubusercontent.com` at that tag, and M1's pinned `web.archive.org`
  spec URL). Any other source goes back to the user.
- **Generated-output gate.** A task that changes generated output or diagnostics also runs the
  `packages/core` and `apps/cli` specs and updates e2e snapshots in the same commit, naming them.
- **Per task:** targeted tests, `pnpm harness`, `pnpm lint`, `pnpm typecheck`. Implementers run targeted
  tests only; Prism's port 4010 is shared (D84). The controller runs `pnpm check` serially after each
  integration.
- **Parity tallies are deltas from the M2b close** (cross-plan assumption CP4): **39 passed, 3 skipped**
  at M2b task 87. The parity project counts every `it` in `test/parity/**/*.spec.ts`, not only cases.
- **Plan end:** `pnpm check` exits 0; `pnpm test:parity` shows the tally in task 137; `python
  tools/verify-wiki.py` reports PASS.

## Decisions this plan waits on

Each task is written against the recommendation. A task marked **Gate** changes only in the stated part if
the ruling goes the other way. TS-1 to TS-14 are new and not in the register; the controller numbers them.

**Open register entries**

| Entry | Question | Recommendation the tasks use | Tasks |
|---|---|---|---|
| M2-Q26 | `browser.state` default | `disallow` for new SDKs. The Anthropic derived config states `dangerous_allow` | 117 |
| M2-Q27 | Dual ESM/CJS, `exports` map, Deno tsconfig | Built in M2c (TS-5 gives the mechanism) | 105 |
| M2-Q28 | `enable_treeshaking` | Deferred to phase 2; `Config/NotYetHonoured` stays. No task | — |
| M2-Q30 | The 66 `body`-local collisions | Write CF's observed forms (task 100 records them): a whole array or scalar body beside other params is a params field `body`, destructured and sent as the body; a `oneOf`/`anyOf` body is a union of per-variant params interfaces, each carrying the other params' fields, destructured `...body`. A body class task 100 finds no CF instance of stays refused, UNCONFIRMED | 111 |
| M2-Q31 | `include_stainless_attribution` default | `true` for new SDKs, as the config reference cites; a migrated SDK keeps what its README shows. F34 amended | 128 |
| M2-Q32 | Generated-file header wording; `settings.file_header` | Keep `// File generated from our OpenAPI spec by stainlex <version>.`; `file_header` is written above it, as its own comment block | 130 |
| M2-Q33 | F34 acceptance 5 needs an install | Run it in M2c against the local pnpm store: the test clones the built SDK with `git clone`, sets `npm_config_offline=true` in the child's environment only, and runs `scripts/bootstrap && scripts/lint && scripts/test`. A missing store entry fails the test with the package's name; nothing reaches the network. F35 acceptance 1 and 4, which run the repo's `scripts/test`, use the same clone | 127, 134 |
| M2-Q34 | `noPackageName` | A config error. The schema already requires `targets.typescript.package_name` unless `skip`; the same rule is added to `targets.node`, so `Config/SchemaViolation` (Error) reports it and the `noPackageName` kind is deleted | 104 |
| M2-Q43 | Test values from spec examples | A schema's or parameter's `example` (3.1 `examples[0]`) is the test value when it satisfies the type by the existing exclusive-match check; otherwise the derived value | 123 |

**Decided entries this plan changes or consumes**
- **M2-Q40 (D79) is CHANGED by TS-2** — a change to a decided ruling, not a new one (D79 says "revisited
  with D76"; the controller logs the change as **OD-6** for the user's morning re-validation). Decided:
  one optional shared type for `readOnly`/`writeOnly` (protocol task 51). Changed to: a model reached from
  both request and response positions is written as `X` and `XParam`; a one-sided model keeps task 51's
  one type and its name. P2-visible. Tasks 108–110.
- M2-Q17 (D79): consumed as decided through `testCredentialOptionNames` (protocol task 41). Task 122.
- M2-Q29 (D76): built here, after the compile case measures the gap. Tasks 101, 108–110, 135.

**New builder's calls (D38; each UNCONFIRMED unless a source is named)**

| Id | Task | Ruling proposed | Cost if wrong |
|---|---|---|---|
| TS-1 | 101, 135 | **Compile-case scope.** Every file under AN's `tests/api-resources/` at `sdk-v0.85.0`, with `tests/lib/mock-fetch.ts` it imports, compiled against an SDK built from a compile-only config holding the **full** derivation (all 33 methods, every `api.md` heading, as the derivation log's M3 row). Excluded by name, and listed in the case's output: `MessageStream.test.ts` and `BetaMessageStream.test.ts`, which test hand-written `src/lib` helpers (custom code, F37). No other adaptation. `@anthropic-ai/sdk/internal/builtin-types` must resolve, so the runtime ships `internal/builtin-types.ts` (AN's path) | The user may want the two stream tests in, which needs `src/lib` helpers stainlex never writes |
| TS-2 | 108–110 | **D2-a rule (CF and AN evidence); changes decided M2-Q40/D79 (OD-6).** A declared model reached from both request and response positions is written twice, `<Name>` then `<Name>Param`, in one file (CF's pairs). Inside a `Param` type every reference to a both-sided model names its `Param` form. A model used on one side only keeps its one type and its name, byte for byte: AN writes request-only models unsuffixed (`Base64ImageSource`, `JSONOutputFormat`), and the M1 surface cases pin them. `readOnly` members are left out of the `Param` form and `writeOnly` members out of the response form | A second type for each both-sided model in every SDK |
| TS-3 | 112 | **Duplicate params fields (CF `organizations.ts`).** A query parameter and a body field of one name become `query_<name>` and `body_<name>`. The wire uses the real names: `query: { devices: query_devices }`, and the body field is renamed back before sending. CF sends `body_devices` on the wire; that is recorded as a defect, not copied | One wire key against CF |
| TS-4 | 116 | **The F21 kinds with no source are re-owned to `F21 (phase 2)`** and stay refused: `httpMethod`, `unsafeLocalName` (a reserved or reused local, not the `body` collision), `intersection`, `aliasCycle`, `hiddenModel`, `excludedModelUsed`, `filePathCollision`, `clientMemberCollision`, `nestingDepth`. No benchmark method needs them | Real specs hitting them stay unbuilt until phase 2 |
| TS-5 | 105 | **Dual output without a new devDependency.** AN builds with `tsc-multi`, fetched from a Stainless GitHub release. Stainlex's `scripts/build` runs `tsc` twice (CommonJS `.js`, ES modules renamed `.mjs`/`.d.mts`) and a shipped `scripts/utils/postprocess-files.cjs` (AN's path) rewrites relative specifiers. The `exports` map follows AN's shape (`.` with `require`/`import`, and per-directory `./<dir>/*` wildcards); `tsconfig.deno.json` as AN names it | A build-script difference only; the published layout matches |
| TS-6 | 133 | Acceptance 2 raises Stainless's catalogued `Readme/MissingPaginationSnippet` (Warning), and streaming without an example raises `Readme/MissingStreamingSnippet`. The stainlex duplicate `Readme/MissingPaginationExample` is retired from the catalogue | Code name only |
| TS-7 | 121 | `settings.disable_tests` raises `Config/Deprecated` at its catalogued severity (Note); F35's "raises a Warning" is amended | Severity only |
| TS-8 | 125, 126 | Client-core unit tests are typed templates in `runtime/tests/`, filled by the slot engine with their own slot set; they inject `fetch` and never start the mock. `disable_mock_tests` skips `tests/api-resources/**` only | Test layout, not public surface |
| TS-9 | 117 | Browser-like means AN's check (`window`, `window.document` and `navigator` defined). The harness gains `IScenarioClient.browserLike: true`, which defines them before construction. `options.browser.headers` are added in the platform group, only when browser-like | Header placement |
| TS-10 | 116 | `emptyUnion`: the holder (property, field or variant) is left out of TypeScript, as when it is itself excluded. `namingOverride` categories other than `type_name` are re-owned to `F7 (phase 2)` unless task 100 finds a source | One omitted member |
| TS-11 | 106 | `MIGRATION.md` holds stainlex's own short text naming the package, `previous_version` and `migrated_version`, and the `node` → `typescript` move. No Stainless text is copied | Prose only |
| TS-12 | 121 | `organization.upload_spec` is honoured as "bundle the spec": the spec is bundled whatever its value (P8) | None |
| TS-13 | 120 | The matrix is re-run on M2b's runner after dual output, and records rather than gates (MB-15). Node 22 and Bun are installed by M2b task 84 (D72, approved); Deno runs the ESM build if present, otherwise it and Node 18 are gaps until M3 (D72); any runtime absent is a gap. No install is part of M2c | The matrix shows fewer runtimes |
| TS-14 | 135, 137 | `Milestone.m2c` follows the M2b member (CP4). The first M2c promoter adds it; task 137 sets `currentMilestone` to `m2` | None |

## Cross-plan assumptions

These were checked against the M2a plans and the [M2b capabilities plan](m2b-capabilities-plan-v1.md) as
drafted on 2026-11-06. The controller reconciles them.
- **CP1. M2b is closed** (its task 87) before M2c starts, and `m2c-typescript` is cut from its tip (D74).
  M2c consumes, by the M2b plan's task numbers:
  - `toFile` and `type Uploadable` exported from the SDK root (M2b 69), `Stream` and `JSONLDecoder`
    (M2b 72), the generated WebSocket classes `<Resource>WS` and `<Resource>WebSocket` (M2b 77, written
    over M2b 76's runtime `WebSocketConnection`), the conditional `ws` peer and `standardwebhooks`
    dependency (M2b 77, 80) for F21 acceptance 2, F34's README slots and F35's unit tests (M2b
    assumption 5);
  - `stainlex conformance` with `--scenario` and the row audit (M2b 83);
  - **the runtime-matrix runner, `--runtime` and `IDriverRunRequest.executable` (M2b 84, MB-15)**, with the
    Node 22 and Bun runs it records. M2b builds the runner; task 120 consumes it and does not rebuild it
    (M2b assumption 4; the design appendix §G note is M2b task 60's);
  - the derived config's `beta.files` methods (M2b 69) and its `streaming` block (M2b 73), and
    `Milestone.m2b` (M2b 69 or 73).
  If `internal/builtin-types.ts` does not exist at the M2b tip, task 135 adds it (TS-1).
  *Reconciled 2026-11-06 (controller R1): `beta.files` is M2b 69, not 70; the WebSocket classes are M2b 77,
  not 76; the `streaming` block (73) added.*
- **CP2. M2a interfaces consumed:** `ClientBaseTemplateService.fillTemplate<TSlot>(template, slots, fills)`
  and `IClientBaseSlotWriter` (client task 21, built), `ClientBaseSlot` and `runtime/client-base.ts`
  (client task 22), to which task 117 adds `browserGuard`; `ClientAuthHeaderService` as the `authMembers`
  writer; `isRunningInBrowser`'s home `internal/detect-platform.ts` (client task 32);
  `IClientModel.testCredentialOptionNames` (protocol task 41); `IPropertyModel.isWriteOnly` (protocol 51);
  the harness format, fixture form and [format-extensions table](m2a-harness-plan-v1.md#format-extensions-made-by-later-tasks);
  `test/e2e/m2a-conformance.e2e.spec.ts` (harness task 19).
- **CP3. Format extensions made here,** added to the harness table by the task that makes them:
  `IScenarioClient.browserLike` (task 117).
- **CP4. Parity.** M2a adds `Milestone.m2a` (protocol X6) and M2b adds `m2b` (M2b assumption 6), each
  promoting its own cases. M2c adds `m2c` (TS-14). Tallies are stated as deltas from M2b task 87's tally,
  **39 passed / 3 skipped** (M2a ends 43 / 3; M2b retires four `refuse.*` cases). Counting rule: a
  removed case is −1 passed; a planned → real promotion is 0 (an expected failure already counts); a new
  `needsRealConfig` case is +1 skipped; a new `it` in any `test/parity/**/*.spec.ts` is +1 passed. In M2c
  only task 101 moves it: **+5 passed** (its five step-1 tests, in parity-project specs) → 44 / 3, which
  is the M2 final tally at task 137. Tasks 117 and 135 change parity configs and a case's milestone, not
  the count.
- **CP5. Fixtures and the e2e entry.** `test/e2e/m2-typescript-target.e2e.spec.ts` (design §4.5, name to
  confirm) is created by task 103 and extended by later tasks. M2c adds the fixtures `endpoints-30`
  (task 127), `browser` (task 117) and `readme` (task 132).
- **CP6. Pending-work rows ticked here:** F21 root exports (118), F13 `paths` (105), F21 descriptions and
  rename rule (114, 116), P12-c (122), F6 parameter `deprecated` (115), F7 `namingOverride`/`emptyUnion`
  (116), F35 rows (123, 124, 127), F34 `api.md` (129), F21 row 44 (119), and §0 `_exports` (139).

## Execution order

Seven lanes, each in its own worktree and branch; the controller integrates onto `m2c-typescript` by
rebase and fast-forward after review (D84's process). Up to six run at once.

| Tasks | Lane | Starts after | Why |
|---|---|---|---|
| 100 | 0 | M2b close | Evidence every lane cites |
| 101 | 0 | 100 and `pnpm parity:fetch` (controller-run, pinned hosts; Global Constraints) | The compile case runs first (D76) |
| 103, 104 | 1 | M2b close | Config: the alias and the schema rule |
| 105 | 1 | 104 | Dual output and package files |
| 106, 107 | 1 | 105 | `MIGRATION.md`; scripts and CI use the new build |
| 108, 109, 110 | 2 | 101 | D2-a, built against the measured gap |
| 111, 112, 113 | 3 | 100 | Method shapes from CF evidence |
| 114, 115, 116 | 3 | 113 | Descriptions, `deprecated`, re-owned kinds |
| 117, 118, 119 | 4 | 100 | Browser guard, root exports, `open`/`ping`/`close` tests |
| 120 | 4 | 105, 119 | The matrix re-run on dual output (M2b 84's runner) |
| 102 | 5 | M2b close | The split before F35 (appendix §F) |
| 121–124 | 5 | 102 | F35 keys and test values |
| 125, 126, 127 | 5 | 124 and 118 | Unit tests, the fixture, F35 acceptance |
| 128–131 | 6 | M2b close | README model, `api.md`, licence, documents |
| 132, 133 | 6 | 131, 107, 110, 116, 120, 127 | The README last (design §12) |
| 134 | 6 | 133 | F34 acceptance |
| 135 | 0 | 101, 105, 110, 113, 117, 118 | The compile case at zero errors |
| 136, 137 | 0 | 134, 135 | Status notes; the whole-M2 proof |
| 138 | 0 | 137, and ≥ 9 GB RAM free (controller-run; the per-milestone run is approved) | Benchmark |
| 139, 140 | 0 | 137 (140 also 138) | Records; sign-off 140 stays with the user (user-gated) |

**Cycle check.** None: lane 0's 135 waits on lanes 1–4, and no lane waits on 135 except 136–140. Across
plans the edges run one way: every M2c task starts after M2b's close (task 87, CP1), and no M2b task waits
on an M2c task (M2b's 88 waits only on its own 87), so M2b → M2c has no cycle (controller R5).

**Hazards (shared files).** Rebase onto the tip and re-run the gates after each integration.
- `config/src/constants/honoured-keys.constant.ts` (103, 106, 117, 121, 122, 128, 130, 131) and
  `tools/generate-key-ownership.mjs --check`.
- `TS/constants/unwritable-shape-owners.constant.ts` and its spec (104, 111–113, 116, 124).
- `diagnostics/src/constants/stainlex-diagnostics.constant.ts`, `f04-diagnostics.md` and
  `generate-diagnostic-catalogue.mjs --check` (133).
- `TS/services/typescript.writer.ts` (125, 130); `artefacts/src/services/typescript-package-files.service.ts`
  (105, 106, 107, 121); `readme-file.service.ts` (128, 132, 133); `type-declaration.service.ts` (109, 110,
  113, 114); `test/parity/` (101, 117, 135).

## Review Focus

1. **A `Param` variant appears only for a both-sided model.** A model used on one side keeps one type and
   its name, byte for byte (the M1 surface cases stay green); inside a `Param` type no reference names the
   response form of a both-sided model. Task 109.
2. **A whole array body is the request body, not `{ body: [...] }`.** The wire body of `excludes.update`
   is the array; a union body sends the chosen variant's fields with the path fields removed. Task 111.
3. **Renamed duplicate fields keep their wire names.** `query_devices` is sent as `devices` in the query, and
   `body_devices` as `devices` in the body. Task 112.
4. **The browser guard never fires on a server.** Node, Bun and Deno never throw; `dangerous_allow` without
   `dangerouslyAllowBrowser: true` throws the configured message when browser-like; `allow` never throws.
   Task 117.
5. **Both module systems load the built SDK.** `require('<pkg>')` and `import('<pkg>')` give a working
   client, and every relative specifier in `.mjs` output resolves. Task 105.
6. **Unit tests never touch the mock.** With `disable_mock_tests: true` and no Prism running, the unit tests
   run and pass, and every endpoint test reports skipped. Tasks 121, 125.
7. **A broken README example is a diagnostic, never a broken README.** Each block type-checks as its own
   compile unit; one that fails raises `ReadmeExample/TypeCheckFailed`. Task 133.
8. **The compile case hides nothing.** Its exclusions are TS-1's two files, by name; no adaptation; zero
   errors. Tasks 101, 135.

## Task index

| Task | Step | Title | Gates |
|---|---|---|---|
| 100 | 0 | M2c evidence: AN tests, build and pairs; CF body, field and `Param` forms | — |
| 101 | 0, F21 | The compile case: fetch, pin, runner, first measurement | TS-1, network step (controller-run) |
| 102 | 0, F35 | Split `test-value.service.ts` (R33) | — |
| 103 | F21 | `targets.node` read as `targets.typescript` (acceptance 5) | — |
| 104 | F21 | `noPackageName` becomes a config error | M2-Q34 |
| 105 | F21 | Dual ESM/CJS output, `exports` map, Deno tsconfig (acceptance 2) | M2-Q27, TS-5 |
| 106 | F21 | `MIGRATION.md` from `node_migration` | TS-11 |
| 107 | F34 | Scripts `bootstrap`, `format`, `lint`, `build`, and `ci.yml` | — |
| 108 | F21 | D2-a: the model records request and response use | TS-2 |
| 109 | F21 | D2-a: `<Name>Param` declarations and request-position names | TS-2, M2-Q40 |
| 110 | F21 | D2-a: shared types, nested namespaces, exports and the re-measure | TS-2 |
| 111 | F21 | A whole non-object body beside other params | M2-Q30 |
| 112 | F21 | Duplicate params fields | TS-3 |
| 113 | F21 | Extra properties beside an `allOf` part (CF `tag_category`) | — |
| 114 | F21 | Parameter descriptions | — |
| 115 | F6 | A parameter's own `deprecated`, in the model | — |
| 116 | F21, F7 | Re-owned kinds; `emptyUnion`; `namingOverride` | TS-4, TS-10 |
| 117 | F21 | The browser guard (acceptance 6) | M2-Q26, TS-9 |
| 118 | F21 | Root exports: the client namespace | — |
| 119 | F21 | `open`, `ping` and `close` type-level tests | — |
| 120 | F21 | The runtime matrix on the dual build (acceptance 1, gaps recorded) | TS-13 |
| 121 | F35 | `skip_test_reason`, `disable_mock_tests`, `mock_server`, `upload_spec` | TS-7, TS-12 |
| 122 | F35 | `required_in_tests` and the P12-c test half | M2-Q17 |
| 123 | F35 | Test values from spec examples first | M2-Q43 |
| 124 | F35 | `unsatisfiableComposition` and the two left-over value cases | — |
| 125 | F35 | Client-core unit tests I: template, construction, headers, errors | TS-8 |
| 126 | F35 | Client-core unit tests II: retries, timeouts, idempotency, pages, logging | TS-8 |
| 127 | F35 | The 30-endpoint fixture and `f35-acceptance-1..5` | — |
| 128 | F34 | The README model and the attribution default | M2-Q31 |
| 129 | F34 | `api.md` | — |
| 130 | F34 | `LICENSE` and `settings.file_header` | M2-Q32 |
| 131 | F34 | `CONTRIBUTING.md`, `SECURITY.md`, `CODEOWNERS` | — |
| 132 | F34 | README sections I: the core runtime slots | — |
| 133 | F34 | README sections II: streaming, uploads, types; checked blocks | TS-6 |
| 134 | F34 | `f34-acceptance-1..6` | M2-Q33 |
| 135 | close | The compile case at zero errors, promoted | TS-1, TS-14 |
| 136 | close | F21, F34, F35 status notes and the spec index | — |
| 137 | close | The whole-M2 proof run (D64) | TS-14 |
| 138 | close | The benchmark, reported against ≤ 9 (controller-run when ≥ 9 GB RAM is free) | — |
| 139 | close | Pending work, errata, parity amendments, `_exports` | — |
| 140 | close | M2 sign-off records (stop at the user's approval; user-gated) | — |

Task numbers 141–149 are unused.
