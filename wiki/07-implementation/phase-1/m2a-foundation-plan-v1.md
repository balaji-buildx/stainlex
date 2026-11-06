---
title: M2a foundation plan (v1) — tasks 1–9
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a Runtime Foundation — Foundation Implementation Plan (tasks 1–9)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one local commit on `m2a-runtime` (D74). Never push, never `--no-verify`.
>
> **Execution order.** This plan is M2a steps 0 and 1 ([M2 design](m2-design-v1.md) §4.2). It runs first,
> before any other M2a plan writes code. The order of all M2a tasks, 1–58, is the
> [M2a execution order](#m2a-execution-order) table on this page; the other plans point to it.

**Goal:** Lay the ground for the M2a runtime work in **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. First the evidence it relies on, and the
splits that keep the next features under the line caps. Then one shared instance of each service, and one
process service. Then three quick wins that cut the Cloudflare benchmark's pruned methods and Errors.

**Architecture:** No new package and no new runtime file. The splits move counted code into new services
or new `*.module.ts` files with no change in behaviour. M17 passes the shared naming and pointer services
down from the composition root. G47-I6 adds a port in `@stainlex/mock-server`, which core binds to
`ChildProcessService`, so that every process stainlex starts is tree-killed one way. Each quick win
deletes a refusal only where its output now exists (the M1 writer rule, closed).

**Tech Stack:** As the [config plan](m1a-config-plan-v1.md). No new dependency.

**Spec:** [M2 design v1](m2-design-v1.md) §4.2 steps 0–1, §5.1 (amendments), §5.3, §6 (M2a evidence row);
[appendix](m2-design-appendix-v1.md) §D, §F, D73 (M2-Q10), D75 (M2-Q12); recon B §0 findings 2–3, §1 rows
2 and 4, §3 rows 22, 28 and 30 (`.superpowers/sdd/m2-recon-b.md`); [pending work](../../05-roadmap/pending-work.md)
(G47-I6, the line caps, F6/F7 row 25, M17); [M0 rulings](m0-rulings-v1.md) G47; ruling R33.

## Global Constraints

The [types plan's Global Constraints](m1b-types-plan-v1.md#global-constraints) bind this plan, plus:
- **Budgets.** 300 counted lines a file, 60 a function, complexity 8, 4 parameters; tests up to 800 lines. No
  `any`, no inline types, `I`-prefixed interfaces in `interfaces/`, detailed JSDoc on everything new,
  services built only in a `*.module.ts`. No `eslint-disable`.
- **Counted lines, measured at `e73270d` (2026-11-06)**, with
  `npx eslint --no-warn-ignored --rule '{"max-lines":["error",{"max":1,"skipBlankLines":true,"skipComments":true}]}' <file>`
  (and `max-lines-per-function` the same way). These replace appendix §F's figures, which are older:
  `sdk-model.module.ts` **300**, `client-class.service.ts` 295, `extension-scan.service.ts` 291,
  `schema-extension.service.ts` 284, `method-shape.service.ts` 272 (appendix: 288), `typescript.module.ts`
  258, `security-scheme-auth.service.ts` **227** (appendix: "near the cap", which was the 308 physical lines).
  Functions: `createStainlexCore` 59, `createSharedServices` 59, `createTypeServices` 59,
  `createTypescriptModule` 56, `createOpenapiModule` 56. Re-measure before editing. A file a task would
  take past 300 is split in that task.
- **R33 sites added by this plan.** `extension-scan.service.ts` and `schema-extension.service.ts` (Task 4)
  split here, not in M2b, because Task 9 touches them. `createOpenapiModule` and `createTypeServices`
  (Task 3) split because Task 5 touches their files.
- **Behaviour unchanged** for Tasks 2–5. Their gate is the existing specs green before and after, plus
  the targeted test named in the task. The M1 e2e (`test/e2e/m1b-real-apis.e2e.spec.ts`) and `pnpm
  test:parity` (42 passed, 2 skipped) stay identical.
- **Evidence and rulings.** Every Stainless behaviour cites [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md)
  or is UNCONFIRMED, with a D38 ruling and its cost if wrong recorded in the execution ledger
  (`.superpowers/sdd/progress/`). Paraphrase sources; never copy them. `wiki/99-method/raw/` is not touched.
- **Cloudflare check (Tasks 7–9).** The cheap check replaces the 367 s benchmark. Run `pnpm build`, then
  from `test/benchmark/.tmp/lint`:
  `node ../../../../apps/cli/dist/main.js --format json --fail-on never lint > ../m2a-lint.json` (about 60 s).
  Count the findings named in the task. It needs the local `test/benchmark/.cache/cloudflare-openapi.json`
  (`pnpm benchmark:fetch`). Method counts, as opposed to diagnostic counts, come from
  `.superpowers/sdd/m2-recon-b-attrib.py`, which reads `.tmp/m2-recon-lint.json`. D74 keeps that script only
  until approval, so the authoritative count is the step 10 benchmark re-run (protocol plan).
- Gates per task: the targeted tests, `pnpm check`, and `pnpm test:parity` when a task touches
  `packages/targets/typescript` or `packages/core`. At plan end: `pnpm check` exit 0, `pnpm test:parity`
  42 passed / 2 skipped (client task 23 later makes it 42 / 3), `python tools/verify-wiki.py` PASS.

## Decisions this plan waits on

**Register entries.** None of M2-Q13 to M2-Q46 gates tasks 1–9. The plan relies on decided entries only:
- D71 (amendments, Task 1);
- D73 (Task 9 is in M2a);
- D75 (evidence on `typescript-output-observed.md`, Task 1).

**New builder's-call rulings (D38).** Each is labelled UNCONFIRMED and goes to the controller to confirm or
overturn:

| Id | Task | Ruling proposed | Cost if wrong |
|---|---|---|---|
| F-1 | 6 | A missing toolchain (`tsc`, Prism) exits **1**, as `MockServerStartException` does, not 3 | A script reading exit 3 as "bug" sees 1 |
| F-2 | 8 | The test-value refusal names its real cause: an unwritable construct, lengths the walk cannot reach, or a written value the pattern refuses. The wording is stainlex's own (no Stainless diagnostic) | Message text only |
| F-3 | 9 | A skip or deprecation on a component schema applies to each property, variant or parameter that `$ref`s it directly, or through a lone `allOf` entry. The own deprecation wins. Each node's inclusion is resolved to an excluded-target set first (D47's resolver), and the two sets are united; `only` lists are never merged. Research step 9.0 can overturn this | Wrong `@deprecated` tags or omitted fields in CF-derived SDKs |
| F-4 | 9 | An `allOf` entry with `x-stainless-skip: true` is dropped from the composition in the SDK model. The list form on an `allOf` entry stays `Config/NotYetHonoured` | A composed type written as `X` where Stainless writes `string & X` (compile-equivalent for the 3 CF sites) |
| F-5 | 9 | A request-body schema's skip applies to each body params field, or to the whole-body parameter | A body field present or absent against Stainless |
| C-1 | 4 | `security-scheme-auth.service.ts` is split although it is 227 counted, outside R33's "within 5": the design lists it, and the protocol plan (X1) assumes it | One split that R33 alone would not need |

## Cross-plan assumptions

Reconciled by the controller on 2026-11-06 (rulings R1–R12); each item says how.
1. **D73's label (resolved, R10).** D73 and recon B call the 60 Errors "parameter `x-stainless-skip` and
   `x-stainless-deprecation-message`". The lint at `2b24b94` shows **none of the 60 sits on a parameter**:
   - 37 skips on component-schema roots (36 `["terraform"]`; 1 `true`, `access_app_count-2`), 3 skips `true`
     on `allOf` entries (`access_created_at`, `access_updated_at`, `access_service-tokens.last_seen_at`) and
     1 skip `["terraform"]` on a request-body schema;
   - 19 deprecation messages on component-schema roots.

   The 56 component-root sites are 54 schemas (two carry both). Every `$ref` to them (counted 2026-11-06) is
   held by a union variant only (39), a property only (10), both (4), or a property's lone `allOf` entry
   (1: `tunnel_is_pending_reconnect`), so Task 9's use rule covers all 56. The parameter and operation
   placements are 11 `OAS/ExtensionMisplaced` Warnings, which Task 9 does not touch; it also honours a
   parameter's own schema (pending work row 25). The decision log carries a dated correction under D73;
   Task 9's scope stands as written.
2. **Appendix F moves.** `extension-scan.service.ts` leaves the M2b step 0 split list (Task 4 does it).
   `security-scheme-auth.service.ts` is split in Task 4 (C-1), as the protocol plan's X1 assumes.
3. **Appendix §D, M2a rows (resolved, R3)**, owned as follows:
   - **Task 1:** F18 strike "UNCONFIRMED TS `defaultHeaders`/`defaultQuery`"; F21 lithic → Anthropic 0.85.0
     (D61); the parity gate plan §5 `dropBoundsExcludingZero` note; the phase 1 plan errata (D60, D64); the
     pending-work ticks (rows 18, 36, 37).
   - **Client plan:** F10 contract 7 (task 26); F12 acceptance 1 and 6 and the idempotency key-format notes
     (task 30); F16 contract 2 **and the F16 G24 lithic → Anthropic note** (task 31).
   - **Protocol plan:** F19 acceptance 5 (task 52).
4. **§5.1 amendments.** Task 1 writes the architecture v2 "SDK runtime files" text and code conventions §0
   (D71). The code conventions §1 rows for `*.scripted-server.ts`, `*.conformance-driver.ts` and
   `*.driver-runner.ts`, the `IDriverRunner` binding, and their `tools/check-file-placement.mjs` rows belong
   to the harness plan. Task 3 adds one §1 sentence (several `*.module.ts` files a package).
5. **`ChildProcessService` is shared.** Task 6 adds `launch()` for long-running processes. The harness
   plan binds `IDriverRunner` to the same `child-process.service.ts` (`run()`); no third spawn path.
6. **`authMembers` has one owner (resolved, R1).** Task 2 creates `ClientAuthHeaderService`; client task 22
   makes it an `IClientBaseSlotWriter` for the `authMembers` slot; protocol tasks 43 and 45 grow it. There is
   no second unit. Scheme helpers are named camelCase(scheme name), and `__security` keys use the same names
   (protocol X2).
   **Note, 2026-11-06 (ruling OD-5):** helpers take an `Auth` suffix unless the name ends in it; `__security`
   keys stay the plain camelCase(scheme name) (client plan CP2).
7. **The D74 private real-API check (resolved, R9)** ran at `f7feb15` and passed
   (`check-results/2026-11-06-f7feb15.json`). Nothing is left to schedule.

## M2a execution order

One table for every M2a task (R7). Foundation runs alone; then two lanes run side by side on
`m2a-runtime`. Lane 1 is the harness, then the client plan. Lane 2 is the protocol plan: first the F19
work that needs no client template, then F11, F13 and the rest as each dependency lands. Task numbers
35–39 and 59 are unused.

| Tasks | Plan | Lane | Starts after | Why |
|---|---|---|---|---|
| 1–6 | foundation | — | — | Evidence and the splits every other plan edits |
| 7–9 | foundation | — | 6 | Quick wins; both lanes start after 9 |
| 10–19 | harness | 1 | 9 | Step 2a; every task that writes a scenario waits for 19 |
| 20–22 | client | 1 | 19 | Step 2b: the slot engine and the template (22) |
| 23 | client | 1 | 22 | F18-a, the first scenario; parity tally becomes 42 / 3 |
| 24–27 | client | 1 | 23 | F10 |
| 28–31 | client | 1 | 27 | F12, then F16 |
| 32–33 | client | 1 | 31 | F18 headers and escape hatches |
| 34 | client | 1 | 33 and protocol 45 | Redaction reads F11's scheme names |
| 49, 50, 51 | protocol | 2 | 9 | F19 work with no template or scenario (the runtime's `buildHeaders` already takes a list) |
| 40, 41 | protocol | 2 | 51 | F11 model half (no template) |
| 47, 48 | protocol | 2 | 41 and client 22 | `query_settings` is honoured (47) only together with the encoder that reads it (48), so no commit accepts a format it does not send (P1) |
| 52 | protocol | 2 | 48 (and harness 19) | F19 scenarios |
| 42, 43 | protocol | 2 | 52 and client 26 | `authQuery` slot and the `authMembers` fill; 42 inserts `authQuery` into task 26's query merge |
| 44, 45, 46 | protocol | 2 | 43 and client 29 | OAuth needs the idempotency key and retry count |
| 53, 54, 55 | protocol | 2 | 46 (55 also client 29) | F13 |
| 56, 57, 58 | protocol | — | every other task, 34 and 55 included | Close: trackers, proof and final tally (57), benchmark (58, user-gated) |

**Cycle check.** None: client 34 waits for protocol 45, which waits for 44, which waits for client 29;
29 precedes 34 on lane 1, and no lane-1 task before 34 waits for lane 2.

**Hazards.** The lanes share files (`resource-method.service.ts`, `method-shape.service.ts`,
`client-model.service.ts`, `client-base.ts`), so each task commits on the current tip and re-runs its gates
after a rebase. Protocol 49 may promote `wire.models.list.page-result` before client 23; if so, 49 is the
first promoter and adds `Milestone.m2a` (protocol X6).

## Review Focus

1. **The scalar `allOf` fix must not unrefuse a real object or list.** The 6 existing
   `refused-path-parameter-types` refusals stay exactly as they are, and an unsatisfiable scalar
   composition stays refused. Task 7.
2. **The pattern walk never writes a value the pattern refuses.** The raise inside an optional group still
   goes through `isAccepted`. Task 8.
3. **A component schema reached from a non-use position keeps `Config/NotYetHonoured` there** (P1): a
   whole response, an array item, a request body root. Task 9.
4. **Prism is tree-killed by `stop()` and `kill()`.** No process stainlex started outlives it on Windows
   (`taskkill /T`) or POSIX (the process group). Task 6.
5. **One instance.** After M17, `createStainlexCore` builds exactly one `ModelNamingService`, one
   `TypeScriptNamingService`, one `SpecPointerService` and one `TransformTargetService`. Task 5.

   Back this with a source check: each of `new ModelNamingService(`, `new TypeScriptNamingService(`,
   `new SpecPointerService(` and `new TransformTargetService(` appears exactly once in non-spec
   `packages/**/src` files. At `e73270d` the counts are 3, 2, 2 and 2.

---

### Task 1: Step 0 evidence and the design's page amendments (wiki only)

**Files:** Modify:
- [TypeScript output observed](../../03-stainless-reference/typescript-output-observed.md): a dated
  "M2a runtime evidence (2026-11-xx)" section;
- [architecture v2](../architecture-v2.md): a dated amendment;
- [code conventions v1](../conventions/code-conventions-v1.md) §0: a dated amendment;
- [F18](../../02-spec/f18-escape-hatches.md), [F21](../../02-spec/f21-typescript.md) (lines 34, 124, 139),
  `sdk-runtime-features.md`, `targets/typescript.md`: dated status notes (F16's G24 note is client task 31's);
- [parity gate plan](parity-gate-plan-v1.md), [phase 1 plan](../phase-1-plan-v1.md): dated errata;
- [pending work](../../05-roadmap/pending-work.md).

**Interfaces:** Produces the evidence rows that the client plan (tasks 20–39) and the protocol plan (40–59)
cite as "AN-M2a row *n*". Each row gives the AN 0.85.0 `src/` path, the line or lines, and a paraphrase.

Rows, in order. Each is read from `node_modules/@anthropic-ai/sdk/src/` and re-checked against the
`sdk-v0.85.0` tag.

| Row | Content | Location |
|---|---|---|
| 1 | Base-class members and modifiers, as the table in design §5.1 lists them | `client.ts:352`, `:1072` |
| 2 | `withOptions` | `:425` |
| 3 | Header merge order: the idempotency group, then one group (`Accept`, `User-Agent`, retry count, timeout, platform, AN's own two), then auth, `defaultHeaders`, body headers, per-request | `:955-990` |
| 4 | The idempotency key `stainless-node-retry-<uuid4>`, sent on non-GET only | `:507`, `:966-970` |
| 5 | `X-Stainless-Retry-Count`; `X-Stainless-Timeout` in whole seconds, sent only when a timeout is set | `:977-978` |
| 6 | `requestID` from the `request-id` header | `core/error.ts:20,35` |
| 7 | `APIPromise` `_thenUnwrap`, `asResponse`, `withResponse` (returns `request_id`) | `core/api-promise.ts:38-73` |
| 8 | Platform headers | `internal/detect-platform.ts:53-55` |
| 9 | Log level default `warn` | `client.ts:404` |
| 10 | Client options and `dangerouslyAllowBrowser` | `client.ts:323-395` |

The amendments:
- **Architecture v2 and conventions §0** carry the D71 text from design §5.1 verbatim in meaning: the
  reference is Anthropic 0.85.0; files are copied with three placeholder renames; `client-base.ts` is
  templated and never shipped as its own file; the runtime ESLint block covers it.
- **The other pages** carry the appendix §D rows assigned to Task 1 (Cross-plan assumption 3).
- **Pending work:**
  - tick the benchmark row and the two stale rows (recon B §3 rows 18, 36, 37);
  - mark "line caps" as superseded by this plan's measured table;
  - correct row 25's text to the Cross-plan assumption 1 counts.

- [ ] **Step 1:** Read each AN location. If a line number has moved, record the true one; never guess it.
- [ ] **Step 2:** Write the appends and notes. No raw page is edited. Spec pages are amended in place with a
  dated status note; versioned pages get dated amendment sections only.
- [ ] **Step 3:** `python tools/verify-wiki.py` PASS.
- [ ] **Step 4:** Commit `docs(wiki): record the M2a runtime evidence and the step 0 amendments`.

### Task 2: Split the two TypeScript writer services at the seams M2a grows (R33)

**Files:**
- Create TS `services/client-auth-header.service.ts`. It takes `ClientClassService`'s auth writing, lines
  212–345: `buildAuthHeadersMember`, `renderAuthHeader`, `renderBearerHeader`, `renderBasicHeader`,
  `escapeKeyword`, `resolveCredential`, `renderHeaderEntry`, and the `unencodedBasicDocComment` and
  `templateSpecialPattern` constants if only those use them.
- Create TS `services/path-parameter-shape.service.ts`. It takes `MethodShapeService.listPathTypeShapes`,
  `describeNonScalarType` and `describeNonScalarModel` (lines 204–287).
- Modify `client-class.service.ts`, `method-shape.service.ts` and `typescript.module.ts`
  (`createClientFileService`, `createUnwritableShapeFinderService`).
- Test: new `client-auth-header.service.spec.ts`; existing `authentication.acceptance.spec.ts`,
  `path-parameter-types.acceptance.spec.ts` and `typescript.writer.spec.ts`.

**Interfaces:**
```ts
// ClientAuthHeaderService
buildAuthHeadersMember(client: IClientModel, casing: ICasingModel): ITypeScriptMember
// PathParameterShapeService
listPathTypeShapes(method: IMethodModel, shape: MethodShapeFactory, scope: ITypeScope): IUnwritableShape[]
```
`ClientClassService` takes `ClientAuthHeaderService` as a constructor collaborator.
`MethodShapeService.listMethodShapes` delegates to `PathParameterShapeService`; its constructor goes from 2
parameters to 3.

The cut follows the client plan's seam (Cross-plan assumption 6). The constructor and option writing at
`:132-182` stays in `ClientClassService`, because step 2b moves it into the template's slot fill.

Names to confirm: `ClientAuthHeaderService` (alternative `AuthHeaderWriterService`) and
`PathParameterShapeService` (alternative `PathTypeShapeService`).

- [ ] **Step 1: Write the failing test:** `client-auth-header.service.spec.ts`, case `writes a bearer
  header with the token option`. Its expected string is copied from today's `authentication.acceptance`
  output. Run it; it FAILS because the module is missing.
- [ ] **Step 2: Move the code.** Run `pnpm vitest run --project unit packages/targets/typescript`; PASS
  with no other spec edited.
- [ ] **Step 3:** Re-measure. Both source files must be ≤ 260 counted. Run `pnpm check` and
  `pnpm test:parity` (42/2).
- [ ] **Step 4:** Commit `refactor(target-typescript): split client auth and path-parameter shapes out (R33)`.

### Task 3: Split the composition functions and `sdk-model.module.ts` (R33)

**Files:**
- Create `packages/sdk-model/src/sdk-model-schema.module.ts`. It exports
  `createSchemaModelServices(openapiModule: IOpenapiModule, configModule: IConfigModule): ISdkModelSharedServices`,
  which is today's `createSharedServices` and `createSchemaReaders`, moved. It is not exported from
  `index.ts`.
- Modify `sdk-model.module.ts`. In `typescript.module.ts`, extract `createWriterParts(…)` from
  `createTypescriptModule` (the `TypeScriptWriter` parts object) and split `createTypeServices` in two at
  the `ComposedTypeService` construction. In `core.module.ts`, extract `createTargetBuildService(…)`
  (lines 66–81) from `createStainlexCore`. In `openapi.module.ts`, extract the loader parts object from
  `createOpenapiModule`.
- Modify [code conventions v1](../conventions/code-conventions-v1.md) §1, the `*.module.ts` row: a dated
  amendment. A package whose wiring passes the file cap splits it across several `*.module.ts` files at
  `src/`, each exporting one `create…` function; only the entry module is exported from `index.ts`.

The placement checker already accepts any `*.module.ts` at the package root
(`tools/check-file-placement.mjs:67`), so the tool does not change.

Names to confirm: `sdk-model-schema.module.ts` / `createSchemaModelServices` (alternatives
`sdk-model-types.module.ts` / `createTypeModelServices`).

- [ ] **Step 1: Write the failing test:** `sdk-model-schema.module.spec.ts`, case `builds one
  ModelNamingService and shares it with the nested type namer`. It asserts
  `services.nestedTypeNamingService` names through `services.modelNamingService`: a `vi.spyOn` on the
  returned instance's `toPascalCase` is called when the nested namer names a type. FAIL because the module
  is missing.
- [ ] **Step 2: Move the code.** Every existing spec PASSES unchanged.
- [ ] **Step 3:** Re-measure:
  - `sdk-model.module.ts` ≤ 240 counted;
  - every listed function ≤ 50;
  - `createStainlexCore` ≤ 48, leaving room for Task 5 and the harness plan's `runConformance` wiring.

  Then run `pnpm check` and `pnpm test:parity`.
- [ ] **Step 4:** Commit `refactor(sdk-model,target-typescript,openapi,core): split the module functions (R33)`.

### Task 4: Split the sdk-model services Task 9 and F11 touch (R33; one moved from M2b)

**Files:**
- Create sdk-model `services/extension-scope.service.ts`, taking `ExtensionScanService.isWithinScope`,
  `isDeprecationSite`, `isParamName` and `isSuccessMediaType` (lines 321–375) and the two site-kind
  constants.
- Create sdk-model `services/naming-override-extension.service.ts`, taking `SchemaExtensionService`'s
  naming half: `readNamingOverrides`, `applyNamingOverrides` (made public), `readVariantNamingOverrides`,
  `reportCollapsedVariantNamingOverrides`, `reportUncarriedNamingOverrides`, `isCarrier`, and the reporting
  helper after them.
- Create sdk-model `services/security-role-check.service.ts`, taking `SecuritySchemeAuthService`'s role
  checks: `reportInvalidRoles`, `reportRolesNotTaken`, `reportRolesNotOnceSupplied` and `reportRole`
  (lines 118–239). `resolveAuth` and `reportUnappliedConfigAuth`, which the protocol plan edits, stay where
  they are (C-1).
- Modify `security-scheme-auth.service.ts` and its callers,
  `extension-scan.service.ts`, `schema-extension.service.ts`, every caller found by
  `grep -rn "schemaExtensionService\.\(readNamingOverrides\|readVariantNamingOverrides\|reportCollapsed\|reportUncarried\)"`
  (`model-definition.service.ts:227`, `union-model.service.ts:217`, and others), the parts interfaces
  (`i-extension-scan-parts.ts` and the reader parts), and `sdk-model.module.ts`.

**Interfaces:**
`ExtensionScopeService.isWithinScope(scope: HonouredExtensionScope, site: IExtensionSite, walk: IExtensionWalk, context: IExtensionScanContext): boolean`.
`NamingOverrideExtensionService` and `SecurityRoleCheckService` keep today's signatures.

Names to confirm: `ExtensionScopeService`, `NamingOverrideExtensionService` and `SecurityRoleCheckService`.

`sdk-model.module.ts` takes these two constructions only after Task 3 has made room (it is at 300 today).

- [ ] **Step 1: Write the failing test:** `extension-scope.service.spec.ts`, case `a property site is
  within targetInclusionPlacement; a parameter schema is not`. FAIL because the module is missing.
- [ ] **Step 2: Move the code.** `extension-scan.service.spec.ts`, `schema-extension.service.spec.ts`,
  `every-extension.acceptance.spec.ts` and `carried-extensions.acceptance.spec.ts` PASS unchanged.
- [ ] **Step 3:** The two extension sources are each ≤ 240 counted. Run `pnpm check`.
- [ ] **Step 4:** Commit `refactor(sdk-model): split extension scope, naming-override reading and role checks out (R33)`.

### Tasks 5–9

Tasks 5 (M17), 6 (G47-I6), 7 (scalar `allOf` path parameter), 8 (pattern walk) and 9 (skip and
deprecation, D73) are on the [tasks page](m2a-foundation-plan-tasks-v1.md), for the page budget. The Global
Constraints, the decisions, the cross-plan assumptions and the Review Focus above bind them.

---

## Self-review

- **Coverage.** Design §4.2:
  - step 0 evidence: T1;
  - splits: T2 (`client-class`, `method-shape`), T4 (two extension services, moved from M2b), T3
    (`sdk-model.module.ts`, `createStainlexCore`, `createTypescriptModule`, `createTypeServices`,
    `createOpenapiModule`), T4 also `security-scheme-auth` (C-1);
  - M17: T5; G47-I6: T6.
  - Step 1: scalar `allOf` T7, pattern T8, D73 T9.
  - §5.1 amendments: T1 (architecture, conventions §0), T3 (conventions §1 module row); the harness plan
    has the rest.
  - Appendix §D M2a rows: as Cross-plan assumption 3.
- **Order.** T1 → T2 → T3 → T4 → T5 → T6 → T7, T8, T9. T3 makes room in `sdk-model.module.ts` before T4
  adds two constructions there. T7 needs T2's `PathParameterShapeService`, and T9 needs T4's
  `ExtensionScopeService`.
- **Type consistency.**
  - `PathParameterShapeService` is created in T2 and gains `ComposedTypeService` in T7.
  - `ExtensionScopeService` is created in T4 and widened in T9.
  - `ITypescriptModule.typeScriptNamingService` comes from T5 and is read by `createArtefactsModule`.
  - `IProcessLauncher` comes from T6, and core binds it.
- **Benchmark bound.** T7 and T8 free 104 methods by recon B's only-cause column. That is part of the M2a
  ≤ 159 bound; the protocol plan's step 10 re-run measures it.
