---
title: M3 design (v1) — close phase 1: parity check, two-OS determinism, CI and the phase gate
version: 1
status: approved 2026-11-10 (D86)
milestone: M3
---

# M3 design

This page describes what milestone M3 of **stainlex** must deliver. Stainlex is the open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration. M3 is the last
milestone of phase 1 ([phase 1 plan](../phase-1-plan-v1.md) §6). It closes the phase: it measures stainlex
against a real Stainless-generated SDK, proves the output is the same on Windows and Linux, adds CI, and
leaves every phase 1 feature either `built` or with each open criterion owned by a later phase.

The inputs are the phase 1 plan §6, §8 and §9, [pending work](../../05-roadmap/pending-work.md) §3 and the
"(M3)" rows, the F-page status notes, and four read-only recon notes taken on 2026-11-10 (kept in the SDD
workspace, not in the wiki). M3 builds on `main` at `f588f8d4` (M2 merged, D85), on branch `m3-close`.

## 1. Decisions already taken (user, 2026-11-10)

- **Linux is covered by GitHub Actions**, not a local container. The `m3-close` branch is pushed and a draft
  PR opened so CI runs.
- **Local Node is 24.22.2** (Prism needs 24.18 or later, OD-73), with pnpm 11.20.0 as pinned.
- **Scope is everything M3 owns**, not only the core gate.
- **This design is approved before any code.**

## 2. Goals and non-goals

**Goals.**
1. The first public-surface parity check (F21 acceptance 3 and 4), against Anthropic TypeScript SDK 0.85.0
   (D27 reads "lithic-node" as that reference). No new network fetch: the reference SDK's source and
   `.d.ts` are already in `node_modules/@anthropic-ai/sdk` and the parity cache.
2. The same build byte-identical on Windows and Linux, proved in CI.
3. `.github/workflows/ci.yml`, cheapest stage first as in Amethyst, green on both operating systems.
4. Every M3-owned row of pending work built, or re-owned to phase 2 with a reason (§5).
5. The phase 1 gate (plan §8) made real and passing (§3.5).

**Non-goals.** Python, Go and the workflow features (F22, F23, F37–F41) are phase 2. No automated `diff`
command (phase 2, F41). No new Stainless behaviour without a cited source: rows with no source are re-owned,
not guessed (P1, the "never invent" rule).

## 3. Workstreams

### 3.1 W1 — the parity check (F21 acceptance 3 and 4)

- **Surface extractor** (`test/parity/surface-extractor.ts`): the TypeScript compiler API over each SDK's
  entry point gives a normalised surface model: root exports, the client class and its options, every
  resource method (path, params type, per-call options argument, return type), the exported types under
  each namespace with member names, optionality and nullability, and the `src/` file set. The repo already
  uses the compiler API in `surface-runner.ts`; `@microsoft/api-extractor`, which
  [output parity](../../04-migration/output-parity.md) names, is not installed, and installing it is out of
  scope. This deviation is recorded as a decision.
- **Both sides.** The reference is `@anthropic-ai/sdk` 0.85.0's `.d.ts`. The generated side is built from the
  full derivation `test/parity/anthropic-0.85.0/compile.stainless.yml` through the existing compile-case
  workspace.
- **Structural checklist (acceptance 3)**, one row each: the `src/` layout; a default-exported client with one
  options object and `apiKey` from `<PREFIX>_API_KEY`; the error class names; `for await` paging with
  `hasNextPage()`/`getNextPage()`; `.asResponse()`/`.withResponse()`; a per-call options last argument.
- **Classified difference list (acceptance 4, run by hand as plan §6 says).** Each difference is classed
  *fix*, *config input* or *phase 2* through a committed rationale table (`surface-classification.ts`), each
  entry with a reason and an owner. Hand-written reference code (`src/lib`, `helpers`, `tools`,
  `MessageStream`, completions) is classed phase 2 (F37) by rule, not row by row.
- **`surface.check-2-diff` becomes a real parity case**: it passes when the diff equals the committed list
  and no *fix* row remains. That makes it a regression guard. The M3 expected failures go from 2 to 1
  (`wire.all-33-methods` stays).
