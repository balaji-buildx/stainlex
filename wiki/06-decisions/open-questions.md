---
title: Open questions
count: 0
status: all resolved 2026-10-28
---

# Open questions

There are no open questions about **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. All ten questions raised while writing
the specification were answered by the user on 2026-10-28. Each answer is recorded as a decision, D9–D18,
in [the decision log](decision-log.md).

This page is kept so the trail stays legible. Every question was flagged rather than assumed, and each
one carried a recommendation before it was answered.

---

## How the ten were resolved

| Was | Question | Resolved as |
|---|---|---|
| Q1 | Which licence? | **[D9](decision-log.md)**: Apache-2.0, as recommended |
| Q2 | Is the name "stainlex" safe? | **[D10](decision-log.md)**: it stays a working title; a trademark search is run before the first public release |
| Q3 | Which mock server do generated tests use? | **[D11](decision-log.md)**: upstream Prism behind `scripts/mock`, swappable; `steady` is accepted as an alias |
| Q4 | Templates or AST builders? | **[D12](decision-log.md)**: a hybrid of typed code models for declarations, static runtime files and canonical formatters |
| Q5 | Should any feature use an LLM? | **[D13](decision-log.md)**: an optional plugin, off by default; nothing in the build depends on it |
| Q6 | Where does the Studio keep its state? | **[D14](decision-log.md)**: **Postgres**, overriding the git-backed recommendation; git wins on import, and divergence raises a conflict |
| Q7 | Byte parity or public-surface parity? | **[D15](decision-log.md)**: public-surface parity |
| Q8 | How do we confirm the complete config schema? | **[D16](decision-log.md)**: the 2026-05-17 Wayback capture is the newest available, since the Open VSX extension (v0.4.0, 2026-04-06) is older |
| Q9 | Where Stainless SDKs disagreed, which behaviour wins? | **[D17](decision-log.md)**: reproduce Stainless under its editions, with uniformity through an opt-in stainlex edition; C# retries timeouts |
| Q10 | Provisional behaviours and names | **[D18](decision-log.md)**: all confirmed, except that an unknown target name became an **Error** |

---

## What these unblocked

- **The phase 1 implementation plan.** Emit technique (D12), mock server (D11) and the LLM boundary
  (D13) were the last design inputs it needed ([build order](../05-roadmap/build-order.md)).
- **The phase 3 Studio design.** It is now specified against Postgres with git winning on import
  ([F43](../02-spec/f43-studio.md)).
- **The public launch checklist.** It gains a trademark search before anything is published (D10).

New questions go on this page as `Q11` onwards, each with a recommendation, and move to the decision log
once they are answered.
