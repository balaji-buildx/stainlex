---
title: M6 design, tasks (v1) — the new diagnostics and tasks 530–599
version: 1
status: accepted 2026-11-10 by the controller on the user's overnight delegation (ON-15); pending the user's review
milestone: M6
---

# M6 design, tasks

This page holds the new diagnostics and the task table for milestone M6 of **stainlex**, the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration. The design it serves is
[M6 design v1](m6-design-v1.md). Each task becomes a step in the M6 task plans.

**Sizes:**
- **S:** about 0.3 agent hours;
- **M:** about 0.7 agent hours;
- **L:** about 1.5 agent hours.

**"Dep"** lists the tasks that must land first. Every task ends with `pnpm check` green for what it touches.

---

## New diagnostics

The codes M6 adds (design §3.3). Tasks 530 and 550 add each to [F4](../../02-spec/f04-diagnostics.md) first.

| Code | Severity | Raised when | Feature |
|---|---|---|---|
| `Breaking/SurfaceChanged` | Error | A surface change is classified breaking; names the old and new symbol, the target and, if known, the config key | F41 |
| `Breaking/BaselineTestFailed` | Error | A baseline public-API test fails the type check against the new output; names the test and symbol | F41 |
| `Breaking/BaselineMissing` | Note | Detection is on but there is no baseline tag or release branch, so it is skipped (a new SDK) | F41 |
| `Breaking/SurfaceUnreadable` | Error | A reader cannot parse a file, so that target's result is incomplete | F41 |
| `Repo/KeepFileKept` | Note | Generation would have deleted or overwritten a `keep_files` or `examples/` path; it was carried forward | F37 |
| `Repo/SemanticMergeApplied` | Note | A conflicted file was resolved by the AST merge; names the declarations | F37 |
| `Repo/ResolutionReplayed` | Note | rerere replayed an earlier conflict resolution | F37 |
| `Repo/ConflictPrOpened` | Warning | Cherry-pick and AST merge failed; a conflict PR is open; names the files | F37 |
| `Repo/IntegrationPaused` | Note | A conflict PR is open; this build reached `generated` only and is queued | F37 |
| `Repo/CustomCodeChanged` | Fatal | The custom-code interdiff is not empty; nothing is pushed | F37 |
| `Repo/PushRejected` | Error | A fast-forward push was rejected three times; nothing was forced | F37 |
| `Release/UnsupportedOption` | Error | `release-please-config.json` uses a field stainlex does not implement | F38 |
| `Release/TitleVersionInvalid` | Error | The edited release PR title is not `release: <semver>` above the current version | F38 |
| `Publish/OidcRequiresUv` | Error | PyPI OIDC is asked for on an SDK that does not use uv | F39 |
| `Action/ForkPreviewReadOnly` | Note | A fork PR's preview ran without write tokens: artefacts only, no branches | F40 |
| `Action/CommitMessageUnreadable` | Warning | `merge` cannot parse an edited message block, so the computed message is used | F40 |
| `Action/GuessConfigWithoutAssist` | Note | `guess_config` is set and the assist plugin is off, so `stainlex init` drafted the config | F40 |

**Dated 2026-11-28 (task 598).** [F4](../../02-spec/f04-diagnostics.md) is the catalogue of record; this table is the plan's list and is left as written. Codes added to F4 during M6b that it does not list: `Breaking/DetectionNotRun`, `Repo/MergeVetFailed`, `Repo/MergeVetInconclusive`, `Repo/MergeVetAlreadyFailing`, `Repo/IntegratedBranchStarted`, `Repo/ConflictPrCloseDeferred`, `Repo/IntegratedBranchHeldBack`, `Repo/ConfigBranchRecordUnreadable`, `Release/ExtraFileNotUpdated`, `Release/TitleVersionBelowComputed`, `Release/ExtraFileMissing`, `Release/ComputedVersionMarkerMissing`, `Release/ExtraFileNotListed`, `Release/HeadBranchMoved`, `Release/PlannedFromCommitMissing`, `Release/PlannedFromCommitUnreachable`, `Release/ReleaseBranchDiverged`, `Action/InputNotUsed`, `Action/SyncBranchStale`, `Action/ArtefactPackFailed`, `Action/PushMergesRefused`, `Action/PreviewCommentNotPosted`, and `Toolchain/VersionMismatch`. `Repo/ResolutionReplayed` is in this table but has no F4 row and is never raised: automatic replay was descoped to phase 3 (ON-59).

