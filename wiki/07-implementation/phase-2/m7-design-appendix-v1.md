---
title: M7 design appendix (v1) — fixture matrix, adopt detail, re-owned items and tasks 600–660
version: 1
status: accepted 2026-11-10 by the controller on the user's overnight delegation (ON-13); pending the user's review
milestone: M7
---

# M7 design appendix

This page holds the detail behind the [M7 design](m7-design-v1.md) of **stainlex**, the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration:
- the per-fixture parity matrix (§A);
- the `--check-export` table (§B);
- the detail of `adopt` (§C);
- the nine adoption codes by step (§D);
- the re-owned items (§E);
- the task list 600–660 (§F).

Fixture facts come from [reference SDKs](../../03-stainless-reference/reference-sdks-v1.md). Anything not observed
there is UNCONFIRMED.

---

## A. The fixture matrix

The tiers are defined in design §3.4:
- **A:** spec and config hash-verified;
- **B:** spec verified, config derived;
- **C:** date-paired;
- **D:** config only.

"Branches public" (whether a `generated`/`next` pair is public at the pin) is UNCONFIRMED for every row until task 600
checks it. Where it is not, the layout is *constructed* (design §6, decision 3).

| Fixture | Language and surface | Tier | Check 1 | Check 2 | Check 3 (wire) | Adopt | M5 (10 regenerations) | Counts toward ≥3 |
|---|---|---|---|---|---|---|---|---|
| anthropic-sdk-typescript 0.85.0 | TS | B | yes | measured (M3 classifier) | measured | no (D86) | no | M4 only, on check 1, labelled |
| anthropic-sdk-python v0.90.0 | Python, uv | B | yes | measured | measured | no | no | M4 only, on check 1, labelled |
| isaacus-python `12b6674c` | Python, Rye | A | yes | yes | yes | yes | yes. Synthetic regenerations; C0 real if non-empty, else overlay | yes |
| OneBusAway python-sdk v1.31.0 | Python, Rye | C | after the probe | after the probe | **no** (D103 item 1) | yes, with a reasoned `InputsUnpinned` | yes, synthetic | no |
| openai-python v2.54.0 | Python | surface only | no | read only | no | no | no | no |
| anthropic-sdk-go v1.31.0 | Go v2 | B | yes | measured | measured | no | no | M4 only, on check 1, labelled |
| hypeman-go v0.21.0 | Go v2 | A | yes | yes | yes | yes | yes. **Real** `kernel/hypeman` revisions after `ebac6953`, and real `lib/` | yes |
| OneBusAway go-sdk v1.16.0 | Go v1 | C | after the probe | after the probe | **no** | yes, with a reason | yes, synthetic | no |
| knock-go v1.5.0 | Go v1 | D | no (no spec) | no | no | no | no | no |
| New TS pins (task 600) | TS | A if hashed | yes | yes | yes | yes | yes | yes if tier A |
| New Python and Go pins (task 600) | — | A if hashed | yes | yes | yes | yes | yes | yes if tier A |

**The eligible counts today** (none has passed yet):

| Language | Qualifying fixtures | Count |
|---|---|---|
| TS | anthropic | 1 |
| Python | anthropic, isaacus | 2 |
| Go | anthropic, hypeman | 2 |

Task 600 needs at least two more TS fixtures, one more Python and one more Go, or the gate stops and asks.

**The candidates for task 600.** Each is UNCONFIRMED until its hashes are checked:
- the TS SDKs paired with the isaacus, kernel/hypeman and knock configs;
- the lightspark grid JS SDK;
- the SDK repos of the lightswitch, Hexlet (three configs), inbound and tambo configs.

**The pairing rules** are reference SDKs §3:
- `config_hash` is the raw-config MD5;
- `openapi_spec_hash` is the source-spec MD5;
- a one-line stlc `.stats.yml` can only be date-paired, which is tier C.

---

## B. `migrate --check-export`

