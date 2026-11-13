---
title: Overnight decisions, part 2 (2026-11-11) — phase 2 build (for the user's morning review)
date: 2026-11-11
status: open for the user's review
---

# Overnight decisions, part 2

This page continues [overnight decisions, 2026-11-10](overnight-decisions-2026-11-10.md), which reached its page
budget. The same rules apply: each ruling is the controller's, taken on the user's overnight delegation, with why and
cost if wrong, and is open for the user's review.

## ON-35 — stainlex's own commits run without the user's git hooks

F37 commits the generated output in a scratch worktree of the user's repo. The F37 page and the M6 design are silent on
the user's git hooks, which would run there (a pre-commit linter can rewrite or block the commit). Ruling: the tool's
own commits on its branches run with hooks suppressed through an empty `core.hooksPath` in the isolated git
environment (never `--no-verify`), and the F37 page says so. Why: the generated commit must be byte-deterministic (P3)
and must not depend on the user's local tooling; the user's hooks still run on every commit the user makes. Cost if
wrong: a team that wants its hooks on generated commits needs an opt-in later. Also: git runs with `LC_ALL=C` so
stderr parsing is locale-independent.

## ON-36 — new npm dependencies wait for you (spikes 552–554 held)

M6b's spikes need packages the offline pnpm store does not hold: `web-tree-sitter` and the TypeScript, Python and Go
grammars (552, the AST merge), `release-please` (553, the release oracle) and `verdaccio` (554, the registry fake).
Installing them adds new dependencies from the network, which is more than D97's "pinned read-only fetches" covers.
Ruling: hold 552–554 and the tasks that need them (560–563, the AST merge; the release-please and registry-fake
consumers) until you approve the installs; everything else in M6b proceeds. **Needs you:** approve adding these
packages (exact pinned versions) to the lockfile. Cost of waiting: the AST-merge and release lanes start a few hours
later.

## ON-37 — with no integration trailer yet, integration starts from the merge base

Task 558 finds where cherry-pick integration resumes by the last commit on the integrated branch's first-parent chain
that carries the `Stainlex-Generated-Commit` trailer. A brand-new SDK has no such commit, so the first draft refused
(`IntegrationBaseNotFoundException`) and a new SDK could never integrate. Ruling: with no trailer, the base is
`git merge-base <integrated> generated`, the point the integrated branch last shared with `generated`; refuse only when
the two branches share no history. Why: it is git's own answer to "what has the integrated branch already taken", it
makes the first integration of a new SDK work, and adoption (F46) still sets an explicit base when it writes C0.
Labelled stainlex-own. Cost if wrong: a first integration replays more generated commits than needed, which the
custom-code invariant (Task 559) still checks.

## ON-38 — `stainlex diff --breaking` runs where the spec and config live, not in the SDK repo

Task 545 generates a detect-breaking-changes workflow into the SDK repo, following the observed Stainless shape: it
compiles the previous release's tests against the new code. Task 544's `stainlex diff --breaking` compares two builds
of the spec and config, which the SDK repo does not hold, so wiring it into that workflow (the earlier 544 plan line)
would fail in CI. Ruling: two checks, each where its inputs are. The SDK repo keeps 545's baseline compile check. The
repo that holds `stainless.yml` and the spec runs `stainlex diff --breaking` in its own CI, through the F40 action
(M6b), and an acknowledged break is listed there with its reason. The 544 plan line is superseded. Cost if wrong: one
more workflow template in M6b.

## ON-39 — `build --integrate` bootstraps the `generated` branch

Task 557 refused a clone with no local `generated` branch, and no task creates one, so a fresh clone could never
integrate. Ruling: when the clone has no local `generated` but `origin/generated` exists, `--integrate` creates the
local branch from it; when neither exists (a brand-new SDK), the first generated commit becomes the root of a new
`generated` branch. Adoption (F46, M7) still writes its own C0 for an existing Stainless repo. Never forced, never on
the integrated branch. Labelled stainlex-own. Cost if wrong: a user who wants `generated` elsewhere must create it
first, which `--integrate` then respects.

## ON-40 — the custom-code invariant exempts hunks, not whole files

Task 559's first draft exempted every custom hunk in a file the conflict path had resolved, so a custom hunk far from
the conflict, or anything the future AST merge (560–563) wrote, went unchecked. Ruling: a custom hunk on a resolved
path is exempt only when it overlaps a hunk of `diff(G_prev, G_new)` on that path, which is data the service already
has; every other custom hunk is checked. And a custom hunk that is missing after integration because the generator
now produces the same change (the same patch-id appears in `diff(G_prev, G_new)`) is *absorbed*, listed, and not a
`Repo/CustomCodeChanged` Fatal, so a generator that adopts a custom edit never locks the repo in a permanent Fatal.
Why: P5 promises custom code is never lost; a per-file exemption hides real losses, and a Fatal on absorbed edits
blocks every later build. Cost if wrong: a few custom hunks near a conflict are checked when a human meant to drop
them, which the conflict PR (564) already lets the user resolve.

## ON-41 — the GitHub fake is checked against GitHub's pinned OpenAPI description

Task 567's scripted GitHub API wrote every payload shape from memory, all UNCONFIRMED. A vendor's API is typed from its
authoritative spec, never invented. GitHub publishes its REST API as an OpenAPI description (the
`github/rest-api-description` repository). Ruling: pin that description by commit SHA through the existing
hash-checked `reference:fetch` mechanism (a pinned read-only fetch, as D97 allows), include only the description file
the fake needs, and add a spec that checks every route and payload the fake serves against the pinned schemas. Where
the fake departs on purpose (one origin for asset uploads, auth recorded but not enforced), the departure is named in
its JSDoc and the spec. Cost if wrong: one pinned file in the reference cache, re-pinned when GitHub's API changes.

## ON-42 — the first `build --integrate` of a new SDK starts the integrated branch from `generated`

Task 564 wired the merge chain into `build --integrate`. A brand-new SDK whose `generated` branch starts as a root
commit (ON-39) shares no history with anything, so every build refused with `integrationBaseNotFound` (ON-37). Ruling:
when the integrated branch does not exist yet, the first build creates it at the new `generated` commit and skips the
chain with a Note; there is no custom code to carry. When the integrated branch exists but shares no history with
`generated`, the build still refuses, and the message names `stainlex adopt` (F46), which is how an existing repo
joins. Refusing while the integrated branch is checked out stays (P5: the working tree is never overwritten). Cost if
wrong: a user with an unrelated `main` must run `adopt` first, which is the documented path anyway.

## ON-43 — the version rules follow a pinned release-please source, not memory

Task 571's review found that two release rules were written from memory or from F38's summary, and that they disagree
with upstream release-please:
- how a pre-release counter advances on a bump;
- which commit types cause a release. Upstream bumps patch for any type that shows in the changelog; the 571 code
  released only feat, fix and docs.

S5 decided that stainlex's release files are release-please compatible, so release-please is the authority. Ruling:
- pin the release-please source by commit SHA through `reference:fetch` (a read-only evidence fetch under D97, not a
  dependency, so ON-36 still holds);
- follow it, citing file and line;
- correct F38's text with a dated note where it differs.

Separately, commits a merge brings in are counted exactly once: each first-parent merge contributes the commits
reachable from its second parent and not from its first. Cost if wrong: a version bump that differs from a Stainless
release, which the release PR title can override.

## ON-44 — a conflict review is identified by its opening merge, and its baseline is recorded before `next` moves

Task 564's second re-review found two critical defects. First, taking the custom-code baseline from the review's
opening merge treats custom commits that reached `next` after the review opened as new code, and a Fatal rewinds
`next` behind them. Second, the local and remote review tips can belong to different reviews. Rulings:

- **Baseline.** Before `build --integrate` fast-forwards `next` to a resolution, it records the pre-move `next` tip in
  a local ref (`refs/stainlex/…`). Every resume, including one after an interruption, checks custom code against that
  recorded tip, so commits added to `next` while the review was open count as accepted custom code. A resolution that
  does not contain the current `next` tip is refused, with the existing instruction to merge `next` in first. A Fatal
  resets `next` to the recorded tip and never further back.
- **Identity.** A review is identified by its opening merge commit. Its local and remote tips are used together only
  when both lead back to the same opening merge; otherwise the build refuses with a typed exception that names both
  commits. The checks that decide what to push compare commit SHAs, not branch names.
- **Moved remote review.** When the remote review branch has moved, the build no longer skips it silently. If the new
  tip still belongs to the same review, it is the resolution and the build uses it. If it belongs to a different
  review, the build refuses.

Cost if wrong: a few extra refusals that tell the user to fetch or merge. Each one replaces a silent loss of custom
code, which P5 forbids.

## ON-45 — a conflict review is closed only once its remote is closed, and a human commit is never reset away

Task 564's third re-review found two more critical defects.
- **A local-only resume is now ruled out.** A run without `--push` removed the local review branches and the
  baseline while `origin` still held the review, and that blocked every later build.
- **A human commit can no longer be reset away.** After an interrupted resume, a human commit on `next` raised a
  false Fatal, and the reset then lost it.

Rulings:
- **Closing.** A review is closed only after its remote branches are deleted, and only under `--push`. A run without
  `--push` keeps the review branches and the baseline record, and says that a `--push` run finishes the close.
- **Recovery.** If the baseline record is missing (a fresh clone, or a remote delete that failed) and `origin`'s
  integrated branch already contains the review's resolution, the review was already checked: `next` is pushed only
  after the invariant passes. The build then closes the remote review with a lease and continues. No refusal ever
  tells the user to rewind a branch that may have been pushed.
- **Human commits.** When `next` holds commits after the resolution that carry no `Stainlex-Generated-Commit`
  trailer, the build refuses with a typed exception before checking or resetting anything. A human commit is never
  reset away.
- **Forced remote.** A fast-forward-only fetch that fails because the remote was force-pushed raises a typed exception
  that names the remedy.

Cost if wrong: an extra refusal or an extra `--push` run, never lost custom code (P5).

## ON-46 — deleting both review branches is the user's explicit way out, and stays documented

Task 564's fourth fix round leaves the user one way out of two refusals: a human commit made after an unchecked
resolution, and a missing baseline record. The way out is to delete both review branches, which accepts the
resolution without the custom-code check. Ruling: keep it.
- It is an explicit act by the user. The build never does it on its own, so it is not a silent loss of custom code,
  which is what P5 forbids.
- Every other remedy needs a rewind of a branch that may already be pushed.

F37 documents the way out, and says the check is skipped for that one resolution.

The rare double failure is accepted as a recorded limit. If the resume is interrupted, and the review then also moves
to a new resolution that contains `next`, the first resolution's own changes are not compared against the earlier
baseline.

Cost if wrong: a user who deletes the branches skips one check on one resolution they chose to accept.

## ON-47 — M5a and M5b start while M4's close waits for its CI run

M4 is built and reviewed. The last open step is task 330, and it needs a paid CI run, which waits for the user's
approval. Every local gate is green: `pnpm check` (except one test that needs the user's online seed of the pnpm
store), the Python and Go skeleton e2e, and `check:toolchains`. Ruling: the Python (M5a) and Go (M5b) lanes start now,
beginning with their evidence tasks 400 and 440. Task 330 closes M4 when the user approves the CI run. If that run
finds a Linux-only fault, it is fixed on `p2-integration` before any M5 lane merges further. Cost if wrong: rework of
the M5 commits that the fault touches.

## ON-48 — only a checked resolution is ever pushed, the newest tip of a review wins, and picks are matched by SHA

Task 564's fourth re-review found three more defects. Two are critical: a paused `--push` run pushed `next` with an
unchecked resolution, and an older local base won over a colleague's newer base on origin, which was then deleted.
The third is that an amended pick kept its trailer and passed the human-commit guard. Rulings:
- **Pushing.** A run pushes `next` only when every resolution in it has passed the invariant, either in this run or
  according to the local checked record. A pause never pushes an unchecked resolution. With that guaranteed, ON-45's
  recovery ("origin's `next` contains it, so it was checked") stays sound.
- **Picking a tip.** Among tips of the same review (same opening merge), the newest wins only if the other tips are
  its ancestors. If the tips have diverged, the build refuses with the existing mismatch exception, naming both.
  Nothing is deleted on origin unless it is the exact tip the build read and used.
- **Matching picks.** The human-commit guard compares commits by SHA against the picks the build itself recorded. It
  no longer trusts a trailer, so an amended pick counts as a human commit and is refused rather than reset.
- **Way out.** The ON-46 way-out text names `git fetch --prune origin`, and F37 cites ON-46.

This is round 5, the circuit breaker. If the re-review still finds a load-bearing defect, the controller narrows the
feature rather than patching again. Resuming a review after an interruption would then become a refusal that asks the
user to re-run on a clean clone, until phase 3. Cost if wrong: one more round.

## ON-49 — Python webhooks follow lithic-python's `standardwebhooks` extra

Task 400 found that the two bannered, pre-switch Python SDKs verify webhooks differently. lithic-python delegates to
`standardwebhooks` behind an extra. openai-python checks the HMAC by hand, with a 300-second tolerance. Ruling: task
416 follows lithic-python, for two reasons. First, the documented Stainless config key `standardwebhooks_extra_name`
only makes sense for the extra-based mechanism. Second, lithic-node uses the same mechanism. openai-python's
hand-written check reads as vendor-specific. So:
- verification goes through `standardwebhooks`, with no `tolerance` parameter;
- `unwrap` is untyped, as in lithic;
- the `parse`/`parse_unsafe` pair is written as observed.

When `standardwebhooks_extra_name` or `websockets_extra_name` is not set, the default extra name is UNCONFIRMED.
stainlex therefore raises `Config/NotYetHonoured`, owned by phase 3, naming the key to set, rather than guess a
name.

Cost if wrong: openai-style users get the extra-based verification, and anyone who leaves the key unset gets one
diagnostic.

## ON-50 — the Go evidence after task 440

Task 440 found that openai-go had already switched generators before 2026-08-12. At the pinned commit, 180 of its
files carry another generator's banner. Rulings:
- **openai-go.** The pin stays recorded but is inadmissible, and no file of it counts. stainlex does not re-pin to
  an earlier openai-go commit: that would need a history walk and about 560 more downloads. v2 evidence rests on
  anthropic-sdk-go and hypeman-go, both bannered Stainless. Rows that only openai-go showed stay UNCONFIRMED.
- **OneBusAway v1 runtime.** lithic-go v0.116.0 is identical to OneBusAway in every v1 runtime file except one, so
  clause (a) admits OneBusAway's v1 runtime directly. That includes `EscapeSJSONKey` and the `indices` query format.
- **v1 SSE.** No pinned v1 SDK shows server-sent events. v1 streaming is refused, owner phase 3, and the Go v1
  conformance floor is 87, as Go plan correction 3 asks.
- **Digit-leading enums.** lithic-go shows the v1 name: the enum type name plus the value in PascalCase. Task 442
  builds exactly the observed form for v1. The casing rule beyond the observed examples stays UNCONFIRMED, and v2 still
  rests on anthropic-sdk-go alone.
- **v1 webhooks.** These are built as lithic shows them. They need `standard-webhooks` v0.0.1 added to
  `tools/seeds/go-modules.txt`. Seeding it needs one online run, which is the user's.
- **Corrections.** go-output-observed part 1 was wrong to call `ssestream.go` unbannered, and gets a dated correction.
  The SSE event switch is written fresh to the F14 contract (task 456).

Cost if wrong: v1 SSE and two v2 rows wait for phase 3.

## ON-51 — a review resolves conflicts only, and the round-5 limits stand

These rulings answer the concerns from Task 564's fifth fix round.
- **Extra code in a review.** A follow-up commit on a review that adds code outside the conflicting paths is
  reported as changed custom code (Fatal) on every run. That stays. A review exists to resolve conflicts, and new
  custom code belongs on `next`. The Fatal's message must say exactly that: move the change onto `next`, or use the
  ON-46 way out. The invariant is not widened to accept hunks a resolution adds.
- **An unrecorded pick.** A pick and its record are two ref updates, so a run that stops between them leaves a pick
  unrecorded, and the rerun refuses it. This is accepted and recorded on F37, because it is a false refusal and never
  a reset.
- **Silent skips.** A paused `--push` run that holds `next` back because it carries an unchecked resolution raises a
  Note saying so, so it is no longer silent.
- **Another review's record.** A record left by another review does not block ON-45's recovery.

Cost if wrong: one Fatal a user resolves by moving a commit.

## ON-52 — circuit breaker on task 564: while a review is open, `next` is pushed only by a close that just passed the check

Task 564's fifth re-review found one more load-bearing defect. A paused `--push` run treated an older checked
resolution as proof that a newer resolution had been checked too, so it pushed the unchecked one. ON-48's narrowing
would not close this, because the push happens in `pause` and not in `resume`. The fix-round budget is spent, so the
controller adjudicates and closes the whole class of defect, not this one instance. Rulings:
- **No push while a review is open.** While a conflict review is open (its opening merge is in `next` and the review
  is not closed), no run pushes `next`, except the close step. The close step pushes `next` only after the invariant
  has passed in that same run.
- **Pause pushes nothing but `generated` and the review branches.** A pause pushes `generated` and the review branches
  only. The Note from ON-51 says that `next` was held back.
- **`holdsOnlyCheckedResolutions` goes.** It is removed, not patched.
- **ON-51's message must be implemented.** The changed-custom-code Fatal tells the user to move the change onto
  `next` or use the ON-46 way out.

Merging the task needs only the controller's own check: every probe passes, including `probe5.mjs
secondResolution`, plus the specs. There is no further review round. Cost if wrong: during a review, a teammate sees
`next` on origin lag behind until the close.

## ON-53 — two rulings from tasks 401 and 445

**Which edition a scenario runs under.** Task 401's review found a contradiction. Its brief, and F20 line 321, say
"the registry has no per-target default". F3 says a missing edition resolves to the oldest registered edition, and
the registry's own doc comment agrees. F3 is the spec, so F3 wins. Divergence selection uses the edition the fixture
actually builds under: its `targets.<t>.edition`, else the oldest registered edition of that target. The top-level
`edition:` never cascades (F3). F20's wording is corrected with a dated note.

**No provenance comments in shipped runtime files.** Task 445 found that the Go plan's global constraint says every
runtime file opens with an evidence comment, while the TypeScript rulings say shipped runtime files carry no
provenance. The rule is now the same for every target:
- runtime files that ship into customer SDKs carry the Stainless banner only where the source has it, and no
  stainlex provenance;
- the evidence lives in each target's provenance manifest constant and in the wiki.

The Go plan's constraint is corrected with a dated note.

Cost if wrong: one divergence-selection rule to flip, and a comment convention.

## ON-54 — rerere runs in a throwaway repository, learns only this run's history, and replays only what git says it replayed

Task 565's review found two P5 defects in rerere retraining:
- a conflict that rerere never tracked, such as a binary file, was staged as "replayed", which kept the custom side
  and lost the generated change;
- any matching entry in the user's `.git/rr-cache` replayed, including one from a discarded experiment.

Also, creating `.git/rr-cache` turns rerere on for the user's own merges. Rulings:
- **Isolation.** Training and the picks it serves run in a throwaway repository that shares objects with the clone
  (`git clone --shared --no-checkout`), created per run and deleted afterwards. stainlex never creates, reads or writes
  the user's `.git/rr-cache`. Only resolutions learned in this run can replay.
- **What counts as replayed.** A path counts as replayed only when git's own output for that pick says it resolved the
  path from a previous resolution. Every other conflicting path goes to review, exactly as before 565.
- **Where resolutions are learned from.** They are learned only from the integrated branch being built: the
  first-parent merges on that branch, plus the merges inside each closed conflict review that reached it. That covers
  a resolution made in the forge's web editor. A config branch's resolutions apply to that branch only. Task 569 owns
  the replay from a config branch to its parent, and adds no trust beyond that.
- **F37.** The F37 claims "nothing is kept between runs" and "replays only a human's resolution of the same text" are
  made true by the isolation above, and get a dated note saying so.

Cost if wrong: fewer automatic replays, never lost custom code.

## ON-55 — rerere learns only resolutions of stainlex's own conflicts, and a failed replay falls back to review

Task 565's re-review found that a resolution learned from an unrelated merge can be replayed. Merging a feature
branch, or merging `next` into a review (the ON-44 route), taught rerere a resolution that then dropped a custom
line, and the invariant still passed because a replayed hunk is exempt. Rulings:
- **What is learned.** Only resolutions of the conflicts stainlex itself opened: the commits and merges made on a
  conflict review's branches that resolve that review's opening merge. A merge that brings `next` (or anything else)
  into a review is never learned, and neither is any feature-branch merge. A replayed hunk stays exempt from the
  invariant (ON-40) only because it is, by construction, a human resolution of the same generated-against-custom
  conflict.
- **Every git command.** Every git command stainlex runs, in any repository, gets rerere and automatic gc turned off
  in `GitCommandService`'s fixed options. So stainlex never prunes or writes the user's `.git/rr-cache`.
- **A failed replay.** Any failure while replaying, such as a blobless or partial clone, falls back to opening a
  review, as before task 565. It never throws.

Cost if wrong: fewer automatic replays. Custom code is never lost.

## ON-56 — ON-27 covers caller-visible text; runtime docstrings and comments are written fresh

Task 405's review found that the Python and Go runtimes treat docstrings and comments differently. The Python review
of task 325 applied ON-27 to them, while the Go reviews of tasks 445 and 453 accepted paraphrased doc comments.
Rulings:
- **What ON-27 covers.** ON-27's "keep verbatim" covers caller-visible text only: exception and error messages,
  warning text, and the documented sentinel docstrings already ruled on.
- **Everything else.** All other docstrings and comments in shipped runtime files are written fresh by stainlex
  (G20), carry no stainlex provenance (ON-53), and need no divergence row each. F22 and F23 record this once, as a
  class of permitted divergence.

Separately, task 405's `Timeout` change is fixed in 405 itself, not deferred. Every annotation that took `Timeout`
takes O's `float | httpx.Timeout | None | NotGiven`, so no interim build carries a type error.

Cost if wrong: a docstring sweep later.

## ON-57 — a replay is accepted only when it is provably the same narrow resolution

Task 565's second re-review found two more ways a replay can be wrong while the invariant still holds:
- a human fix-up commit made after the review merge is ignored, so a custom line comes back;
- edits the merge made outside the conflict hunk are replayed too.

Rather than patch each case, the replay is narrowed to what can be shown safe. A replay is accepted only when both of
these hold for every replayed path:
- **No later change to the path.** No first-parent commit on the integrated branch after the learned merge touched
  that path.
- **No edits outside the conflict.** Compared with the pre-pick content of the integrated branch, the replayed file
  differs only inside the line ranges git marked as conflicting.

Otherwise the pick falls back to opening a review, exactly as before task 565. A cleanup failure in the throwaway
clone never discards a successful replay. It is reported as a Warning that names the directory to delete.

F37's text says only what is now true.

Cost if wrong: fewer replays. Custom code is never lost.

## ON-58 — F46 acceptance 1 builds against pinned real specs, and later-phase keys are listed expectations

Task 616 found that the real configs ship without their OpenAPI specs, so building them fails for a reason that has
nothing to do with migration. One config also uses `openapi.code_samples`, which is F36, owned by phase 4. Rulings:
- **Pinned specs.** For each all-documented real config, the spec is pinned read-only through `reference:fetch` (D97)
  where a public spec source is recorded for it: the config's `.stats.yml` `openapi_spec_url`, or its README. The
  acceptance builds against that pinned spec.
- **No recorded source.** When a config has no recorded public spec, `index.json` marks it "spec unavailable" with the
  reason, and the build check skips it by name. The source is never guessed.
- **Later-phase keys.** A `Config/NotYetHonoured` Error for a key owned by a later phase (such as F36's
  `openapi.code_samples`) is listed per config in `index.json` as an expected finding, with its owner. Any other
  Error fails the test.

Cost if wrong: one more pinned file per config.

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
