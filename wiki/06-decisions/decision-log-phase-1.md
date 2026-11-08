---
title: Decision log — phase 1
count: 10
date: 2026-10-28
---

# Decision log — phase 1

These are the decisions about **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration, taken while planning and executing phase 1. They continue
the numbering of [the decision log](decision-log.md), which holds D1–D18. That page was split here to
stay within the page budget.


### D19 — Phase 1 inputs: Node 24, the remaining stack settled, a git repository, synthetic plus real fixtures

Decided by the user on 2026-10-28, when phase 1 planning started. This drives the
[phase 1 plan](../07-implementation/phase-1-plan-v1.md) and
[stack decisions v2](../07-implementation/stack-decisions-v2.md).

- **Node 24 LTS** is the generator's runtime. It was the active LTS in October 2026, so it has the
  longest support window. This governs the generator only; generated SDKs keep their own runtime floors
  ([F21](../02-spec/f21-typescript.md)).
- **S2–S5 and S7 are settled as proposed:**
  - pnpm workspaces;
  - Redocly, swagger2openapi, Ajv and jsonpath-plus;
  - Vitest;
  - release-please;
  - a thin `commander` CLI.
- **`C:\AtoaWorkspace\stainlex` is its own git repository.** Nothing is committed or pushed without the
  user's say-so.
- **Fixtures.** Milestones M0–M2 run against an in-repo synthetic spec that exercises every runtime
  feature. M3 adds one real open-source, Stainless-generated TypeScript SDK (lithic-node) as the first
  parity check. Three reference SDKs per language remain phase 2.

---

### D20 — Plain words: "SDK model" and "target writer", not "IR" and "emitter"

Decided by the user on 2026-10-28. This adopts the naming rules of the role model, Amethyst, which
renamed its own `IEngineSqlEmitter` to `ISqlWriter`.

- The language-neutral model of the SDK is the **SDK model**: package `sdk-model`, root type `ISdkModel`.
  [Architecture v1](../07-implementation/architecture-v1.md) called it the IR (intermediate
  representation); that term survives only as an alias in prose.
- The component that turns it into one language's files is a **target writer**: port `ITargetWriter`,
  implementations such as `TypeScriptWriter`. "Emit" stays an ordinary verb.

---

### D21 — Only `organization.name` is required

Decided by the user on 2026-10-28. This amends [F2](../02-spec/f02-config-file.md) and
[F34](../02-spec/f34-readme-and-repo-scaffolding.md).

**What it means.**
- Stainlex requires `organization.name`, and `package_name` for each enabled target.
- Stainless's 2026-05-17 schema also required `environments`, `resources` and `readme`. When those are
  missing, stainlex falls back to documented defaults and raises a Note.

**Why.** Every real `stainless.yml` still validates, and a new user can start from a smaller file. Being
more lenient than Stainless never rejects a config Stainless accepted.

---

### D22 — A documented key whose effect Stainless never documented raises a Warning

Decided by the user on 2026-10-28. This amends [F2](../02-spec/f02-config-file.md).

**What it means.** Examples are `client_settings.response_headers` and
`streaming.synthesize_event_and_data_properties`. Such a key raises a `Config/NotYetHonoured` **Warning**
saying its meaning is unknown, and the build continues. If it really does change output, the
[output-parity](../04-migration/output-parity.md) check surfaces the difference.

---

### D23 — `ws` is a conditional peer dependency of TypeScript SDKs

Decided by the user on 2026-10-28. This amends [F14](../02-spec/f14-streaming-and-websockets.md) and
[F21](../02-spec/f21-typescript.md).

**What it means.** Only an SDK that has a `websocket` method declares `ws` as an optional peer
dependency, the same pattern as `standardwebhooks` for `webhook_unwrap`. Every other TypeScript SDK keeps
zero runtime dependencies.

---

### D24 — TypeScript output is formatted with Prettier; `.stats.yml` hashes are MD5 of the raw input bytes

Decided on evidence on 2026-10-28.

**Prettier.**
- D12 requires each language's canonical formatter, and Stainless's own TypeScript SDKs format with
  Prettier 3 (lithic-node `package.json`, retrieved 2026-10-28).
- Stainlex runs Prettier in-process at a pinned version, so formatting is deterministic.
- lithic-node's `RequestOptions` also confirms a per-call `idempotencyKey`, which resolves the
  F12/F21 discrepancy.