- **Auth block (OD-59 follow-up).** The derived parity configs gain an auth block, and a header sent through
  an auth scheme (`x-api-key`) joins the client-managed rule. The compile case must stay at 0 errors. This
  is the riskiest task: it touches generator logic. Whether the spec needs `securitySchemes` added through
  `adaptations.ts` is settled from F11 in the task.
- **Triage.** Cheap *fix* rows are fixed in M3; the rest are routed. The v1 naming gap (F7, plan §9) is
  measured here: inline and nested names are the likeliest *fix* rows.
- **Output:** a new page, `m3-parity-report-v1.md`: the checklist, the classified list with
  counts and owners, the naming-gap measurement, and the UNCONFIRMED items.
- **F21 acceptance 4** literally asks for "the last Stainless build of a migrated SDK". Anthropic's package
  against a derived config is not a migration. M3 runs the surface comparison against Anthropic and
  re-owns the migrated-SDK reading of acceptance 4 to phase 2 with `stainlex adopt` (D-proposal 4).

### 3.2 W2 — CI and two-OS determinism

- **`.nvmrc`** pins `24.22.2` exactly. A composite `.github/actions/setup-workspace` installs pnpm from
  `packageManager`, Node from `.nvmrc`, caches the store, and runs `pnpm install --frozen-lockfile` with
  `HUSKY=0`. Actions are pinned by SHA. `permissions: contents: read`.
- **Stages.** Stage 1 (ubuntu, parallel): `precheck` (`pnpm harness`, `pnpm format:check`,
  `python tools/verify-wiki.py`, the phase-gate script), `lint`, `typecheck`. Stage 2 (ubuntu and windows):
  build and unit. Stage 3 (both): e2e, sharded across runners (the heaviest spec alone; conformance with the
  runtime matrix; the rest), plus the determinism jobs. A final aggregate `ci` job is the only required
  check.
- **Determinism.** `tools/hash-build-output.mjs` builds a fixed fixture list with `--skip-tests` (acme m0
  and m1, `readme`, `endpoints-30`, the 16 conformance fixtures) and writes a manifest: a tree hash and a
  per-file SHA-256 for each fixture, with no absolute paths, times or OS names. Each OS job uploads its
  manifest; a compare job diffs them and names every diverging file. The comparison is a pure function with
  a unit spec. No committed golden hash: it would churn on every writer change. A divergence is a P3 bug in
  the writer, fixed there.
- **f34-acceptance-5 seed.** A seed step builds the readme fixture SDK and runs one online `pnpm install`
  of it, cached by lockfile hash, so the offline clone install finds both the store and the metadata. The
  test fails with a precondition hint when the seed is missing.
- **Runtime matrix (F20/F21 acceptance 1 gaps).** `e2e-runtime-matrix.ts` takes Node 22 and Node 18 paths
  from environment variables as well as nvm-windows, so Linux runners can supply them. A non-gating job
  installs Bun, Deno, Node 22 and Node 18 and records the result. "Closed" means ran and recorded (plan §8),
  so the Bun `f15-acceptance-5` stall may stay a recorded gap.
- **Parallel e2e (OD-68 option b)**: after CI is first green, a unique `packages/conformance/.fixtures/<runId>/`
  per run (inside the workspace, as D78 needs) and a per-run mock port let e2e files run in parallel again.
  It amends D78.
