---
title: Output parity, 2 — acceptance as measured in M7
sources:
  - output-parity.md
  - ../06-decisions/decision-log-phase-2.md
---

# Output parity, 2 — acceptance as measured in M7

This is the continuation of [output parity](output-parity.md), whose page budget is full. It holds the dated appends
to that page's §8 (Acceptance). The criteria are unchanged. Differences are written `[check 1, check 2, check 3]`,
a count of failures per check. Everything here is as of e05a2e37 (2026-12-06), from
`test/parity/*-parity-expectations.ts`.

---

## Note (2026-12-06, M7 task 646): the criteria against the fixtures

**Criterion 1, v1 reference SDKs (metric M4): not met, and not claimed.** No v1 language has three fixtures at
checks 1 to 3 with zero failures. What is closed, and what is not:

| Language | Fixture (tier) | Verdict at e05a2e37 | Status |
|---|---|---|---|
| TypeScript | hypeman-ts (A) | `[0, 80, 1]`. Check 1 passes. Check 3's one difference is the baseline's tests sending no request (H6) | Wire part owned by phase 3 ([D108](../06-decisions/decision-log-phase-2.md)); check 2's 80 rows in-progress, task 639 (M7 parity fix rounds) |
| TypeScript | anthropic-ts (B) | `[41, 1963, 0]`, a round in flight | in-progress, task 639 (M7 parity fix rounds) |
| TypeScript | isaacus-ts, grid | build refused by keys a later phase owns | Phase 3 ([D107](../06-decisions/decision-log-phase-2.md)); refusals kept (P1) |
| Python | lumaai-python (A) | `[0, 10, 0]`. Checks 1 and 3 pass; check 2's 10 rows are a measured runtime-version difference | **Closed for F22 acceptance 3** ([D109](../06-decisions/decision-log-phase-2.md)); phase 3 re-check |
| Python | anthropic-py (B), onebusaway-python (C) | `[48, 1102, 0]` and `[4, 36, 0]` | Differences remain; not closed |
| Python | isaacus-py, honcho | build refused by later-phase keys | Phase 3 (D107) |
| Go | hypeman-go (A) | `[0, 11, 1]` (`go-parity-expectations.ts`). Check 1 passes. Check 3's one row is the empty baseline recording | Check 3 phase 3 (D108); the 11 check 2 rows in-progress, Go round 4d (task 639, M7 parity fix rounds) |
| Go | anthropic-go (B) | build refuses, 91 `Unsupported/NotYetWritten` | Not closed |
| Go | onebusaway-go (C) | `[0, 7, 0]`, check 3 not run (tier C). The 7 rows are the v1 runtime's `interface{}` against `any` | Measured version difference; phase 3 re-check |

**Note (2026-12-06, follow-up 481-T, Python).** onebusaway-python moves from `[4, 36, 0]` to `[0, 0, 0]`: checks 1 and 2
pass, and check 3 is not run (tier C). Every one of its 40 rows was the plural `IDs` of `route_ids_for_agency` and
`stop_ids_for_agency`, which Python now writes as O does ([F22 surface notes](../02-spec/f22-python-surface-2.md)).
anthropic-py and lumaai-python do not move.

So F22 acceptance 3 closes on lumaai-python under D109. F23 acceptance 3 is not closed: hypeman-go's 11 check 2 rows are
in-progress (Go round 4d, task 639) and its wire equality is re-owned to phase 3 under D108. F21 acceptance 4's wire part is re-owned the
same way. The tier A rule's one exception, D109, is recorded in the section 7 note on the main page.

**Criterion 2, a deliberate rename is caught: partly evidenced.** `f41-acceptance-1`
(`test/e2e/m6-f41-breaking.e2e.spec.ts:160`) shows a renamed *model* caught by the surface diff and by the baseline
compile check. It does not rename a *method* through `x-stainless-method`, so the section's literal wording is not
proven. The gap stays open for the M7 close.

**Criterion 3, a header change is caught: not measured here.** No spec removes `X-Stainless-Lang`, so it is not
claimed. It stays open for the M7 close.

**Where each count came from.** `m7-parity.spec.ts` runs the fixture matrix, and the three
`*-parity-expectations.ts` files pin each verdict, so a count that moves fails the spec until the file is updated.