| Item | Mechanical check | Missing raises |
|---|---|---|
| X1 config | Present, parses, and has git history where a config repo is given | Migration/ExportIncomplete (Error) |
| X2 spec per target | Resolvable for each enabled target | Error |
| X3 transformed spec | Present | **Warning**: it exists only with the OpenAPI target or the language server (UNCONFIRMED) |
| X5 build record | Present | **Warning**: what Stainless lets a customer export is UNCONFIRMED |
| X6 mirrors | Each `--repo` is a mirror with `generated`, an integrated branch and tags | Error |
| X7 conflict PRs | `git cherry <integrated> generated` lists no `+` | Error (it is adopt's precondition 2) |
| X12 surface snapshot | The tag for `.release-please-manifest.json`'s version exists locally, with `api.md` and the test directories at that tag | Error |
| X4, X8–X11 | Not checkable from files | Listed as **manual** in the report, never claimed |

---

## C. `adopt` detail

**Layout variants (step 0).**
- **Plain:** `.stats.yml` holds only `configured_endpoints`.
- **Hashes present.**
- **Partly migrated:** a customer-owned release bot and customer sync workflows, which are kept as custom code.
- **Never linked:** an exported staging mirror, with `main` as the integrated branch.
- **stlc:** a one-line `.stats.yml`, a workspace with `stainless/`, or a config repo with `custom-code/<lang>/`
  snapshots. The snapshot's meaning is UNCONFIRMED, so it is a C0 cross-check only.
- **Refusals:**
  - `Adoption/ForeignGenerator`: `.castiron.stats.yml`, or `castiron/*` and `codegen/castiron/*` branches;
  - `Adoption/NotStainlessLayout`: no `generated` branch or no integrated branch.

**Rollback.**

| When | Action |
|---|---|
| Before `--push` | Delete the scratch clone. Nothing else changed |
| After `--push`, before the PR to `next` merges | Close the PR. Push a revert commit onto `generated` (tree G0, `chore(internal): revert stainlex adoption`) as a fast-forward |
| After the merge | A revert PR on the integrated branch, plus the same revert commit on `generated` |

There is never a force-push. Release state is untouched, because both commits are `chore`.

*Note (2026-12-04, M7 task 628, fix round 1).* "Release state is untouched" holds for the release files: neither commit edits the manifest, the changelog or the `extra-files`. It does not mean the next release PR ignores them. With the observed `changelog-sections`, where `chore` is visible, the adoption commit alone plans a patch release ([repo adoption §5 note of 2026-12-04](../../04-migration/repo-adoption.md)). That release-please rule is UNCONFIRMED where it is not pinned.

**`--push`.**
- `IGitHost` pushes G1 to `generated` as a fast-forward. A PR would merge G1 as a merge commit and break "child of
  G0".
- It pushes N1 to `stainlex/adopt` and opens the PR into the integrated branch.
- The push is refused while any unsuppressed Error remains.

**Reports.** Markdown and JSON, holding:
- the layout variant;
- the precondition results;
- the pinning-rung trace;
- the drift, hunk counts by class with the public items listed;
- the invariant result;
- release state and open PRs;
- the hosted-services list H1–H12, each marked *done by adopt*, *verified* or *manual*.

**Tests.** They run on scripted local repos made by a fixture builder: bot-authored `generated`, cherry-picked
`next`, release-please files. The tests cover:
- F46 acceptance 2, 4 and 5;
- each of the nine codes, raised once;
- the foreign-generator refusal, on a scripted `.castiron.stats.yml` repo with no network read;
- the stale release PR;
- all three rollback paths;
- a push to the scripted GitHub fake.

---

## D. The nine adoption codes, by step

| Code | Severity | Raised at |
|---|---|---|
| `Adoption/NotStainlessLayout` | Fatal | Step 0 |
| `Adoption/ForeignGenerator` | Fatal | Step 0 |
| `Adoption/StainlessBotActive` | Error | Step 1, precondition 1 (a bot commit after `--frozen-at`) |
| `Adoption/GeneratedNotIntegrated` | Fatal | Step 1, precondition 2, and `--check-export` X7 |
| `Adoption/InputsUnpinned` | Error | Step 2: no candidate, or a date-paired rung 4 without a `reason` |
| `Adoption/InputHashMismatch` | Error | Step 2, rungs 2, 3 and 5 |
| `Adoption/PublicSurfaceDrift` | Error | Step 4 |
| `Adoption/CustomCodeChanged` | Fatal | Step 6 |
| `Adoption/StaleReleasePr` | Warning | Step 7 |

---

## E. Re-owned (with a reason)

- **repo-adoption §8 "Lithic baseline".**
  - **Why:** R1 found the Lithic spec unrecoverable (0 of 12 sampled spec URLs on Wayback) and no config.
  - **Replaced by:** the tier A pair hypeman-go and isaacus-python.
  - Task 646 adds a dated note to repo adoption.
- **The 1021 config-input rows of the [M3 parity report](../phase-1/m3-parity-report-v1.md).**
  - **Why:** no real Anthropic config is public.
  - **Closed as:** "no real config exists; the same rules are measured on the real-config fixtures" (task 640).
- **The meaning of the stlc `custom-code/<lang>/` snapshots.**
  - It is UNCONFIRMED, so it is a cross-check only.
  - Task 600 reads one pinned snapshot. If that does not settle it, the owner is "phase 3, re-check on new
    evidence" (D103 item 4).
- **The `openapi_spec_url` SHA-256.**
  - It equals the transformed-spec SHA-256 for isaacus and Anthropic, but not for hypeman, and the reason is
    unexplained.
  - It is information only and never a gate.
- **Verifying the Stainless App's write access.**
  - GitHub's installation endpoint needs the App's own credentials, so it cannot be done from a user token.
  - It stays a manual runbook step (step 13).

---

## F. Tasks 600–660

The sizes are calibrated on M4:
- **S** ≈ 0.3 agent-hours;
- **M** ≈ 0.75;
- **L** ≈ 2.

| # | Task | Size | Depends on |
|---|---|---|---|
| 600 | Fixture expansion and pins (D97). TS, Python and Go candidates (§A); public-branch check for every adoption fixture; the hypeman revisions after `ebac6953`; one stlc snapshot read; a new reference-sdks page version | L | — |
| 601 | F4 first: the two proposed codes in F4 and in the diagnostics constant; F9's collision severity amended; the Lithic re-own note | S | — |
| 602 | Confirm the consumed interfaces against the M5 and M6 designs, and record any deltas as a dated note on the design | S | M6 design |
| 603 | Scaffold `packages/bootstrap` and `packages/migrate`, registered in the composition root; the hosted-identifiers constant (or an import of M6's) | S | 601 |
| 604 | `init`: the spec walk, prefix strip, resource grouping, tag fallback and deterministic ordering | M | 603 |
| 605 | `init`: method naming and collisions (`Name/Collision`) | M | 604 |
| 606 | `init`: models (item schema, three or more references, `$shared`) | M | 604 |
| 607 | `init`: the pagination matcher table (five types, never `fake_page`) | M | 606 |
| 608 | `init`: auth to client options, `<ORG>`, environments and editions | M | 604 |
| 609 | `init`: the YAML emitter with rule comments; the workspace file; never-overwrite and the diff; the diagnostic pass; the `IAssistProvider` comment-only seam | M | 605–608 |
| 610 | F9 acceptance 1–4, and byte identity across two runs | S | 609 |
| 611 | `migrate`: discovery gaps against compatibility mode §1, rules 1–5 | M | 603 |
| 612 | `migrate`: the key and extension classification and effective editions, reusing the registry, `UnhonouredKeyReportService` and the F8 catalogue | M | 611 |
| 613 | `migrate`: the Markdown and JSON report writers, ordering and exit codes | M | 612 |
| 614 | `migrate --write`: the two opt-in patches only | S | 613 |
| 615 | `migrate --check-export` (§B) | M | 613 |
| 616 | F46 acceptance 1 over the 17 real configs (*corrected 2026-11-13: 19 before task 600, 21 now; see `test/fixtures/config/real/index.json`*) | M | 613 |
| 617 | `adopt`: layout detection, the variants and the two refusals | M | 603, M6 `IGitHost` |
| 618 | `adopt`: preconditions 1–4 | M | 617 |
| 619 | `adopt`: the input pinning ladder, rungs 1–5 | L | 618 |
| 620 | `adopt`: the scratch clone, and T1 at the pinned inputs with the manifest version | M | 619 |
| 621 | `adopt`: drift classification, surface first through `ISurfaceReader` | L | 620, M6 surface |
| 622 | `adopt`: the G1 commit, integration through `IMergeChain`, and the adoption conflict PR | M | 621, M6 F37 |
| 623 | `adopt`: the invariant checks, `CustomCodeChanged` and the rollback paths | M | 622 |
| 624 | `adopt`: release state through `IReleaseState`, and `StaleReleasePr` | M | 620, M6 F38 |
| 625 | `adopt`: the workflow step, `HostedReferenceInCustomCode`, and the acceptance 5 scan | M | 620 |
| 626 | `adopt --push` through `IGitHost`: fast-forward `generated`, a PR to integrated, refused on an Error | M | 623 |
| 627 | `adopt` reports (§C) | S | 623–625 |
| 628 | `adopt` acceptance on scripted repos and the fakes (§C tests) | L | 626, 627 |
| 629 | Python and Go target sections for the Anthropic derived config, each value cited to the published SDK | M | M5 |
| 630 | Wire recording generalised to Python and Go baselines | L | M5, M6 |
| 631 | The parity runner per fixture: checks 1–3 against R0 and G0, and the `Parity/*` codes | M | 630, M6 |
| 632 | The fixture matrix (§A) as committed data, and the tier C pairing probe | S | 600 |
| 633 | TS parity proof: anthropic and the new TS pins | L | 631, 632 |
| 634 | Python parity proof: anthropic, isaacus, OneBusAway (checks 1–2) and the new pin | L | 631, 632, 629 |
| 635 | Go parity proof: anthropic-go, hypeman, OneBusAway go (checks 1–2) and the new pin | L | 631, 632, 629 |
| 636–639 | Fix rounds, following the output parity §7 ladder (four budgeted, used as needed) | L each (two expected) | 633–635 |
| 640 | Config-input rules re-measured on the TS tier A pins (none from task 600: stop and ask) | M | 600, 633 |
| 641 | Adopt plus 10 regenerations on each adoption fixture (M5, F46 acceptance 2) | L | 628, 600 |
| 642 | Release continuation on the adopted fixtures (F46 acceptance 4, F38 acceptance 3) | M | 641 |
| 643 | The D15 measurement table | S | 641 |
| 644 | Success criterion 7 against the fakes: npm, PyPI and `GOPROXY` | L | 642, M6 fakes |
| 645 | Publishing-handover verification in the adoption report, and the runbook updated | S | 627 |
| 646 | Wiki: repo adoption (rung 4, dated notes), output parity §8, runbook, the F9 and F46 status | M | 641 |
| 650 | Phase gate: `check-phase-gate`, every phase 2 F-page status, pending work | M | 646 |
| 651 | Runtime matrices through `pnpm check:matrix`, recorded | M | M5 |
| 652 | CI workflow: the TS, Python and Go jobs and the determinism artefact (prepared, not run) | S | 651 |
| 653 | Two-OS byte identity for three targets and the F9 output: Windows hashes against the CI artefact through `compare-determinism.mjs` | S | 654 |
| 654 | The one manual CI run (**awaits the user's say-so**) | S | 652 |
| 655 | Parity report v2 | M | 640, 643 |
| 656 | The phase 2 names page (suggest and confirm) | S | 655 |
| 657 | The proof section | M | 650, 655 |
| 658 | Draft of the sign-off D-number (the user signs) | S | 657 |
| 660 | Close: the decision log, the index and the overnight entries carried forward | S | 658 |

**Totals.**
- **Tasks:** 57 (the fix rounds counted as four, two of them expected to be used).
- **Sizes:** 15 S, 28 M and 14 L, which comes to **about 45–60 agent-hours**.
- **Wall time** is set by M5 and M6 delivery and by the fix rounds, not by this list.
