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

## ON-61 — a config-branch conflict is a typed refusal in phase 2

Task 569 found that task 564's conflict review cannot carry a config branch's conflict. The review branch names are
fixed, the generated-commit trailer would corrupt `next`'s queue base, and merging such a review would bring the
config branch's generated output into `next`. Ruling: in phase 2, a conflict while integrating or merging a config
branch moves nothing. It raises a typed `configBranchConflict` (exit 1) that names the paths and how to resolve them
by hand. A conflict review for config branches moves to phase 3, with ON-59.

Also accepted as recorded limits on F37:
- `integrated/<B>` inherits `next`'s custom code only when it is created;
- `<B>` must contain the `integrated/<B>` tip before it can be merged;
- the copy check can refuse a correct copy, which is a false refusal and never lost code.

Wiring the service into the CLI and the action belongs to the tasks that build those surfaces.

Cost if wrong: config-branch users resolve conflicts by hand in phase 2.

## ON-62 — a Python stream's `error` event raises `APIError`, and the conformance driver maps it

Task 407 needed a ruling on which error a Python stream raises for the F14 `error` action. The custom streaming
dispatch in anthropic-sdk-python has no confirmed provenance (task 400), and OneBusAway has no streaming. Ruling:
- **The error.** The stream raises `APIError` with no status. Its message is the event's `error_property` value,
  else openai-python's observed fallback text.
- **The driver.** The Python conformance driver maps an `APIError` that has no status to `errorClass: api`, so
  `f14-acceptance-2` reports correctly.
- **JSON Lines.** Applying `on_event` rules to a JSON Lines stream (F14 contract 6) is carried to task 415, with a
  dated note.

Cost if wrong: one error class to change.

## ON-63 — a config branch's merge history must be linear and traceable, or the merge is refused

Task 569's re-review found that the "last copy" walk treats "cannot find `<B>`'s last copy" as "never copied". Some
user actions then re-copy old code and silently bring back files that `next` deleted:
- amending or rebasing `<B>`;
- merging `next` into `<B>`;
- merging another config branch into `<B>`.

Rulings:
- **Copy record.** Every copy is recorded by branch name: the trailer carries `<B>` and the copied commit. The walk
  stops at `integrated/<B>`'s fork.
- **Refusals.** A merge of `<B>` is refused, with a typed error and before anything moves, when any of these holds:
  - an earlier copy of `<B>` exists but its recorded commit is not an ancestor of `<B>` (`<B>` was rewritten);
  - `<B>` has a merge commit since its fork (from `next`, or from another branch);
  - the copy record cannot be traced.
- **Hand routes.** Each error names a hand route that leaks no generated output: diff with `--binary`, never merge
  `<B>` itself, and detach any worktree first.
- **git version.** git 2.40 or later is required for `merge-tree --merge-base`. An older git is a typed refusal that
  names the version.

Cost if wrong: config-branch users keep a linear branch, or merge by hand. Custom code is never lost.

## ON-64 — a config branch merges into its parent once in phase 2; incremental re-merge moves to phase 3

Task 569's second re-review found four more load-bearing ways that re-merging a config branch brings back code its
parent deleted. Each came from the "last copy" walk:
- an `integrated/<B>` that merged `next` or was recreated;
- a copy that landed through a merge's second parent;
- a commit carrying several records;
- an older copy cherry-picked back.

That walk is the fragile part, and making it airtight is a phase 3 job. Rulings:
- **One merge per branch.** In phase 2 a config branch merges into its parent once. Any later merge of the same
  branch is refused with a typed error before anything moves.
- **Detecting an earlier merge.** The refusal fires when any commit reachable from the parent carries any
  `Stainlex-Config-Branch-Commit` value that names `<B>`. The search covers all parents and all trailer values, not
  only first parents and the first value. The user is told to start a new config branch from the parent.
- **What is removed.** The copy-base walk and the incremental copy are removed, not left unused. The first merge keeps
  the original behaviour, which the reviews found sound: copy `diff(integrated/<B>, <B>)`, then run the counted copy
  check.
- **Kept from earlier rounds.** The linear-history and rewrite refusals from ON-63, the git version check, branch-name
  validation and the hand routes all stay.
- **Phase 3.** Incremental re-merge moves to phase 3 with F37, recorded on the page.

Cost if wrong: a config branch is used once per merge in phase 2. Custom code is never lost.

**Correction, 2026-11-14 (task 569 round 3).** The git version check is removed, not kept. The only reason for git
2.40 was `git merge-tree --write-tree` in the incremental copy, and that copy is gone. No remaining command needs it.
If a later feature needs a git floor, it brings its own reason. Cost if wrong: an old git fails with git's own error
instead of a typed refusal.

## ON-65 — the Python writer gaps task 417 found become tasks 434–438, before gate 425

Task 417's finder kept 14 of the 21 conformance fixtures refused for shapes design §5 does not re-own. Task 425 says
"fix the runtime or writer for each failure", but those gaps are a writer milestone's work, not one gate task's.
Rulings:
- The gaps become five tasks on [m5-python-plan-tasks-3-v1](../07-implementation/phase-2/m5-python-plan-tasks-3-v1.md):
  434 pagination methods and schemes; 435 client-core shapes; 436 non-model responses, header params and
  `x-stainless-const`; 437 JSON Lines and switch-less streams; 438 form bodies and a shared auth header.