- **Reused, not duplicated:**
  - `TypeScript/PublishingWithoutOIDC` and `Python/PublishingWithoutOIDC` (Stainless's own);
  - `Config/NotYetHonoured`;
  - `Config/UnusedIgnore`;
  - `Migration/HostedServiceKey`;
  - `Parity/*` and `Adoption/*`, which stay M7's.
- **Why `Repo/CustomCodeChanged` is not `Adoption/CustomCodeChanged`.** Adoption's check has a second condition: the
  integrated branch moved by exactly the drift.
- **New exceptions,** each with an exit code:
  - `gitCommandFailed` (1);
  - `forgeRequestFailed` (1);
  - `forgeTokenMissing` (2);
  - `integrateRepoInvalid` (2: the output path is not a clone of `production_repo`);
  - `revisionNotFound` (2).

---

## M6a — surface and F41 (530–549)

| # | Task | Size | Dep |
|---|---|---|---|
| 530 | Add the four `Breaking/*` rows to F4 and regenerate the diagnostic catalogue | S | — |
| 531 | Evidence read (D97): `detect-breaking-changes` scripts and workflows, and the test layouts, at the pinned SHAs; pin a second tag per reference SDK as a real-break fixture; an observed-page section | M | — |
| 532 | Create `@stainlex/surface`: `IPublicSurface`, `ISurfaceSymbol`, the `ISurfaceReader` port, verdict enums | M | — |
| 533 | Create `@stainlex/repo` with the read-only `GitRepositoryService` (isolated environment, `core.autocrlf=false`, archive a revision, resolve a tag or branch) | M | — |
| 534 | `TypeScriptSurfaceReader`: move the extractor, walker, describer and type text out of `test/parity`; map them to the neutral model | L | 532 |
| 535 | The generic diff, plus the rename pairing; rewire the parity gate; gate: `surface-differences.json` byte-identical | L | 534 |
| 536 | The breaking classifier and the TS compatibility rules | M | 535 |
| 537 | `read_surface.py` (stdlib `ast`) and its adapter through `IToolchain`; proved on anthropic-sdk-python v0.90.0 and isaacus | L | 532 |
| 538 | The Python compatibility rules (keywords, keyword-only, `Required`, `Literal`, overloads) | M | 536, 537 |
| 539 | The Go reader program (`go/ast`) and its adapter; proved on hypeman-go (v2) and knock-go (v1) | L | 532 |
| 540 | The Go compatibility rules (sealed interfaces, struct fields, `param.Opt`) | M | 536, 539 |
| 541 | The baseline compile check: generalise `compile-runner.ts`; add the per-language test layouts and failure parsers (tsc, pyright JSON, go vet) | L | 533, 534 |
| 542 | The SDK-model diff: added, removed and changed methods; changed defaults; the config key responsible | M | 532 |
| 543 | Acknowledgement: F4's surface-symbol location form, the ignore matching, and an F4 note | M | 530, 536 |
| 544 | `stainlex diff <base> [<head>] [--breaking] [--sdk-repo]`; the result schema; remove it from the later-phase stubs | M | 541, 542, 543 |
| 545 | The generated `detect-breaking-changes.yml` and `scripts/detect-breaking-changes` per target | M | 531, 541 |
| 546 | F41 acceptance 1, 2 and 4 on TS (3 and 5 close in 578) | M | 544 |
| 547 | The Python and Go F41 acceptance tests on the reference pairs, parameterised for M5's writers | M | 538, 540, 541 |
| 548 | Wiki updates. F41 status, and its wording that the surface is read from emitted code. Output parity §4 (stdlib `ast`, not griffe). F42's `diff` status | S | 546 |
| 549 | M6a close: `pnpm check`, `verify-wiki`, the proof notes | S | all of M6a |

## M6b — repo workflow, F37–F40 (550–599)

| # | Task | Size | Dep |
|---|---|---|---|
| 550 | Add the `Repo/*`, `Release/*`, `Publish/*` and `Action/*` rows to F4; widen `Migration/HostedServiceKey` to action inputs; regenerate the catalogue | S | — |
| 551 | Evidence read (D97), at the pinned SHAs. `release-please-config.json`, the manifest, the CHANGELOG and tag histories. `publish-*.yml`, `release-doctor.yml`, the `bin/*` scripts, the release-branch names. Pin each action SHA with a date. Output: an observed-workflow page | M | — |
| 552 | Spike. web-tree-sitter and the grammar WASMs: versions older than 7 days, the ABI load test, the licences, and `trustPolicy` | S | — |
| 553 | Spike. release-please 17.11.2 as a devDependency oracle under the supply-chain rules, with its offline modules (fallback: the pinned histories only) | S | — |
| 554 | Spike. The npm and PyPI in-process fakes against the real clients; the Go `git archive` zip `GOPROXY`; verdaccio weighed | S | — |
| 555 | Git write operations. A scratch worktree commit; a fast-forward-only push (no force representable); retry; argument tests | M | 533 |
| 556 | The generated commit: its trailers, the idempotent no-op, and `keep_files`/`examples/` carried forward | M | 555 |
| 557 | `build --integrate`: `output_path` must be a clone of `production_repo` (the D37 change); plain `build` is unchanged | M | 556 |
| 558 | Cherry-pick integration with rerere, the `Stainlex-Generated-Commit` trailer, and the queue taken from first-parent trailers | L | 556 |
| 559 | The invariant service: release-managed paths, a patch-id interdiff, and the exempt resolutions (shared with M7's adopt) | M | 558 |
| 560 | The AST-merge core: declaration split, the per-declaration 3-way merge, the import union, the splice, and the re-parse safety rule | L | 552 |
| 561 | AST merge for TypeScript and JavaScript, with fixtures | M | 560 |
| 562 | AST merge for Python, with fixtures | M | 560 |
| 563 | AST merge for Go, with fixtures | M | 560 |
| 564 | The conflict PR: the `-s ours` base, both branches, the body, pause detection, `--resume`, the fast-forward, and the queue replay | L | 558, 566 |
| 565 | rerere retraining from the resolution merges on `next` and `integrated/<B>`, capped at 50 | M | 564 |
| 566 | `IGitHost` (`IReviewRequestHost` plus `IReleaseHost`) and `LocalGitHost` | M | 533 |
| 567 | The scripted GitHub API fake (test support) | M | — |
| 568 | The GitHub REST adapter: PRs, comment upsert, releases, assets, reviewers | L | 566, 567 |
| 569 | Config branches: `codegen/<B>` to `integrated/<B>` to `<B>`, and the branch merge copying the branch's custom code | L | 558, 565 |
| 570 | F37 acceptance 1–5, end to end, on bare remotes | L | 559, 561, 564, 569 |
| 571 | The Conventional Commit parser and the version rules (pre-major, prerelease), over first-parent history | M | 555 |
| 572 | Read and write the release-please config and manifest; the `extra-files` updater; `Release/UnsupportedOption` | M | 551, 571 |
| 573 | The CHANGELOG writer (sections, hidden types, breaking section); oracle tests against the pinned histories | M | 553, 572 |
| 574 | Deterministic commit messages from the SDK-model diff; F41's `!` and `BREAKING CHANGE` footers | M | 542, 543, 571 |
| 575 | The release PR: its branch name, title, header, body with the breaks, and reviewers; the title override; `Release/TitleVersionInvalid` | L | 568, 573, 574 |
| 576 | The tag and forge release on release-branch merge: prerelease, `release_assets`, idempotent | M | 575 |
| 577 | `stainlex release status` (the maturity ladder); remove `release` from the later-phase stubs | M | 573 |
| 578 | F38 acceptance 1–5, plus F41 acceptance 3 and 5 | M | 576 |
| 579 | `IRegistryPublisher` and the npm adapter: `publish-npm.yml`, `bin/publish-npm` (OIDC or token, the dist-tag rule, idempotent) | M | 551 |
| 580 | The PyPI adapter: `publish-pypi.yml`, `bin/publish-pypi` (uv), `Publish/OidcRequiresUv`, `Python/PublishingWithoutOIDC` | M | 579 |
| 581 | Go: tag-only publishing; a consumer resolves the module from the fake `GOPROXY` | S | 554, 576 |
| 582 | The release doctor: `release-doctor.yml`, `bin/check-release-environment`, `publish_packages: false`, and `Config/NotYetHonoured` for other registries | M | 579, 580 |
| 583 | The in-process npm and PyPI fakes and the Go proxy helper (test support) | M | 554 |
| 584 | F39 acceptance 1–5 | M | 582, 583 |
| 585 | `apps/action`: the bundle; `action.yml` and the sub-actions generated into `dist/` from `packages/repo`'s hosted constants; input parsing | M | 566 |
| 586 | Action `build` mode (`--integrate --push`) and the loop guard | M | 557, 585 |
| 587 | Action `preview` mode: base and head, the diagnostics delta, the SDK diff, F41, packed artefacts, the comment JSON | L | 544, 585 |
| 588 | The comment renderer and one-comment upsert, with editable commit-message blocks | M | 587, 568 |
| 589 | Fork safety: the two-workflow split and the privileged job's validation | M | 588 |
| 590 | Action `merge` mode: rebuild, read the edited messages, integrate | M | 586, 588 |
| 591 | Action `release` mode and the SDK repo's generated release workflow | M | 575, 576, 585 |
| 592 | Action `sync` mode (spec polling) and its scheduled workflow | M | 585, 568 |
| 593 | The scripted GitLab API fake and the GitLab adapter (MRs, note upsert) | M | 566 |
| 594 | The GitLab CI template, generated into `dist/`, with upper-case variables | M | 593, 587 |
| 595 | `stainlex preview [--base] [--watch]`; remove `preview` from the later-phase stubs | M | 587 |
| 596 | F40 acceptance 1–5 | L | 589, 590, 594 |
| 597 | Success criterion 7 dry run against the fakes (TS now; Python and Go with M5) | M | 584, 591 |
| 598 | Wiki updates. F37–F40 status. F42's command rows, and acceptance 1 amended (keep D36). Stack decisions v4 (S5 amended, tree-sitter, the fakes). An architecture note | S | 596 |
| 599 | M6 close: `pnpm check`, one manual CI run (asked for first), `verify-wiki`, the phase gate, the proof section, the names page, sign-off | S | all |

**Totals:**
- **M6a:** 20 tasks, about 17 agent hours.
- **M6b:** 50 tasks, about 40 agent hours.
