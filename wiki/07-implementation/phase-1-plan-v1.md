---
title: Phase 1 implementation plan (v1)
version: 1
status: proposed 2026-10-28 — awaiting approval
phase: 1
---

# Phase 1 implementation plan (v1)

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Phase 1 is **Foundation and TypeScript**: the whole generation pipeline, the
runtime contract every SDK obeys, and the first target. It covers 23 features
([build order](../05-roadmap/build-order.md)).

**Phase 1 ends when** an unchanged `stainless.yml` plus its spec builds a TypeScript SDK that:
- passes the conformance suite;
- passes its own generated tests against a mock server;
- is byte-identical across two runs on two operating systems.

M3 then adds a first public-surface parity check against one real Stainless-generated SDK.

The plan argues from the [specification](../02-spec/index.md), the [principles](../01-principles/principles.md),
[architecture v2](architecture-v2.md), and the [conventions](conventions/index.md). The conventions are
adopted from Amethyst. Inputs settled for this plan: [D19–D24](../06-decisions/decision-log-phase-1.md).

---

## 1. Milestone shape

As in Amethyst, M0 cuts **one thin vertical slice through every layer** before any volume work. The goal
is to prove the seams before anything heavy is built on them.

```
M0  Walking skeleton    one spec + unchanged stainless.yml → a TypeScript SDK that compiles and whose
                        generated tests pass against Prism; every unhonoured key reported
M1  Pipeline to spec    F1–F8 to their full acceptance criteria; `lint`, `schema`, `spec --transformed`
M2  Runtime + target    F10–F19 runtime contract, F20 conformance suite, F21, F34, F35 complete
M3  Close the phase     first parity check (lithic-node), two-OS determinism, CI, the phase gate
```

The seams M0 exists to de-risk, worst first:

1. **The SDK model as the only contract between config and writers.** If a writer ever needs to read the
   spec or the config directly, the model is wrong, and every later target inherits the mistake.
2. **The key → owning-feature registry behind `Config/NotYetHonoured`.** P1 forbids a silently dropped
   key from the first build onwards, and every stub depends on this registry.
3. **Determinism.** Ordering, line endings, paths and formatter output have to be byte-stable from the
   first output file. Retrofitting stability means re-baselining every snapshot.
4. **External processes on Windows and Linux**: Prettier in-process, `tsc`, Jest and Prism as child
   processes. This is where a pipeline that "works on my machine" breaks.

---

## 2. Repository layout (phase 1 subset of [architecture v2](architecture-v2.md))

```
stainlex/
├── packages/
│   ├── diagnostics/        F4
│   ├── config/             F2, F3
│   ├── openapi/            F1, F5
│   ├── sdk-model/          F6–F8, F10–F19 (model half)
│   ├── writer-kit/         source model, IFormatter, output-file writer
│   ├── targets/typescript/ F21 writer + runtime/ (SDK runtime files)
│   ├── artefacts/          F34
│   ├── conformance/        F20
│   ├── mock-server/        F35 (IMockServer + Prism)
│   └── core/               composition root, build stages, env schema
├── apps/cli/               F42
├── test/
│   ├── fixtures/acme/      synthetic spec + stainless.yml per milestone (D19)
│   └── e2e/                CLI end-to-end suites
├── tools/                  harness checks, wiki tools
└── wiki/
```

Each package's `src/` follows the placement table in [code conventions §1](conventions/code-conventions-v1.md).
**A folder is created only when a file needs it.**

---

## 3. M0 — the walking skeleton

### Acceptance criterion

> In a directory holding only a one-file OpenAPI 3.0 spec and an **unchanged** two-method `stainless.yml`,
> `stainlex build` writes a TypeScript SDK. The SDK type-checks with `tsc`, and its generated tests pass
> against Prism with networking limited to localhost. A second build is byte-identical. Every config key
> M0 does not yet honour is reported by `Config/NotYetHonoured`, naming its feature. Nothing is dropped
> silently.