- Each task writes a shape only from pinned Python evidence. A shape with none is re-owned with a reason on F22 and
  listed as a `notWritten` exception with that reason. The gate's `notWritten ≤ 15` then rises by exactly the listed
  rows, never silently.
- 425 depends on 434–438 and on the task 404 seeds.

Cost if wrong: five tasks of writer work before the Python gate. Without them the gate cannot pass honestly.

## ON-66 — openai-python 2.54.0 (Castiron) is a lead, never evidence; pin v2.53.0 and sweep

Task 435's review found that tasks 413, 415, 419, 424 and 435 cite `openai-python-2.54.0@03b3ec4` (OA) as evidence.
Its files carry the Castiron banner, and D103 says Castiron output never counts. ON-10 and observed part 2 §15.1
name openai-python v2.53.0 `@5e36cd3` as the Stainless-generated version. Rulings:
- Pin openai-python v2.53.0 `@5e36cd3` through `pnpm reference:fetch` (task 435's fix round does it, D97).
- Every OA citation is re-cited at `@5e36cd3` where the same lines exist there. Otherwise it is relabelled a lead, and
  the shape it supports is refused or marked UNCONFIRMED. A one-pass sweep task (439) covers the citations outside 435.
- OA stays pinned as a surface-only lead (D103).

Cost if wrong: a few shapes become UNCONFIRMED or refused until better evidence is found. Nothing is guessed.

## ON-67 — F35 test values move to a writer-kit deriver; until then Python fails safe

Task 421's fix round found that the TS test-value stack (about 5k lines across 19 services) is tied to TS-only
services: type positions, composition and literals. Lifting it is a design change, not a fix round. Rulings:
- Two new tasks on [m5-python-plan-tasks-3-v1](../07-implementation/phase-2/m5-python-plan-tasks-3-v1.md):
  - 473 lifts the language-neutral value rules into a writer-kit `TestValue` deriver behind an
    `ITestValueTypeReader` port (names proposed), with TS output byte-identical;
  - 474 gives Python its renderer.
- Until then, Python fails safe. A method whose test values would need a rule the Python port does not yet apply
  gets no test and raises `Test/ValueOmitted`, never a silently wrong or cut value. Those rules are `pattern`, the
  `byte` format, `oneOf` exclusivity, object-example validation, and a required property cut by recursion.
- Gate 431 (generated tests e2e, 0 failures) depends on 473 and 474.

Cost if wrong: fewer generated Python tests until 474 lands. Nothing wrong is emitted.

## ON-68 — the user's approvals of 2026-11-14 (recorded, not a ruling)

The user approved three things on 2026-11-14:
- **The ON-36 new dependencies:** web-tree-sitter and its grammars (spike 552), release-please (553), verdaccio
  and the registry fakes (554), and `esbuild@0.28.2` as a devDependency of `apps/action` (task 585). Each lands
  pinned, through the lockfile, with the offline store.
- **The online seeds:** `pnpm seed:python` (task 404), which adds the hash-pinned `standardwebhooks` wheel and
  its dependencies, and `pnpm seed:go` (task 447's toolchain module).
- **The paid CI run:** it runs once, at the end of phase 2 (task 654 / M4 330).

Merging or pushing to `main` still waits on the user.

## ON-69 — ON-36's hold on the AST-merge wiring is lifted (2026-11-14, recorded, not a ruling)

ON-36 held the AST-merge tasks (560–563) until the new dependencies were approved, and ON-68 records that approval.
The controller's dated note of 2026-11-14 on task 561 (from the 560 review) then lifted the remaining hold on the
wiring: 561 exports `AstMergeService`, its port and its request types from `@stainlex/repo`, and wires the AST merge
into `build --integrate` once per conflicting pick, after task 558's cherry-pick conflict and before task 564's review,
with the paths it settles passed to task 559's exemption. From task 561 on, only a pick the AST merge does not settle
whole goes to review ([F37](../02-spec/f37-custom-code-preservation.md)).

## ON-70 — the writer gaps gate 428 found become tasks 475–481, before the M5a lane proof

Gate 428 (2026-11-15) wrote F22 acceptance 2 on one pinned SDK of three: the Python writer refuses anthropic v0.90.0
and OneBusAway v1.31.0 whole, for ten reasons that pinned evidence covers. Acceptance 2 is not met on one SDK, and M7's
parity proof needs these SDKs to build. Rulings:
- The gaps become tasks 475–480 on [m5-python-plan-tasks-3-v1](../07-implementation/phase-2/m5-python-plan-tasks-3-v1.md),
  grouped by shape, and task 481 re-runs acceptance 2 on all three SDKs.
- 428 is accepted as the checklist machinery with one SDK written; acceptance 2 closes at 481.
- 432 (F22 corrections) and 433 (the lane proof) depend on 481.
- The same rule as ON-65: a shape with no pinned evidence is re-owned on F22 with a reason, never guessed.

Cost if wrong: about six tasks of writer work before the M5a proof. Without them acceptance 2 and the M7 Python parity
proof cannot pass honestly.
