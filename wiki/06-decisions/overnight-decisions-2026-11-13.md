---
title: Overnight decisions, part 3 (2026-11-13) — phase 2 build (for the user's morning review)
date: 2026-11-13
status: open for the user's review
---

# Overnight decisions, part 3

This page continues [overnight decisions, part 2](overnight-decisions-2026-11-11.md), which reached its page budget.
The same rules apply: each ruling is the controller's, taken on the user's delegation, with why and cost if wrong,
and is open for the user's review.

## ON-59 — automatic resolution replay moves to phase 3; task 565 keeps only the safety hardening

Task 565's third re-review found four more load-bearing defects. The most telling one shows that under ON-57's
guards, every replay that can still land is a transplant into a file nobody reviewed. The intended case, the same
conflict recurring on the same file, can never pass check 1, because the review itself touches that file. Three rounds
of narrowing have each opened a new way to lose custom code, and the remaining benefit is small. Rulings:
- **Replay moves to phase 3.** Automatic replay of a learned resolution (rerere training and replay) moves to phase 3,
  owned by F37. In phase 2 every conflict opens a review, exactly as before task 565. The training and replay code is
  removed, not left unused.
- **Task 565 keeps the hardening.** Every git command stainlex runs has rerere and automatic gc turned off (ON-55).
  stainlex never creates, reads or writes the user's `.git/rr-cache`. A failed cleanup is reported as a Warning.
- **The invariant compares bytes.** The custom-code invariant compares bytes, not UTF-8 text. A change to a byte that
  is not valid UTF-8 is caught. That defect predates task 565, but it violates P5, so it is fixed here.
- **F37 acceptance 4 moves too.** F37 acceptance 4 ("a resolution on `feature-x` is not reopened on `next`") is
  re-owned to phase 3, with this ruling as the reason. F37's text is corrected with a dated note.

Cost if wrong: users resolve a repeated conflict again in phase 2. Custom code is never lost.

## ON-60 — log messages count as caller-visible text

Task 406 asked whether the runtime's log messages fall under ON-56. Ruling: yes. A user can see log output and can
match on it, just like error text, so log messages stay verbatim from the cited SDK. Docstrings and comments are
still written fresh. Cost if wrong: a later rewording sweep.