The task-level plans are [M0 foundations](phase-1/m0-foundations-plan-v1.md) (tasks 1–5) and
[M0 generation](phase-1/m0-generation-plan-v1.md) (tasks 6–11).

### Scope

| Area | M0 slice | Full feature lands in |
|---|---|---|
| Repo and gates | pnpm 11 workspace, `tsconfig.base.json`, ESLint budget, Prettier, harness checks, Vitest, Husky | M0 |
| F4 diagnostics | `IDiagnostic`, collector, ordering, JSON, `--fail-on`, the code catalogue | M1 (ignore rules) |
| F2 config | discovery, `.stainless/workspace.json` `output_path`, Ajv validation, `Config/UndocumentedKey`, the key registry, `Config/NotYetHonoured` | M1 |
| F3 editions | the edition registry with the default editions only | M1 |
| F1 ingest | one file, OAS 3.0/3.1, internal `$ref`, source positions, MD5 hash | M1 |
| F6, F7 | shorthand methods, default positional parameter, endpoint accounting, v1 names for params and response, one declared model | M1 |
| F10, F11, F12, F16 | the API-key option via `read_env`, bearer auth, the first environment, default retries and timeouts, the TS error classes | M2 |
| F21, F34, F35, F42 | `TypeScriptWriter`, its runtime files, `package.json`, `.stats.yml`, README, per-method tests, Prism, `stainlex build` and `lint`, exit codes 0–3 | M2 |

**Stubbed in M0, but reporting their keys:** F5, F8, F13–F15, F17–F19, F20's scripted server.

### Explicitly out of M0

Swagger 2, multi-file specs, transforms, unions, pagination, streaming, uploads, webhooks,
OAuth2, the conformance suite.

---

## 4. M1 — pipeline to spec

**Scope:** F1, F2, F3, F4, F5, F6, F7, F8, each to its full acceptance criteria. Also the CLI commands
`lint [--watch]`, `schema`, `spec --transformed` and `workspace init|status`.

**Build order** (the cycles are broken by splitting features):
1. F4, model half
2. F2
3. F4, ignore rules and `fail_on`
4. F3
5. F1
6. F5
7. F8, catalogue and placement
8. F7
9. F6
10. F8, config-versus-spec conflicts

**Acceptance:** every numbered criterion on those eight pages, plus F42 acceptance 3 and 5. F7
acceptance 5, the published-SDK name check, moves to phase 2 with the reference fixtures; in M1 it is
checked against the synthetic fixture only.

## 5. M2 — runtime contract and the TypeScript target

**Scope:**
- F10–F19, each in two halves: the SDK-model half in `sdk-model`, and the runtime half in
  `targets/typescript/runtime`;
- F20, the conformance suite: scenario files, the scripted server, the TS adapter, and
  `stainlex conformance`;
- F21, F34 and F35 complete.

**Build order:**
1. F10
2. F12
3. F16
4. F11
5. F19
6. F13
7. F15
8. F14
9. F17
10. F18
11. F20 harness
12. F21
13. F34
14. F35

After step 11, the runtime halves can be built in parallel, because each lands behind its own
conformance scenarios.

**Acceptance:**
- every numbered criterion on those pages that names TypeScript or no target at all;
- `stainlex conformance --target typescript` passes with localhost-only networking (F20 acceptance 1–2,
  5–6).

## 6. M3 — close the phase

**Scope:**
- The first public-surface parity check against **lithic-node** ([D19](../06-decisions/decision-log-phase-1.md)):
  - F21 acceptance 3, the structural checklist;
  - F21 acceptance 4, the output-parity check, run as a manual comparison of its exported types and
    method signatures, because the automated `diff` command is phase 2.
- Two-OS determinism, Windows and Linux.
- `.github/workflows/ci.yml`, staged cheapest first as in Amethyst.

**Acceptance:**
- the phase-1 gate in §8;
- the list of every lithic-node surface difference, each classified as a fix, a config input, or a
  phase 2 item.

