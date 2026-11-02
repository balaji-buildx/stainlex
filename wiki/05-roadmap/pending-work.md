---
title: Pending work by phase
status: living list, updated 2026-11-02 (end of M1a)
---

# Pending work by phase

**Stainlex** is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. This page lists every piece of work that is known but not yet done, ordered by
the phase that owns it. Phases come from the [build order](build-order.md), and phase 1's milestones come
from the [phase 1 plan](../07-implementation/phase-1-plan-v1.md).

Where an item came from a review ruling, the ruling id is given. Rulings live in the execution ledgers under
`.superpowers/sdd/m1a-*-plan-v1/progress.md`:
- M1–M77 come from the model plan.
- F, T and S rulings come from the config and spec plans.
- M0's rulings are in [M0 rulings](../07-implementation/phase-1/m0-rulings-v1.md).

Tick an item off by deleting it once it lands, and note in its commit where it went.

---

## 0. Before M1a closes (now)

### Waiting on the user
- [ ] Review the [`ISdkModel` review](../07-implementation/phase-1/sdk-model-review-v1.md) and its open
  questions.
- [ ] Confirm or rename everything on [M1a names to confirm](../07-implementation/phase-1/m1a-names-to-confirm-v1.md).
- [ ] Accept or overturn the M1a rulings. The ones that cost most if wrong:
  - M43: models under sub-resources are refused.
  - M39: a method under `$shared` is an Error.
  - M45: a key that can never apply raises `Config/NotYetHonoured`.
  - M46/M74: the status rule.
  - M59/M63: the scope of the relative-path rewrite.
  - M66: `workspace status` prints its findings.
  - M72: an unfollowable `$ref` is refused.
  - M75/M76: the shipped fallbacks.
- [ ] Decide whether to push or merge `m1-pipeline`. It is local only.

### Engineering
- [ ] The M1a final whole-branch review on the most capable model, then one fix wave and a scoped
  re-review. After that, delete the `.superpowers/sdd/` workspaces.
- [ ] The Linux leg, carried from M0 and still open:
  - `pnpm check` and the e2e suite on Linux;
  - the POSIX process-group kill;
  - the real `NodeFileWatcher` on Linux and macOS;
  - the no-hard-link fallback of `workspace init` on a real FAT/exFAT volume.
- [ ] The Prism 10 s start limit flakes under load in `pnpm check` and `pnpm test:parity`, seen in tasks 10,
  15, 17, 21 and 24. Decide between a retry and a larger limit.
- [ ] A Windows `EPERM` flake in the `child-process` spec's `afterAll` cleanup.
- [ ] Regenerate `wiki/_exports/`. It has not been regenerated since before M1a.

### Deferred minors for the final review to triage

**Config and CLI**
- Multi-owner diagnostic categories take their first owner, so `Transform/*` is filed under F2 instead of F5.
- The catalogue generator would drop a wrapped table row silently. It should throw instead.
- A JSON parse error with no V8 position falls back to 1:1.
- `reportResolvedEditions` and `reportGeneratorVersionMismatch` lack `@remarks`, and the global JSDoc batch
  fix is still to do.
- One misspelt `deprecated`-map key under a method gives up to four `Config/SchemaViolation` findings.
- A repeated `unspecified_endpoints` entry for a configured endpoint warns once per entry.
- Workspace and watch:
  - the `wx` fallback write can leave a truncated `workspace.json` behind;
  - an unguarded `rmSync` runs in the init `catch`;
  - a `.stainless/` directory created after `lint --watch` starts is not watched (M69);
  - a workspace file's `stainless_config` outside the start directory goes unwatched when discovery refuses.
- Relative paths:
  - mixed-separator and drive-letter-case Windows roots are not matched;
  - six DomainExceptions do not set `reportedPaths`.
- The CLI reporter could name the actual cause of a failed target instead of hedging.
- The e2e suite never exercises the "check-command codes aside" exclusion.
- `stainless.buildable.yml` has no drift test against `stainless.yml`.

**Spec pipeline**
- Placed components are dropped when the root `components` section is not an object.
- Odd component file names are not checked.
- The mapping-reference heuristic is UNCONFIRMED.
- Type guards are borrowed through whole-service injection.
- Swagger roots lose YAML source key order.
- The remote-fetch timeout test covers only a stall before the response headers arrive.
- Reachability does not percent-decode `$ref` fragments.
- The `$ref` scan descends into example and default data.
- `Config/NotYetHonoured` is raised once per occurrence. One finding per extension, with a count, would be
  less noisy.
- Extension findings:
  - extensions on security schemes, path items and webhooks are always reported as Notes;
  - `x-stainless-naming` categories that are well-formed but unknown are carried unvalidated.

**SDK model and TypeScript writer**
- A top-level model named `Record` or `Array` shadows the writer's global.
- An alias of an alias gives a misleading message.
- `ICustomCasingModel.snake` is unused by `toFileName`.
- The 3.1 `type: [object, 'null']` plus `x-stainless-empty-object`: confirm the reader sets `isEmptyObject`.
- An empty-object parameter `$ref` that reaches a declared model through an undeclared alias loses its model
  name.
- `$client` methods are ignored for `Model/Recommended`.
- Stateless services are built twice in `sdk-model.module`.
- `listWrittenResources` does an O(n²) path-claim scan.
- `client-shape` duplicates `toOptionName`.
- The unmodelled-kind mapper is a two-way ternary.
- A dangling or looping `$ref` going to `unresolvedReference` is untested.
- `compileStrictly` patches the runtime tsconfig by string replace.
- Files at their line cap: `endpoint-shape.service.ts` (~299/300) and `build.service.ts` (~280/300).

