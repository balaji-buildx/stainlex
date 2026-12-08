---
title: M6 repo plan (v1) — tasks 550–567, the repo workflow foundations
version: 1
status: approved with the design 2026-11-10 (ON-15)
milestone: M6
---

# M6 repo plan

This page holds M6b's task index and its first briefs, tasks 550–567, for **stainlex**, the open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration. The agentic-workers note,
goal, spec, **global constraints and review focus** are on the [M6 surface plan](m6-surface-plan-v1.md) and apply to
every task here. The design is [M6 design](m6-design-v1.md) §3.2. Tasks 568–584 are on
[M6 repo plan, tasks 2](m6-repo-plan-tasks-2-v1.md); tasks 585–599 and the self-review are on
[M6 repo plan, tasks 3](m6-repo-plan-tasks-3-v1.md).

## Task index (M6b)

| Task | Lane | Size | What |
|---|---|---|---|
| 550 | diag | S | `Repo/*`, `Release/*`, `Publish/*`, `Action/*` rows; `Migration/HostedServiceKey` widened |
| 551 | evidence | M | Release, publish and doctor workflow shapes; action SHAs |
| 552 | spike | S | web-tree-sitter and the grammar WASMs |
| 553 | spike | S | release-please 17.11.2 as an oracle devDependency |
| 554 | spike | S | npm and PyPI fakes; the Go zip `GOPROXY`; verdaccio |
| 555 | git | M | Write operations: scratch worktree commit, fast-forward push, retry |
| 556 | git | M | The generated commit: trailers, no-op, `keep_files` |
| 557 | git | M | `build --integrate` |
| 558 | merge | L | Cherry-pick with rerere; the queue from trailers |
| 559 | merge | M | The invariant service |
| 560 | merge | L | The AST-merge core |
| 561 | merge | M | AST merge, TypeScript and JavaScript |
| 562 | merge | M | AST merge, Python |
| 563 | merge | M | AST merge, Go |
| 564 | merge | L | The conflict PR, pause and resume |
| 565 | merge | M | rerere retraining |
| 566 | forge | M | `IGitHost` and `LocalGitHost` |
| 567 | forge | M | The scripted GitHub API fake |
| 568 | forge | L | The GitHub REST adapter |
| 569 | merge | L | Config branches |
| 570 | proof | L | F37 acceptance 1–5 |
| 571 | release | M | `@stainlex/release`: Conventional Commits and versions |
| 572 | release | M | release-please config and manifest; `extra-files` |
| 573 | release | M | The CHANGELOG writer and its oracle |
| 574 | release | M | Commit messages from the SDK-model diff; F41 footers |
| 575 | release | L | The release PR and the title override |
| 576 | release | M | Tag and forge release on merge |
| 577 | cli | M | `stainlex release status` |
| 578 | proof | M | F38 acceptance 1–5; F41 acceptance 3 and 5 |
| 579 | publish | M | `IRegistryPublisher` and npm |
| 580 | publish | M | PyPI |
| 581 | publish | S | Go, tag-only |
| 582 | publish | M | The release doctor |
| 583 | publish | M | The npm and PyPI fakes and the Go proxy helper |
| 584 | proof | M | F39 acceptance 1–5 |
| 585 | action | M | `apps/action`, its generated metadata, the hosted constants |
| 586 | action | M | `build` mode and the loop guard |
| 587 | action | L | `preview` mode |
| 588 | action | M | The comment renderer and upsert |
| 589 | action | M | Fork safety |
| 590 | action | M | `merge` mode |
| 591 | action | M | `release` mode |
| 592 | action | M | `sync` mode |
| 593 | forge | M | The GitLab fake and adapter |
| 594 | action | M | The GitLab CI template |
| 595 | cli | M | `stainlex preview` |
| 596 | proof | L | F40 acceptance 1–5 |
| 597 | proof | M | Success criterion 7 dry run |
| 598 | wiki | S | F37–F40, F42, stack decisions v4, architecture note |
| 599 | close | S | M6 close |