**Hashes.**
- `openapi_spec_hash` and `config_hash` in `.stats.yml` are MD5 hex digests of the input files' raw bytes,
  taken before transforms. This matches the 32-hex-character values seen in Stainless repos.
- Byte parity with Stainless's own values is not required ([D15](decision-log.md#d15--parity-is-measured-on-the-public-surface)).
- These hashes are separate from the pipeline's cache keys. Those are SHA-256 over canonical JSON
  ([architecture v2](../07-implementation/architecture-v2.md)).

---

### D25 — Phase 1 names confirmed; work is committed per task on a local branch

Decided by the user on 2026-10-28, when M0 execution started.

- **Every name proposed in [phase 1 plan §10](../07-implementation/phase-1-plan-v1.md) is confirmed as
  written.** That covers:
  - 24 diagnostic codes, now in [F4's table](../02-spec/f04-diagnostics.md#stainlex-only-codes);
  - the repeatable `--spec` flag and `--allow-remote-refs`;
  - `createStainlexCore`, `TargetWriterRegistryService`, `PipelineStoppedException`, `BuildStage` and
    `KeyOwnershipRegistry`;
  - the `<name>.<role>.ts` adapter file rule.
- **Execution is subagent-driven**, with each task implemented and reviewed in isolation.
- **Each task is committed on the local branch `m0-walking-skeleton`.**
  - Nothing is pushed.
  - Commit messages carry no `Co-Authored-By` line.
  - The user decides when and how the branch is merged.

---

### D26 — A real-SDK parity check starts at M0 and grows each milestone

Decided by the user on 2026-10-31, after a manual parity run against a real Stainless-generated SDK.

- The first parity check no longer waits for M3. It is built at M0 and each milestone adds cases and removes
  spec workarounds, as set out in the [parity gate plan](../07-implementation/phase-1/parity-gate-plan-v1.md).
- It runs as a separate `pnpm test:parity`, after a one-time `pnpm parity:fetch`. It is not part of
  `pnpm check` or the pre-push hook until it joins CI at M3.
- M0's scope includes refusing what M0 cannot write (a non-JSON request body or response, and `stream`),
  instead of writing code that cannot work.

### D27 — The parity reference is the Anthropic TypeScript SDK 0.85.0

Decided by the user on 2026-10-31. This amends [D19](#d19--phase-1-inputs-node-24-the-remaining-stack-settled-a-git-repository-synthetic-plus-real-fixtures).

- lithic-node cannot be paired with the spec it was built from. Anthropic 0.85.0 can: the archived spec's
  SHA-256 equals the hash in its original URL.
- The config is derived mechanically from the SDK's `api.md`, because Stainless SDK repositories do not ship
  `stainless.yml`.

### D28 — A spec without `info.version` is a Warning, not an Error

Decided by the user on 2026-10-31. This amends [F1](../02-spec/f01-openapi-ingestion.md).

- Stainless accepted real specs with no `info.version`, so an unchanged Stainless spec must still build.
- The finding stays `OAS/NotValid`, raised at Warning severity for this one problem. Every other shape
  problem remains an Error.

---

### D29–D42 — M1 scope: the pipeline to spec, plus the first real API built end to end

Decided by the user on 2026-10-31 and set out in the [M1 design](../07-implementation/phase-1/m1-design-v1.md) §2,
which holds each decision's full wording:

- **D29:** M1 makes the Atoa SDK build with all 41 operations, pulling forward from M2:
  - test values that respect the spec;
  - query and body in one method;
  - methods with several path parameters.
- **D30:** criteria needing TypeScript-output features owned by later milestones pull those owners into M1.
- **D31:** criteria needing Go, Terraform, docs or code samples are proven at the SDK-model level.
- **D32:** real `stainless.yml` fixtures come from public GitHub repositories, plus a synthetic config.
- **D33:** the S12 transform examples are recovered from archive.org.
- **D34:** normalizer `v2` implements every documented difference and raises a Warning about undocumented ones.
- **D35:** `--allow-remote-refs` fetches over HTTPS, and is the only networked path.
- **D36:** a missing `output_path` is still refused.
- **D37:** the output-folder rule stays strict until F37.
- **D38:** UNCONFIRMED Stainless behaviour is researched, then decided, labelled and recorded as a ruling.
- **D39:** `fail_on` stays a CLI flag only.
- **D40:** execution is like M0: approved plans, then subagent-driven tasks committed on a local branch.
- **D41:** the Atoa check passes with no workarounds, which adds:
  - deepObject query objects;
  - `pattern` and array-bound test values;
  - `properties` together with `additionalProperties`.
- **D42:** normalizer `v1` reproduces Stainless's v1 output exactly, with a Warning wherever a v1 bug changes it.


---

### D43–D50 — M1b: how the second half of M1 runs

Decided by the user on 2026-11-02, after the M1a [`ISdkModel` review](../07-implementation/phase-1/sdk-model-review-v1.md)
and an Atoa check run against the M1a build (8 `Unsupported/NotYetWritten`, all owned by M1b):

- **D43:** the M1a whole-branch final review, and its fix wave, run before M1b coding starts.
- **D44:** the M1a names ([names to confirm](../07-implementation/phase-1/m1a-names-to-confirm-v1.md)) and the
  M1a rulings are confirmed as proposed.
- **D45:** the Atoa check passes when all 41 operations build and their generated tests pass against the mock,
  with 0 Errors. The Atoa config may declare models, which is normal Stainless usage. The Stainless-faithful
  `Unsupported/PropertyNames` Warning may remain.
- **D46:** M1b builds a per-target naming hook (each writer's reserved identifiers) and removes the
  TypeScript-only `writerGlobalTypeNames` from the language-neutral SDK model.
- **D47:** if D38 research cannot confirm Stainless's rule, `skip` wins over `only` for models, resources and
  methods alike (F6's documented rule, `Unsupported/SkipAndOnly`).
- **D48:** open questions Q11–Q15 are researched inside M1b, and the findings are documented in the wiki in its
  normal formats (reference pages with citations, the open questions closed with their outcome).
- **D49:** a key that can never apply where it is written raises the new stainlex-only
  `Config/KeyNotApplicable` [E], replacing `Config/NotYetHonoured` for that case (ruling M45).
- **D50:** M1b is split into three plans: types, methods and proof, each reviewed per task, with one
  whole-branch final review at the end.

### D51 — Local `$ref`s are confined to the repository root

Decided by the user on 2026-11-02, from the M1a final review (C1). A local file `$ref` is resolved with its real
path and followed only inside the nearest `.git` ancestor of the root spec. A ref outside it raises a located
`Schema/ExternalReference` Error and is not read. Monorepos with `../shared` refs keep working. A ref into a
sibling checkout fails, which is the accepted cost. Without a `.git` ancestor, the root spec's directory is
the boundary (builder's call).

### D52–D55 — M1b plan approval

Decided by the user on 2026-11-02, approving the M1b [types](../07-implementation/phase-1/m1b-types-plan-v1.md),
[methods](../07-implementation/phase-1/m1b-methods-plan-v1.md) and [proof](../07-implementation/phase-1/m1b-proof-plan-v1.md) plans:

- **D52:** the three plans are approved as written (Tasks 25–46 at approval, 25–48 after D55 added two types tasks; the research task first), with the
  planner's recommendations: one naming pass against the union of every generated target's reserved names;
  the Atoa check gates on 0 Errors and records every Warning; non-default `query_settings` formats stay
  refused until M2; no `api.md` writer in M1b.
- **D53:** the parity case `surface.acronym-casing` is met by deriving `custom_casings` for each capital run
  Anthropic's `api.md` shows, unless the research finds the initialism in Stainless's own default list.
- **D54:** F13 pagination is built for all six Stainless page kinds in TypeScript in M1b.
- **D55:** the `intersection`, `composition` and `paramsModel` shapes stay in M1b; the types plan gains tasks
  that write them.

### D56 — A collapsing declared model stays a type alias (Q33)

Decided by the user on 2026-11-05, from the [M1b names page](../07-implementation/phase-1/m1b-names-to-confirm-v1.md)
§4. A declared model whose schema is a lone `allOf` part of another declared model is written
`export type OnlyCard = Card`, not `interface OnlyCard extends Card {}`. The choice stays UNCONFIRMED
(D38): no Stainless source shows the output. [Q33](open-questions.md) is resolved.

### D57 — M1b names page: the user's decisions

Decided by the user on 2026-11-05 on the [M1b names page](../07-implementation/phase-1/m1b-names-to-confirm-v1.md)
§4 (the page is confirmed; D56 holds Q33):

- The F7 acceptance 2 rewrite is accepted, and so is the removal of `IParameterModel.queryEncoding` and
  `QueryEncoding` (T38-a).
- `UnwritableShapeKind.scalarComposition` is renamed `unsatisfiableComposition`, since it covers lists and
  non-object parts too.
- The kinds that carried several refusals are split, keeping the rule "one kind per distinct refusal":
  `securityScheme` becomes `unsupportedSecurityScheme`, `misplacedAuthKey` and `missingCredentialOption`
  (owner F11 (M2) each); `unsafeLocalName` keeps the reserved-or-used local, and `duplicateParamsField`
  takes two params fields of one name (owner F21 (M2)).
- A stateless service may keep a `WeakMap` memo when it is pure, keyed by an immutable input object and its
  only state ([code conventions](../07-implementation/conventions/code-conventions-v1.md), M6).
- A digest scheme does not count as supplied for TypeScript, so an operation only digest authenticates is
  refused as `missingCredentialOption` (M10); the F11 text says so.
- I1's fix shape is confirmed: `Config/NotYetHonoured`, with no `hasNextPage` override, for
  `continue_on_empty_items` without a stop field.
- `dropPathNull` is renamed `toNonNullablePathType`; every other §1 and §2 name is accepted.
- The large-spec benchmark is restarted (the controller runs it), and the agent worktrees are removed.
- The UNCONFIRMED register rows 1, 2, 7 and 9 are accepted. They stay labelled UNCONFIRMED, because the
  user's acceptance is not a Stainless source.
- **Addendum (2026-11-05):** the user also split the last two kinds that carried two refusals.
  `multipleSecuritySchemes` keeps more than one security scheme under per-endpoint security, and the new
  `duplicateAuthHeader` takes two schemes that would write the same HTTP header (owner F11 (M2) each).
  `intersection` keeps an `allOf` whose parts declare one property with different types, and the new
  `indexSignatureConflict` takes the index-signature cases (owner F21 (M2) each).

### D58 — Benchmark test-value fix (M1b): the user's rulings

2026-11-05/06. The large-spec benchmark's 252 failing generated tests are fixed in M1b, not deferred to M2
(plan: `.superpowers/sdd/test-values-diagnosis.md` T0–T18, batches D1–D5). The user ruled:
- `readOnly` is honoured for requests only on the property's own node or an `allOf` entry beside its `$ref`,
  never through a `$ref` target; the generated mock spec uses the same rule (one predicate).
- A test value with no valid derivation is left out with its nearest optional holder, or its test is
  generated as skipped, raising the stainlex-only Warning `Test/ValueOmitted`; never silently, and never a
  whole-target refusal. A `required` name no part declares adds no property.
- Only `not: {required}` is modelled; any other `not` raises `Unsupported/NotKeyword`.
- A body on GET or HEAD is not sent, typed or tested, and raises Stainless's `Method/RequestBodyNotSupported`.
- Optional-auth tests are skipped only when `{}` is an operation's sole security alternative; the runtime
  still sends configured credentials.
- `type: string` beside `properties` follows `type`, raising the stainlex-only `Schema/KeywordIgnoredForType`.
- `stainlex build --skip-tests` skips the test step only and raises `Build/TestsSkipped`; the SDK test check
  runs Jest with at most min(4, cores − 1) workers.
- Every name the fix introduced is accepted (names page, "Test-value fix names").

### D59 — M1a sign-off

2026-11-06. The user kept the M1a rulings M39 (`$shared` method is an Error), M46/M74 (the feature status
rule), M59/M63 (the narrow path-rewrite scope), M66 (`workspace status` prints its diagnostics) and M75
(the four unpinned normalizer difference kinds stay v1 == v2, UNCONFIRMED). M43 and M76 were already settled
in M1b (task 31; the `type_name` casing decision and R14). Every name on the
[M1a names page](../07-implementation/phase-1/m1a-names-to-confirm-v1.md) is accepted. The open questions of
the [`ISdkModel` review](../07-implementation/phase-1/sdk-model-review-v1.md) are closed: 2.2–2.6 and the
"key cannot apply" code were resolved in M1b, and the user accepted the remaining recommendations (2.1 keep
target-named fields until a third target needs an extension object; 2.7 a per-target `IDeprecationModel` for
models once model deprecation is honoured, and confirm Stainless's `custom_casings.snake` file naming first).

---

**Later decisions**: D60 onward, taken while planning M2, continue in
[decision log — phase 1, M2](decision-log-phase-1-m2.md).
