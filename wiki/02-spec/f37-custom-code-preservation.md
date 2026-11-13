---
id: F37
title: Repo model and custom-code preservation
status: specified
area: workflow
phase: 2
depends_on: [F4, F34, F42]
stainless_keys: ["targets.*.production_repo", "targets.*.keep_files", organization.github_org]
---

# F37 — Repo model and custom-code preservation

**Area: workflow · Phase 2 · Stainless parity: full · Unlimited custom code free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature defines **where generated code goes and how hand-written code survives
regeneration**. Generated output is committed to a `generated` branch that nobody edits; it is then
carried onto the integrated branch, where SDK owners keep their customisations, by cherry-pick, then an
AST-aware merge, then a conflict pull request for a human. Custom code is never lost
([P5](../01-principles/principles.md)).

**Must do**
- **One repo per target, owned by the user.** `targets.<lang>.production_repo` is `org/repo`, optionally
  `org/repo#branch` to set the release branch (default `main`), or `null` for a target with no repo yet.
  `organization.github_org` is the default org. There is **no staging repo**: Stainless's
  `stainless-sdks` copies have no stainlex equivalent ([P8](../01-principles/principles.md)), so the
  `generated` branch lives in the production repo itself.
- **Branches** ([custom code](https://www.stainless.com/docs/sdks/configure/custom-code/)):

| Branch | Holds |
|---|---|
| `generated` | Pure generator output. Never edited by hand |
| `next` | Integrated: generated plus custom code. Before a first release, `main` plays this role |
| `main` (or the `#branch`) | Release target ([F38](f38-versioning-and-release.md)) |
| `codegen/<B>` | Generated output for config branch `<B>` ([F40](f40-preview-builds-and-ci.md)) |
| `integrated/<B>` | `codegen/<B>` plus the custom code inherited from `next` |
| `<B>` | `integrated/<B>` plus custom code specific to that branch |
| `generated--merge-conflict`, `integrated--merge-conflict` | Exist only while a conflict PR is open |

- **The merge chain.** When a build's output differs from `generated`:
  1. commit it to `generated`, with a trailer naming the spec hash, config hash and generator version;
  2. cherry-pick that commit onto the integrated branch;
  3. if the cherry-pick conflicts, try an **AST-aware merge** per file;
  4. if that fails, push the two conflict branches and open a **conflict PR**, whose body explains how to
     resolve it in the forge UI or locally.
- **AST merge coverage.** Stainless's semantic merge resolved "repetitive, low-risk" conflicts and listed
  no languages ([changelog](https://www.stainless.com/changelog/semantic-custom-code-conflict-resolution)).
  Stainlex specifies AST merge per target, starting with the v1 targets, and falls back to a conflict PR
  for any file type it does not support. It never resolves a conflict by dropping either side.
- **Pause semantics.** Generated commits apply in order. While a conflict PR is open, integration and
  release-PR updates for that repo stop, and each new generated commit queues on `generated`. Merging the
  conflict PR resumes integration and cherry-picks the queue. A second pause trigger, a release PR open
  more than 60 days, comes only from a bot note seen in one SDK repo (**UNCONFIRMED**); stainlex does not
  implement it unless confirmed.
- **Replay on branch merge.** When a config branch merges into its parent, earlier conflict resolutions
  are replayed with git's rerere so the same conflict is never resolved twice. **Phase 3**
  ([ON-59](../06-decisions/overnight-decisions-2026-11-11.md)): in phase 2 every conflict opens a
  conflict PR, and stainlex replays no recorded resolution.
- **The invariant.** `git diff generated..next` always equals exactly the custom code. Stainlex checks it
  after every integration and refuses to continue if it does not hold.
- **Never force-push** the integrated branch. Never write to `examples/` or to paths in
  `targets.<lang>.keep_files` (repo-relative paths that regeneration never deletes or overwrites).
- **Codegen identity.** Commits and PRs are made by whatever identity the user's CI runs as: a
  user-owned GitHub App, a bot account, or a token. Stainless's `stainless-app[bot]` has no equivalent.

**Stainless behaviour honoured**
- The branch model, the merge order, the conflict-PR pause, the rerere replay (phase 3, ON-59), the guidance to keep
  custom code in new files, and `keep_files`, all from the
  [custom code](https://www.stainless.com/docs/sdks/configure/custom-code/) and
  [publish](https://www.stainless.com/docs/sdks/publish/) docs.
- Stainless limited custom code to some files on its free tier; unlimited here ([P10](../01-principles/principles.md)).
- References: [repo and release](../03-stainless-reference/repo-and-release.md),
  [repo adoption](../04-migration/repo-adoption.md), [key mapping — targets](../04-migration/key-mapping-targets.md).

**Beyond Stainless**
- **Loop guard.** The generated-commit trailer lets CI recognise its own commits and avoid trigger loops.
  The same idea was used by one customer's post-wind-down pipeline (raw 06 §20); the trailer name is a
  stainlex choice.
- **LLM-assisted conflict resolution** is not part of v1. It could only ever come through the optional,
  off-by-default assist plugin, always behind human review ([D13](../06-decisions/decision-log.md)).

**Out of scope**
- Releasing ([F38](f38-versioning-and-release.md)) and adopting an existing Stainless repo
  ([F46](f46-stainless-migration.md), [repo adoption](../04-migration/repo-adoption.md)).

**Evidence**
- https://www.stainless.com/docs/sdks/configure/custom-code/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/publish/, retrieved 2026-10-28.
- https://www.stainless.com/changelog/semantic-custom-code-conflict-resolution, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- Notes: [raw 06 §15, §20](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §3](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. A custom method added in `src/lib/` survives ten regenerations with spec changes, and
   `git diff generated..next` shows only it.
2. Editing a generated line on `next` that the next build also changes produces a conflict PR; until it
   merges, two further builds land on `generated` only; after it merges, both reach `next` in order.
3. A path in `keep_files` that the generator would delete is left untouched.
4. Resolving a conflict on config branch `feature-x`, then merging that branch, does not reopen the same
   conflict on `next`. **Phase 3** ([ON-59](../06-decisions/overnight-decisions-2026-11-11.md)).
5. No stainlex command ever force-pushes `next` or `main`.

**M0 status** (2026-10-29, `specified`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- **Not built.** Until this feature lands, `stainlex build` refuses an `output_path` that holds `.git`
  or anything the build does not write, rather than replace it (G41, G50). Build into a directory you
  do not work in; the M0 contract is on [F42](f42-stainlex-cli.md).

---

**Depends on:** [F4](f04-diagnostics.md), [F34](f34-readme-and-repo-scaffolding.md),
[F42](f42-stainlex-cli.md)
**Applies:** [P3, P5, P8, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**2026-11-10 (M4 task 308, D103): carry-over evidence verdicts.** Sources: recon R4 and R5 (pinned SHAs, retrieved 2026-11-10) and the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4 and §5. A file counts only under the provenance rule (design §3.4, D103 item 2: Stainless banner on a release before the generator switch; a bannerless runtime file only when identical across two independent same-vintage SDKs). "Phase 3" below means owner "phase 3, re-check on new evidence" (D103 item 4); the diagnostic or refusal stays. No status change.

- Three rows move here from F7 and F21, because the sources show custom code that `stainlex adopt` preserves, not generator output: `nested-deprecated-model-alias` (AN `messages/messages.ts:2521-2528`, human commit b88834fc, #706), `error-type-field` (AN `core/error.ts:22-37`, human commit 4bf637d9, #790) and `InputSchema#required` (AN `beta/messages/messages.ts:2350`, human commit 2768590e, 2025-09-15). Each passes the line-level test (R4's `git log -S` shows a human commit, not a `stainless-app[bot]` codegen commit), so none counts as generator evidence. Owner: F37, as adopt fixtures.

**2026-11-11 (M6 task 555, ON-35): stainlex's own commits run without the user's git hooks.** The commit stainlex makes on its branch (the `generated` branch) is built in a scratch `git worktree`, with the repository's hooks suppressed through an empty `core.hooksPath` set in the git environment, never `--no-verify`. The generated commit must be byte-deterministic (P3), and a user hook (a pre-commit linter, a husky install) could rewrite or block it. The hooks still run on every commit the user makes. Git also runs with `LC_ALL=C`, so the push-rejection check and failure messages do not depend on the machine's locale. A team that wants its hooks on generated commits needs an opt-in, which no task has yet. No status change.

**2026-11-11 (M6 task 556): the generated commit.** Trailers are `Stainlex-Generator`, `Stainlex-Spec-Hash` and `Stainlex-Config-Hash` (names are a stainlex choice). A build whose tip already records the same three values commits nothing, and so does one whose staged tree equals the tip's: that is a documented no-op, not an empty commit, because the tree's `.stats.yml` carries the hashes (D24). `Repo/KeepFileKept` is raised only when the generator would have deleted or overwritten a kept path; an unchanged `examples/` raises nothing. No status change.

**2026-11-11 (M6 task 558): cherry-pick integration and the trailer queue.** A generated commit reaches the integrated branch (`next`, or `main` before a first release) by git's own 3-way cherry-pick (with `rerere.enabled=true` as first built; since task 565 rerere is off on every git command, ON-59), made in a scratch worktree with the user's hooks suppressed and the branch moved only from the tip it started at. The integrated commit keeps the generated commit's message and trailers and adds `Stainlex-Generated-Commit: <sha>` (the name is a stainlex choice). A pick that changes nothing still commits, empty, so its trailer records the integration (stainlex-own). A conflict moves nothing and reports the unmerged paths for the AST merge and the conflict PR; it is never resolved by guessing. The queue is every commit on `generated`'s first-parent chain after the one named by the newest `Stainlex-Generated-Commit` on the integrated branch's first-parent chain, so a resolution that changed the patch still dequeues. When no first-parent commit carries the trailer (a new SDK), the base is `git merge-base <integrated> generated` ([ON-37](../06-decisions/overnight-decisions-2026-11-10.md)); stainlex refuses (`integrationBaseNotFound`, exit 1) only when the two branches share no history, rather than replay the whole `generated` history: a stainlex choice, UNCONFIRMED against Stainless. No status change.

**2026-11-11 (M6 task 557): `build --integrate`, and the D37 change.** With `--integrate` a target's `output_path` must be a clone of its `production_repo`, so the `.git` refusal of M0 (G41) does not apply there; a plain `build` keeps it. The build runs in a scratch directory and the result is committed onto the clone's local `generated` branch (task 556), through a scratch `git worktree`: the clone's checkout, index, `main` and every other branch are never written (P5). Choices below are stainlex's own and UNCONFIRMED against Stainless.
- **What counts as a clone.** The path holds its own `.git` (a parent repository does not count); its `origin` URL ends in `production_repo`'s `org/repo` (`#branch` ignored, an optional `.git` and trailing `/` ignored, case-insensitive, any host, `host:` or directory before it, so a local bare repository named `org/repo.git` matches); and a local `generated` branch exists. A target with no `production_repo`, or a bare `repo` with no org (its org would come from `organization.github_org`, not honoured yet), is refused. Every refusal is `IntegrateRepoInvalid` (exit 2), raised before anything is built.
- **No `generated` branch yet.** Creating the first one is not part of this task, so a clone without a local `generated` is refused. An existing `origin/generated` has to be checked out as a local branch first.
- **Flags.** `--push` pushes to `origin`, fast-forward only (never forced); since task 564 it runs after the merge chain. `--push` and `--resume` without `--integrate` are usage errors (exit 2); `--integrate --resume` resumes from a merged conflict review and fails while the review is open (task 564). The cherry-pick onto the integrated branch is task 558.
- **Keys honoured.** `targets.*.production_repo` and `targets.*.keep_files`; a plain `build` has nothing to keep and does not read them. The JSON result is unchanged (schema v3 stays): a written target is reported at its clone's path, and a build identical to `generated`'s tip counts as written and commits nothing.

**2026-11-12 (M6 task 557, fix round, ON-39): the `generated` branch is bootstrapped.** This replaces the "No `generated` branch yet" bullet of the 2026-11-11 note. When the clone has no local `generated`, `build --integrate` creates it from `origin/generated` when that remote-tracking branch exists, and otherwise the first generated commit is the parentless root of a new `generated` branch (ADR ON-39; adoption still writes its own first commit for an existing Stainless repo). An existing local `generated` is never moved or reset, nothing is forced (a root commit is recorded with `update-ref <ref> <new> ""`, which fails when the ref exists), and the integrated branch is never written. A clone whose `generated` is checked out is refused with `IntegrateRepoInvalid` (exit 2), because committing onto a checked-out branch would desync it. Stainlex-own, UNCONFIRMED. Under `--integrate`, the pretty output now says `Committed <target> to the 'generated' branch of <clone> ... the working tree is untouched`, instead of the plain build's "Wrote ... to <path>"; the JSON result is unchanged.

**2026-11-12 (M6 task 557, re-review minor): `origin/generated` is read without a fetch.** The bootstrap looks only at the remote-tracking branch the clone already has, and `build --integrate` never fetches. A clone whose `origin/generated` is stale, or was never fetched, therefore starts `generated` from that older commit, or from a root commit when there is none; fetch first (`git fetch origin`) when the remote's `generated` matters. A later `--push` is fast-forward only, so a root commit pushed over a different remote `generated` is rejected rather than overwriting it. Stainlex-own, UNCONFIRMED.

**2026-11-12 (M6 task 559): the custom-code invariant.** After an integration, stainlex compares the custom-code patch before it, `diff(G_prev, I)`, with the one after it, `diff(G_new, I')`, as zero-context diffs without rename detection. Each hunk is reduced to its `git patch-id --stable`, which ignores line numbers and whitespace, so a hunk survives the generated code around it moving and a CRLF custom file compares equal to itself; a change with no hunk (binary, mode) is compared by a hash of the change. `CHANGELOG.md`, `.release-please-manifest.json` and the configured `extra-files` are left out. A path whose hunk set differs raises `Repo/CustomCodeChanged` (Fatal, naming the paths), and both local branches are set back to their previous commits with a compare-and-swap `update-ref`; nothing is pushed. Paths the AST merge or a human resolved are listed and exempt: the exemption is per path rather than per hunk, because a resolved hunk has a new patch by design. The always-excluded list, the path-level exemption and the zero-context comparison are stainlex's own choices, UNCONFIRMED against Stainless. The process port gained an optional `stdin` so `git patch-id` can be fed. No status change.

**2026-11-12 (M6 task 559, fix round, ON-40): the invariant exempts hunks, and absorbs adopted edits.** This replaces the path-level exemption in the note above. A custom hunk missing after an integration is *absorbed* when `diff(G_prev, G_new)` holds a hunk with the same patch-id on that path (the generator now makes the same change): it is listed and raises no `Repo/CustomCodeChanged`, so a generator that adopts a custom edit never locks the repository in a permanent Fatal. On a path the AST merge or a human resolved, a missing custom hunk is exempt only when its older-side lines overlap or touch (one line of margin) a hunk of `diff(G_prev, G_new)` there; every other custom hunk on the path is still checked, as is any hunk that newly appears on an unresolved path. The outcome lists the exempt and the absorbed hunks. The reset of both local branches is one `update-ref --stdin` transaction with the user's hooks suppressed (ON-35), and the Fatal is raised before it, so it is raised even if the reset fails. Stainlex-own, UNCONFIRMED against Stainless: the always-excluded list, the overlap rule and its margin, the zero-context comparison, and three blind spots of `patch-id --stable`: whitespace-only differences (lost Python indentation inside a kept hunk would pass), binary and other hunkless changes (compared by post-image blob), and a hunk moved within its file. The process port's `stdin` is piped only when a request sets it; every other child still gets the null device. No status change.

**2026-11-12 (M6 task 564): the conflict review, the pause and the resume.** `build --integrate` now runs the whole merge chain after the generated commit: it cherry-picks the queue onto the integrated branch (task 558), checks the custom-code invariant (task 559), and opens a conflict review when a pick conflicts. Choices below are stainlex's own and UNCONFIRMED against Stainless, whose exact pull-request shape is unpublished.
- **The integrated branch.** It is `next` when the clone or `origin` has one (a local branch is created from `origin/next`), else the release branch: `production_repo`'s `#branch`, else `main`. It is found before anything is built. When neither exists, the release branch is started at the new `generated` commit (ON-42, see the 2026-11-13 note). It is refused with `IntegrateRepoInvalid` (exit 2) when it is checked out.
- **The review.** On the first conflicting pick, the queue stops there and two branches are created, only where none exists. `integrated--merge-conflict` is a merge commit with the integrated tip's tree. Its first parent is the integrated tip, and its second is the generated commit that tip carries. It carries `Stainlex-Generated-Commit: <the conflicting commit>` and one `Stainlex-Conflicting-Path: <path>` per unmerged path (the trailer name is a stainlex choice). `generated--merge-conflict` is the conflicting commit. The review goes from the second into the first, so its merge base is the previous generated commit. `Repo/ConflictPrOpened` (Warning) names the files, and its fix gives the local route. The AST merge (tasks 560–563) is not wired yet (ON-36), so every conflict goes to review.
- **The pause.** A review is read from the local branch, else `origin`'s remote-tracking one. It is open until its base branch contains the conflicting commit. While it is open, a build commits to `generated` only and raises `Repo/IntegrationPaused` (Note). A squash or rebase merge of the review never contains the commit, so it keeps integration paused: merge it with a merge commit.
- **The resume.** Every `build --integrate` resumes from a merged review. `--resume` also fails the run with `conflictReviewNotResumable` (exit 1) while the review is still open. The resume:
  1. refuses while a review branch is checked out;
  2. fast-forwards the integrated branch to the merged review, compare-and-swap, and refuses when the integrated branch has commits the review lacks;
  3. picks the queue in order. The trailer on the opening merge means the resolved commit is never picked again;
  4. checks the invariant over the whole run, exempting the paths the opening merge lists;
  5. only when the invariant holds, deletes both review branches: locally in one transaction, and on `origin` with `push --delete`, where a branch the forge already deleted counts as gone. They are deleted and recreated, never forced.
- **The invariant across a queue.** `G_new` is now the generated commit the integrated branch carries after the run (its newest `Stainlex-Generated-Commit`), which is behind `generated`'s tip when the queue stops partway. A failed check resets `generated` to its tip before this build, never further, so queued commits are kept. The configured `extra-files` join the excluded paths with task 572.
- **Pushing changes (task 557's behaviour).** `--push` now runs after the chain, fast-forward only. It pushes `generated` and the integrated branch, then deletes the old review's branches, then pushes the new review's branches. A pause pushes `generated` alone. A Fatal, or a refusal such as `integrationBaseNotFound`, pushes nothing; a target whose invariant failed is reported as not written, so the run fails whatever `--fail-on` says. A `generated` branch just started as a root (ON-39) shares no history with the integrated branch, so its first integration refuses with `integrationBaseNotFound` (ON-37) after committing `generated` locally.

No status change.

**2026-11-13 (M6 task 564, fix round, ON-42): a new SDK's integrated branch, and what to know before integrating.** This replaces the last sentence of the 2026-11-12 task 564 note (a root `generated` refusing with `integrationBaseNotFound`). Stainlex-own, UNCONFIRMED against Stainless.
- **A new SDK.** When neither `next` nor the release branch exists (locally or on `origin`), the first `build --integrate` starts the release branch (`production_repo`'s `#branch`, else `main`) at the new `generated` commit and runs no merge chain, because there is no custom code to carry. It raises `Repo/IntegratedBranchStarted` (Note), and under `--push` pushes both branches.
- **Unrelated history.** When the integrated branch exists but shares no history with `generated`, the build still refuses with `integrationBaseNotFound`. The message names `stainlex adopt` ([F46](f46-stainless-migration.md)), which is how an existing repository joins.
- **A checked-out integrated branch** is still refused (P5: a checkout's working tree is never written behind its back), and that includes an unborn one in an empty clone. Detach first: `git switch --detach`, or `git switch --orphan <another-branch>` in a clone with no commits yet. A CI checkout should be detached.
- **Merge the conflict review with a merge commit.** A squash or rebase merge never contains the conflicting generated commit, so integration stays paused.
- **Fetch before building.** `build --integrate` never fetches. The review's state, `origin/next` and `origin/generated` are read from the clone's remote-tracking refs, so run `git fetch origin` first when the remote has moved, for example after a review merged on the forge.
- **`--push` pushes the local integrated branch as it is.** Any commits on it that were never pushed go too, fast-forward only.

**2026-11-13 (M6 task 564, fix round 2): the resume always checks the resolution, and review branches are deleted only from the tip read.** This supersedes, in the 2026-11-12 task 564 note, step 5 of the resume (`push --delete`) and the pause's "a build commits to `generated` only". The task 557 flags bullet and the task 564 "integrated branch" bullet above were corrected to match ON-42 and the shipped `--resume`. Stainlex-own, UNCONFIRMED against Stainless.
- **The resume's baseline is the opening merge.** Whenever a merged review is resumed or closed, the invariant compares against the opening merge's first parent (the integrated tip the review was opened on) and second parent (the generated commit that tip carried), exempting the paths it lists. It never uses the integrated tip as it is now, and it always runs. A run interrupted after fast-forwarding to the resolution and before closing the review therefore re-checks the resolution on the rerun: a resolution that dropped custom code still raises `Repo/CustomCodeChanged`, resets the integrated branch to the opening merge's first parent, and leaves the review open.
- **Remote review branches are deleted with a lease.** Each is deleted only if `origin` still has it at the tip the clone read (`push --force-with-lease=refs/heads/<b>:<tip> --delete`: a compare-and-swap delete, never a blind force, never an overwrite). A branch the remote has moved since (a newer review, or commits pushed onto it) is left alone. One the remote no longer has counts as deleted, and its stale remote-tracking ref is dropped.
- **A paused build under `--push`** also pushes the integrated branch and any review branch that exists only locally (one opened by a run without `--push`), all fast-forward only (F37 merge chain, step 4), so the forge has the review to merge.
- **A branch named `integrated--merge-conflict` that holds no stainlex merge** is not a review: every `build --integrate` stops with `conflictReviewNotResumable` (exit 1) and asks to rename or delete it.

**2026-11-13 (M6 task 564, fix round 3, [ON-44](../06-decisions/overnight-decisions-2026-11-11.md)): a review's identity and its recorded baseline.** This supersedes the first bullet of the fix round 2 note above (the opening merge's first parent as the baseline) and its "left alone" delete. Stainlex-own, UNCONFIRMED against Stainless.
- **The baseline is recorded.** Before a resume fast-forwards the integrated branch to a merged review, it records the branch's tip in the local ref `refs/stainlex/review-baseline`, in the same ref transaction as the fast-forward. The custom-code invariant compares against that tip, so custom commits that reached the integrated branch while the review was open count as accepted. A rerun after an interruption (the branch already contains the review) uses the recorded tip; with no valid record the build refuses rather than guess. A resolution that does not contain the current tip is refused with "merge `next` into `integrated--merge-conflict` first". A Fatal resets the integrated branch to the recorded tip, never further back. The ref is deleted with the local review branches when the review closes cleanly.
- **A review is identified by its opening merge.** The local and the remote-tracking `integrated--merge-conflict` are used together only when both lead back to the same opening merge (the newest commit on each first-parent chain carrying `Stainlex-Generated-Commit`); otherwise the build stops with `conflictReviewMismatch` (exit 1), naming both, and nothing moves, is pushed or is deleted. A paused `--push` run pushes a local review branch only when `origin` lacks it or its tip descends from `origin`'s, compared by commit.
- **A moved remote review branch is never skipped.** Under `--push`, before the review is read, each review branch's remote-tracking ref is brought up to `origin` with `ls-remote` and a fast-forward-only fetch of that one ref (or dropped when `origin` no longer has it). A base branch moved within the same review is the newer resolution and is used; one leading to a different opening merge is refused as above. A review counts as merged only once its base contains the conflicting commit and every tip of `generated--merge-conflict`, so commits pushed onto the review's head after it merged keep integration paused. A branch that moves between that read and its leased delete fails the run, naming both tips.

**2026-11-13 (M6 task 564, fix round 4, [ON-45](../06-decisions/overnight-decisions-2026-11-11.md)): a review is closed only once `origin` is closed, and a human commit is never reset away.** This supersedes, in the fix round 3 note above, "the ref is deleted with the local review branches when the review closes cleanly" and "with no valid record the build refuses rather than guess", and in the 2026-11-12 task 564 note the order of the push ("then deletes the old review's branches"). Stainlex-own, UNCONFIRMED against Stainless.
- **Closing needs `--push`.** A review is closed only by a `--push` run, in this order: `generated` and the integrated branch are pushed; the review's branches are deleted on `origin`, each with a lease on the tip read; then the local review branches and `refs/stainlex/review-baseline` are deleted in one transaction. A run without `--push` still fast-forwards, picks the queue and checks the invariant, but keeps both review branches and the record and raises `Repo/ConflictPrCloseDeferred` (Note), whose fix names `stainlex build --integrate --push`. The clone therefore never forgets a review `origin` still holds.
- **The record says whether the resolution was checked.** Before the check, `refs/stainlex/review-baseline` names the integrated tip from just before the fast-forward (ON-44). As soon as the invariant holds, it is pointed at the resolution itself. A later run that finds it there treats the review as checked: it runs as an ordinary build, so custom commits made on the integrated branch since are ordinary custom code, and it only finishes the close under `--push`.
- **Recovery without a record.** A resolution also counts as checked when the remote-tracking `origin/<integrated>` contains it, because stainlex pushes the integrated branch only after the invariant held. That covers a fresh clone, and a run that pushed and then failed to delete the review: the next `--push` run deletes the review's branches on `origin` with a lease and continues. A stale remote-tracking ref only lags, and a build never pushes an unchecked resolution (see the fix round 5 note), so the signal means a build checked it or someone pushed it there by hand.
- **A human commit is never reset away.** When the integrated branch contains a resolution that is not yet checked (an earlier run stopped between the fast-forward and the check), the build lists the first-parent commits after the resolution. If any carries no `Stainlex-Generated-Commit` trailer (every pick carries one), it stops with `customCommitAfterResolution` (exit 1), naming them, before it checks, resets or moves anything. The resolution and everything merged into it are never listed, so a good resolution is never refused.
- **No refusal asks for a rewind.** When the integrated branch contains a resolution that nothing shows as checked and no valid baseline is recorded, `conflictReviewNotResumable` now says to run `git fetch origin` and build again, and, if the resolution is right as it stands, to delete both review branches (here and on `origin`) and run `git fetch --prune origin`, which drops the stale remote-tracking refs that would otherwise keep the review alive; `customCommitAfterResolution` gives the same last steps. Deleting the branches is the user's own decision to accept the resolution unchecked, and it is the documented way out ([ON-46](../06-decisions/overnight-decisions-2026-11-11.md)).
- **A new conflict while the earlier review is kept.** A run without `--push` cannot open a second review while the first one's branches are kept. After the picks before the conflict have landed and passed the invariant, it stops with `conflictReviewNotResumable`, naming `stainlex build --integrate --push`; that run closes the first review and opens the second.
- **A force-pushed review branch.** When the fast-forward-only fetch of a review branch under `--push` is rejected as a non-fast-forward, the build stops with `remoteBranchRewound` (exit 1), which says to run `git fetch origin` and check the branch. Nothing has moved.
- **A stale record is harmless.** A record left by an abandoned review (its branches deleted by hand) is not read while no review exists, and the next resume overwrites it compare-and-swap.
- **Known limit.** After an interrupted resume, a new resolution pushed onto the review that contains the integrated tip starts a fresh resume from that tip, so the first resolution's own changes are not compared against the tip recorded before it. [ON-46](../06-decisions/overnight-decisions-2026-11-11.md) accepts this double failure as a recorded limit.

**2026-11-13 (M6 task 564, fix round 5, [ON-48](../06-decisions/overnight-decisions-2026-11-11.md)): only a checked resolution is pushed, the newest tip of a review wins, and picks are matched by commit.** This supersedes, in the fix round 4 note above, "a resolution also counts as checked when the remote-tracking `origin/<integrated>` contains it" (it now needs the record to be absent) and the trailer test of "a human commit is never reset away"; and in the fix round 2 note, the pause pushing the integrated branch unconditionally. Stainlex-own, UNCONFIRMED against Stainless.
- **Only a checked resolution is pushed.** A build pushes the integrated branch only when every resolution in it has passed the invariant, in this run or according to the record. A paused `--push` run therefore leaves the integrated branch local while it contains the review's opening merge and `refs/stainlex/review-baseline` does not name a resolution of that review; it still pushes `generated` and the unpublished review branches.
- **A recorded baseline wins over `origin`.** When the integrated branch contains a resolution and the record is a baseline of this review (between the tip the review was opened on and the resolution), the build checks the resolution against it, whatever `origin` holds. `origin/<integrated>` containing the resolution counts as checked only when there is no record for this review (a fresh clone, or a record left by another review).
- **The newest tip of a review wins.** When the local and the remote-tracking `integrated--merge-conflict` lead back to the same opening merge, the review's tip is the one that contains the other, so a colleague's follow-up on `origin` is used instead of an older local base. When neither contains the other, the build stops with `conflictReviewMismatch` (exit 1), naming both tips, and says to merge `origin`'s branch into the local one and push. Nothing moves.
- **Nothing is deleted that is not integrated.** Before a close deletes anything, every review branch tip, here and on `origin`, must be contained in the integrated branch; otherwise the build stops with `conflictReviewNotResumable` and deletes nothing. The remote delete keeps its lease on the tip read.
- **A follow-up that adds code outside the conflict is a visible Fatal.** Under task 559's rule, a hunk that newly appears on a path the conflict did not list raises `Repo/CustomCodeChanged`. The integrated branch is reset to the recorded tip, and the follow-up stays on `origin`'s review branch. Keep a resolution to the conflicting paths, and commit other changes on the integrated branch.
- **Picks are matched by commit.** While a resume picks the queue onto a resolution that is not checked yet, it records the integrated tip after each pick in the local ref `refs/stainlex/review-picks` (the name is a stainlex choice). On a rerun, every first-parent commit of the integrated branch that this ref does not contain is a custom commit, whatever trailer it carries, so a pick someone amended stops the build with `customCommitAfterResolution` instead of being reset away. The ref is dropped by the next fresh resume and deleted with the record when the review closes.
- **Known limit.** A pick and its record are two ref updates. A run that stops between them leaves the pick unrecorded, and the rerun refuses it as a custom commit: a refusal with the [ON-46](../06-decisions/overnight-decisions-2026-11-11.md) way out, never a reset.

**2026-11-13 (M6 task 564, adjudication, [ON-52](../06-decisions/overnight-decisions-2026-11-11.md) and [ON-51](../06-decisions/overnight-decisions-2026-11-11.md)): while a review is open, only its close pushes the integrated branch.** This supersedes, in the fix round 5 note above, the bullet "only a checked resolution is pushed" (its test, "the record names a resolution of that review", took an older checked resolution as proof for a newer one), and in the fix round 2 note, a paused `--push` run pushing the integrated branch. Stainlex-own, UNCONFIRMED against Stainless.
- **A pause never pushes the integrated branch.** A paused `--push` run pushes `generated` and the review branches that exist only locally, and nothing else. When the integrated branch holds commits `origin` lacks, it raises `Repo/IntegratedBranchHeldBack` (Note), so the skip is not silent.
- **Only the close pushes it.** While a review is open, the integrated branch reaches `origin` only from the run that goes on to close the review. That run pushes after the custom-code check passed in the same run, or, for a resolution an earlier run of this clone checked without `--push`, when `refs/stainlex/review-baseline` names exactly that resolution (compared by commit, never by ancestry). ON-45's recovery for a clone with no record is unchanged: `origin` already holds the resolution there.
- **The cost.** During a review, `origin`'s integrated branch lags behind the clone's until the close.
- **What the Fatal says during a resume.** `Repo/CustomCodeChanged` raised while a review is resumed now says that a conflict review resolves conflicts only and that any other change belongs on the integrated branch. Its fix names both ways on: take the change out of `integrated--merge-conflict` and commit it on the integrated branch; or use the [ON-46](../06-decisions/overnight-decisions-2026-11-11.md) way out (delete both review branches here and on `origin`, then `git fetch --prune origin`), which accepts the resolution without the check. The invariant is not widened to accept hunks a resolution adds.
- **An unrecorded pick and another review's record.** Both limits of fix round 5 stand as ruled in ON-51: a pick whose record was not written is refused on the rerun, never reset; and a record left by another review does not block ON-45's recovery.
- **The mismatch reasons.** `conflictReviewMismatch` carries a reason, `differentReviews` or `divergedTips`, which selects its message and remedy.

**2026-11-13 (M6 task 565, [ON-59](../06-decisions/overnight-decisions-2026-11-11.md)): automatic resolution replay is phase 3; task 565 keeps the safety hardening.** This replaces the task 565 notes written during its fix rounds (ON-54, ON-55, ON-57), which described a rerere replay that no longer exists: three rounds of narrowing each opened a new way to lose custom code, and under ON-57's guards a replay could land only in a file nobody had reviewed. Stainlex-own, UNCONFIRMED against Stainless.
- **No replay in phase 2.** Stainlex does not train rerere and replays no recorded resolution. Every conflicting cherry-pick opens a conflict review, exactly as before task 565, and its generated commit stays queued. `Repo/ResolutionReplayed` is removed from F4. Automatic replay and acceptance 4 move to phase 3, owned by F37; users resolve a repeated conflict again until then.
- **Rerere and automatic gc are off on every git command.** Every git command stainlex runs, in any repository, carries `-c rerere.enabled=false -c gc.auto=0`. So the cherry-pick no longer runs with rerere on, and stainlex never creates, reads, prunes or writes the user's `.git/rr-cache`: git turns rerere on by itself once that directory exists, so creating it would change how the user's own merges behave. `gc.auto=0` keeps a stainlex fetch or commit from starting `git gc --auto`; maintenance tasks the user enabled still run, and cannot touch the cache while rerere is off.
- **The invariant compares bytes (P5).** The custom-code invariant reads its diff byte for byte and never decodes it as UTF-8, so a change between two bytes that are not valid UTF-8 (for example `0xE9` to `0xE8` in a Latin-1 comment) is a changed custom hunk, not a match. This defect predated task 565.
- **No scratch clone.** Nothing makes a throwaway clone any more, so no cleanup Warning exists either.