**Order.** 550–554 first, in parallel (the spikes decide 560, 573 and 583). Then the git chain 555 → 556 → 557/558 →
559; the AST merge 560 → 561–563 beside it; the forge 566 → 567 → 568; then 564, 565, 569 → 570. Release 571 →
572 → 573/574 → 575 → 576 → 577/578. Publishing 579 → 580, 583 → 581 → 582 → 584. The action 585 onward last;
596–599 close.

**Dependencies added beyond the design table** (each brief lists them): 570 ← 568 (F37-2 on the scripted API);
581 ← 583 (the `GOPROXY` helper); 584 ← 576 (F39-4's release); 587 ← 546 (the F41-4 golden); 597 ← 590 (the merge
step). In M6a, 547 ← 531.

---

## Foundations

### Task 550: the M6b diagnostics (S)
- **Files.** `wiki/02-spec/f04-diagnostics.md` (dated append); regenerate `stainlex-diagnostics.constant.ts`.
- **Rows:** `Repo/KeepFileKept` Note, `Repo/SemanticMergeApplied` Note, `Repo/ResolutionReplayed` Note,
  `Repo/ConflictPrOpened` Warning, `Repo/IntegrationPaused` Note, `Repo/CustomCodeChanged` Fatal,
  `Repo/PushRejected` Error (owner F37); `Release/UnsupportedOption` Error, `Release/TitleVersionInvalid` Error (F38);
  `Publish/OidcRequiresUv` Error (F39); `Action/ForkPreviewReadOnly` Note, `Action/CommitMessageUnreadable` Warning,
  `Action/GuessConfigWithoutAssist` Note (F40). `Migration/HostedServiceKey`'s "raised when" widens to action inputs.
- **Tests.** `pnpm harness` (catalogue `--check`). **Commit:** `docs(wiki): the M6b diagnostics in F4 (M6 task 550)`.
  **Depends on:** none.

### Task 551: evidence, release and publish workflow shapes (M)
- **Read (D97)** at the pinned SHAs in [reference SDKs](../../03-stainless-reference/reference-sdks-v1.md), across
  anthropic-sdk-typescript 0.85.0, anthropic-sdk-python v0.90.0, isaacus, anthropic-sdk-go v1.31.0 and knock-go:
  `release-please-config.json`, `.release-please-manifest.json`, `CHANGELOG.md` and the tag history;
  `.github/workflows/publish-*.yml`, `release-doctor.yml`; `bin/publish-*`, `bin/check-release-environment`; the
  `release-please--branches--*` branch names; the release PR title and header text.
- **Pin.** Each action used (`uses: owner/repo@ref`) with its commit SHA and retrieval date, re-verified with
  `gh api repos/<owner>/<repo>/commits/<ref>`. Add `CHANGELOG.md`, the manifest and the config to each fixture's
  `reference.json` `include` list, so the oracle inputs come from the hash-checked, git-ignored cache, never copied.
- **Output.** `wiki/03-stainless-reference/release-workflow-observed-v1.md` (listed in the folder index): every field
  of repo adoption §5 seen, with the file and SHA; the triggers and steps per workflow; the branch pattern.
- **UNCONFIRMED looks like:** a row "UNCONFIRMED — not present in any pinned SDK" (for example a field of the §5 subset
  no fixture uses), which keeps that field `Release/UnsupportedOption` until evidence arrives.
- **Commit:** `docs(wiki): release and publish workflows observed (M6 task 551)`. **Depends on:** none.

### Task 552: spike, web-tree-sitter and grammars (S)
- **Question.** Can web-tree-sitter and the TypeScript, Python and Go grammar WASMs install under the supply-chain
  rules and load at a matching ABI? web-tree-sitter 0.27.2 (2026-11-07) is inside the 7-day `minimumReleaseAge`.
