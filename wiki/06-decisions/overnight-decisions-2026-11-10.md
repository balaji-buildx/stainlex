---
title: Overnight decisions, 2026-11-10 — phase 2 build (for the user's morning review)
date: 2026-11-10
status: open for the user's review
---

# Overnight decisions, 2026-11-10

On 2026-11-10 at about 21:20 the user handed the rest of phase 2 of **stainlex** to the controller and went to sleep.
Stainlex is the open-source SDK generator with the full functionality of Stainless and native `stainless.yml`
migration. The brief was:
- build phase 2 completely (M4 to M7);
- decide as a CTO with 20+ years' experience would;
- keep this decision log;
- stop when phase 2 is built.

The user reviews this page in the morning. Every entry has the same parts:
- what was decided;
- why;
- what it costs if wrong;
- how to reverse it.

Entries are numbered ON-n in the order they were taken. Once the user confirms or overturns one, it moves into the
[phase 2 decision log](decision-log-phase-2.md) as a D-number.

**Standing limits I kept** (not decisions, the user's existing rules):
- no push, no merge, no PR, and no paid CI run without the user's say-so;
- no `--no-verify` and no `git stash`;
- no new network read beyond D97's pinned fetches;
- never invent a Stainless behaviour.

Work is committed locally on `p2-integration` (worktree `lane-h`). The task-level rulings are in the SDD ledgers under
`.superpowers/sdd/` (git-ignored). This page carries the ones that change a decision, a scope or a design.

---

## M4 — evidence and seams

### ON-1 — The Python provenance rule gains a fixed-runtime tier

- **Decided.** A bannerless Python runtime file counts as evidence only where two independent SDKs of the same
  vintage agree: isaacus and OneBusAway. This is the same tier the Go rule already has.
- **Why.** Task 305 found that Stainless's Python runtime core carries no generated banner, even in stock repos:
  `_base_client.py`, `_models.py`, `_streaming.py`, `_response.py` and `_utils/`. The banner-only rule would have
  excluded the whole runtime.
- **Cost if wrong.** Python runtime claims fall back to UNCONFIRMED.
- **Reversal.** Drop the tier from the plan appendix and the design note.
- Amends D103 item 2.

### ON-2 — The ruff WASM formatter is pinned to 0.17.3, not 0.17.4

- **Decided.** Pin `@astral-sh/ruff-wasm-nodejs` 0.17.3.
- **Why.** The workspace `minimumReleaseAge` is 7 days and says "do not lower", which blocks 0.17.4 until
  2026-11-12. The WASM build formats, but it does not apply fixes, so stainlex applies ruff's I001 (import sort) edits
  itself, then formats again.
- **Cost if wrong.** A later bump and re-hash.
- **Reversal.** Bump after 2026-11-12.

### ON-3 — The hosted-identifier guard admits exactly one file in the repo

- **Decided.** The allow-list is the glob `packages/*/src/constants/hosted-stainless-identifiers.constant.ts` plus a
  count rule: more than one such file fails.
- **Why.** The design says "exactly one path". The package that will own the file is not known until M6b/M7.
- **Cost if wrong.** A one-line change to the guard.

### ON-4 — Option models apply no defaults until the evidence settles them

- **Decided.** Task 320 models every F22/F23 option from config only. Absent stays absent. The per-target query-default
  map exists but is empty.
- **Why.** Task 307 settles the defaults from the observed pages.
- **Cost if wrong.** One small follow-up edit.
- **Also.** A present, non-skipped Python/Go target without `package_name` keeps its options (P1).

### ON-5 — `duplicateAuthHeader` stays re-owned in M4

- **Decided.** The row stays re-owned in M4. The Stainless-banner copy of openai-node `client.ts` at v7.0.0 (`cf810ed5`)
  is read in the M5 design.
- **Why.** The file R5 cited is Castiron output (release 7.55.0, after the 2026-08-12 switch), so it fails provenance.
  The v7.0.0 copy predates the switch.
- **Cost if wrong.** One row is built later than it could have been.

### ON-6 — Go v1 runtime evidence is not yet admissible (risk carried to M5)

- **Finding.** Task 306 found that only `internal/param` is identical between knock-go v1.5.0 and OneBusAway go
  v1.16.0, which are two different generator vintages. `field.go`, `apijson`, `apiquery`, `apiform` and `testutil`
  differ.
- **Consequence.** The M5 design must pick the v1 vintage to reproduce, and say what makes the v1 runtime admissible.
- See the M5 entries below.

### ON-7 — The `ILanguageProfile` port grows rendering members only when Python and Go need them

- **Decided.**
  - `toLiteral` is renamed `toScalarLiteral` in task 317, because it clashed with `ReadmeExampleCallService.toLiteral`.
  - The members for neutral value and call rendering (params object, client construction, env read, async
    iteration, fence language) are added in tasks 325/326, not in 316.
- **Why.** There is no consumer to prove them against yet.
- **Cost if wrong.** One port extension later.

### ON-8 — Lane order

- **Decided.** Task 321 (the ruff adapter) runs inside task 325's lane after 325 creates `packages/targets/python`.
- **Why.** The plan listed 321 first. The order changes, not the behaviour.

---

## Names awaiting the user (suggest-and-confirm)

- **Task 305:** `python-output-observed-v1-2.md`.
- **Task 313:** `ExternalToolchainKind`, `IExternalToolchain`, `externalToolchains`.
- **Task 316:** `IWrittenResource`, `toMemberName`, `toArgumentName`, `toClientOptionName`, `toTypeName`,
  `buildFileHeaderBlock`, `sourceCommentMarker`, `clientMethodsFilePath`, `isStreamedResponseKind`,
  `findResponseBodyTypeName`, and `toScalarLiteral` (ON-7).
- **Task 320:** `IConfiguredTargetModel`, `IGoOptionsModel`, `licenseClassifier`.
- **Task 302:** `reference-fetcher.ts`, `fetch-reference.ts`, `pnpm reference:fetch`, `IReferenceFixture`,
  `ReferenceHashMismatchException`.