- **Known first-run risks**: the POSIX process-group kill has never run in CI; `bash` on `windows-latest` may
  resolve to the WSL launcher (Git's `bin` goes first on `PATH`); `unit-process` timing specs on slower
  runners; `minimumReleaseAge` on install. Budget two or three CI iterations.

### 3.3 W3 — feature rows owned by M3

| Row | M3 action | Size |
|---|---|---|
| F4 machine-applicable `fix` patch (the only F4 blocker, M74) | Build a minimal optional patch on a diagnostic's `fix` (config key-path operations applied through the `yaml` Document API, so comments survive), filled only where the fix is mechanical, exposed in `--format json` as an additive field. Stainlex-only, under "Beyond Stainless"; names to confirm | M |
| F20: an enabled target with no writer hides a typo inside its block (P1) | Root cause at `unhonoured-key-report.service.ts:173-176`: report the block Warning, then walk its children so an unknown key raises `Config/UndocumentedKey`. Red test first | S |
| F20 acceptance 3 evidence | Add `retries/f20-acceptance-3.yml` (409 then 200) for TypeScript; reword acceptance 3 to "TypeScript in phase 1, each target as its writer lands" | S |
| F20 acceptance 4 (Go default timeout) | Re-own to F23 (phase 2): no Go writer exists | doc |
| F14 `webSocketTypeNameClash` | Build: the clash rule follows the existing `…TypeNameClash` family | S |
| F14 `webSocketEventShape` | Build the documented event-skip part only; the rest to phase 2 | M |
| F34 `docs.response_property` | Validate before build: raise the catalogued but never-raised `ReadmeExample/UnknownResponseProperty` | M |
| F34 `readme.streaming.assign_to` | Name the stream variable from it (default `stream`); its exact slot meaning is UNCONFIRMED and recorded | S |
| F13 non-`purpose` pagination-property keys on a spec schema (OD-7) | The reference places them on config `pagination[]` fragments only, where they are honoured. Close the row as "config placement only"; reword the Note; the spec-schema overlay goes to phase 2 | S |
| F3 acceptance 1, output half (yarn for `typescript.2025-10-08`) | One acceptance test, `f3-acceptance-1`, then flip F3 | S |
| F6 followed-`$ref` response-kind heuristic | Ratify it with a test (or re-own if a source contradicts it) | S–M |
| F8 `x-stainless-param: false` and a string naming nothing | Build if the F8 page cites a source; otherwise re-own | M |
| F11 per-endpoint-security refusal (OD-43) | Lift it if W1's auth block makes the form evident; otherwise re-own | M |

### 3.4 W4 — hardening and wiki hygiene

- F6/F21: test a renamed positional path field through `renderPath` (`request-entry.service.ts:159`), with
  the rename semantics read from the reference first (S).
- F18: log redaction walks nested plain objects in a body, and matches the percent-encoded name in message
  text. This is a runtime file, so the deeper walk is a documented stainlex addition (S–M).
- Split F21 (393 lines), F35 (399) and F14 (345) status notes onto sibling status pages before any M3 note (S
  each).
- Doc-only ticks: the F21 `open`/`ping`/`close` wording (done in M2c task 119), the OD-9 parity tally note.

### 3.5 W5 — the phase gate

`tools/verify-wiki.py` only checks that a `status` key exists, so the plan §8 gate is vacuous today. A new
`tools/check-phase-gate.py`, run in CI stage 1, checks that:
1. every feature page's `status` matches its row in `wiki/02-spec/index.md`;
2. no `phase: 1` feature is `specified`;
3. every `phase: 1` feature that is not `built` lists each open criterion with a phase 2 (or later) owner,
   in a front-matter `open_in_later_phase` list, so nothing phase 1 owns stays open.

Then the statuses flip: F3, F4, F6, F7, F8, F35 and F42 to `built` where their criteria pass, and the rest of
F10–F21 and F34 likewise or with their remaining criteria re-owned.

## 4. Acceptance — the M3 gate

- The M3 parity report exists: the checklist passes, every surface difference is classified, no *fix* row
  remains, and `surface.check-2-diff` passes.
- CI green on ubuntu and windows: harness, format, lint, typecheck, build, unit, e2e, verify-wiki and the
  phase-gate script.
- The determinism compare job finds no diverging file across the fixture list.
- The runtime matrix ran on Bun, Deno, Node 22 and Node 18, and its results are recorded.
- Every M3 row in §3.3–§3.4 is built or re-owned with a reason, and `check-phase-gate.py` passes.
- The user signs off phase 1.

## 5. Re-owned to phase 2 (no source, so not guessed)

F15 NDJSON/JSONL request bodies and `paginatedMultipartBody`; F14 `webSocketPathParameter`; F34
`readme.example_types` (no source shows the rendered section); F13's spec-schema overlay; F20 acceptance 4
(F23); F7 `param_model` helpers and `force_params_generation` (no TypeScript form sourced); F21 acceptance 4
against a migrated SDK (with `stainlex adopt`). Each could move back into M3 only with a new approved read:
a Stainless README with `example_types`, Cloudflare's `vectorize` insert source, or a generated SDK with a
parameterised WebSocket path.

## 6. Decisions proposed (for the user's approval)

1. **Gate scope.** Every phase 1 feature ends `built`, or `in-progress` with each open criterion owned by a
   later phase, enforced by `check-phase-gate.py`. *Alternative:* flip only F3, F4, F6, F7, F8 and F42.
2. **F42 acceptance 1** ("cannot pass in phase 1": no default output path is invented): re-own to phase 2.
   *Alternative:* reword it to the phase 1 behaviour (`missingOutputPath`, exit 2).
3. **F4 patch:** build the minimal patch in M3. *Alternative:* re-own it to phase 2 and flip F4 now.
4. **F21 acceptance 4:** satisfy the surface comparison against Anthropic in M3; re-own the migrated-SDK
   reading to phase 2.
5. **Parity in CI:** `surface.check-2-diff` must pass; the parity suite runs in CI on ubuntu only (it needs
   the cached spec, no network).
6. **New reads:** none in M3 (§5 rows re-owned). *Alternative:* approve one or more of the three reads.
7. **Parallel e2e (OD-68 b):** in M3, after CI is first green.
8. **Required check:** only the aggregate `ci` job.

## 7. Plan shape and estimate

About 30 tasks in five workstreams, run in parallel lanes as in M2 (7–8 agents, 3–4 heavy), with the same
review loop, gates and decision log. W1 and W3/W4 code tasks run locally; W2 needs pushes of `m3-close` to
iterate CI. Order: the page splits and the gate script first; W1, W2 and W3 in parallel; triage and status
flips last; then the phase 1 sign-off. Estimate: about 3 to 4 days agentic, against roughly 2 to 3
engineer-months by hand. The unknowns are the parity diff's size and the number of CI iterations.

## 8. M3 proof (2026-11-10)

Signed off by the user on 2026-11-10 (D96). Each §4 item is given with its evidence. The ledger is
`.superpowers/sdd/m3-close-plan-v1/progress.md`, kept in the SDD workspace. Nothing here is final until the user
signed off. The proof is at `m3-close`, after task 216 (OM-15) and before this task's own commit. CI runs on
Ubuntu only and by hand only ([OM-14](../../06-decisions/decision-log-phase-1-m2.md), D87), which amends the
two-OS wording of §4 as shown below.

| §4 item | Evidence |
|---|---|
| The parity report exists, the checklist passes, every difference is classified, no *fix* row remains, `surface.check-2-diff` passes | [M3 parity report](m3-parity-report-v1.md): 1706 rows (1021 config input, 685 phase 2, 0 fix); all six checklist rows hold; `surface.check-2-classed-list` and `surface.check-2-diff` pass. `pnpm test:parity` locally: 9 files, 105 passed, 1 skipped (`wire.models.retrieve.request-id`, needs the real config). The M3 expected failures went from 2 to 1 (`wire.all-33-methods`). CI run 3 (`42805835987`, ubuntu) is green with the parity job |
| CI green: harness, format, lint, typecheck, build, unit, e2e, verify-wiki, phase gate | CI run 3 (`42805835987`, manual dispatch, commit `a439cf69`): every job green, the first fully green run. Ubuntu only, by OM-14 (the Windows runners were dropped for cost). Windows is covered by the local pre-push hook, which runs the full check on every push: unit 3658, e2e 177 at the last push (push 6) |
| The determinism compare finds no diverging file | The CI run 3 Linux manifest (`determinism-Linux.json`) against a manifest built locally on Windows from the same generator code (`a439cf69`), compared by `tools/compare-determinism.mjs`: identical over 24 fixtures. The compare is a local step at M3 close, not a CI job, by OM-14. Same-OS determinism was proven three times in task 213 |
| The runtime matrix ran on Bun, Deno, Node 22 and Node 18, and its results are recorded | **Recorded in CI run 4** (`42812253607`, commit `bd40f833`, ubuntu, all jobs green; log `gates-lane-h/ci4-runtime-matrix.log`, 120 scenarios per runtime): Node 24.22.2 120/120, Node 22.23.4 120/120, Bun 1.4.4 120/120 (the D72 `uploads/f15-acceptance-5` stall did not recur), Node 18.20.8 112/120 (8 failed, none skipped: no global `File` for six upload scenarios, no global `WebSocket` for two browser WebSocket scenarios), Deno 2.9.8 0/120 (the driver exits 1 at module resolution, `driver.js:38:23`, before any SDK code runs; the module name is UNCONFIRMED, the log keeps a capped tail). The Node 18 and Deno gaps are owned by F21 acceptance 1 (phase 2), D72 and D86 (plan §8: a gap is closed when it ran and is recorded) |
| Every M3 row of §3.3 and §3.4 is built or re-owned with a reason | See the table below |
| `check-phase-gate.py` passes | `python tools/check-phase-gate.py` reports no problems (2026-11-10, task 240). F15 is `built`; F20 and F21 are `in-progress` and list every open criterion in `open_in_later_phase` with a phase 2 owner (F20 acceptance 4 to F23; F21 acceptance 1 for Node 18 and Deno, acceptance 4, `enable_treeshaking`, NDJSON bodies) |
| The user signs off phase 1 | Signed off on 2026-11-10: D96 in [decision log, phase 1, M2](../../06-decisions/decision-log-phase-1-m2.md), with D87 to D95, the M3 names and the generated TypeScript SDK floor at Node 20 |

### 8.1 The M3 rows, by task

| Row | Outcome | Task |
|---|---|---|
| Page splits (F14, F21, F35 status notes) | Built | 200 |
| `tools/check-phase-gate.py`, the `open_in_later_phase` list | Built | 201 |
| CI workflow, seed cache, determinism, runtime matrix, pinned actions | Built | 210 to 215 |
| Per-run fixture isolation, OD-68(b) | Built (`conformance --isolated`); parallel e2e not switched on (OM-15) | 216 |
| Surface extractor, diff, classifier, checklist | Built | 220, 221 |
| Auth block, OD-59 follow-up | Built, scoped per method (OM-9) | 222 |
| Generator gaps behind the *fix* rows | Built (re-exports, paging, runtime shape, streaming params namespace, page nullability); the rest re-owned (OM-10 to OM-13) | 223a to 223d |
| F20 writerless-target typo | Built | 230 |
| F4 machine-applicable `fix` patch | Built, minimal (OM-4); result schema 2 (OM-5) | 231 |
| F14 `webSocketTypeNameClash`, `webSocketEventShape` | Event skip built; the clash stays a refusal, F14 (phase 2) (OM-1) | 232 |
| F34 `response_property`, `streaming.assign_to` | Built | 233 |
| F3 acceptance 1, F6 heuristic, F13 OD-7 | F3 and F6 tested; F13 spec-schema keys re-owned to F13 (phase 2) | 234 |
| F8 `x-stainless-param`, F11 per-endpoint refusal (OD-43) | Re-owned to phase 2, with evidence | 235 |
| F18 deeper redaction, renamed path field | Built (depth 8, OM-3); `renderPath` already correct | 236 |
| Statuses: F3, F4, F6, F7, F10, F12, F13, F16, F18, F19, F34, F35 `built`; F42 `in-progress` with owned entries | Done (OM-7); `streamingMethodShape` and the WebSocket 401 replay to F14 (phase 2) (OM-6) | 240 |
| Statuses: F8, F11, F14 `built` | Done (OM-7) | 240b |
| F15, F20, F21 | F15 `built`; F20 and F21 `in-progress`, each open criterion owned by phase 2 (F20 acceptance 4 by F23) | 240 |
| The sign-off records | This section, the [names page](m3-names-to-confirm-v1.md), D87 to D96, pending-work §3 | 241 |

Pages still `in-progress` and why (each open criterion is owned by phase 2, so the gate passes):
- **F20 (target contract):** acceptance 4 is re-owned to F23 (task 230).
- **F21 (TypeScript target):** acceptance 1 for Node 18 and Deno (recorded in CI run 4) is phase 2; acceptance 3 is
  met ([parity report](m3-parity-report-v1.md) §2); acceptance 4 is phase 2 with `stainlex adopt` (D86).

F15 is `built`: the Bun `uploads/f15-acceptance-5` stall did not recur in CI run 4.
