---
title: Decision log — phase 1
count: 7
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