- **Do.** Pick the newest exact web-tree-sitter older than 7 days (`npm view web-tree-sitter time`); pick grammar
  packages whose WASM ABI that runtime accepts. Add them exactly pinned to `packages/repo/package.json`, or as root
  devDependencies if 533 has not yet created that package (M4 task 312's pattern; 560 moves them). A throwaway
  spec parses one file per language and asserts no `ERROR` node. Record each licence (MIT required) and
  `trustPolicy` behaviour.
- **Decision recorded** in the report: the versions, the ABI, the licences. **Pass:** all three parse. **Fallback:**
  any grammar that fails is dropped and that language goes straight to the conflict PR (decision 1's cost); task
  560–563 briefs are amended in the report. Task 598 folds the result into stack decisions v4.
- **Commit:** `chore: the web-tree-sitter spike (M6 task 552)`. **Depends on:** none.

### Task 553: spike, release-please as an oracle (S)
- **Question.** Does release-please 17.11.2 install as a root devDependency under `minimumReleaseAge`,
  `trustPolicy: no-downgrade`, `blockExoticSubdeps` and no install scripts, and can its changelog and version modules
  run offline with no Octokit call?
- **Do.** Install it; in a throwaway spec, call its offline changelog notes builder on one pinned history from 551.
- **Decision recorded:** keep it (task 573 adds a second oracle) or remove it (573 uses the pinned histories only,
  design decision 2's fallback). **Pass:** install clean and offline call works.
- **Commit:** `chore: the release-please oracle spike (M6 task 553)`. **Depends on:** none.

### Task 554: spike, registry fakes (S)
- **Question.** Do in-process fakes satisfy the real clients, and does a `file://` `GOPROXY` from `git archive` work?
- **Do.** (1) A minimal npm fake (packument `GET`, `PUT` publish, dist-tags) and `npm publish --registry`; (2) a PyPI
  fake (legacy upload, PEP 503 index) and `uv publish --publish-url`; (3) `git archive --format=zip
  --prefix=<module>@<version>/` into a `file:///` `GOPROXY` with `.info`, `.mod` and `.zip`, then `go get` from a
  consumer with `GOSUMDB=off` (the Windows `file:///C:/` form included); (4) list verdaccio's dependency tree against
  `trustPolicy` and `allowBuilds`.
- **Decision recorded:** in-process or verdaccio (design decision 12); the Go proxy layout that worked. **Fallback**
  for (3): Go acceptance uses `GOFLAGS=-mod=mod` with a `replace` to the tagged checkout, labelled so.
- **Commit:** `chore: the registry fakes spike (M6 task 554)`. **Depends on:** none.

---

## The git chain (F37)

### Task 555: git write operations (M)
- **Files.** `packages/repo/src/services/git-repository.service.ts` gains `commitTree(repo, branch, tree, message,
  trailers): Promise<string | null>` (through a scratch `git worktree`, removed after), `pushFastForward(repo, remote,
  branches: readonly string[]): Promise<void>`, `fetch(repo, remote)`; `IGitTrailer { key; value }`.
- **Rules.** `pushFastForward` takes branch names only; it builds `push <remote> refs/heads/<b>:refs/heads/<b>` and
  nothing else. A rejection refetches and redoes the caller's step at most 3 times, then raises `Repo/PushRejected`.
- **Tests.** **`never builds a force push`**: every argument list recorded by a fake `IProcessRunner` has no
  `--force`, `--force-with-lease` or token starting `+`; a bare remote with `receive.denyNonFastForwards` rejects a
  rewrite and the third retry raises `Repo/PushRejected`; the user's checkout is unchanged after a commit.
- **Commit:** `feat(repo): fast-forward-only git writes`. **Depends on:** 533.

### Task 556: the generated commit (M)
- **Files.** `packages/repo/src/services/generated-commit.service.ts`; honour `targets.*.keep_files`.
- **Trailers** (decision 4): `Stainlex-Generator: <version>`, `Stainlex-Spec-Hash: <md5>`,
  `Stainlex-Config-Hash: <md5>`, the MD5s equal to `.stats.yml`'s (D24, `InputHashService.md5Hex`).
- **Behaviour.** When the three values equal `generated`'s tip, commit nothing (return `null`). Before committing,
  carry every `keep_files` path and `examples/` forward from the previous `generated` tree: never deleted, never
  overwritten; raise `Repo/KeepFileKept` per path.
- **Tests.** Trailers parse back with `git interpret-trailers --parse`; a second identical build commits nothing; a
  generator that deletes a `keep_files` path leaves it byte-identical and raises the Note; `examples/foo.ts` likewise.
- **Commit:** `feat(repo): the generated commit, its trailers and keep_files`. **Depends on:** 555.

### Task 557: `build --integrate` (M)
- **Files.** `IBuildCommandOptions` gains `integrate`, `push`, `resume`; `command-registration.service.ts`;
  `packages/core/src/services/build.service.ts` passes them; `packages/repo/src/exceptions/integrate-repo-invalid.exception.ts`
  (`integrateRepoInvalid`, exit 2); honour `targets.*.production_repo`.
- **Behaviour (D37 change).** With `--integrate`, `output_path` must be a clone of `production_repo` (its `origin`
  URL equals it), so `OutputPathNotOwnedException`'s `.git` refusal does not apply; the build goes to a scratch
  directory and then 556 commits it onto `generated`. Plain `build` is unchanged.
- **Tests.** A clone integrates; a non-clone throws `IntegrateRepoInvalidException` (exit 2) and writes nothing;
  plain `build` into a `.git` directory still refuses; the working tree of the clone is not touched.
- **Commit:** `feat(cli): build --integrate onto the generated branch`. **Depends on:** 556.

### Task 558: cherry-pick integration and the queue (L)
- **Files.** `packages/repo/src/services/merge-chain.service.ts`.
- **Behaviour.** Cherry-pick the generated commit onto the integrated branch (`next`, or `main` before a release)
  with `-c rerere.enabled=true`; the result carries `Stainlex-Generated-Commit: <sha>`. The queue is every `generated`
  commit after the newest `Stainlex-Generated-Commit` on the integrated branch's first-parent chain (not patch-ids).
- **Tests.** A clean pick lands with the trailer; two generated commits after the last integrated one form a queue of
  two in order; a resolution that changed the patch still dequeues by trailer; a conflicting file is reported for
  560's step.
- **Commit:** `feat(repo): cherry-pick integration and the trailer queue`. **Depends on:** 556.

### Task 559: the invariant service (M)
- **Files.** `packages/repo/src/services/custom-code-invariant.service.ts` (M7's adopt reuses it).
- **Check** (design §3.2.6): `diff(G_prev, I)` and `diff(G_new, I')`, release-managed paths excluded
  (`CHANGELOG.md`, `.release-please-manifest.json`, the `extra-files`), hunks normalised with
  `git patch-id --stable`, AST- or human-resolved hunks listed and exempt. A non-empty interdiff raises
  `Repo/CustomCodeChanged` (Fatal); local refs reset, nothing pushed.
- **Tests.** A `src/lib` method carried through gives empty; a dropped custom hunk gives the Fatal and the refs reset;
  a CHANGELOG change is ignored; **`a CRLF custom file gives an empty interdiff`**.
- **Commit:** `feat(repo): the custom-code invariant`. **Depends on:** 558.

---

## The AST merge

### Task 560: the AST-merge core (L)
- **Files.** `packages/repo/src/services/ast-merge.service.ts`; `src/ports/merge-grammar.port.ts`
  (`IMergeGrammar { readonly language; parse(source): ITree; listDeclarations(tree): IMergeDeclaration[];
  isImport(declaration): boolean }`); `IMergeDeclaration { key; kind; name; start; end }`.
- **Method** (design §3.2.3.2). Parse base (previous `generated`), ours (integrated), theirs (new `generated`); split
  into top-level declarations and class or struct members keyed by kind and name; per declaration: a side that alone
  changed wins, identical changes once, imports as a set union, delete-versus-edit is a conflict. Splice from original
  bytes. **Safety rule:** the result re-parses with no `ERROR` node and keeps every changed declaration of both sides,
  else the file is returned unresolved. Each resolved file raises `Repo/SemanticMergeApplied` naming the declarations.
- **Tests** (a stub grammar): each 3-way rule; an import union; a delete-versus-edit stays unresolved; an `ERROR`
  re-parse falls back.
- **Commit:** `feat(repo): the declaration-level AST merge core`. **Depends on:** 552.

### Task 561: TypeScript and JavaScript merge (M)
- **Dated 2026-11-14 (controller, from the 560 review).** 561 also exports `AstMergeService`, its port and request types from `@stainlex/repo`, and wires it into `build --integrate`: once per unmerged path after 558's conflict and before 564's review, with the paths it resolves passed to 559's exemption. Keep a non-ASCII fixture (web-tree-sitter 0.27.1 offsets are UTF-16 code units). Group overloads into one declaration. Retire `tree-sitter-spike.spec.ts` once the grammar specs load the WASM.
- **Files.** `src/services/typescript.merge-grammar.ts` (new `.merge-grammar.ts` placement row); fixtures under
  `test/fixtures/ast-merge/typescript/` (`base`, `ours`, `theirs`, `expected`).
- **Tests.** A custom method added in a class beside a generated new method merges; imports union; a generated
  rename of a custom-edited function stays a conflict; the output equals `expected` byte for byte.
- **Commit:** `feat(repo): the TypeScript AST merge`. **Depends on:** 560.

### Task 562: Python merge (M)
- **Dated 2026-11-14 (controller, from the 560 re-review).** The AST merge identifies a statement by its text, so an edit the generator makes to a statement turns a custom addition next to it into a conflict. `__all__`, which the generator rewrites on every new export, would conflict on every regeneration: 562 treats `__all__` as a set-valued declaration keyed by name (members unioned, order from the generated side), not as a statement.
- **Dated 2026-11-14 (controller, from the 560 review).** No per-line union: two sides adding different names to one `from x import …` line is a conflict, because the merge port has no formatting hook. Group `@overload` stubs with their implementation as one declaration.
- As 561 for Python (`python.merge-grammar.ts`, decorated definitions keyed with their decorator, `from x import a`
  lines unioned per module). **Commit:** `feat(repo): the Python AST merge`. **Depends on:** 560.

### Task 563: Go merge (M)
- **Dated 2026-11-14 (controller, from the 560 review).** The splice does not sort. The merged file goes through the existing `IFormatter` gofmt adapter afterwards. An unused import is a compile error the re-parse cannot see, so the merged file is also vetted (`go vet` through `IToolchain`); a failure is a conflict.
- As 561 for Go (`go.merge-grammar.ts`, methods keyed by receiver type and name, the import block unioned and
  gofmt-sorted by the splice, checked with task 322's helper). **Commit:** `feat(repo): the Go AST merge`.
  **Depends on:** 560.

### Task 564: the conflict PR, pause and resume (L)
- **Files.** `packages/repo/src/services/conflict-review.service.ts`; `--resume` wired from 557.
- **Behaviour** (design §3.2.3.3–4). `integrated--merge-conflict` = a `-s ours` merge of the previous generated commit
  into the integrated tip; `generated--merge-conflict` = the new generated commit; the PR goes from the second into the
  first, its body the local route; `Repo/ConflictPrOpened` names the files. While the first exists unmerged, builds
  reach `generated` only and raise `Repo/IntegrationPaused`. Resume: check the merge, fast-forward the integrated
  branch, delete both branches (deleted and recreated, never forced), cherry-pick the queue in order.
- **Tests.** On a bare remote with `LocalGitHost`: the PR's merge base is the previous generated commit; two later
  builds queue; after the merge both land in order; **`the resolution merge's first parent is the integrated tip`**.
- **Commit:** `feat(repo): the conflict PR, the pause and resume`. **Depends on:** 558, 566.
- **Dated 2026-11-11 (controller, after the Task 558 review).** When a conflict PR is merged on the forge, the `-s ours` merge commit S that closes it carries the `Stainlex-Generated-Commit` trailer naming the resolved generated commit, so the 558 queue resumes after it and never re-picks the resolved commit. Test: after a conflict PR merge, the next integration does not reopen the same conflict.
- **Dated 2026-11-12 (controller, after the Task 559 review).** This task also wires `MergeChainService` (558) and `CustomCodeInvariantService` (559) into `build --integrate`, so a build integrates the queue and holds on a dropped custom hunk; Task 570 (F37 acceptance 1) depends on it.

### Task 565: rerere retraining (M)
- **Dated 2026-11-13 (controller).** Narrowed by [ON-59](../../06-decisions/overnight-decisions-2026-11-13.md): automatic rerere replay, `Repo/ResolutionReplayed` and F37 acceptance 4 move to phase 3. Task 565 ships only the hardening (rerere and auto-gc off on every git command, the user's `.git/rr-cache` untouched) and the byte-level invariant.
- **Files.** `packages/repo/src/services/rerere-training.service.ts`.
- **Behaviour.** Before integrating, replay the conflict-resolution merges on the first-parent chains of `next` and
  every `integrated/<B>` since their fork points, as `contrib/rerere-train.sh` does, capped at 50 merges; a replayed
  resolution raises `Repo/ResolutionReplayed`.
- **Tests.** A fresh clone resolves a repeat conflict without a PR; 51 resolution merges replay only the newest 50.
- **Commit:** `feat(repo): retrain rerere from history`. **Depends on:** 564.

---

## The forge ports
- **Dated 2026-11-12 (controller, after the Task 558 review).** Task 558 turns `rerere.enabled` on but not `rerere.autoUpdate`, so a resolution rerere replays is still reported as a conflict. This task decides `rerere.autoUpdate` and tests that a replayed resolution integrates without reopening the conflict.

### Task 566: `IGitHost` and `LocalGitHost` (M)
- **Files.** `packages/repo/src/ports/review-request-host.port.ts`, `release-host.port.ts`, `git-host.port.ts`;
  `src/services/local.git-host.ts` (new `.git-host.ts` row).
- **Produces.** `IReviewRequestHost { findReviewRequest(head, base); openReviewRequest(request: IReviewRequestDraft);
  updateReviewRequest(id, draft); upsertComment(id, marker, body) }`; `IReleaseHost { findRelease(tag);
  createRelease(draft: IReleaseDraft); uploadAsset(releaseId, asset: IReleaseAsset) }`;
  `IGitHost extends IReviewRequestHost, IReleaseHost`. `LocalGitHost` keeps the two branches and prints the local
  merge instruction; its release methods are no-ops reporting that no forge is configured.
- **Tests.** `LocalGitHost` opening a request leaves both branches and prints their names; upserting twice keeps one
  comment record.
- **Commit:** `feat(repo): the forge ports and the local host`. **Depends on:** 533.

### Task 567: the scripted GitHub API fake (M, test support)
- **Files.** `test/support/scripted-github-api.mts`: an in-process HTTP server on `127.0.0.1`, implementing only what
  568 calls (pulls list, create, update; issue comments list, create, update; releases get by tag, create; asset
  upload; requested reviewers), recording every request.
- **Tests.** Its own spec: a created PR is listed; a comment update replaces in place; a request to an unscripted
  route fails the test loudly; a non-loopback base URL is refused.
- **Commit:** `test(support): the scripted GitHub API`. **Depends on:** none.
