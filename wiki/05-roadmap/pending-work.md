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
- [ ] D51 hardening: a committed junction or symlink inside the repository that points at a UNC share is
  still realpath'd, so it reaches the network. Follow links one hop at a time with a lexical check per hop
  (M1a fix wave, residual concern 1). Not reachable by a spec edit alone.
- [ ] `child-process.service.spec.ts` failed once under full-suite load during M1b Task 30 and passed alone and on rerun. Capture the cause if it recurs.
- [ ] Regenerate `wiki/_exports/`. It has not been regenerated since before M1a.

### Deferred minors for the final review to triage

**Config and CLI**
- Multi-owner diagnostic categories take their first owner, so `Transform/*` is filed under F2 instead of F5.
- A JSON parse error with no V8 position falls back to 1:1.
- One misspelt `deprecated`-map key under a method gives up to four `Config/SchemaViolation` findings.
- A repeated `unspecified_endpoints` entry for a configured endpoint warns once per entry.
- Workspace and watch:
  - the remaining `workspace init` faults: `ENOSPC`, `EISDIR`, `ENAMETOOLONG` and `EBUSY` still exit 3,
    and the `rmSync` after a successful write is unguarded (review M3);
  - a `.stainless/` directory created after `lint --watch` starts is not watched (M69);
  - a workspace file's `stainless_config` outside the start directory goes unwatched when discovery refuses.
- Relative paths:
  - mixed-separator and drive-letter-case Windows roots are not matched.
- The CLI reporter could name the actual cause of a failed target instead of hedging.

**Spec pipeline**
- Placed components are dropped when the root `components` section is not an object.
- Odd component file names are not checked.
- The mapping-reference heuristic is UNCONFIRMED.
- Swagger roots lose YAML source key order.
- The remote-fetch timeout test covers only a stall before the response headers arrive.
- The `$ref` scan descends into example and default data.
- `Config/NotYetHonoured` is raised once per occurrence. One finding per extension, with a count, would be
  less noisy.
- Extension findings:
  - extensions on security schemes, path items and webhooks are always reported as Notes;
  - `x-stainless-naming` categories that are well-formed but unknown are carried unvalidated.

**SDK model and TypeScript writer**
- `ICustomCasingModel.snake` is unused by `toFileName`.
- The 3.1 `type: [object, 'null']` plus `x-stainless-empty-object`: confirm the reader sets `isEmptyObject`.
- An empty-object parameter `$ref` that reaches a declared model through an undeclared alias loses its model
  name.
- `$client` methods are ignored for `Model/Recommended`.
- `listWrittenResources` does an O(n²) path-claim scan.
- The unmodelled-kind mapper is a two-way ternary.
- `compileStrictly` patches the runtime tsconfig by string replace.

---

## 1. Phase 1 · M1b — real APIs build

**Pulled-forward TypeScript owners** (M1 design §3B):
- [ ] F19:
  - `readOnly`/`writeOnly` are left out of inline request and response types (ruling F-d), but not
    inside a declared model used in a request, nor consistently inside a normalizer-V2 shared type used
    on both sides of the wire (M1a fix wave, I4);
  - sent defaults (`x-stainless-useDefault`) on declared-model and composed types are not checked against the
    model (the `$ref`'d schema is held, but no typed model is built from it); an enum model's default is
    sent unchecked.
- [ ] F21 (M2): the SDK model carries no parameter descriptions, so a params field's doc comment is its
  `Path param:`, `Query param:` or `Body param:` prefix alone. The reference SDK writes the description
  after the prefix. Also owed: a rename rule for params fields whose local name is reserved or taken
  (refused today, kind `unsafeLocalName`).
- [ ] F11: `x-stainless-auth`, the `client_settings` forms and API-key header auth. Writing the auth keyword
  is refused today.
- [ ] F6: a parameter's own OpenAPI `deprecated`, on a Parameter Object or its schema, is not read
  (the SDK model's `IParameterModel.deprecation` is `null` for path, query and header parameters). The
  TypeScript form is F21's; how Stainless marks a deprecated query or header parameter is UNCONFIRMED.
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
- [ ] Follow loader-resolved `$ref`s that are not `#/components/<section>/<name>` instead of refusing them
  (M72, owner F1).
- [ ] Research open questions [Q11–Q15](../06-decisions/open-questions.md) and replace each UNCONFIRMED
  fallback (M75, M76, D38).

---

## 2. Phase 1 · M2 — runtime contract and the TypeScript target

- [ ] F19: `query_settings` formats other than `comma` and `brackets` (`repeat`, `indices`, `dots`), refused with
  `Config/NotYetHonoured` since M1b task 38; and a query parameter serialised with `content` instead of `style`,
  refused as `contentSerialisedQuery`. Since M1b task 40: a JSON body with no schema, with properties or
  composed models beside `additionalProperties` (ruling R34), with no property, or `x-stainless-empty-object`,
  refused as `jsonBodyWithoutFields`; a body sent whole beside params fields, refused as `wholeBodyParameter`;
  and the whole-body and positional forms themselves, which are UNCONFIRMED (ruling M48).
- [ ] F8/F15 (M2): `x-stainless-param: false`, `Config/NotYetHonoured`; a request or success response media
  type `x-stainless-only` keeps from TypeScript, refused as `excludedMediaType` or `excludedResponseMediaType`.
- [ ] F10–F19 runtime contract, F20 conformance suite, and F21 complete. That includes the `targets.node`
  alias (R17) and enum output beyond M0's primitive.
- [ ] F18: the real `APIPromise` with `.asResponse()`/`.withResponse()`, and `_thenUnwrap` given the
  published body (task 19).
- [ ] F34: an `api.md`/snippet writer that honours `IMethodModel.isDocumented` (M42).
- [ ] F35 completed. Make generated test values type-derived from examples, enums and formats.
- [ ] G47-I6, process control.
- [ ] `lint --watch --format jsonl`. Today `--watch --format json` is a usage error.
- [ ] `Unsupported/ConstantNotEmitted` is reserved. Raise it once a target lacks `constants.package`.
- [ ] Watch the line caps. The M1a fix wave left every production file at or below 266 of 300 counted
  lines; the closest are `targets-config.schema.ts` (266), `type-reference.service.ts` (279) and
  `edition.service.ts` (277), which the wave did not touch.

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