---

## 1. Phase 1 · M1b — real APIs build

**Pulled-forward TypeScript owners** (M1 design §3B):
- [ ] F6/F21: methods with two or more path parameters, where only the last one is positional.
- [ ] F19:
  - query and body in one method;
  - deepObject query objects (D41);
  - `x-stainless-empty-object`, including on a `$ref`'d declared model (M58), and `x-stainless-useDefault`;
  - non-path positionals and non-object bodies.
- [ ] F11: `x-stainless-auth`, the `client_settings` forms and API-key header auth. Writing the auth keyword
  is refused today.
- [ ] F13: pagination where `x-stainless-pagination-property` changes output, including the keys other than
  `purpose` (M56).
- [ ] F21:
  - `x-stainless-typescript-use-array-suffix` (M55 refuses it today);
  - enums and unions written as TypeScript unions;
  - v1 merging a referenced model's union variants (task 17);
  - TypeScript naming overrides.
- [ ] F35 test values (D41): enums, formats, bounds, lengths, `pattern`, `minItems`/`maxItems`.

**The rest of M1b:**
- [ ] The M1 parity cases against Anthropic 0.85.0.
- [ ] The Atoa check: 41/41 operations with no workarounds, kept outside stainlex in `C:\AtoaWorkspace\atoa-sdk`.
- [ ] The large-spec benchmark (lint and build time and memory; no hard gate).

**Musts found during M1a:**
- [ ] Read models declared under sub-resources. 11 of the 17 real corpus configs use them (M41, M43).
- [ ] A per-target naming hook. `writerGlobalTypeNames` puts TypeScript knowledge in the neutral model
  (review §2.1).
- [ ] Follow loader-resolved `$ref`s that are not `#/components/<section>/<name>` instead of refusing them
  (M72, owner F1).
- [ ] A per-language `deprecated` map (M20).
- [ ] The model object keys `deduplicate` and `force_params_generation` (M28, M29).
- [ ] Align the `excludedTargets` semantics. Models take the union of skip and only; resources and methods
  use skip-wins (task 18, review §2.4).
- [ ] Research open questions [Q11–Q15](../06-decisions/open-questions.md) and replace each UNCONFIRMED
  fallback (M75, M76, D38).

---

## 2. Phase 1 · M2 — runtime contract and the TypeScript target

- [ ] F10–F19 runtime contract, F20 conformance suite, and F21 complete. That includes the `targets.node`
  alias (R17) and enum output beyond M0's primitive.
- [ ] F18: the real `APIPromise` with `.asResponse()`/`.withResponse()`, and `_thenUnwrap` given the
  published body (task 19).
- [ ] F34: an `api.md`/snippet writer that honours `IMethodModel.isDocumented` (M42).
- [ ] F35 completed. Make generated test values type-derived from examples, enums and formats.
- [ ] G47-I6, process control.
- [ ] `lint --watch --format jsonl`. Today `--watch --format json` is a usage error.
- [ ] `Unsupported/ConstantNotEmitted` is reserved. Raise it once a target lacks `constants.package`.
- [ ] Split the files near the 300-line cap before F11 and F21 land in them.

---

## 3. Phase 1 · M3 — close the phase

- [ ] The first public-surface parity check. Its reference is Anthropic (D27).
- [ ] The same build byte-identical on Windows and on Linux CI.
- [ ] CI green on both operating systems. Make the phase gate pass, with each built feature at `status: built`.
- [ ] F4's machine-applicable `fix` patch. It is the only thing holding F4 at `in-progress` (M74).
- [ ] Mark F3, F6, F7, F8 and F42 `built` once their remaining criteria pass. Each page says what is left.

---

## 4. Phase 2 — Python, Go and migration (v1.0 part 2)

- [ ] F22 Python and F23 Go. The Go fields are carried model-only today (D31), and the per-target naming hook
  from M1b must exist first.
- [ ] F37 repo model and custom-code preservation:
  - `custom: true` becomes `keep_files` (F6 is held at `in-progress` for this);
  - the output-folder rule is relaxed (D37);
  - G53, the output-path edge cases.
- [ ] F9, F38–F41 and F46 (migration).

## 5. Phase 3 — Studio (v1.0 part 3)

- [ ] F43 Studio (Postgres, with git winning on import).
- [ ] F44 language server. The F2 items owned by F44 are still open on F2's page.

## 6. Phase 4 — more SDK languages

- [ ] F24–F28 and F32.
- [ ] F36: code samples and docs integrations. It consumes the model's `snippets` and `examples` fields,
  which are carried with no reader today.

## 7. Phase 5 — non-SDK targets and docs

- [ ] F29 Terraform. It consumes the carried `terraform` fields. Terraform extensions on request-body
  properties raise `Config/NotYetHonoured` until then (M52).
- [ ] F30, F31, F33 and F45.

---

## 8. Project housekeeping (any time)

- [ ] The README and header licence wording.
- [ ] A trademark search for the name "stainlex", which is still a working title (D9–D18).
- [ ] Whether to keep or delete `.superpowers/sdd/` after each plan's final review.

## Related

- [Build order](build-order.md) — what each phase contains.
- [Phase 1 plan](../07-implementation/phase-1-plan-v1.md) — milestones M0–M3.
- [Open questions](../06-decisions/open-questions.md) — Q11–Q15.