---

## 7. Engineering standards

Each standard is a rule plus its evidence. The conventions pages hold the mechanics.

| Standard | Why |
|---|---|
| **The SDK model is the only writer input.** A writer imports only `sdk-model` and `writer-kit`, and the placement checker rejects anything else | Architecture goal 2; it is what makes a new target purely additive |
| **No key is ever silently dropped.** Every documented key is registered to its owning feature from M0 | [P1](../01-principles/principles.md) |
| **No time, randomness, locale or OS path reaches output** except through `IClock`, `IRandom` and the file writer | [P3](../01-principles/principles.md) |
| **A Fatal stops the run before any file is written**; each target writes to a temporary directory and swaps in | [P6](../01-principles/principles.md), F4 |
| **SDK runtime files follow the published SDK shape**, not generator conventions | [P2](../01-principles/principles.md), [code conventions §0](conventions/code-conventions-v1.md) |
| **No hosted-Stainless identifier** in source or output (harness check) | [P8](../01-principles/principles.md), F34 acceptance 6 |
| **`I`-prefixed interfaces, typed exceptions, no `any`, no `eslint-disable`**, plus the Amethyst size budget | Workspace doctrine, [conventions](conventions/code-conventions-v1.md) |
| **A diagnostic code is added to F4's table before any code uses it** | [F4](../02-spec/f04-diagnostics.md) |
| **Detailed JSDoc with `@remarks` on every export** | Amethyst comment rules |
| **Nothing is committed or pushed without the user's say-so.** Each task ends by staging only its own files | Workspace doctrine |

## 8. Verification

| Milestone | Proof |
|---|---|
| M0 | The §3 acceptance criterion as `test/e2e/m0-walking-skeleton.e2e.spec.ts`; `pnpm check` green |
| M1 | Each feature's acceptance criteria as named tests, `<feature>-acceptance-<n>`, so a failing criterion is traceable by name |
| M2 | Conformance green for TypeScript; the F21 runtime matrix (Node 18 and 22, Deno, Bun) run where available, with any gap recorded |
| M3 | lithic-node parity report; the same build byte-identical on Windows and on Linux CI; `pnpm check` and CI green; `python tools/verify-wiki.py` passes with each built feature's `status: built` |

## 9. Risks

| Risk | Mitigation |
|---|---|
| **The v1 normalizer's naming can't be reproduced**, which is the largest parity risk ([F7](../02-spec/f07-models-and-naming.md)) | M0 fixes the naming seam behind one service, `ModelNamingService`. M3's lithic-node check measures the gap early, before Python and Go multiply it |
| **The SDK model shape is wrong**, found only when the second target arrives in phase 2 | Writers read only the model; M2's conformance adapters exercise every field; a design review of `ISdkModel` happens at the end of M1 |
| **Windows breaks determinism or scripts**: CRLF, path separators, bash `scripts/*` | `.gitattributes eol=lf`; POSIX paths until the writer; the e2e suite runs Jest and Prism directly through Node, not through bash; M3 runs CI on both operating systems |
| **Prism's fidelity gaps** fail generated tests for reasons outside stainlex | `IMockServer` is a port ([D11](../06-decisions/decision-log.md)); a known gap is recorded and the test skipped with a reason, never deleted |
| **Phase 1 sprawls**: 23 features is a lot | M0 breadth is never cut. If time slips, M2 lands the runtime halves in contract-row order |

## 10. Names to confirm

Names are suggest-and-confirm. **All of the names below were confirmed by the user on 2026-10-28**
([D25](../06-decisions/decision-log-phase-1.md)), and the diagnostic codes are now in [F4's table](../02-spec/f04-diagnostics.md#stainlex-only-codes).

| Kind | Proposed name | For |
|---|---|---|
| Diagnostic | `OAS/Swagger2Upgraded` [N] | Swagger 2.0 upgraded in-process (F1) |
| Diagnostic | `OAS/DuplicateOperation` [F], `OAS/ConflictingComponent` [E], `OAS/DuplicateKey` [E] | combine conflicts and duplicate YAML keys in the spec (F1) |
| Diagnostic | `Config/SchemaViolation` [E], `Config/DuplicateKey` [E] | a config value failing the JSON schema; a duplicate key in the config (F2) |
| Diagnostic | `Unsupported/EmptyAdditionalProperties` [W], `Unsupported/PropertyNames` [W] | the two unsupported schema constructs (F1) |
| Diagnostic | `Config/IgnoreWithoutReason` [W], `Config/UnusedIgnore` [N], `Config/FatalNotSuppressible` [E] | the ignore rules (F4) |
| Diagnostic | `Config/UnverifiedEdition` [W], `Config/GeneratorVersionMismatch` [E] | editions and pinning (F3) |
| Diagnostic | `Config/DefaultApplied` [N] | a missing `environments`, `resources` or `readme` filled in with defaults (D21) |
| Diagnostic | `Config/TargetDependencyMissing` [E], `Config/InvalidDuration` [E] | F20 dependencies; F12 durations |
| Diagnostic | `Transform/MissingCommand` [E], `OAS/ExtensionMisplaced` [W] | F5; F8 |
| Diagnostic | `Streaming/NoYieldHandler` [W], `Method/FormUrlEncodedBody` [N], `TypeScript/NpmPackageManager` [N] | F14; F15; F21 |
| Diagnostic | `ReadmeExample/TypeCheckFailed` [E], `Readme/MissingPaginationExample` [W], `Config/MockServerSubstituted` [N] | F34; F34; D11 (`steady` → Prism) |
| CLI | `--spec <path>` repeatable (multi-root combine); `--allow-remote-refs` | F1 inputs |
| CLI | a command from a later phase prints "lands in phase N" and exits `2` | F42 |
| Code | `createStainlexCore()`, `TargetWriterRegistryService`, `PipelineStoppedException`, `BuildStage` enum, `KeyOwnershipRegistry` | composition root, registry, Fatal stop |
| Code | the adapter suffix rule: `<name>.<role>.ts` in `services/`, e.g. `typescript.writer.ts` | [code conventions §1](conventions/code-conventions-v1.md) |

## 11. Spec corrections made with this plan

The phase 1 feature digest found contradictions between pages. Each one below is fixed on the page
itself.

- **F42.** The command table gains `schema` and `spec --transformed`.
- **"Every v1 target" means TypeScript only in phase 1.** Fixed in F42, F34 and F35.
- **`generator_version` lives in `.stainlex/workspace.json`.** Fixed in F2 and F3.
- **F2's fallback discovery** also finds `stainlex.yml` and `stainless.yml`.
- **F4 keeps Stainless's unprefixed Misc codes as they are.** Only stainlex-only codes must use
  `Category/Name`.
- **F12.** The key format is `stainless-<lang>-retry-<uuid4>`.
- **F21.** Per-call `idempotencyKey` is confirmed, Prettier formats the output, and `ws` becomes a
  conditional peer dependency. F14 is updated to match.
- **F2 and F34.** Lenient required keys ([D21](../06-decisions/decision-log-phase-1.md)), keys with an
  undocumented effect ([D22](../06-decisions/decision-log-phase-1.md)), and raw-byte MD5 hashes
  ([D24](../06-decisions/decision-log-phase-1.md)).

These remain open, each tracked by the name it needs above:
- the multi-root `--spec` input and the remote-ref flag;
- assigning codes to the uncoded diagnostics.

---

## Related

- [M0 foundations plan](phase-1/m0-foundations-plan-v1.md) and [M0 generation plan](phase-1/m0-generation-plan-v1.md)
- [Code conventions](conventions/code-conventions-v1.md) and [naming conventions](conventions/naming-conventions-v1.md)
- [Architecture v2](architecture-v2.md) · [Stack decisions v2](stack-decisions-v2.md)

---

## Errata (M0 execution, 2026-10-29)

The v1 text above is kept as approved. These corrections come from executing M0. Rulings R*n* are in
`.superpowers/sdd/m0-foundations-plan-v1/progress.md`, G*n* in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`. Task-level errata are on the
[foundations](phase-1/m0-foundations-plan-v1.md#errata-m0-execution-2026-10-29) and
[generation](phase-1/m0-generation-plan-v1.md#errata-m0-execution-2026-10-29) plans.

- **§2 layout.** It lacks `packages/source-positions/`, which parses YAML once for config and OpenAPI
  and gives every key a line and column (R5). `core/` holds no env schema yet: M0 declares no
  environment variables ([architecture v2, amendments](architecture-v2.md#amendments-after-m0-2026-10-29)).
- **§3 acceptance.** "A directory holding only a one-file OpenAPI 3.0 spec and an unchanged
  `stainless.yml`" now reads "…plus a workspace file naming the output path" (G35). With no workspace
  `output_path`, `stainlex build` stops with `missingOutputPath` (exit `2`). M0 invents no default
  output path; choosing one is an M1 decision for [F42](../02-spec/f42-stainlex-cli.md).
- **§3 scope, F42.** Exit codes are `0`–`3` for a normal run, plus `130` and `143` when SIGINT or SIGTERM
  interrupts one (G39).
- **§8 verification.** The M0 end-to-end test has passed on Windows. The Linux leg has not been run; it
  needs a Linux run or M3's CI.

## Errata (M1a execution, 2026-11-02)

The [M1 design](phase-1/m1-design-v1.md) (D29–D42) splits M1 into M1a, the pipeline, and M1b, real
APIs building. These corrections are its §9 fixes to this plan.

- **§4 build order, step 3.** F4's second half is the ignore rules only. `fail_on` is a CLI flag
  (`--fail-on`) and never a `stainless.yml` key ([D39](../06-decisions/decision-log-phase-1.md)).
- **§4 acceptance, F7 acceptance 5.** It is checked both ways, not on the synthetic fixture only: on
  `test/fixtures/acme/m1/` against its committed list of exported type names (M1a), and on
  Anthropic's `api.md` as the parity case `surface.api-md-type-names` (M1b).
- **§1, §6, §8 and §9, lithic-node.** The real-SDK parity reference is the Anthropic TypeScript SDK
  0.85.0 ([D27](../06-decisions/decision-log-phase-1.md)), and the parity check starts at M0 and grows
  each milestone ([D26](../06-decisions/decision-log-phase-1.md)). Read "lithic-node" as that reference.
- **§8 verification, M1a.** The M1a pipeline is proven end to end by
  `test/e2e/m1a-pipeline.e2e.spec.ts`, beside each feature's named acceptance tests.

## Errata (M1b execution, 2026-11-04)

M1b, real APIs building, closed with [proof plan](phase-1/m1b-proof-plan-v1.md) task 48. These
corrections record where M1 ended against this plan.

- **§1 and §4, "F1–F8 to their full acceptance criteria".** M1 ends with F1, F2 and F5 `built` and F3,
  F4, F6, F7 and F8 `in-progress`. What holds each one is owned by M2, M3 or a later phase, and is named
  on its page (ruling M74; [pending work](../05-roadmap/pending-work.md) §2 and §3).
- **§5, M2 scope.** M1 pulled parts of the TypeScript halves of F11, F13, F19, F21 and F35 forward from
  M2 (D29, D30, D41). Their **M1b status** notes say what M2 still owns.
- **§8 verification, M1b.** M1b is proven end to end by `test/e2e/m1b-real-apis.e2e.spec.ts`: the acme
  M1 fixture's `stainless.yml` builds with no Error, its SDK compiles, its generated tests pass against
  Prism, `lint` and `build` agree, and two builds are byte-identical. The Anthropic 0.85.0 parity cases
  (task 45), the Atoa check outside the repository (task 46) and the
  [benchmark](phase-1/m1b-benchmark-v1.md) (task 47, numbers provisional) stand beside it.

## Errata (M2a step 0, 2026-11-06)

- **§5, M2 scope and build order.** M2 is three stacked milestones, M2a, M2b and M2c, not one (D60). The build
  order above is realised across them: M2a is the quick wins, the minimal F20 harness, the runtime restructure,
  then F10, F12, F16, F11, F19, F13 and F18; M2b is F15, F14, F17 and the F20 completion; M2c is F21, F34 and
  F35 ([D60](../06-decisions/decision-log-phase-1-m2.md), [M2 design](phase-1/m2-design-v1.md) §4). The runtime
  reference is Anthropic 0.85.0 (D61).
- **§8 verification.** M2's proof gate is D64's: `stainlex conformance --target typescript` green on Node 24
  with the matrix gaps recorded, and the Anthropic 0.85.0 `tests/api-resources` compile case. The Cloudflare
  benchmark is reported, not a gate. This replaces the M2 acceptance in §5 above.

## Errata (M2 close, 2026-11-08, M2c task 139)

M2 is built (D60, D64) on `m2c-typescript`. These corrections record where it ended against this plan. The proof is
task 137's: `stainlex conformance --target typescript` passes 119 of 119 with no uncovered row, parity at `m2` passes
49 with 0 failed and 3 skipped, and e2e passes 175 of 175 (`1821d247`, `14287f47`; the
[parity gate plan](phase-1/parity-gate-plan-v1.md) §15 explains the tally). The Cloudflare benchmark is reported, not a
gate (D64); it is recorded by task 138 on the [M1b benchmark page](phase-1/m1b-benchmark-v1.md).

- **Refusal owners (TS-4, TS-10).** No kind names an `(M2)` owner any more.
  - Task 116 (`74d65d63`) re-owned the F21 kinds with no source to `F21 (phase 2)`, adding `duplicateParamsField` and
    `indexSignatureConflict` (the nine Cloudflare refusals, OD-60), and `namingOverride` to `F7 (phase 2)`.
  - `fileInDeclaredModel` went to `F15 (phase 2)`.
  - `emptyUnion` is no longer a blanket refusal: a holder that can be omitted is omitted, and an empty union where
    nothing can be omitted is refused, owner `F21 (phase 2)` (OD-72, `d1de62e6`).
  - Task 139a (`08e048be`, OD-62) re-owned the other 16, plus the sdk-model's `F8 (M2)` text: F10 ×3, F11 ×4, F17 ×2,
    F19 ×2 and `testValue` (F35) to phase 2, and F14 WebSocket ×3 and `paginatedMultipartBody` (F15) to M3.
- **TS-1, the compile case's excluded files.** The plan excluded two files, `MessageStream.test.ts` and
  `BetaMessageStream.test.ts`, which test hand-written `src/lib` helpers (F37). The case excludes three: OD-51.1 adds
  `completions.test.ts`, because the reference `api.md` has no Completions resource. It compiles 9 of 12 files at 0
  errors (task 135).
- **M2c decisions that changed this plan.**
  - OD-45: the Anthropic pin is widened and Cloudflare is fetched as evidence.
  - OD-51: the compile build runs with `--skip-tests`, and the parity amendment is §15.
  - OD-53: `targets.node` documents the keys of `targets.typescript`.
  - OD-56: `index.ts` does not re-export `Logger` and `LogLevel`, as the reference does not.
  - OD-59: a header the client always sends is left out of params.
  - OD-62: the 16 further refusals above.
  - OD-67: an undescribed params field is written bare, as Cloudflare does, reversing the plan's `Path param:` prefix.
  - OD-68: e2e files run one at a time.
  - OD-73: a pnpm SDK declines `@scarf/scarf` in its own `pnpm-workspace.yaml`.
  - OD-74: three README keys go to M3.
  - OD-75: the parity config derives a `pagination` block.
  - CP4 planned a final tally of 44 / 3 (+5); the branch shows 49 / 3 (+10), explained in §15.
